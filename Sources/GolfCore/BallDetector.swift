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

    public static func lock(
        current: ColorFrame,
        seedX: Double,
        seedY: Double,
        searchRadius: Double,
        mode: BallColorMode,
        signature: BallSignature?
    ) -> DetectedBlob? {
        guard current.width > 0, current.height > 0, current.pixels.count == current.width * current.height else {
            return nil
        }

        let minX = max(Int(seedX - searchRadius), 0)
        let maxX = min(Int(seedX + searchRadius), current.width - 1)
        let minY = max(Int(seedY - searchRadius), 0)
        let maxY = min(Int(seedY + searchRadius), current.height - 1)

        var bestScore = 0.0
        var bestX = 0
        var bestY = 0
        var found = false
        var matchCount = 0

        var y = minY
        while y <= maxY {
            var x = minX
            while x <= maxX {
                let pixel = current.pixel(x: x, y: y)
                if BallAppearance.matches(pixel, mode: mode, signature: signature) {
                    matchCount += 1
                    let nearSeed = hypot(Double(x) - seedX, Double(y) - seedY) <= searchRadius
                    if nearSeed {
                        let score = Double(pixel.luminance) + 40
                        if score > bestScore {
                            bestScore = score
                            bestX = x
                            bestY = y
                            found = true
                        }
                    }
                }
                x += 1
            }
            y += 1
        }

        // A hand or club covering the zone paints a huge matching region.
        if matchCount > 520 { return nil }
        guard found else { return nil }
        return growColorBlob(
            aroundX: bestX,
            y: bestY,
            in: current,
            mode: mode,
            signature: signature
        )
    }

    public static func handInZone(
        current: ColorFrame,
        previous: ColorFrame?,
        seedX: Double,
        seedY: Double,
        searchRadius: Double
    ) -> Bool {
        guard let previous, previous.width == current.width, previous.height == current.height else {
            return false
        }
        let minX = max(Int(seedX - searchRadius), 0)
        let maxX = min(Int(seedX + searchRadius), current.width - 1)
        let minY = max(Int(seedY - searchRadius), 0)
        let maxY = min(Int(seedY + searchRadius), current.height - 1)
        var moving = 0
        var y = minY
        while y <= maxY {
            var x = minX
            while x <= maxX {
                if hypot(Double(x) - seedX, Double(y) - seedY) <= searchRadius {
                    let now = current.pixel(x: x, y: y)
                    let before = previous.pixel(x: x, y: y)
                    let delta = abs(Int(now.r) - Int(before.r))
                        + abs(Int(now.g) - Int(before.g))
                        + abs(Int(now.b) - Int(before.b))
                    if delta >= 48 { moving += 1 }
                }
                x += 2
            }
            y += 2
        }
        return moving >= 28
    }

    private static func growColorBlob(
        aroundX seedX: Int,
        y seedY: Int,
        in frame: ColorFrame,
        mode: BallColorMode,
        signature: BallSignature?
    ) -> DetectedBlob? {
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
                let pixel = frame.pixel(x: x, y: y)
                guard BallAppearance.matches(pixel, mode: mode, signature: signature) else { continue }
                let distance = hypot(Double(x - seedX), Double(y - seedY))
                guard distance <= maxBlobRadius else { continue }
                sumX += Double(x)
                sumY += Double(y)
                sumLuma += Double(pixel.luminance)
                count += 1
                maxRadius = max(maxRadius, distance)
            }
        }

        guard count >= minBlobPixels else { return nil }
        if count > 420 { return nil }
        return DetectedBlob(
            x: sumX / Double(count),
            y: sumY / Double(count),
            radius: max(maxRadius, 1),
            brightness: sumLuma / Double(count)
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
