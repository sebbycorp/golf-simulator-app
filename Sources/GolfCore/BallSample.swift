public struct BallSample: Equatable, Sendable, Codable {
    public var timeSeconds: Double
    public var xPixels: Double
    public var yPixels: Double

    public init(timeSeconds: Double, xPixels: Double, yPixels: Double) {
        self.timeSeconds = timeSeconds
        self.xPixels = xPixels
        self.yPixels = yPixels
    }
}

public enum ShotEstimate: Equatable, Sendable {
    case measured(ballSpeedMph: Double, startDirectionDegrees: Double, launchAngleDegrees: Double)
    case estimated(ballSpeedMph: Double, startDirectionDegrees: Double, launchAngleDegrees: Double)
    case failed

    public var ballSpeedMph: Double? {
        switch self {
        case let .measured(speed, _, _), let .estimated(speed, _, _):
            return speed
        case .failed:
            return nil
        }
    }

    public var startDirectionDegrees: Double? {
        switch self {
        case let .measured(_, direction, _), let .estimated(_, direction, _):
            return direction
        case .failed:
            return nil
        }
    }

    public var launchAngleDegrees: Double? {
        switch self {
        case let .measured(_, _, launch), let .estimated(_, _, launch):
            return launch
        case .failed:
            return nil
        }
    }

    public var isEstimated: Bool {
        if case .estimated = self { return true }
        return false
    }

    public var isUsable: Bool {
        ballSpeedMph != nil && startDirectionDegrees != nil && launchAngleDegrees != nil
    }
}
