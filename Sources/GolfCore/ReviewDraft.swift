public struct ReviewDraft: Equatable, Sendable {
    public var cameraDistanceFeet: Double
    public var ballSpeedMph: Double?
    public var startDirectionDegrees: Double?
    public var launchAngleDegrees: Double
    public var estimateFailed: Bool
    public var clipFileName: String?

    public init(estimate: ShotEstimate, cameraDistanceFeet: Double, clipFileName: String? = nil) {
        self.cameraDistanceFeet = cameraDistanceFeet
        self.launchAngleDegrees = 18
        self.clipFileName = clipFileName
        switch estimate {
        case let .measured(speed, direction):
            self.ballSpeedMph = speed
            self.startDirectionDegrees = direction
            self.estimateFailed = false
        case .failed:
            self.ballSpeedMph = nil
            self.startDirectionDegrees = nil
            self.estimateFailed = true
        }
    }

    public var isOutsideNormalShot: Bool {
        guard let ballSpeedMph, let startDirectionDegrees else { return true }
        return ballSpeedMph < 30 || ballSpeedMph > 200 || abs(startDirectionDegrees) > 30
    }

    public var canConfirm: Bool {
        ballSpeedMph != nil && startDirectionDegrees != nil
    }

    public func confirmedInput() -> ShotInput {
        ShotInput(
            ballSpeedMph: ballSpeedMph ?? 0,
            startDirectionDegrees: startDirectionDegrees ?? 0,
            launchAngleDegrees: launchAngleDegrees
        )
    }
}
