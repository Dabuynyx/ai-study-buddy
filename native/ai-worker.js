const { parentPort, workerData } = require('worker_threads');

const isThread = Boolean(parentPort);
const sendMsg = (msg) => {
  if (parentPort) parentPort.postMessage(msg);
  else if (typeof process.send === 'function') process.send(msg);
};
const cacheDir = workerData?.cacheDir || process.env.SB_CACHE_DIR;
const transcriberPromises = {};
let kokoroPromise = null;
const chatLlmPromises = {};
const ALLOWED_LOCAL_MODELS = new Set([
  'onnx-community/Qwen2.5-0.5B-Instruct',
  'onnx-community/Qwen2.5-1.5B-Instruct',
]);

async function getWhisperTranscriber(modelSize = 'base') {
  const modelId = modelSize === 'tiny' ? 'Xenova/whisper-tiny.en' : 'Xenova/whisper-base.en';
  if (!transcriberPromises[modelId]) {
    sendMsg({ type: 'stt_event', event: { type: 'status', state: 'loading_model' } });
    transcriberPromises[modelId] = (async () => {
      const { pipeline, env } = await import('@huggingface/transformers');
      if (cacheDir) env.cacheDir = cacheDir;
      return pipeline('automatic-speech-recognition', modelId, {
        dtype: 'q8',
        session_options: { intraOpNumThreads: 4, interOpNumThreads: 1, enableCpuMemArena: false },
      });
    })().catch((err) => {
      delete transcriberPromises[modelId];
      throw err;
    });
  }
  return transcriberPromises[modelId];
}

async function getKokoroTTS() {
  if (!kokoroPromise) {
    kokoroPromise = (async () => {
      const { env } = await import('@huggingface/transformers');
      if (cacheDir) env.cacheDir = cacheDir;
      const { KokoroTTS } = require('kokoro-js');
      return KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'q8' });
    })().catch((err) => {
      kokoroPromise = null;
      throw err;
    });
  }
  return kokoroPromise;
}

async function getChatLLM(silent = false, requestedModel = 'onnx-community/Qwen2.5-0.5B-Instruct') {
  const modelId = ALLOWED_LOCAL_MODELS.has(requestedModel)
    ? requestedModel
    : 'onnx-community/Qwen2.5-0.5B-Instruct';
  if (!chatLlmPromises[modelId]) {
    if (!silent) sendMsg({ type: 'chat_status', state: 'loading_llm' });
    chatLlmPromises[modelId] = (async () => {
      const { pipeline, env } = await import('@huggingface/transformers');
      if (cacheDir) env.cacheDir = cacheDir;
      return pipeline('text-generation', modelId, {
        dtype: 'q4',
        // Disable CPU arena so long sessions don't retain fragmented slabs inside Electron
        session_options: { intraOpNumThreads: 6, interOpNumThreads: 1, enableCpuMemArena: false },
      });
    })().catch((err) => {
      delete chatLlmPromises[modelId];
      throw err;
    });
  }
  return chatLlmPromises[modelId];
}

function cleanPartialEnding(text) {
  const s = String(text || '').trim();
  if (!s || /[.!?]["')\]]*$/.test(s)) return s;
  const lastEnd = Math.max(s.lastIndexOf('.'), s.lastIndexOf('!'), s.lastIndexOf('?'));
  return lastEnd >= 25 ? s.slice(0, lastEnd + 1).trim() : s;
}

(parentPort || process).on('message', async (msg) => {
  const { id, action, payload } = msg || {};
  try {
    if (action === 'warmup_tts') {
      await getKokoroTTS();
      sendMsg({ id, ok: true });
      return;
    }

    if (action === 'tts') {
      const tts = await getKokoroTTS();
      const voice = String(payload?.kokoroVoice || 'af_heart');
      const speed = Math.max(0.75, Math.min(1.4, Number(payload?.speed || 1.0)));
      const out = await tts.generate(String(payload?.text || ''), { voice, speed });
      if (!out?.audio) {
        sendMsg({ id, ok: false });
        return;
      }
      if (!isThread) {
        const audioPcmBase64 = Buffer.from(out.audio.buffer, out.audio.byteOffset, out.audio.byteLength).toString('base64');
        sendMsg({ id, ok: true, audioPcmBase64, sampleRate: out.sampling_rate || 24000 });
      } else {
        sendMsg({
          id,
          ok: true,
          audio: out.audio,
          sampleRate: out.sampling_rate || 24000,
        });
      }
      return;
    }

    if (action === 'stt') {
      const transcriber = await getWhisperTranscriber(payload?.modelSize || 'base');
      let audioInput = payload?.audio;
      if (!audioInput && payload?.audioPcmBase64) {
        const b = Buffer.from(payload.audioPcmBase64, 'base64');
        audioInput = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
      }
      const result = await transcriber(audioInput);
      const raw = String(result?.text || '').trim();
      const cleaned = raw.replace(/\[[^\]]*\]|\([^)]*\)/g, '').trim();
      sendMsg({ id, ok: true, text: cleaned });
      return;
    }

    if (action === 'warmup_chat') {
      await getChatLLM(true, payload?.localModel);
      sendMsg({ id, ok: true });
      return;
    }

    if (action === 'classify_intent') {
      const llm = await getChatLLM(true, payload?.localModel);
      const userText = String(payload?.text || '').trim();
      const ctxSnap = payload?.timerSnapshot || {};
      const sys = [
        'Classify user message into ONE JSON object: {"intent":"...","minutes":null,"target":"study"|"break"|"active"}.',
        'Use timer.extend when adding/increasing minutes, timer.set_duration when setting exact length.',
        'Allowed intents: timer.restart, timer.start_new, timer.extend, timer.set_duration, timer.complete_session, timer.start_break, timer.pause, timer.resume, timer.reset, timer.query_remaining, audio.mute, audio.unmute, camera.enable, camera.disable, window.open_panel, chat.',
        `Current timer: phase=${ctxSnap.phase || 'idle'}, status=${ctxSnap.status || 'stopped'}, remainingSec=${ctxSnap.remainingSec ?? 0}.`,
        'Output JSON only.',
      ].join('\n');
      const out = await llm(
        [
          { role: 'system', content: sys },
          { role: 'user', content: userText },
        ],
        { max_new_tokens: 40, do_sample: false }
      );
      const gen = out?.[0]?.generated_text;
      const raw = Array.isArray(gen) ? String(gen[gen.length - 1]?.content || '').trim() : String(gen || '').trim();
      sendMsg({ id, ok: Boolean(raw), raw });
      return;
    }

    if (action === 'chat') {
      const llm = await getChatLLM(false, payload?.localModel);
      const { TextStreamer } = await import('@huggingface/transformers');
      const messages = Array.isArray(payload?.messages) ? payload.messages : [];
      let streamed = '';
      const streamer = new TextStreamer(llm.tokenizer, {
        skip_prompt: true,
        skip_special_tokens: true,
        callback_function: (chunk) => {
          if (!chunk) return;
          streamed += chunk;
          sendMsg({ type: 'chat_stream', id, text: streamed.trimStart() });
        },
      });
      const out = await llm(messages, {
        max_new_tokens: payload?.maxNewTokens || 90,
        do_sample: true,
        temperature: 0.65,
        top_p: 0.9,
        repetition_penalty: 1.12,
        streamer,
      });

      const gen = out?.[0]?.generated_text;
      let text = '';
      if (Array.isArray(gen)) {
        const last = gen[gen.length - 1];
        text = String(last?.content || '').trim();
      } else if (typeof gen === 'string') {
        text = gen.trim();
      }
      text = cleanPartialEnding(text || streamed);
      sendMsg({ id, ok: Boolean(text), text });
      return;
    }

    sendMsg({ id, ok: false, error: 'Unknown worker action' });
  } catch (err) {
    sendMsg({ id, ok: false, error: err?.message || 'Worker error' });
  }
});
