import Foundation

public struct ShotRecord: Equatable, Sendable, Codable, Identifiable {
    public var id: UUID
    public var createdAt: Date
    public var cameraDistanceFeet: Double
    public var ballSpeedMph: Double
    public var startDirectionDegrees: Double
    public var launchAngleDegrees: Double
    public var carryYards: Double
    public var lateralYards: Double
    public var surface: LandingSurface
    public var clipFileName: String

    public init(
        id: UUID,
        createdAt: Date,
        cameraDistanceFeet: Double,
        ballSpeedMph: Double,
        startDirectionDegrees: Double,
        launchAngleDegrees: Double,
        carryYards: Double,
        lateralYards: Double,
        surface: LandingSurface,
        clipFileName: String
    ) {
        self.id = id
        self.createdAt = createdAt
        self.cameraDistanceFeet = cameraDistanceFeet
        self.ballSpeedMph = ballSpeedMph
        self.startDirectionDegrees = startDirectionDegrees
        self.launchAngleDegrees = launchAngleDegrees
        self.carryYards = carryYards
        self.lateralYards = lateralYards
        self.surface = surface
        self.clipFileName = clipFileName
    }
}
