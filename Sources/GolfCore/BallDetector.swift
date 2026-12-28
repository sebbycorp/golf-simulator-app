import Foundation

public struct GrayFrame: Equatable, Sendable {
    public var width: Int
    public var height: Int
    public var pixels: [UInt8]

    public init(width: Int, height: Int, pixels: [UInt8]) {
        self.width = width
        self.height = height
        self.pixels = pixels
    }

    public func luminance(x: Int, y: Int) -> UInt8 {
        pixels[y * width + x]
    }
}

public struct DetectedBlob: Equatable, Sendable {
    public var x: Double
    public var y: Double
    public var radius: Double
    public var brightness: Double

    public init(x: Double, y: Double, radius: Double, brightness: Double) {
        self.x = x
        self.y = y
        self.radius = radius
        self.brightness = brightness
    }
}

public enum BallDetector {
    public static let brightnessFloor: UInt8 = 198
    public static let motionFloor: Int = 18
    public static let maxBlobRadius = 28.0
    public static let minBlobPixels = 3

    public static func detect(
        current: GrayFrame,
        previous: GrayFrame?,
        seedX: Double?,
        seedY: Double?,
        searchRadius: Double
    ) -> DetectedBlob? {
        guard current.width > 0, current.height > 0, current.pixels.count == current.width * current.height else {
            return nil
        }

        let minX: Int
        let maxX: Int
        let minY: Int
        let maxY: Int
        if let seedX, let seedY {
            minX = max(Int(seedX - searchRadius), 0)
            maxX = min(Int(seedX + searchRadius), current.width - 1)
            minY = max(Int(seedY - searchRadius), 0)
            maxY = min(Int(seedY + searchRadius), current.height - 1)
        } else {
            minX = 0
            maxX = current.width - 1
            minY = 0
            maxY = current.height - 1
        }

        var bestScore = 0.0
        var bestX = 0
        var bestY = 0
        var found = false

        let step = 2
        var y = minY
        while y <= maxY {
            var x = minX
            while x <= maxX {
                let luma = Int(current.luminance(x: x, y: y))
                if luma >= Int(brightnessFloor) {
                    var motion = 0
                    if let previous, previous.width == current.width, previous.height == current.height {
                        motion = abs(luma - Int(previous.luminance(x: x, y: y)))
                    }
                    let nearSeed: Bool
                    if let seedX, let seedY {
                        nearSeed = hypot(Double(x) - seedX, Double(y) - seedY) <= searchRadius
                    } else {
                        nearSeed = true
                    }
                    let moving = previous == nil || motion >= motionFloor
                    if nearSeed, moving || previous == nil {
                        let score = Double(luma) + Double(motion) * 1.4
                        if score > bestScore {
                            bestScore = score
                            bestX = x
                            bestY = y
                            found = true
                        }
                    }
                }
                x += step
            }
            y += step
        }

        guard found else { return nil }
        return growBlob(aroundX: bestX, y: bestY, in: current)
    }

    /// Find a bright compact ball sitting still inside the target ring.
    public static func lock(
        current: GrayFrame,
        seedX: Double,
        seedY: Double,
        searchRadius: Double
    ) -> DetectedBlob? {
        detect(
            current: current,
            previous: nil,
            seedX: seedX,
            seedY: seedY,
            searchRadius: searchRadius
        )
    }

    private static func growBlob(aroundX seedX: Int, y seedY: Int, in frame: GrayFrame) -> DetectedBlob? {
        var sumX = 0.0
        var sumY = 0.0
        var sumLuma = 0.0
        var count = 0
        var maxRadius = 0.0
        let radiusLimit = Int(maxBlobRadius)

        let minX = max(seedX - radiusLimit, 0)
        let maxX = min(seedX + radiusLimit, frame.width - 1)
        let minY = max(seedY - radiusLimit, 0)
        let maxY = min(seedY + radiusLimit, frame.height - 1)

        for y in minY...maxY {
            for x in minX...maxX {
                let luma = frame.luminance(x: x, y: y)
                guard luma >= brightnessFloor else { continue }
                let distance = hypot(Double(x - seedX), Double(y - seedY))
                guard distance <= maxBlobRadius else { continue }
                sumX += Double(x)
                sumY += Double(y)
                sumLuma += Double(luma)
                count += 1
                maxRadius = max(maxRadius, distance)
            }
        }

        guard count >= minBlobPixels else { return nil }
        // A window or floodlight fills the search radius; a golf ball stays compact.
        if count > 420 { return nil }
        return DetectedBlob(
            x: sumX / Double(count),
            y: sumY / Double(count),
            radius: max(maxRadius, 1),
            brightness: sumLuma / Double(count)
        )
    }
}
