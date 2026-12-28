import Foundation

public struct DispersionPoint: Equatable, Sendable, Identifiable {
    public var id: UUID
    public var carryYards: Double
    public var lateralYards: Double
    public var club: Club

    public init(id: UUID = UUID(), carryYards: Double, lateralYards: Double, club: Club) {
        self.id = id
        self.carryYards = carryYards
        self.lateralYards = lateralYards
        self.club = club
    }
}

public struct ClubStats: Equatable, Sendable {
    public var club: Club
    public var shotCount: Int
    public var averageCarryYards: Double
    public var averageTotalYards: Double
    public var averageBallSpeedMph: Double
    public var points: [DispersionPoint]

    public init(
        club: Club,
        shotCount: Int,
        averageCarryYards: Double,
        averageTotalYards: Double,
        averageBallSpeedMph: Double,
        points: [DispersionPoint]
    ) {
        self.club = club
        self.shotCount = shotCount
        self.averageCarryYards = averageCarryYards
        self.averageTotalYards = averageTotalYards
        self.averageBallSpeedMph = averageBallSpeedMph
        self.points = points
    }

    public static let empty = ClubStats(
        club: .iron7,
        shotCount: 0,
        averageCarryYards: 0,
        averageTotalYards: 0,
        averageBallSpeedMph: 0,
        points: []
    )
}

public enum Dispersion {
    public static func stats(for club: Club, shots: [ShotRecord]) -> ClubStats {
        let filtered = shots.filter { $0.club == club }
        guard !filtered.isEmpty else {
            return ClubStats(
                club: club,
                shotCount: 0,
                averageCarryYards: 0,
                averageTotalYards: 0,
                averageBallSpeedMph: 0,
                points: []
            )
        }
        let count = Double(filtered.count)
        let carry = filtered.reduce(0.0) { $0 + $1.carryYards } / count
        let total = filtered.reduce(0.0) { $0 + $1.totalYards } / count
        let speed = filtered.reduce(0.0) { $0 + $1.ballSpeedMph } / count
        let points = filtered.map {
            DispersionPoint(id: $0.id, carryYards: $0.carryYards, lateralYards: $0.lateralYards, club: $0.club)
        }
        return ClubStats(
            club: club,
            shotCount: filtered.count,
            averageCarryYards: carry,
            averageTotalYards: total,
            averageBallSpeedMph: speed,
            points: points
        )
    }

    public static func allClubStats(shots: [ShotRecord]) -> [ClubStats] {
        Club.allCases.map { stats(for: $0, shots: shots) }
    }
}
