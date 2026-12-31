import Foundation

public enum BallColorMode: String, CaseIterable, Sendable, Codable, Identifiable {
    case yellow
    case white
    case calibrate

    public var id: String { rawValue }

    public var displayName: String {
        switch self {
        case .yellow: return "Yellow"
        case .white: return "White"
        case .calibrate: return "Calibrate"
        }
    }
}

public struct ColorPixel: Equatable, Sendable {
    public var r: UInt8
    public var g: UInt8
    public var b: UInt8

    public init(r: UInt8, g: UInt8, b: UInt8) {
        self.r = r
        self.g = g
        self.b = b
    }

    public var luminance: UInt8 {
        UInt8((Int(r) + Int(g) + Int(b)) / 3)
    }
}

public struct ColorFrame: Equatable, Sendable {
    public var width: Int
    public var height: Int
    public var pixels: [ColorPixel]

    public init(width: Int, height: Int, pixels: [ColorPixel]) {
        self.width = width
        self.height = height
        self.pixels = pixels
    }

    public func pixel(x: Int, y: Int) -> ColorPixel {
        pixels[y * width + x]
    }

    public func grayFrame() -> GrayFrame {
        GrayFrame(width: width, height: height, pixels: pixels.map(\.luminance))
    }
}

public struct BallSignature: Equatable, Sendable {
    public var red: Double
    public var green: Double
    public var blue: Double

    public init(red: Double, green: Double, blue: Double) {
        self.red = red
        self.green = green
        self.blue = blue
    }

    public static func sample(frame: ColorFrame, x: Double, y: Double, radius: Double) -> BallSignature? {
        guard frame.width > 0, frame.height > 0, frame.pixels.count == frame.width * frame.height else {
            return nil
        }
        var sumR = 0.0
        var sumG = 0.0
        var sumB = 0.0
        var count = 0
        let minX = max(Int(x - radius), 0)
        let maxX = min(Int(x + radius), frame.width - 1)
        let minY = max(Int(y - radius), 0)
        let maxY = min(Int(y + radius), frame.height - 1)
        for py in minY...maxY {
            for px in minX...maxX {
                guard hypot(Double(px) - x, Double(py) - y) <= radius else { continue }
                let pixel = frame.pixel(x: px, y: py)
                sumR += Double(pixel.r)
                sumG += Double(pixel.g)
                sumB += Double(pixel.b)
                count += 1
            }
        }
        guard count >= 3 else { return nil }
        return BallSignature(red: sumR / Double(count), green: sumG / Double(count), blue: sumB / Double(count))
    }

    public func distance(to pixel: ColorPixel) -> Double {
        let dr = red - Double(pixel.r)
        let dg = green - Double(pixel.g)
        let db = blue - Double(pixel.b)
        return sqrt(dr * dr + dg * dg + db * db)
    }
}

public enum BallAppearance {
    public static let calibratedMatchDistance = 58.0

    public static func hsv(r: UInt8, g: UInt8, b: UInt8) -> (h: Double, s: Double, v: Double) {
        let rf = Double(r) / 255
        let gf = Double(g) / 255
        let bf = Double(b) / 255
        let maxV = max(rf, gf, bf)
        let minV = min(rf, gf, bf)
        let delta = maxV - minV
        let value = maxV
        let saturation = maxV == 0 ? 0 : delta / maxV
        var hue = 0.0
        if delta > 0.0001 {
            if maxV == rf {
                hue = 60 * (((gf - bf) / delta).truncatingRemainder(dividingBy: 6))
            } else if maxV == gf {
                hue = 60 * (((bf - rf) / delta) + 2)
            } else {
                hue = 60 * (((rf - gf) / delta) + 4)
            }
        }
        if hue < 0 { hue += 360 }
        return (hue, saturation, value)
    }

    public static func matches(
        _ pixel: ColorPixel,
        mode: BallColorMode,
        signature: BallSignature?
    ) -> Bool {
        switch mode {
        case .white:
            let brightest = max(pixel.r, pixel.g, pixel.b)
            let darkest = min(pixel.r, pixel.g, pixel.b)
            return darkest >= 175 && Int(brightest) - Int(darkest) <= 48
        case .yellow:
            let hsv = hsv(r: pixel.r, g: pixel.g, b: pixel.b)
            let yellowHue = hsv.h >= 38 && hsv.h <= 78
            let strongYellow = pixel.r >= 150 && pixel.g >= 140 && pixel.b <= UInt8(min(Int(pixel.r), Int(pixel.g)) * 3 / 4)
            return (yellowHue && hsv.s >= 0.32 && hsv.v >= 0.45) || strongYellow
        case .calibrate:
            guard let signature else { return matches(pixel, mode: .yellow, signature: nil) }
            return signature.distance(to: pixel) <= calibratedMatchDistance
        }
    }
}
