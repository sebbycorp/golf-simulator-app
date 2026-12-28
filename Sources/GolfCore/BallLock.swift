import Foundation

public enum BallLockStatus: String, Equatable, Sendable {
    case searching
    case ready
    case launched

    public var pillText: String {
        switch self {
        case .searching: return "Searching for ball"
        case .ready: return "Ball Ready — Swing!"
        case .launched: return "Tracking the shot"
        }
    }
}

public struct BallLockSnapshot: Equatable, Sendable {
    public var status: BallLockStatus
    public var blob: DetectedBlob?
    public var steadyFrames: Int

    public init(status: BallLockStatus, blob: DetectedBlob? = nil, steadyFrames: Int = 0) {
        self.status = status
        self.blob = blob
        self.steadyFrames = steadyFrames
    }

    public var pillText: String { status.pillText }
}

public enum BallLock {
    public static let readyFrameCount = 4
    public static let maxSteadyJitterPixels = 7.0
    public static let exitMarginPixels = 10.0

    public static func isInsideRing(
        x: Double,
        y: Double,
        ringX: Double,
        ringY: Double,
        ringRadius: Double
    ) -> Bool {
        hypot(x - ringX, y - ringY) <= ringRadius
    }

    public static func hasLeftRing(
        x: Double,
        y: Double,
        ringX: Double,
        ringY: Double,
        ringRadius: Double
    ) -> Bool {
        hypot(x - ringX, y - ringY) > ringRadius + exitMarginPixels
    }

    public static func isSteady(_ points: [(x: Double, y: Double)], maxJitter: Double = maxSteadyJitterPixels) -> Bool {
        guard points.count >= 2 else { return false }
        let origin = points[0]
        return points.allSatisfy { hypot($0.x - origin.x, $0.y - origin.y) <= maxJitter }
    }

    public static func nextStatus(
        current: BallLockStatus,
        blob: DetectedBlob?,
        ringX: Double,
        ringY: Double,
        ringRadius: Double,
        recentPoints: [(x: Double, y: Double)]
    ) -> BallLockSnapshot {
        if current == .launched {
            return BallLockSnapshot(status: .launched, blob: blob, steadyFrames: recentPoints.count)
        }

        guard let blob else {
            return BallLockSnapshot(status: .searching, blob: nil, steadyFrames: 0)
        }

        if current == .ready, hasLeftRing(x: blob.x, y: blob.y, ringX: ringX, ringY: ringY, ringRadius: ringRadius) {
            return BallLockSnapshot(status: .launched, blob: blob, steadyFrames: recentPoints.count)
        }

        let inside = isInsideRing(x: blob.x, y: blob.y, ringX: ringX, ringY: ringY, ringRadius: ringRadius)
        let steady = isSteady(recentPoints)
        if inside, steady, recentPoints.count >= readyFrameCount {
            return BallLockSnapshot(status: .ready, blob: blob, steadyFrames: recentPoints.count)
        }
        return BallLockSnapshot(status: .searching, blob: blob, steadyFrames: recentPoints.count)
    }
}
