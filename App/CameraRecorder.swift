import AVFoundation
import Combine
import Foundation
import GolfCore

@MainActor
final class CameraRecorder: NSObject, ObservableObject {
    @Published var permissionDenied = false
    @Published var microphoneDenied = false
    @Published var isRecording = false
    @Published var frameRate: Double = 0
    @Published var statusMessage = "Camera is starting."
    @Published var lastClipURL: URL?
    @Published var handsFreeArmed = false

    let session = AVCaptureSession()
    var handsFreeEnabled = false
    var reticle = CGPoint(x: 0.5, y: 0.72)

    private let movieOutput = AVCaptureMovieFileOutput()
    private let videoOutput = AVCaptureVideoDataOutput()
    private let audioOutput = AVCaptureAudioDataOutput()
    private let sampleQueue = DispatchQueue(label: "rangeshot.samples")
    private var stopContinuation: CheckedContinuation<URL, Error>?
    private var handsFreeHandler: ((URL) -> Void)?
    private var recentRms: [Double] = []
    private var lastImpactAt = Date.distantPast

    func prepare() async {
        let granted = await requestAccess(for: .video)
        guard granted else {
            permissionDenied = true
            statusMessage = "Range Shot needs the camera to record your swing."
            return
        }
        permissionDenied = false
        if handsFreeEnabled {
            let mic = await requestAccess(for: .audio)
            microphoneDenied = !mic
        }
        configureSession()
    }

    func startRecording() throws {
        guard !movieOutput.isRecording else { return }
        applyPortrait(movieOutput.connection(with: .video))
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("swing-\(UUID().uuidString).mov")
        movieOutput.startRecording(to: url, recordingDelegate: self)
        isRecording = true
        lastClipURL = nil
        Feedback.capture()
    }

    func stopRecording() async throws -> URL {
        try await withCheckedThrowingContinuation { continuation in
            stopContinuation = continuation
            movieOutput.stopRecording()
        }
    }

    func armHandsFree(handler: @escaping (URL) -> Void) {
        handsFreeHandler = handler
        handsFreeArmed = true
        RollingClipWriter.shared.start()
        statusMessage = "Hands-free bay is listening for a strike."
    }

    func disarmHandsFree() {
        handsFreeArmed = false
        RollingClipWriter.shared.stop()
        handsFreeHandler = nil
    }

    private func requestAccess(for media: AVMediaType) async -> Bool {
        switch AVCaptureDevice.authorizationStatus(for: media) {
        case .authorized:
            return true
        case .notDetermined:
            return await AVCaptureDevice.requestAccess(for: media)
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

        if handsFreeEnabled, !microphoneDenied,
           let mic = AVCaptureDevice.default(for: .audio),
           let micInput = try? AVCaptureDeviceInput(device: mic),
           session.canAddInput(micInput) {
            session.addInput(micInput)
        }

        if session.canAddOutput(movieOutput) {
            session.addOutput(movieOutput)
            applyPortrait(movieOutput.connection(with: .video))
        }

        videoOutput.alwaysDiscardsLateVideoFrames = true
        videoOutput.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
        videoOutput.setSampleBufferDelegate(self, queue: sampleQueue)
        if session.canAddOutput(videoOutput) {
            session.addOutput(videoOutput)
            applyPortrait(videoOutput.connection(with: .video))
        }

        audioOutput.setSampleBufferDelegate(self, queue: sampleQueue)
        if handsFreeEnabled, session.canAddOutput(audioOutput) {
            session.addOutput(audioOutput)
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

        if handsFreeEnabled {
            statusMessage = microphoneDenied
                ? "Hands-free needs the microphone. Manual record still works."
                : "Hands-free bay is ready. Recording at \(Int(frameRate)) fps."
        } else if frameRate >= 239 {
            statusMessage = "Recording at \(Int(frameRate)) fps."
        } else {
            statusMessage = "High frame rate is unavailable. Recording at \(Int(frameRate)) fps."
        }
        session.commitConfiguration()

        DispatchQueue.global(qos: .userInitiated).async { [session] in
            session.startRunning()
        }
    }

    private func applyPortrait(_ connection: AVCaptureConnection?) {
        guard let connection else { return }
        if connection.isVideoRotationAngleSupported(90) {
            connection.videoRotationAngle = 90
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

    fileprivate func handleImpact() {
        guard handsFreeArmed, Date().timeIntervalSince(lastImpactAt) > 2.2 else { return }
        lastImpactAt = Date()
        Feedback.impact()
        statusMessage = "Strike heard. Clipping the swing."
        RollingClipWriter.shared.captureAroundImpact { [weak self] url in
            Task { @MainActor in
                guard let self, let url else { return }
                self.handsFreeArmed = false
                self.lastClipURL = url
                self.handsFreeHandler?(url)
            }
        }
    }

    fileprivate func handleAudio(rms: Double) {
        recentRms.append(rms)
        if recentRms.count > 24 { recentRms.removeFirst() }
        if ImpactDetector.isImpactSpike(recentRms: Array(recentRms.dropLast()), newRms: rms) {
            Task { @MainActor in
                self.handleImpact()
            }
        }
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

extension CameraRecorder: AVCaptureVideoDataOutputSampleBufferDelegate, AVCaptureAudioDataOutputSampleBufferDelegate {
    nonisolated func captureOutput(
        _ output: AVCaptureOutput,
        didOutput sampleBuffer: CMSampleBuffer,
        from connection: AVCaptureConnection
    ) {
        if output is AVCaptureVideoDataOutput {
            RollingClipWriter.shared.appendVideo(sampleBuffer)
        } else if output is AVCaptureAudioDataOutput {
            RollingClipWriter.shared.appendAudio(sampleBuffer)
            if let rms = Self.rms(from: sampleBuffer) {
                Task { @MainActor in
                    self.handleAudio(rms: rms)
                }
            }
        }
    }

    nonisolated private static func rms(from sampleBuffer: CMSampleBuffer) -> Double? {
        guard let block = CMSampleBufferGetDataBuffer(sampleBuffer) else { return nil }
        let length = CMBlockBufferGetDataLength(block)
        guard length > 1 else { return nil }
        var data = Data(count: length)
        data.withUnsafeMutableBytes { pointer in
            if let base = pointer.baseAddress {
                CMBlockBufferCopyDataBytes(block, atOffset: 0, dataLength: length, destination: base)
            }
        }
        let count = length / MemoryLayout<Int16>.size
        var samples = [Float](repeating: 0, count: count)
        data.withUnsafeBytes { raw in
            let ints = raw.bindMemory(to: Int16.self)
            for i in 0..<count {
                samples[i] = Float(ints[i]) / Float(Int16.max)
            }
        }
        return ImpactDetector.rms(samples)
    }
}

/// Writes compressed two-second camera segments and stitches a clip around impact.
final class RollingClipWriter: @unchecked Sendable {
    static let shared = RollingClipWriter()

    private let lock = NSLock()
    private var running = false
    private var capturing = false
    private var pendingPostRoll = false
    private var writer: AVAssetWriter?
    private var videoInput: AVAssetWriterInput?
    private var audioInput: AVAssetWriterInput?
    private var segmentURL: URL?
    private var previousURL: URL?
    private var segmentStart: CMTime?
    private var captureUntil: CMTime?
    private var finish: ((URL?) -> Void)?
    private let segmentLength = 2.0
    private let postRoll = 1.3

    func start() {
        lock.lock()
        running = true
        capturing = false
        pendingPostRoll = false
        previousURL = nil
        lock.unlock()
    }

    func stop() {
        lock.lock()
        running = false
        capturing = false
        pendingPostRoll = false
        finish = nil
        let current = writer
        writer = nil
        videoInput = nil
        audioInput = nil
        lock.unlock()
        current?.cancelWriting()
    }

    func appendVideo(_ sample: CMSampleBuffer) {
        lock.lock()
        guard running else {
            lock.unlock()
            return
        }
        let time = CMSampleBufferGetPresentationTimeStamp(sample)
        if writer == nil {
            startSegment(at: time, sample: sample)
        }
        if pendingPostRoll {
            captureUntil = CMTimeAdd(time, CMTime(seconds: postRoll, preferredTimescale: 600))
            pendingPostRoll = false
        }
        if let videoInput, videoInput.isReadyForMoreMediaData {
            videoInput.append(sample)
        }
        if capturing, let captureUntil, time >= captureUntil {
            capturing = false
            let callback = finish
            finish = nil
            lock.unlock()
            finishCurrentSegment { [weak self] url in
                self?.stitch(latest: url, completion: callback)
            }
            return
        }
        if let segmentStart, !capturing, CMTimeGetSeconds(CMTimeSubtract(time, segmentStart)) >= segmentLength {
            lock.unlock()
            rotateSegment()
            return
        }
        lock.unlock()
    }

    func appendAudio(_ sample: CMSampleBuffer) {
        lock.lock()
        defer { lock.unlock() }
        guard running, let audioInput, audioInput.isReadyForMoreMediaData else { return }
        audioInput.append(sample)
    }

    func captureAroundImpact(completion: @escaping (URL?) -> Void) {
        lock.lock()
        capturing = true
        pendingPostRoll = true
        finish = completion
        captureUntil = nil
        lock.unlock()
    }

    private func startSegment(at time: CMTime, sample: CMSampleBuffer) {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("bay-seg-\(UUID().uuidString).mov")
        guard let writer = try? AVAssetWriter(outputURL: url, fileType: .mov) else { return }
        var width = 1080
        var height = 1920
        if let format = CMSampleBufferGetFormatDescription(sample) {
            let dims = CMVideoFormatDescriptionGetDimensions(format)
            width = Int(dims.width)
            height = Int(dims.height)
        }
        let videoInput = AVAssetWriterInput(
            mediaType: .video,
            outputSettings: [
                AVVideoCodecKey: AVVideoCodecType.h264,
                AVVideoWidthKey: width,
                AVVideoHeightKey: height
            ]
        )
        videoInput.expectsMediaDataInRealTime = true
        guard writer.canAdd(videoInput) else { return }
        writer.add(videoInput)

        let audioInput = AVAssetWriterInput(mediaType: .audio, outputSettings: [
            AVFormatIDKey: kAudioFormatMPEG4AAC,
            AVNumberOfChannelsKey: 1,
            AVSampleRateKey: 44100,
            AVEncoderBitRateKey: 64000
        ])
        audioInput.expectsMediaDataInRealTime = true
        if writer.canAdd(audioInput) {
            writer.add(audioInput)
            self.audioInput = audioInput
        }

        writer.startWriting()
        writer.startSession(atSourceTime: time)
        self.writer = writer
        self.videoInput = videoInput
        self.segmentURL = url
        self.segmentStart = time
    }

    private func rotateSegment() {
        finishCurrentSegment { [weak self] url in
            guard let self else { return }
            self.lock.lock()
            if let previous = self.previousURL {
                try? FileManager.default.removeItem(at: previous)
            }
            self.previousURL = url
            self.segmentURL = nil
            self.segmentStart = nil
            self.lock.unlock()
        }
    }

    private func finishCurrentSegment(completion: @escaping (URL?) -> Void) {
        lock.lock()
        let writer = self.writer
        let videoInput = self.videoInput
        let audioInput = self.audioInput
        let url = self.segmentURL
        self.writer = nil
        self.videoInput = nil
        self.audioInput = nil
        lock.unlock()

        videoInput?.markAsFinished()
        audioInput?.markAsFinished()
        guard let writer else {
            completion(url)
            return
        }
        writer.finishWriting {
            completion(writer.status == .completed ? url : nil)
        }
    }

    private func stitch(latest: URL?, completion: ((URL?) -> Void)?) {
        let previous = previousURL
        guard let latest else {
            completion?(previous)
            return
        }
        guard let previous else {
            completion?(latest)
            return
        }
        let output = FileManager.default.temporaryDirectory.appendingPathComponent("bay-\(UUID().uuidString).mov")
        let composition = AVMutableComposition()
        let videoTrack = composition.addMutableTrack(withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)
        let audioTrack = composition.addMutableTrack(withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)
        var cursor = CMTime.zero
        for url in [previous, latest] {
            let asset = AVURLAsset(url: url)
            let duration = asset.duration
            if let track = asset.tracks(withMediaType: .video).first {
                try? videoTrack?.insertTimeRange(CMTimeRange(start: .zero, duration: duration), of: track, at: cursor)
            }
            if let track = asset.tracks(withMediaType: .audio).first {
                try? audioTrack?.insertTimeRange(CMTimeRange(start: .zero, duration: duration), of: track, at: cursor)
            }
            cursor = CMTimeAdd(cursor, duration)
        }
        guard let export = AVAssetExportSession(asset: composition, presetName: AVAssetExportPresetHighestQuality) else {
            completion?(latest)
            return
        }
        export.outputURL = output
        export.outputFileType = .mov
        export.exportAsynchronously {
            completion?(export.status == .completed ? output : latest)
        }
    }
}

