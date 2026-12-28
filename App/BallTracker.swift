import AVFoundation
import CoreVideo
import Foundation
import GolfCore

struct LiveShotCapture {
    var samples: [BallSample]
    var frameWidth: Double
    var frameHeight: Double
    var isPortrait: Bool
    var clipURL: URL?
}

enum BallTracker {
    static func samples(
        in clip: URL,
        reticle: CGPoint,
        hitterDirection: HitterDirection
    ) async -> (samples: [BallSample], frameWidth: Double, frameHeight: Double, isPortrait: Bool) {
        let asset = AVURLAsset(url: clip)
        guard let track = try? await asset.loadTracks(withMediaType: .video).first,
              let reader = try? AVAssetReader(asset: asset)
        else {
            return ([], 0, 0, true)
        }

        let transform = videoTransform(from: (try? await track.load(.preferredTransform)) ?? .identity)
        let natural = (try? await track.load(.naturalSize)) ?? .zero
        let bufferWidth = Double(natural.width == 0 ? 1920 : natural.width)
        let bufferHeight = Double(natural.height == 0 ? 1080 : natural.height)
        let visual = FrameGeometry.visualSize(
            bufferWidth: bufferWidth,
            bufferHeight: bufferHeight,
            transform: transform
        )

        let output = AVAssetReaderTrackOutput(
            track: track,
            outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
        )
        output.alwaysCopiesSampleData = false
        guard reader.canAdd(output) else { return ([], 0, 0, transform.isPortrait) }
        reader.add(output)
        reader.startReading()

        var samples: [BallSample] = []
        var previousFrame: GrayFrame?
        var visualSeedX = Double(reticle.x) * visual.width
        var visualSeedY = Double(reticle.y) * visual.height
        var moving = false
        var searchRadius = max(visual.width, visual.height) * 0.16
        let ringRadius = min(visual.width, visual.height) * 0.07

        while reader.status == .reading, let sample = output.copyNextSampleBuffer() {
            guard let buffer = CMSampleBufferGetImageBuffer(sample) else { continue }
            let time = CMSampleBufferGetPresentationTimeStamp(sample).seconds
            guard let gray = grayFrame(from: buffer) else { continue }
            let bufferSeed = bufferPoint(
                visualX: visualSeedX,
                visualY: visualSeedY,
                bufferWidth: Double(CVPixelBufferGetWidth(buffer)),
                bufferHeight: Double(CVPixelBufferGetHeight(buffer)),
                transform: transform
            )

            let detected = BallDetector.detect(
                current: gray.frame,
                previous: previousFrame,
                seedX: bufferSeed.x / gray.scaleX,
                seedY: bufferSeed.y / gray.scaleY,
                searchRadius: searchRadius / max(gray.scaleX, 1)
            )
            previousFrame = gray.frame
            guard let detected else { continue }

            let visualPoint = visualPoint(
                from: detected,
                gray: gray,
                buffer: buffer,
                transform: transform
            )

            let jump = hypot(visualPoint.x - visualSeedX, visualPoint.y - visualSeedY)
            if jump > 6 { moving = true }
            visualSeedX = visualPoint.x
            visualSeedY = visualPoint.y
            searchRadius = max(42, detected.radius * gray.scaleX * 7)

            if moving || BallLock.hasLeftRing(
                x: visualPoint.x,
                y: visualPoint.y,
                ringX: Double(reticle.x) * visual.width,
                ringY: Double(reticle.y) * visual.height,
                ringRadius: ringRadius
            ) {
                samples.append(BallSample(timeSeconds: time, xPixels: visualPoint.x, yPixels: visualPoint.y))
            }
            if samples.count > 24 { break }
        }

        _ = hitterDirection
        let movingSamples = samples.count >= 2 ? samples : []
        return (movingSamples, visual.width, visual.height, transform.isPortrait)
    }

    static func grayFrame(from buffer: CVPixelBuffer) -> (frame: GrayFrame, scaleX: Double, scaleY: Double)? {
        CVPixelBufferLockBaseAddress(buffer, .readOnly)
        defer { CVPixelBufferUnlockBaseAddress(buffer, .readOnly) }
        guard let base = CVPixelBufferGetBaseAddress(buffer) else { return nil }

        let width = CVPixelBufferGetWidth(buffer)
        let height = CVPixelBufferGetHeight(buffer)
        let stride = CVPixelBufferGetBytesPerRow(buffer)
        let pixels = base.assumingMemoryBound(to: UInt8.self)
        let step = 4
        let grayWidth = max(width / step, 1)
        let grayHeight = max(height / step, 1)
        var gray = [UInt8](repeating: 0, count: grayWidth * grayHeight)

        for gy in 0..<grayHeight {
            for gx in 0..<grayWidth {
                let x = min(gx * step, width - 1)
                let y = min(gy * step, height - 1)
                let offset = y * stride + x * 4
                let blue = Int(pixels[offset])
                let green = Int(pixels[offset + 1])
                let red = Int(pixels[offset + 2])
                gray[gy * grayWidth + gx] = UInt8((red + green + blue) / 3)
            }
        }

        return (
            GrayFrame(width: grayWidth, height: grayHeight, pixels: gray),
            Double(step),
            Double(step)
        )
    }

    static func visualPoint(
        from detected: DetectedBlob,
        gray: (frame: GrayFrame, scaleX: Double, scaleY: Double),
        buffer: CVPixelBuffer,
        transform: VideoTransform
    ) -> (x: Double, y: Double) {
        FrameGeometry.visualPoint(
            x: detected.x * gray.scaleX,
            y: detected.y * gray.scaleY,
            bufferWidth: Double(CVPixelBufferGetWidth(buffer)),
            bufferHeight: Double(CVPixelBufferGetHeight(buffer)),
            transform: transform
        )
    }

    static func bufferPoint(
        visualX: Double,
        visualY: Double,
        bufferWidth: Double,
        bufferHeight: Double,
        transform: VideoTransform
    ) -> (x: Double, y: Double) {
        if transform.isPortrait {
            return (visualY, bufferHeight - visualX)
        }
        return (visualX, visualY)
    }

    static func videoTransform(from transform: CGAffineTransform) -> VideoTransform {
        VideoTransform(
            a: transform.a,
            b: transform.b,
            c: transform.c,
            d: transform.d,
            tx: transform.tx,
            ty: transform.ty
        )
    }
}

/// Tracks the ball on live camera frames for the hands-free side-view loop.
final class LiveBallTracker: @unchecked Sendable {
    private let lock = NSLock()
    private var previousFrame: GrayFrame?
    private var recentPoints: [(x: Double, y: Double)] = []
    private var status: BallLockStatus = .searching
    private var collecting = false
    private var samples: [BallSample] = []
    private var lostFrames = 0
    private var visualSeedX = 0.0
    private var visualSeedY = 0.0
    private var searchRadius = 80.0
    private var lastWidth = 1080.0
    private var lastHeight = 1920.0
    private var lastPortrait = true

    var reticle = CGPoint(x: 0.5, y: 0.62)
    var hitterDirection: HitterDirection = .leftToRight

    func reset() {
        lock.lock()
        previousFrame = nil
        recentPoints = []
        status = .searching
        collecting = false
        samples = []
        lostFrames = 0
        lock.unlock()
    }

    func forceLaunch() {
        lock.lock()
        collecting = true
        status = .launched
        samples = []
        lostFrames = 0
        lock.unlock()
    }

    func currentCapture(clipURL: URL?) -> LiveShotCapture {
        lock.lock()
        defer { lock.unlock() }
        return LiveShotCapture(
            samples: samples,
            frameWidth: lastWidth,
            frameHeight: lastHeight,
            isPortrait: lastPortrait,
            clipURL: clipURL
        )
    }

    func process(
        buffer: CVPixelBuffer,
        time: Double,
        transform: VideoTransform
    ) -> (snapshot: BallLockSnapshot, finished: LiveShotCapture?) {
        guard let gray = BallTracker.grayFrame(from: buffer) else {
            return (BallLockSnapshot(status: status), nil)
        }

        let bufferWidth = Double(CVPixelBufferGetWidth(buffer))
        let bufferHeight = Double(CVPixelBufferGetHeight(buffer))
        let visual = FrameGeometry.visualSize(
            bufferWidth: bufferWidth,
            bufferHeight: bufferHeight,
            transform: transform
        )
        lastWidth = visual.width
        lastHeight = visual.height
        lastPortrait = transform.isPortrait || visual.height >= visual.width

        lock.lock()
        defer { lock.unlock() }

        if visualSeedX == 0, visualSeedY == 0 {
            visualSeedX = Double(reticle.x) * visual.width
            visualSeedY = Double(reticle.y) * visual.height
            searchRadius = min(visual.width, visual.height) * 0.12
        }

        let ringX = Double(reticle.x) * visual.width
        let ringY = Double(reticle.y) * visual.height
        let ringRadius = min(visual.width, visual.height) * 0.075

        let bufferSeed = BallTracker.bufferPoint(
            visualX: collecting ? visualSeedX : ringX,
            visualY: collecting ? visualSeedY : ringY,
            bufferWidth: bufferWidth,
            bufferHeight: bufferHeight,
            transform: transform
        )

        let detected: DetectedBlob?
        if collecting {
            detected = BallDetector.detect(
                current: gray.frame,
                previous: previousFrame,
                seedX: bufferSeed.x / gray.scaleX,
                seedY: bufferSeed.y / gray.scaleY,
                searchRadius: searchRadius / max(gray.scaleX, 1)
            )
        } else {
            detected = BallDetector.lock(
                current: gray.frame,
                seedX: bufferSeed.x / gray.scaleX,
                seedY: bufferSeed.y / gray.scaleY,
                searchRadius: searchRadius / max(gray.scaleX, 1)
            )
        }
        previousFrame = gray.frame

        var visualBlob: DetectedBlob?
        if let detected {
            let point = BallTracker.visualPoint(
                from: detected,
                gray: gray,
                buffer: buffer,
                transform: transform
            )
            visualBlob = DetectedBlob(
                x: point.x,
                y: point.y,
                radius: detected.radius * gray.scaleX,
                brightness: detected.brightness
            )
            visualSeedX = point.x
            visualSeedY = point.y
            searchRadius = collecting ? max(48, detected.radius * gray.scaleX * 8) : min(visual.width, visual.height) * 0.12
            recentPoints.append((point.x, point.y))
            if recentPoints.count > 8 { recentPoints.removeFirst() }
            lostFrames = 0
        } else {
            lostFrames += 1
            if !collecting {
                recentPoints.removeAll()
            }
        }

        if collecting {
            if let visualBlob {
                samples.append(BallSample(timeSeconds: time, xPixels: visualBlob.x, yPixels: visualBlob.y))
            }
            let finished = samples.count >= 10 || (samples.count >= 4 && lostFrames >= 3) || samples.count >= 22
            if finished {
                let capture = LiveShotCapture(
                    samples: samples,
                    frameWidth: visual.width,
                    frameHeight: visual.height,
                    isPortrait: lastPortrait,
                    clipURL: nil
                )
                collecting = false
                status = .searching
                samples = []
                recentPoints = []
                return (BallLockSnapshot(status: .launched, blob: visualBlob), capture)
            }
            status = .launched
            return (BallLockSnapshot(status: .launched, blob: visualBlob, steadyFrames: samples.count), nil)
        }

        let snapshot = BallLock.nextStatus(
            current: status,
            blob: visualBlob,
            ringX: ringX,
            ringY: ringY,
            ringRadius: ringRadius,
            recentPoints: recentPoints
        )
        status = snapshot.status
        if snapshot.status == .launched {
            collecting = true
            samples = []
            if let visualBlob {
                samples.append(BallSample(timeSeconds: time, xPixels: visualBlob.x, yPixels: visualBlob.y))
            }
        }
        return (snapshot, nil)
    }
}
