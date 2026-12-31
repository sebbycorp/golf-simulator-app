import Foundation

public enum DemoShot {
    /// Club-typical demo with a small deterministic wander so Simulator flights feel alive.
    public static func input(club: Club, shotIndex: Int = 0) -> ShotInput {
        let wobble = Double((shotIndex % 5) - 2) * 0.35
        let speedNudge = Double((shotIndex % 3) - 1) * 2.0
        return ShotInput(
            ballSpeedMph: demoSpeed(club) + speedNudge,
            startDirectionDegrees: wobble,
            launchAngleDegrees: demoLaunch(club),
            spinRpm: club.defaultSpinRpm,
            club: club
        )
    }

    public static func estimate(club: Club, shotIndex: Int = 0) -> ShotEstimate {
        let input = input(club: club, shotIndex: shotIndex)
        return .measured(
            ballSpeedMph: input.ballSpeedMph,
            startDirectionDegrees: input.startDirectionDegrees,
            launchAngleDegrees: input.launchAngleDegrees
        )
    }

    public static func demoSpeed(_ club: Club) -> Double {
        switch club {
        case .driver: return 168
        case .wood3: return 152
        case .iron5: return 136
        case .iron7: return 128
        case .iron9: return 118
        case .pitchingWedge: return 104
        case .sandWedge: return 90
        }
    }

    public static func demoLaunch(_ club: Club) -> Double {
        switch club {
        case .driver: return 13.5
        case .wood3: return 12.5
        default: return club.defaultLaunchAngleDegrees
        }
    }
}
