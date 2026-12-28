import Foundation

public enum RollModel {
    public static func surfaceFactor(_ surface: LandingSurface) -> Double {
        switch surface {
        case .green: return 0.42
        case .fairway: return 0.62
        case .rough: return 0.28
        case .bunker: return 0.06
        }
    }

    /// Estimate roll-out in yards from leftover horizontal speed at landing.
    public static func rollYards(
        horizontalSpeedMps: Double,
        club: Club,
        surface: LandingSurface
    ) -> Double {
        let speed = max(horizontalSpeedMps, 0)
        let meters = speed * club.rollFactor * surfaceFactor(surface) * 1.15
        return max(meters / 0.9144, 0)
    }

    public static func rolloutPoint(
        carryYards: Double,
        lateralYards: Double,
        rollYards: Double
    ) -> (carry: Double, lateral: Double) {
        let distance = hypot(carryYards, lateralYards)
        guard distance > 0.001 else {
            return (carryYards + rollYards, lateralYards)
        }
        let scale = (distance + rollYards) / distance
        return (carryYards * scale, lateralYards * scale)
    }
}
