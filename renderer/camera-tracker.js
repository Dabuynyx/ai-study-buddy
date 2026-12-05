import { FilesetResolver, FaceLandmarker, ObjectDetector } from '../node_modules/@mediapipe/tasks-vision/vision_bundle.mjs';

// Removed 'tv' to eliminate monitor/background false positives; TV watching is handled by calibrated TV zone
const DISTRACTING_OBJECTS = {
  'cell phone': 0.36,
  remote: 0.52,
};

/**
 * Local webcam attention, 3D pose, facial expression & smoothed object tracker.
 * Runs only in the overlay window for a single camera stream.
 */
export class CameraTracker {
  constructor({ onObservation, onStatusChange, onPreviewFrame }) {
    this.onObservation = onObservation || (() => {});
    this.onStatusChange = onStatusChange || (() => {});
    this.onPreviewFrame = onPreviewFrame || (() => {});
    this.stream = null;
    this.video = document.createElement('video');
    this.video.playsInline = true;
    this.video.muted = true;
    this.canvas = document.createElement('canvas');
    this.canvas.width = 200;
    this.canvas.height = 150;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });

    this.landmarker = null;
    this.objectDetector = null;
    this.useFallback = false;
    this.running = false;
    this.loopTimer = null;
    this.previewTimer = null;
    this.lastVideoTs = 0;
    this.tickCount = 0;
    this.objectHistory = []; // sliding window of last 5 object detections
    this.personHistory = [];
    this.bookHistory = [];
    this.lastDistractingObject = null;
    this.lastPersonAtDesk = false;
    this.lastBookPresent = false;
    this.lastBoxes = [];
    this.lastFrameDataUrl = null;
    this.previewEnabled = false;
    this.status = 'stopped';
    this.errorMsg = '';
    this.prevGray = null;
  }

  async initModels() {
    if (this.landmarker || this.useFallback) return;
    try {
      const wasmPath = new URL('../node_modules/@mediapipe/tasks-vision/wasm', import.meta.url).href;
      const faceModelPath = new URL('../assets/models/face_landmarker.task', import.meta.url).href;
      const vision = await FilesetResolver.forVisionTasks(wasmPath);

      const landmarkerBaseOpts = {
        minFaceDetectionConfidence: 0.3,
        minFacePresenceConfidence: 0.3,
        minTrackingConfidence: 0.3,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
        runningMode: 'VIDEO',
        numFaces: 1,
      };
      try {
        this.landmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: faceModelPath, delegate: 'GPU' },
          ...landmarkerBaseOpts,
        });
      } catch (gpuErr) {
        console.warn('FaceLandmarker GPU delegate unavailable, falling back to CPU:', gpuErr);
        this.landmarker = await FaceLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: faceModelPath, delegate: 'CPU' },
          ...landmarkerBaseOpts,
        });
      }

      try {
        const objModelPath = new URL('../assets/models/efficientdet_lite0.tflite', import.meta.url).href;
        this.objectDetector = await ObjectDetector.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: objModelPath,
            delegate: 'CPU',
          },
          runningMode: 'VIDEO',
          scoreThreshold: 0.34,
          maxResults: 5,
        });
      } catch (objErr) {
        console.warn('ObjectDetector init failed (continuing with face tracking only):', objErr);
        this.objectDetector = null;
      }
    } catch (err) {
      console.warn('FaceLandmarker init failed, using motion/presence fallback:', err);
      this.useFallback = true;
    }
  }

  async start() {
    if (this.running) return;
    this.status = 'starting';
    this.errorMsg = '';
    this.onStatusChange(this.status, '');

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 15 } },
        audio: false,
      });
      this.video.srcObject = this.stream;
      await this.video.play();

      await this.initModels();
      this.running = true;
      this.status = this.useFallback ? 'fallback' : 'active';
      this.onStatusChange(this.status, '');
      this.scheduleNextTick();
      if (this.previewEnabled) {
        this.startPreviewLoop();
      }
    } catch (err) {
      this.status = 'error';
      this.errorMsg = err?.message || 'Camera permission denied or unavailable';
      this.onStatusChange(this.status, this.errorMsg);
      this.stopStreamOnly();
    }
  }

  stopStreamOnly() {
    if (this.loopTimer) {
      clearTimeout(this.loopTimer);
      this.loopTimer = null;
    }
    this.stopPreviewLoop();
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.video.srcObject = null;
    this.lastFrameDataUrl = null;
    this.lastDistractingObject = null;
    this.lastPersonAtDesk = false;
    this.lastBookPresent = false;
    this.objectHistory = [];
    this.personHistory = [];
    this.bookHistory = [];
    this.lastBoxes = [];
  }

  stop() {
    this.running = false;
    this.stopStreamOnly();
    this.status = 'stopped';
    this.onStatusChange(this.status, '');
  }

  setPreviewEnabled(enabled) {
    this.previewEnabled = Boolean(enabled);
    if (this.previewEnabled && this.running) {
      this.startPreviewLoop();
    } else {
      this.stopPreviewLoop();
      if (!this.previewEnabled) {
        this.lastFrameDataUrl = null;
      }
    }
  }

  startPreviewLoop() {
    if (this.previewTimer) return;
    const pump = () => {
      if (!this.running || !this.previewEnabled) {
        this.previewTimer = null;
        return;
      }
      if (this.video.readyState >= 2) {
        this.renderPreviewFrame();
        if (this.lastFrameDataUrl) {
          this.onPreviewFrame(this.lastFrameDataUrl);
        }
      }
      this.previewTimer = setTimeout(pump, 85); // ~12 FPS decoupled from AI inference
    };
    this.previewTimer = setTimeout(pump, 16);
  }

  stopPreviewLoop() {
    if (this.previewTimer) {
      clearTimeout(this.previewTimer);
      this.previewTimer = null;
    }
  }

  scheduleNextTick() {
    if (!this.running) return;
    this.loopTimer = setTimeout(() => {
      this.processFrame();
      this.scheduleNextTick();
    }, 220);
  }

  processFrame() {
    if (!this.running || this.video.readyState < 2) return;
    const nowMs = Math.max(this.lastVideoTs + 1, Math.round(performance.now()));
    this.lastVideoTs = nowMs;
    this.tickCount += 1;

    let obs = {
      facePresent: false,
      yawRatio: 0,
      pitchRatio: 0,
      yawDeg: 0,
      pitchDeg: 0,
      eyesClosed: false,
      smiling: false,
      yawning: false,
      distractingObject: null,
      detectedObjects: [],
    };

    if (this.landmarker && !this.useFallback) {
      try {
        const result = this.landmarker.detectForVideo(this.video, nowMs);
        if (result?.faceLandmarks?.length > 0) {
          obs = {
            ...obs,
            ...this.extractPoseAndExpressions(
              result.faceLandmarks[0],
              result.faceBlendshapes?.[0],
              result.facialTransformationMatrixes?.[0]
            ),
          };
        }
      } catch (err) {
        console.warn('Landmarker detect error:', err);
      }
    } else {
      obs = { ...obs, ...this.fallbackDetect() };
    }

    // Run ObjectDetector every 5th tick when face is visible, or every frame immediately when face disappears
    const objStride = obs.facePresent ? 5 : 1;
    if (this.objectDetector && this.tickCount % objStride === 0) {
      try {
        const detResult = this.objectDetector.detectForVideo(this.video, nowMs);
        const { distracting, personAtDesk, bookPresent, boxes } = this.parseDetections(
          detResult?.detections || [],
          this.video.videoWidth || 320
        );
        this.objectHistory.push(distracting);
        if (this.objectHistory.length > 5) this.objectHistory.shift();

        if (!obs.facePresent && !personAtDesk) {
          this.personHistory = [];
          this.lastPersonAtDesk = false;
        } else {
          this.personHistory.push(personAtDesk);
          if (this.personHistory.length > 3) this.personHistory.shift();
          this.lastPersonAtDesk = this.personHistory.filter(Boolean).length >= 2;
        }

        if (!obs.facePresent && !bookPresent) {
          this.bookHistory = [];
          this.lastBookPresent = false;
        } else {
          this.bookHistory.push(bookPresent);
          if (this.bookHistory.length > 3) this.bookHistory.shift();
          this.lastBookPresent = this.bookHistory.filter(Boolean).length >= 2;
        }

        const hits = this.objectHistory.filter(Boolean);
        this.lastDistractingObject = hits.length >= 3 ? hits[hits.length - 1] : null;
        this.lastBoxes = boxes;
      } catch (err) {
        console.warn('ObjectDetector error:', err);
      }
    }

    obs.distractingObject = this.lastDistractingObject;
    obs.personAtDesk = this.lastPersonAtDesk;
    obs.bookPresent = this.lastBookPresent;
    obs.detectedObjects = this.lastBoxes;

    this.onObservation(obs);
  }

  parseDetections(detections, frameW = 320) {
    let distracting = null;
    let personAtDesk = false;
    let bookPresent = false;
    const boxes = [];

    for (const det of detections) {
      const cat = det.categories?.[0];
      if (!cat) continue;
      const label = String(cat.categoryName || '').toLowerCase();
      const score = Number(cat.score || 0);
      const minScore = DISTRACTING_OBJECTS[label];

      if (minScore && score >= minScore) {
        if (!distracting || score > distracting.score) {
          distracting = { label, score: Number(score.toFixed(2)) };
        }
        if (det.boundingBox) {
          boxes.push({ label, score, box: det.boundingBox, distracting: true });
        }
      } else if (label === 'book' && score >= 0.34) {
        bookPresent = true;
        if (det.boundingBox) {
          boxes.push({ label, score, box: det.boundingBox, distracting: false });
        }
      } else if (label === 'person' && score >= 0.62 && det.boundingBox) {
        const cx = (det.boundingBox.originX + det.boundingBox.width / 2) / Math.max(1, frameW);
        if (cx >= 0.12 && cx <= 0.88) {
          personAtDesk = true;
        }
      }
    }

    return { distracting, personAtDesk, bookPresent, boxes };
  }

  renderPreviewFrame() {
    const w = this.canvas.width;
    const h = this.canvas.height;
    this.ctx.save();
    this.ctx.scale(-1, 1);
    this.ctx.drawImage(this.video, -w, 0, w, h);
    this.ctx.restore();

    const vw = this.video.videoWidth || w;
    const vh = this.video.videoHeight || h;
    const sx = w / vw;
    const sy = h / vh;

    for (const item of this.lastBoxes) {
      const { originX, originY, width, height } = item.box;
      const drawX = w - (originX + width) * sx;
      const drawY = originY * sy;
      const drawW = width * sx;
      const drawH = height * sy;

      this.ctx.strokeStyle = item.distracting ? '#ef4444' : '#22c55e';
      this.ctx.lineWidth = 2;
      this.ctx.strokeRect(drawX, drawY, drawW, drawH);

      const text = `${item.label} ${Math.round(item.score * 100)}%`;
      this.ctx.font = 'bold 10px sans-serif';
      const tw = this.ctx.measureText(text).width + 8;
      this.ctx.fillStyle = item.distracting ? '#ef4444' : '#22c55e';
      this.ctx.fillRect(drawX, Math.max(0, drawY - 14), tw, 14);
      this.ctx.fillStyle = '#ffffff';
      this.ctx.fillText(text, drawX + 4, Math.max(10, drawY - 3));
    }

    this.lastFrameDataUrl = this.canvas.toDataURL('image/jpeg', 0.45);
  }

  extractPoseAndExpressions(lm, blendshapes, matrix) {
    const nose = lm[1];
    const leftEdge = lm[234];
    const rightEdge = lm[454];
    const topHead = lm[10];
    const chin = lm[152];

    const faceWidth = Math.max(0.01, Math.abs(rightEdge.x - leftEdge.x));
    const faceMidX = (leftEdge.x + rightEdge.x) / 2;
    const yawRatio = (nose.x - faceMidX) / (faceWidth / 2);

    const faceHeight = Math.max(0.01, Math.abs(chin.y - topHead.y));
    const faceMidY = (topHead.y + chin.y) / 2;
    const pitchRatio = (nose.y - faceMidY) / (faceHeight / 2) - 0.08;

    let yawDeg = yawRatio * 55;
    let pitchDeg = pitchRatio * 45;

    // Use 3D facial transformation matrix when available for accurate wide-angle pose
    const m = matrix?.data;
    if (m && m.length >= 12) {
      const r02 = m[8];
      const r12 = m[9];
      const r22 = m[10];
      const yawRad = Math.atan2(r02, r22);
      const pitchRad = Math.atan2(-r12, Math.hypot(r02, r22));
      yawDeg = (yawRad * 180) / Math.PI;
      pitchDeg = (pitchRad * 180) / Math.PI;
    }

    let eyesClosed = false;
    let smiling = false;
    let yawning = false;

    const cats = blendshapes?.categories;
    if (cats && cats.length) {
      const scoreOf = (name) => cats.find((c) => c.categoryName === name)?.score || 0;
      eyesClosed = scoreOf('eyeBlinkLeft') > 0.62 && scoreOf('eyeBlinkRight') > 0.62;
      smiling = scoreOf('mouthSmileLeft') + scoreOf('mouthSmileRight') > 0.85;
      yawning = scoreOf('jawOpen') > 0.55;
    }

    return {
      facePresent: true,
      yawRatio: Number(yawRatio.toFixed(3)),
      pitchRatio: Number(pitchRatio.toFixed(3)),
      yawDeg: Number(yawDeg.toFixed(1)),
      pitchDeg: Number(pitchDeg.toFixed(1)),
      eyesClosed,
      smiling,
      yawning,
    };
  }

  fallbackDetect() {
    this.ctx.drawImage(this.video, 0, 0, 120, 90);
    const data = this.ctx.getImageData(0, 0, 120, 90).data;
    let skinPixels = 0;
    let motion = 0;
    const gray = new Uint8Array(120 * 90);

    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const lum = (r * 0.3 + g * 0.59 + b * 0.11) | 0;
      gray[p] = lum;
      if (this.prevGray && Math.abs(lum - this.prevGray[p]) > 18) {
        motion++;
      }
      if (r > 85 && g > 40 && b > 20 && r > g && r > b && Math.abs(r - g) > 15) {
        skinPixels++;
      }
    }
    this.prevGray = gray;
    const present = skinPixels > 220 || motion > 90;
    return { facePresent: present, yawRatio: 0, pitchRatio: 0, yawDeg: 0, pitchDeg: 0, eyesClosed: false, smiling: false, yawning: false };
  }
}
