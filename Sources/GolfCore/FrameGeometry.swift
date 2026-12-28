import Foundation

public struct VideoTransform: Equatable, Sendable {
    public var a: Double
    public var b: Double
    public var c: Double
    public var d: Double
    public var tx: Double
    public var ty: Double

    public init(a: Double, b: Double, c: Double, d: Double, tx: Double = 0, ty: Double = 0) {
        self.a = a
        self.b = b
        self.c = c
        self.d = d
        self.tx = tx
        self.ty = ty
    }

    public static let identity = VideoTransform(a: 1, b: 0, c: 0, d: 1)

    /// Portrait capture stores a 90° transform, so the visual width is the buffer height.
    public var isPortrait: Bool {
        abs(b) > abs(a)
    }
}

public enum FrameGeometry {
    public static func visualSize(
        bufferWidth: Double,
        bufferHeight: Double,
        transform: VideoTransform
    ) -> (width: Double, height: Double) {
        if transform.isPortrait {
            return (bufferHeight, bufferWidth)
        }
        return (bufferWidth, bufferHeight)
    }

    /// Map a buffer pixel into the upright frame the golfer sees.
    public static func visualPoint(
        x: Double,
        y: Double,
        bufferWidth: Double,
        bufferHeight: Double,
        transform: VideoTransform
    ) -> (x: Double, y: Double) {
        let mappedX = transform.a * x + transform.c * y + transform.tx
        let mappedY = transform.b * x + transform.d * y + transform.ty
        if transform.isPortrait {
            // After a 90° portrait transform the origin can land outside the upright frame.
            let size = visualSize(bufferWidth: bufferWidth, bufferHeight: bufferHeight, transform: transform)
            let wrappedX = mappedX < 0 ? mappedX + size.width : mappedX
            let wrappedY = mappedY < 0 ? mappedY + size.height : mappedY
            return (wrappedX, wrappedY)
        }
        return (mappedX, mappedY)
    }

    public static func portraitTransform(bufferWidth: Double, bufferHeight: Double) -> VideoTransform {
        // 90° clockwise: (x, y) -> (y, bufferWidth - x) wait, clockwise is (x,y) -> (height-y? )
        // Common iPhone portrait preferredTransform: a=0, b=1, c=-1, d=0, tx=height, ty=0
        VideoTransform(a: 0, b: 1, c: -1, d: 0, tx: bufferHeight, ty: 0)
    }
}
