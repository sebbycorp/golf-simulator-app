public struct ShotInput: Equatable, Sendable {
    public var ballSpeedMph: Double
    public var startDirectionDegrees: Double
    public var launchAngleDegrees: Double

    public init(ballSpeedMph: Double, startDirectionDegrees: Double, launchAngleDegrees: Double) {
        self.ballSpeedMph = ballSpeedMph
        self.startDirectionDegrees = startDirectionDegrees
        self.launchAngleDegrees = launchAngleDegrees
    }
}

public enum LandingSurface: String, Equatable, Sendable, Codable {
    case fairway
    case rough
    case bunker
    case green
}

public struct FlightResult: Equatable, Sendable {
    public var carryYards: Double
    public var lateralYards: Double
    public var surface: LandingSurface
    public var displayCarryYards: Double
    public var displayLateralYards: Double

    public init(
        carryYards: Double,
        lateralYards: Double,
        surface: LandingSurface,
        displayCarryYards: Double,
        displayLateralYards: Double
    ) {
        self.carryYards = carryYards
        self.lateralYards = lateralYards
        self.surface = surface
        self.displayCarryYards = displayCarryYards
        self.displayLateralYards = displayLateralYards
    }
}
