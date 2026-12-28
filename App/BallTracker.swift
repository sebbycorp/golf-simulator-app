import AVFoundation
import CoreVideo
import Foundation
import GolfCore

enum BallTracker {
    static func samples(in clip: URL, reticle: CGPoint) async -> (samples: [BallSample], frameWidth: Double, frameHeight: Double) {
        let asset = AVURLAsset(url: clip)
        guard let track = try? await asset.loadTracks(withMediaType: .video).first,
              let reader = try? AVAssetReader(asset: asset)
        else {
            return ([], 0, 0)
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
        guard reader.canAdd(output) else { return ([], 0, 0) }
        reader.add(output)
        reader.startReading()

        var samples: [BallSample] = []
        var previousFrame: GrayFrame?
        var visualSeedX = Double(reticle.x) * visual.width
        var visualSeedY = Double(reticle.y) * visual.height
        var moving = false
        var searchRadius = max(visual.width, visual.height) * 0.18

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

            let bufferX = detected.x * gray.scaleX
            let bufferY = detected.y * gray.scaleY
            let visualPoint = FrameGeometry.visualPoint(
                x: bufferX,
                y: bufferY,
                bufferWidth: Double(CVPixelBufferGetWidth(buffer)),
                bufferHeight: Double(CVPixelBufferGetHeight(buffer)),
                transform: transform
            )

            if samples.last != nil || previousFrame != nil {
                let jump = hypot(visualPoint.x - visualSeedX, visualPoint.y - visualSeedY)
                if jump > 6 { moving = true }
            }
            visualSeedX = visualPoint.x
            visualSeedY = visualPoint.y
            searchRadius = max(36, detected.radius * gray.scaleX * 6)

            if moving {
                samples.append(BallSample(timeSeconds: time, xPixels: visualPoint.x, yPixels: visualPoint.y))
            }
            if samples.count > 18 { break }
        }

        let movingSamples = samples.count >= 2 ? samples : []
        return (movingSamples, visual.width, visual.height)
    }

    private static func bufferPoint(
        visualX: Double,
        visualY: Double,
        bufferWidth: Double,
        bufferHeight: Double,
        transform: VideoTransform
    ) -> (x: Double, y: Double) {
        if transform.isPortrait {
            // Inverse of the 90° portrait map used by FrameGeometry.
            return (visualY, bufferHeight - visualX)
        }
        return (visualX, visualY)
    }

    private static func videoTransform(from transform: CGAffineTransform) -> VideoTransform {
        VideoTransform(
            a: transform.a,
            b: transform.b,
            c: transform.c,
            d: transform.d,
            tx: transform.tx,
            ty: transform.ty
        )
    }

    private static func grayFrame(from buffer: CVPixelBuffer) -> (frame: GrayFrame, scaleX: Double, scaleY: Double)? {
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
}
