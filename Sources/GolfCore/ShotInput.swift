public struct ShotInput: Equatable, Sendable {
    public var ballSpeedMph: Double
    public var startDirectionDegrees: Double
    public var launchAngleDegrees: Double
    public var spinRpm: Double
    public var club: Club

    public init(
        ballSpeedMph: Double,
        startDirectionDegrees: Double,
        launchAngleDegrees: Double,
        spinRpm: Double = FlightModel.backspinRpm,
        club: Club = .iron7
    ) {
        self.ballSpeedMph = ballSpeedMph
        self.startDirectionDegrees = startDirectionDegrees
        self.launchAngleDegrees = launchAngleDegrees
        self.spinRpm = spinRpm
        self.club = club
    }

    public static func fromClub(
        _ club: Club,
        ballSpeedMph: Double,
        startDirectionDegrees: Double
    ) -> ShotInput {
        ShotInput(
            ballSpeedMph: ballSpeedMph,
            startDirectionDegrees: startDirectionDegrees,
            launchAngleDegrees: club.defaultLaunchAngleDegrees,
            spinRpm: club.defaultSpinRpm,
            club: club
        )
    }
}

public enum LandingSurface: String, Equatable, Sendable, Codable {
    case fairway
    case rough
    case bunker
    case green
}

public struct TrajectoryPoint: Equatable, Sendable, Codable {
    public var timeSeconds: Double
    public var carryYards: Double
    public var heightYards: Double
    public var lateralYards: Double

    public init(timeSeconds: Double, carryYards: Double, heightYards: Double, lateralYards: Double) {
        self.timeSeconds = timeSeconds
        self.carryYards = carryYards
        self.heightYards = heightYards
        self.lateralYards = lateralYards
    }
}

public struct FlightResult: Equatable, Sendable {
    public var carryYards: Double
    public var lateralYards: Double
    public var surface: LandingSurface
    public var displayCarryYards: Double
    public var displayLateralYards: Double
    public var apexYards: Double
    public var rollYards: Double
    public var totalYards: Double
    public var totalLateralYards: Double
    public var trajectory: [TrajectoryPoint]
    public var club: Club

    public init(
        carryYards: Double,
        lateralYards: Double,
        surface: LandingSurface,
        displayCarryYards: Double,
        displayLateralYards: Double,
        apexYards: Double = 0,
        rollYards: Double = 0,
        totalYards: Double? = nil,
        totalLateralYards: Double? = nil,
        trajectory: [TrajectoryPoint] = [],
        club: Club = .iron7
    ) {
        self.carryYards = carryYards
        self.lateralYards = lateralYards
        self.surface = surface
        self.displayCarryYards = displayCarryYards
        self.displayLateralYards = displayLateralYards
        self.apexYards = apexYards
        self.rollYards = rollYards
        self.totalYards = totalYards ?? carryYards
        self.totalLateralYards = totalLateralYards ?? lateralYards
        self.trajectory = trajectory
        self.club = club
    }
}
