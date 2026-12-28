import Foundation

public enum ImpactDetector {
    public static func rms(_ samples: [Float]) -> Double {
        guard !samples.isEmpty else { return 0 }
        let sum = samples.reduce(0.0) { $0 + Double($1 * $1) }
        return sqrt(sum / Double(samples.count))
    }

    public static func isImpactSpike(recentRms: [Double], newRms: Double) -> Bool {
        guard newRms >= 0.045 else { return false }
        guard !recentRms.isEmpty else { return newRms >= 0.12 }
        let sorted = recentRms.sorted()
        let median = sorted[sorted.count / 2]
        let previous = recentRms.last ?? 0
        let aboveFloor = newRms >= max(0.08, median * 3.6)
        let sharpJump = newRms >= previous * 2.4
        return aboveFloor && sharpJump
    }
}
