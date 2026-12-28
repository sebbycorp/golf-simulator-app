import Foundation

public enum ShotCallout {
    public static func banner(
        result: FlightResult,
        pinDistanceYards: Double? = nil
    ) -> String {
        if let pinDistanceYards, pinDistanceYards <= 8 {
            return "PIN SEEKER!"
        }
        switch result.surface {
        case .green:
            return "ON THE GREEN!"
        case .bunker:
            return "SAND TRAP!"
        case .fairway:
            if abs(result.lateralYards) <= 4, result.carryYards >= 140 {
                return "PURE!"
            }
            return "FAIRWAY!"
        case .rough:
            return "IN THE ROUGH!"
        }
    }
}
