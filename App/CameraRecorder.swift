import AVFoundation
import Combine
import Foundation

@MainActor
final class CameraRecorder: NSObject, ObservableObject {
    @Published var permissionDenied = false
    @Published var isRecording = false
    @Published var frameRate: Double = 0
    @Published var statusMessage = "Camera is starting."
    @Published var lastClipURL: URL?

    let session = AVCaptureSession()

    private let movieOutput = AVCaptureMovieFileOutput()
    private var stopContinuation: CheckedContinuation<URL, Error>?

    func prepare() async {
        let granted = await requestAccess()
        guard granted else {
            permissionDenied = true
            statusMessage = "Range Shot needs the camera to record your swing."
            return
        }
        permissionDenied = false
        configureSession()
    }

    func startRecording() throws {
        guard !movieOutput.isRecording else { return }
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("swing-\(UUID().uuidString).mov")
        movieOutput.startRecording(to: url, recordingDelegate: self)
        isRecording = true
        lastClipURL = nil
    }

    func stopRecording() async throws -> URL {
        try await withCheckedThrowingContinuation { continuation in
            stopContinuation = continuation
            movieOutput.stopRecording()
        }
    }

    private func requestAccess() async -> Bool {
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized:
            return true
        case .notDetermined:
            return await AVCaptureDevice.requestAccess(for: .video)
        default:
            return false
        }
    }

    private func configureSession() {
        session.beginConfiguration()
        session.sessionPreset = .inputPriority
        session.inputs.forEach { session.removeInput($0) }
        session.outputs.forEach { session.removeOutput($0) }

        guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back),
              let input = try? AVCaptureDeviceInput(device: device),
              session.canAddInput(input)
        else {
            statusMessage = "The rear camera is unavailable."
            session.commitConfiguration()
            return
        }
        session.addInput(input)

        if session.canAddOutput(movieOutput) {
            session.addOutput(movieOutput)
        }

        let chosen = bestFormat(for: device)
        do {
            try device.lockForConfiguration()
            if let chosen {
                device.activeFormat = chosen.format
                let duration = CMTime(value: 1, timescale: CMTimeScale(chosen.frameRate))
                device.activeVideoMinFrameDuration = duration
                device.activeVideoMaxFrameDuration = duration
                frameRate = chosen.frameRate
            } else {
                frameRate = device.activeVideoMaxFrameDuration.timescale > 0
                    ? Double(device.activeVideoMaxFrameDuration.timescale) / Double(device.activeVideoMaxFrameDuration.value)
                    : 30
            }
            device.unlockForConfiguration()
        } catch {
            statusMessage = "The camera could not lock its frame rate."
        }

        if frameRate >= 239 {
            statusMessage = "Recording at \(Int(frameRate)) fps."
        } else {
            statusMessage = "High frame rate is unavailable. Recording at \(Int(frameRate)) fps."
        }
        session.commitConfiguration()

        DispatchQueue.global(qos: .userInitiated).async { [session] in
            session.startRunning()
        }
    }

    private func bestFormat(for device: AVCaptureDevice) -> (format: AVCaptureDevice.Format, frameRate: Double)? {
        var best: (AVCaptureDevice.Format, Double, Int32)?
        for format in device.formats {
            let size = CMVideoFormatDescriptionGetDimensions(format.formatDescription)
            guard size.width >= 1280 else { continue }
            for range in format.videoSupportedFrameRateRanges {
                let rate = range.maxFrameRate
                let scoreWidth = size.width == 1920 ? 2 : 1
                if best == nil
                    || rate > best!.1
                    || (rate == best!.1 && scoreWidth == 2 && best!.2 != 1920) {
                    best = (format, rate, size.width)
                }
            }
        }
        guard let best else { return nil }
        let capped = min(best.1, 240)
        return (best.0, capped)
    }
}

extension CameraRecorder: AVCaptureFileOutputRecordingDelegate {
    nonisolated func fileOutput(
        _ output: AVCaptureFileOutput,
        didFinishRecordingTo outputFileURL: URL,
        from connections: [AVCaptureConnection],
        error: Error?
    ) {
        Task { @MainActor in
            isRecording = false
            if let error {
                stopContinuation?.resume(throwing: error)
            } else {
                lastClipURL = outputFileURL
                stopContinuation?.resume(returning: outputFileURL)
            }
            stopContinuation = nil
        }
    }
}
