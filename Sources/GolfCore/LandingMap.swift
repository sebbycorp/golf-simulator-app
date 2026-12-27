public enum LandingMap {
    public static let lengthYards = 300.0
    public static let widthYards = 80.0

    public static func surface(carryYards: Double, lateralYards: Double) -> LandingSurface {
        if carryYards > lengthYards || abs(lateralYards) > widthYards / 2 {
            return .rough
        }
        if carryYards >= 140, carryYards <= 165, abs(lateralYards) <= 12 {
            return .green
        }
        if carryYards >= 145, carryYards <= 160, lateralYards >= 13, lateralYards <= 22 {
            return .bunker
        }
        if abs(lateralYards) <= 18 {
            return .fairway
        }
        return .rough
    }

    public static func displayPoint(carryYards: Double, lateralYards: Double) -> (carry: Double, lateral: Double) {
        let carry = min(max(carryYards, 0), lengthYards)
        let lateral = min(max(lateralYards, -widthYards / 2), widthYards / 2)
        return (carry, lateral)
    }
}
