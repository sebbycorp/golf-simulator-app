import Foundation

public struct ClosestToPinShot: Equatable, Sendable {
    public var targetYards: Double
    public var carryYards: Double
    public var lateralYards: Double
    public var distanceToPinYards: Double
    public var points: Int
    public var continuedStreak: Bool

    public init(
        targetYards: Double,
        carryYards: Double,
        lateralYards: Double,
        distanceToPinYards: Double,
        points: Int,
        continuedStreak: Bool
    ) {
        self.targetYards = targetYards
        self.carryYards = carryYards
        self.lateralYards = lateralYards
        self.distanceToPinYards = distanceToPinYards
        self.points = points
        self.continuedStreak = continuedStreak
    }
}

public struct ClosestToPinRound: Equatable, Sendable {
    public static let shotCount = 10
    public static let targetsYards: [Double] = [150, 100, 120, 80, 140, 90, 160, 110, 130, 150]
    public static let streakRadiusYards = 10.0

    public private(set) var shots: [ClosestToPinShot]
    public private(set) var streak: Int
    public private(set) var bestStreak: Int

    public init() {
        shots = []
        streak = 0
        bestStreak = 0
    }

    public var shotIndex: Int { shots.count }

    public var isComplete: Bool { shots.count >= Self.shotCount }

    public var currentTargetYards: Double {
        let index = min(shots.count, Self.targetsYards.count - 1)
        return Self.targetsYards[index]
    }

    public var totalPoints: Int {
        shots.reduce(0) { $0 + $1.points }
    }

    public var remainingShots: Int {
        max(Self.shotCount - shots.count, 0)
    }

    public static func distanceToPin(carryYards: Double, lateralYards: Double, targetYards: Double) -> Double {
        hypot(carryYards - targetYards, lateralYards)
    }

    public static func points(forDistance distance: Double) -> Int {
        if distance <= 3 { return 10 }
        if distance <= 8 { return 7 }
        if distance <= 15 { return 5 }
        if distance <= 25 { return 3 }
        return 1
    }

    @discardableResult
    public mutating func record(carryYards: Double, lateralYards: Double) -> ClosestToPinShot? {
        guard !isComplete else { return nil }
        let target = currentTargetYards
        let distance = Self.distanceToPin(
            carryYards: carryYards,
            lateralYards: lateralYards,
            targetYards: target
        )
        let continued = distance <= Self.streakRadiusYards
        if continued {
            streak += 1
            bestStreak = max(bestStreak, streak)
        } else {
            streak = 0
        }
        let shot = ClosestToPinShot(
            targetYards: target,
            carryYards: carryYards,
            lateralYards: lateralYards,
            distanceToPinYards: distance,
            points: Self.points(forDistance: distance),
            continuedStreak: continued
        )
        shots.append(shot)
        return shot
    }
}
