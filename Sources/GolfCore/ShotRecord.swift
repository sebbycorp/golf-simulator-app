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
    public var club: Club
    public var spinRpm: Double
    public var apexYards: Double
    public var totalYards: Double
    public var rollYards: Double
    public var samples: [BallSample]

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
        clipFileName: String,
        club: Club = .iron7,
        spinRpm: Double = FlightModel.backspinRpm,
        apexYards: Double = 0,
        totalYards: Double? = nil,
        rollYards: Double = 0,
        samples: [BallSample] = []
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
        self.club = club
        self.spinRpm = spinRpm
        self.apexYards = apexYards
        self.totalYards = totalYards ?? carryYards
        self.rollYards = rollYards
        self.samples = samples
    }

    enum CodingKeys: String, CodingKey {
        case id, createdAt, cameraDistanceFeet, ballSpeedMph, startDirectionDegrees
        case launchAngleDegrees, carryYards, lateralYards, surface, clipFileName
        case club, spinRpm, apexYards, totalYards, rollYards, samples
    }

    public init(from decoder: Decoder) throws {
        let container = try decoder.container(keyedBy: CodingKeys.self)
        id = try container.decode(UUID.self, forKey: .id)
        createdAt = try container.decode(Date.self, forKey: .createdAt)
        cameraDistanceFeet = try container.decode(Double.self, forKey: .cameraDistanceFeet)
        ballSpeedMph = try container.decode(Double.self, forKey: .ballSpeedMph)
        startDirectionDegrees = try container.decode(Double.self, forKey: .startDirectionDegrees)
        launchAngleDegrees = try container.decode(Double.self, forKey: .launchAngleDegrees)
        carryYards = try container.decode(Double.self, forKey: .carryYards)
        lateralYards = try container.decode(Double.self, forKey: .lateralYards)
        surface = try container.decode(LandingSurface.self, forKey: .surface)
        clipFileName = try container.decode(String.self, forKey: .clipFileName)
        club = try container.decodeIfPresent(Club.self, forKey: .club) ?? .iron7
        spinRpm = try container.decodeIfPresent(Double.self, forKey: .spinRpm) ?? FlightModel.backspinRpm
        apexYards = try container.decodeIfPresent(Double.self, forKey: .apexYards) ?? 0
        totalYards = try container.decodeIfPresent(Double.self, forKey: .totalYards) ?? carryYards
        rollYards = try container.decodeIfPresent(Double.self, forKey: .rollYards) ?? 0
        samples = try container.decodeIfPresent([BallSample].self, forKey: .samples) ?? []
    }
}
