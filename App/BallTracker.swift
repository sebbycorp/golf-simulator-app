import AVFoundation
import CoreVideo
import Foundation
import GolfCore

enum BallTracker {
    static func samples(in clip: URL) async -> (samples: [BallSample], frameWidth: Double) {
        let asset = AVURLAsset(url: clip)
        guard let track = try? await asset.loadTracks(withMediaType: .video).first,
              let reader = try? AVAssetReader(asset: asset)
        else {
            return ([], 0)
        }

        let output = AVAssetReaderTrackOutput(
            track: track,
            outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
        )
        output.alwaysCopiesSampleData = false
        guard reader.canAdd(output) else { return ([], 0) }
        reader.add(output)
        reader.startReading()

        var samples: [BallSample] = []
        var frameWidth = 0.0
        var previous: (x: Double, y: Double)?
        var moving = false

        while reader.status == .reading, let sample = output.copyNextSampleBuffer() {
            guard let buffer = CMSampleBufferGetImageBuffer(sample) else { continue }
            let time = CMSampleBufferGetPresentationTimeStamp(sample).seconds
            frameWidth = Double(CVPixelBufferGetWidth(buffer))
            guard let point = brightestBlob(in: buffer) else { continue }

            if let previous {
                let jump = hypot(point.x - previous.x, point.y - previous.y)
                if jump > 8 { moving = true }
            }
            previous = point
            if moving {
                samples.append(BallSample(timeSeconds: time, xPixels: point.x, yPixels: point.y))
            }
            if samples.count > 12 { break }
        }

        return (samples, frameWidth)
    }

    private static func brightestBlob(in buffer: CVPixelBuffer) -> (x: Double, y: Double)? {
        CVPixelBufferLockBaseAddress(buffer, .readOnly)
        defer { CVPixelBufferUnlockBaseAddress(buffer, .readOnly) }
        guard let base = CVPixelBufferGetBaseAddress(buffer) else { return nil }

        let width = CVPixelBufferGetWidth(buffer)
        let height = CVPixelBufferGetHeight(buffer)
        let stride = CVPixelBufferGetBytesPerRow(buffer)
        let pixels = base.assumingMemoryBound(to: UInt8.self)

        var bestScore = 0
        var bestX = 0
        var bestY = 0
        let step = 4

        for y in strideStep(height, step) {
            for x in strideStep(width, step) {
                let offset = y * stride + x * 4
                let blue = Int(pixels[offset])
                let green = Int(pixels[offset + 1])
                let red = Int(pixels[offset + 2])
                let luminance = (red + green + blue) / 3
                if luminance > 210, luminance > bestScore {
                    bestScore = luminance
                    bestX = x
                    bestY = y
                }
            }
        }

        guard bestScore > 0 else { return nil }
        return (Double(bestX), Double(bestY))
    }

    private static func strideStep(_ limit: Int, _ step: Int) -> StrideTo<Int> {
        stride(from: 0, to: limit, by: step)
    }
}
