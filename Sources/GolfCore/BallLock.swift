import Foundation

public enum BallLockStatus: String, Equatable, Sendable {
    case searching
    case placing
    case ready
    case launched

    public var pillText: String {
        switch self {
        case .searching: return "Searching for ball"
        case .placing: return "Hold still…"
        case .ready: return "Ball Ready — Swing!"
        case .launched: return "Tracking the shot"
        }
    }
}

public struct BallLockSnapshot: Equatable, Sendable {
    public var status: BallLockStatus
    public var blob: DetectedBlob?
    public var steadyFrames: Int
    public var newBallReady: Bool
    public var launchOriginX: Double?
    public var launchOriginY: Double?

    public init(
        status: BallLockStatus,
        blob: DetectedBlob? = nil,
        steadyFrames: Int = 0,
        newBallReady: Bool = false,
        launchOriginX: Double? = nil,
        launchOriginY: Double? = nil
    ) {
        self.status = status
        self.blob = blob
        self.steadyFrames = steadyFrames
        self.newBallReady = newBallReady
        self.launchOriginX = launchOriginX
        self.launchOriginY = launchOriginY
    }

    public var pillText: String { status.pillText }
}

public struct BallObservation: Equatable, Sendable {
    public var timeSeconds: Double
    public var blob: DetectedBlob?
    public var handInZone: Bool

    public init(timeSeconds: Double, blob: DetectedBlob?, handInZone: Bool = false) {
        self.timeSeconds = timeSeconds
        self.blob = blob
        self.handInZone = handInZone
    }
}

public enum BallLock {
    public static let readyFrameCount = 4
    public static let settleSeconds = 0.40
    public static let maxSteadyJitterPixels = 7.0
    public static let exitMarginPixels = 10.0
    public static let minimumLaunchPixelsPerSecond = 220.0
    public static let oldBallRadiusPixels = 16.0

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

    /// Compatibility helper used by older call sites and simple tests.
    public static func nextStatus(
        current: BallLockStatus,
        blob: DetectedBlob?,
        ringX: Double,
        ringY: Double,
        ringRadius: Double,
        recentPoints: [(x: Double, y: Double)]
    ) -> BallLockSnapshot {
        var engine = BallLockEngine(
            ringX: ringX,
            ringY: ringY,
            ringRadius: ringRadius,
            hitterDirection: .leftToRight
        )
        engine.status = current
        var snapshot = BallLockSnapshot(status: current, blob: blob, steadyFrames: recentPoints.count)
        for (index, point) in recentPoints.enumerated() {
            let observed = blob.map {
                DetectedBlob(x: point.x, y: point.y, radius: $0.radius, brightness: $0.brightness)
            }
            snapshot = engine.ingest(
                BallObservation(timeSeconds: Double(index) * 0.12, blob: observed, handInZone: false)
            )
        }
        if recentPoints.isEmpty {
            snapshot = engine.ingest(BallObservation(timeSeconds: 0, blob: blob, handInZone: false))
        }
        return snapshot
    }
}

public struct BallLockEngine: Equatable, Sendable {
    public var status: BallLockStatus
    public var ringX: Double
    public var ringY: Double
    public var ringRadius: Double
    public var hitterDirection: HitterDirection
    public var settledCentroidX: Double?
    public var settledCentroidY: Double?
    public var awaitingNewBall: Bool

    private var settleStartedAt: Double?
    private var lastX: Double?
    private var lastY: Double?
    private var lastTime: Double?
    private var recentPoints: [(x: Double, y: Double)]
    private var zoneWentEmpty: Bool
    private var sawPlacementMotion: Bool
    private var previousShotX: Double?
    private var previousShotY: Double?
    private var newBallArmed: Bool

    public init(
        ringX: Double,
        ringY: Double,
        ringRadius: Double,
        hitterDirection: HitterDirection
    ) {
        self.status = .searching
        self.ringX = ringX
        self.ringY = ringY
        self.ringRadius = ringRadius
        self.hitterDirection = hitterDirection
        self.settledCentroidX = nil
        self.settledCentroidY = nil
        self.awaitingNewBall = false
        self.settleStartedAt = nil
        self.lastX = nil
        self.lastY = nil
        self.lastTime = nil
        self.recentPoints = []
        self.zoneWentEmpty = true
        self.sawPlacementMotion = false
        self.previousShotX = nil
        self.previousShotY = nil
        self.newBallArmed = false
    }

    public static func == (lhs: BallLockEngine, rhs: BallLockEngine) -> Bool {
        lhs.status == rhs.status
            && lhs.ringX == rhs.ringX
            && lhs.ringY == rhs.ringY
            && lhs.ringRadius == rhs.ringRadius
            && lhs.hitterDirection == rhs.hitterDirection
            && lhs.settledCentroidX == rhs.settledCentroidX
            && lhs.settledCentroidY == rhs.settledCentroidY
            && lhs.awaitingNewBall == rhs.awaitingNewBall
    }

    public mutating func beginPostShot(previousCentroidX: Double?, previousCentroidY: Double?) {
        awaitingNewBall = true
        status = .searching
        settledCentroidX = nil
        settledCentroidY = nil
        settleStartedAt = nil
        recentPoints = []
        zoneWentEmpty = false
        sawPlacementMotion = false
        previousShotX = previousCentroidX
        previousShotY = previousCentroidY
        newBallArmed = false
    }

    public mutating func resetForReadySearch() {
        awaitingNewBall = false
        status = .searching
        settledCentroidX = nil
        settledCentroidY = nil
        settleStartedAt = nil
        recentPoints = []
        zoneWentEmpty = true
        sawPlacementMotion = false
        newBallArmed = false
    }

    public mutating func ingest(_ observation: BallObservation) -> BallLockSnapshot {
        if status == .launched {
            return snapshot(blob: observation.blob)
        }

        guard let blob = observation.blob, !observation.handInZone else {
            if observation.blob == nil {
                zoneWentEmpty = true
            } else {
                sawPlacementMotion = true
            }
            settleStartedAt = nil
            recentPoints = []
            if status != .ready {
                status = observation.handInZone ? .placing : .searching
            } else if observation.handInZone {
                // A hand covering a ready ball is placement, not a swing.
                status = .placing
                settledCentroidX = nil
                settledCentroidY = nil
            }
            lastTime = observation.timeSeconds
            return snapshot(blob: observation.blob)
        }

        let inside = BallLock.isInsideRing(
            x: blob.x,
            y: blob.y,
            ringX: ringX,
            ringY: ringY,
            ringRadius: ringRadius
        )

        if status == .ready, let originX = settledCentroidX, let originY = settledCentroidY {
            if isRealLaunch(fromX: originX, fromY: originY, to: blob, at: observation.timeSeconds) {
                status = .launched
                lastX = blob.x
                lastY = blob.y
                lastTime = observation.timeSeconds
                return snapshot(blob: blob)
            }
            // Slow nudges stay ready and simply update the settled origin.
            if hypot(blob.x - originX, blob.y - originY) <= BallLock.maxSteadyJitterPixels * 1.6 {
                settledCentroidX = (originX * 0.7) + (blob.x * 0.3)
                settledCentroidY = (originY * 0.7) + (blob.y * 0.3)
            }
            lastX = blob.x
            lastY = blob.y
            lastTime = observation.timeSeconds
            return snapshot(blob: blob)
        }

        if awaitingNewBall, isOldBall(blob), !zoneWentEmpty, !sawPlacementMotion {
            status = .searching
            lastX = blob.x
            lastY = blob.y
            lastTime = observation.timeSeconds
            return snapshot(blob: blob)
        }

        if !inside {
            sawPlacementMotion = true
            settleStartedAt = nil
            recentPoints = []
            status = .searching
            lastX = blob.x
            lastY = blob.y
            lastTime = observation.timeSeconds
            return snapshot(blob: blob)
        }

        if let lastX, let lastY {
            let jump = hypot(blob.x - lastX, blob.y - lastY)
            if jump > BallLock.maxSteadyJitterPixels {
                sawPlacementMotion = true
                settleStartedAt = observation.timeSeconds
                recentPoints = [(blob.x, blob.y)]
                status = .placing
                self.lastX = blob.x
                self.lastY = blob.y
                lastTime = observation.timeSeconds
                return snapshot(blob: blob)
            }
        }

        recentPoints.append((blob.x, blob.y))
        if recentPoints.count > 12 { recentPoints.removeFirst() }
        if settleStartedAt == nil {
            settleStartedAt = observation.timeSeconds
        }

        let settledLongEnough = observation.timeSeconds - (settleStartedAt ?? observation.timeSeconds) >= BallLock.settleSeconds
        let steady = BallLock.isSteady(recentPoints) || recentPoints.count == 1
        lastX = blob.x
        lastY = blob.y
        lastTime = observation.timeSeconds

        if settledLongEnough, steady, recentPoints.count >= 2 {
            let centroid = average(recentPoints)
            settledCentroidX = centroid.x
            settledCentroidY = centroid.y
            let becameNewBall = awaitingNewBall
            status = .ready
            awaitingNewBall = false
            newBallArmed = becameNewBall
            return snapshot(blob: blob, newBallReady: becameNewBall)
        }

        status = .placing
        return snapshot(blob: blob)
    }

    private func isOldBall(_ blob: DetectedBlob) -> Bool {
        guard let previousShotX, let previousShotY else { return false }
        return hypot(blob.x - previousShotX, blob.y - previousShotY) <= BallLock.oldBallRadiusPixels
    }

    private func isRealLaunch(fromX: Double, fromY: Double, to blob: DetectedBlob, at time: Double) -> Bool {
        guard let lastTime else { return false }
        let elapsed = max(time - lastTime, 0.0008)
        let dx = blob.x - fromX
        let dy = blob.y - fromY
        let speed = hypot(dx, dy) / elapsed
        guard speed >= BallLock.minimumLaunchPixelsPerSecond else { return false }
        let forward = dx * hitterDirection.forwardSign
        guard forward > 4 else { return false }
        let leftRing = BallLock.hasLeftRing(
            x: blob.x,
            y: blob.y,
            ringX: ringX,
            ringY: ringY,
            ringRadius: ringRadius
        )
        let leftOrigin = hypot(dx, dy) > ringRadius * 0.45
        return leftRing || leftOrigin
    }

    private func average(_ points: [(x: Double, y: Double)]) -> (x: Double, y: Double) {
        let count = Double(max(points.count, 1))
        let x = points.reduce(0.0) { $0 + $1.x } / count
        let y = points.reduce(0.0) { $0 + $1.y } / count
        return (x, y)
    }

    private func snapshot(blob: DetectedBlob?, newBallReady: Bool = false) -> BallLockSnapshot {
        BallLockSnapshot(
            status: status,
            blob: blob,
            steadyFrames: recentPoints.count,
            newBallReady: newBallReady || (newBallArmed && status == .ready),
            launchOriginX: settledCentroidX,
            launchOriginY: settledCentroidY
        )
    }
}
