public struct ReviewDraft: Equatable, Sendable {
    public var cameraDistanceFeet: Double
    public var ballSpeedMph: Double?
    public var startDirectionDegrees: Double?
    public var launchAngleDegrees: Double
    public var spinRpm: Double
    public var club: Club
    public var estimateFailed: Bool
    public var clipFileName: String?
    public var samples: [BallSample]

    public init(
        estimate: ShotEstimate,
        cameraDistanceFeet: Double,
        clipFileName: String? = nil,
        club: Club = .iron7,
        samples: [BallSample] = []
    ) {
        self.cameraDistanceFeet = cameraDistanceFeet
        self.club = club
        self.launchAngleDegrees = club.defaultLaunchAngleDegrees
        self.spinRpm = club.defaultSpinRpm
        self.clipFileName = clipFileName
        self.samples = samples
        switch estimate {
        case let .measured(speed, direction, launch), let .estimated(speed, direction, launch):
            self.ballSpeedMph = speed
            self.startDirectionDegrees = direction
            self.launchAngleDegrees = launch
            self.estimateFailed = estimate.isEstimated
        case .failed:
            self.ballSpeedMph = club.typicalBallSpeedMph
            self.startDirectionDegrees = 0
            self.launchAngleDegrees = club.defaultLaunchAngleDegrees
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

    public mutating func applyClubDefaults(_ club: Club) {
        self.club = club
        launchAngleDegrees = club.defaultLaunchAngleDegrees
        spinRpm = club.defaultSpinRpm
    }

    public func confirmedInput() -> ShotInput {
        ShotInput(
            ballSpeedMph: ballSpeedMph ?? 0,
            startDirectionDegrees: startDirectionDegrees ?? 0,
            launchAngleDegrees: launchAngleDegrees,
            spinRpm: spinRpm,
            club: club
        )
    }
}
