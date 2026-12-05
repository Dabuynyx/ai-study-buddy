import Foundation
import AVFoundation
import Speech

func emit(_ dict: [String: String]) {
    if let data = try? JSONSerialization.data(withJSONObject: dict),
       let str = String(data: data, encoding: .utf8) {
        print(str)
        fflush(stdout)
    }
}

final class SpeechListener: @unchecked Sendable {
    private let audioEngine = AVAudioEngine()
    private var recognitionTask: SFSpeechRecognitionTask?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var silenceTimer: DispatchSourceTimer?
    private var noSpeechTimer: DispatchSourceTimer?
    private var latestText = ""
    private var finished = false

    func start() {
        SFSpeechRecognizer.requestAuthorization { status in
            DispatchQueue.main.async {
                switch status {
                case .authorized:
                    self.beginRecording()
                case .denied:
                    emit(["type": "error", "message": "Speech Recognition denied. Enable it in System Settings -> Privacy & Security -> Speech Recognition."])
                    exit(1)
                case .restricted, .notDetermined:
                    emit(["type": "error", "message": "Speech Recognition unavailable or not authorized."])
                    exit(1)
                @unknown default:
                    emit(["type": "error", "message": "Speech Recognition authorization error."])
                    exit(1)
                }
            }
        }
    }

    private func beginRecording() {
        guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "en-US")) ?? SFSpeechRecognizer(),
              recognizer.isAvailable else {
            emit(["type": "error", "message": "macOS speech recognizer is currently unavailable."])
            exit(1)
        }

        let inputNode = audioEngine.inputNode
        let format = inputNode.outputFormat(forBus: 0)
        guard format.sampleRate > 0 else {
            emit(["type": "error", "message": "Microphone unavailable or permission denied. Enable Microphone in System Settings -> Privacy & Security."])
            exit(1)
        }

        let req = SFSpeechAudioBufferRecognitionRequest()
        req.shouldReportPartialResults = true
        self.request = req

        inputNode.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
            req.append(buffer)
        }

        audioEngine.prepare()
        do {
            try audioEngine.start()
        } catch {
            emit(["type": "error", "message": "Audio engine failed to start: \(error.localizedDescription)"])
            exit(1)
        }

        emit(["type": "status", "state": "listening"])
        scheduleNoSpeechTimeout()

        recognitionTask = recognizer.recognitionTask(with: req) { [weak self] result, error in
            DispatchQueue.main.async {
                guard let self = self, !self.finished else { return }
                if let result = result {
                    let text = result.bestTranscription.formattedString
                    if !text.isEmpty {
                        self.latestText = text
                        emit(["type": "partial", "text": text])
                        self.resetSilenceTimer()
                    }
                    if result.isFinal {
                        self.finish(withError: nil)
                        return
                    }
                }
                if let error = error {
                    if !self.latestText.isEmpty {
                        self.finish(withError: nil)
                    } else {
                        self.finish(withError: error.localizedDescription)
                    }
                }
            }
        }
    }

    private func scheduleNoSpeechTimeout() {
        let timer = DispatchSource.makeTimerSource(queue: .main)
        timer.schedule(deadline: .now() + 9.0)
        timer.setEventHandler { [weak self] in
            self?.finish(withError: nil)
        }
        timer.resume()
        noSpeechTimer = timer
    }

    private func resetSilenceTimer() {
        noSpeechTimer?.cancel()
        noSpeechTimer = nil
        silenceTimer?.cancel()

        let timer = DispatchSource.makeTimerSource(queue: .main)
        timer.schedule(deadline: .now() + 1.8)
        timer.setEventHandler { [weak self] in
            self?.finish(withError: nil)
        }
        timer.resume()
        silenceTimer = timer
    }

    func finish(withError errMsg: String?) {
        guard !finished else { return }
        finished = true

        silenceTimer?.cancel()
        noSpeechTimer?.cancel()
        if audioEngine.isRunning {
            audioEngine.stop()
            audioEngine.inputNode.removeTap(onBus: 0)
        }
        request?.endAudio()
        recognitionTask?.cancel()

        if let errMsg = errMsg, latestText.isEmpty {
            emit(["type": "error", "message": errMsg])
            exit(1)
        } else {
            emit(["type": "final", "text": latestText])
            exit(0)
        }
    }
}

let listener = SpeechListener()

signal(SIGTERM, SIG_IGN)
let termSrc = DispatchSource.makeSignalSource(signal: SIGTERM, queue: .main)
termSrc.setEventHandler { listener.finish(withError: nil) }
termSrc.resume()

signal(SIGINT, SIG_IGN)
let intSrc = DispatchSource.makeSignalSource(signal: SIGINT, queue: .main)
intSrc.setEventHandler { listener.finish(withError: nil) }
intSrc.resume()

listener.start()
RunLoop.main.run()
