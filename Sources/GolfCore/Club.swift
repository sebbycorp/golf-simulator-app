import Foundation

public enum Club: String, CaseIterable, Codable, Sendable, Identifiable {
    case driver
    case wood3
    case iron5
    case iron7
    case iron9
    case pitchingWedge
    case sandWedge

    public var id: String { rawValue }

    public var displayName: String {
        switch self {
        case .driver: return "Driver"
        case .wood3: return "3-Wood"
        case .iron5: return "5-Iron"
        case .iron7: return "7-Iron"
        case .iron9: return "9-Iron"
        case .pitchingWedge: return "PW"
        case .sandWedge: return "SW"
        }
    }

    public var shortName: String {
        switch self {
        case .driver: return "Dr"
        case .wood3: return "3W"
        case .iron5: return "5i"
        case .iron7: return "7i"
        case .iron9: return "9i"
        case .pitchingWedge: return "PW"
        case .sandWedge: return "SW"
        }
    }

    /// Typical launch angle in degrees for a flushed strike.
    public var defaultLaunchAngleDegrees: Double {
        switch self {
        case .driver: return 11
        case .wood3: return 10
        case .iron5: return 14
        case .iron7: return 18
        case .iron9: return 22
        case .pitchingWedge: return 26
        case .sandWedge: return 30
        }
    }

    /// Typical backspin in revolutions per minute.
    public var defaultSpinRpm: Double {
        switch self {
        case .driver: return 2600
        case .wood3: return 3600
        case .iron5: return 5000
        case .iron7: return 7000
        case .iron9: return 8500
        case .pitchingWedge: return 9500
        case .sandWedge: return 10500
        }
    }

    /// How much leftover speed becomes roll. Drivers release; wedges check up.
    public var rollFactor: Double {
        switch self {
        case .driver: return 1.00
        case .wood3: return 0.78
        case .iron5: return 0.48
        case .iron7: return 0.34
        case .iron9: return 0.22
        case .pitchingWedge: return 0.14
        case .sandWedge: return 0.07
        }
    }

    public var typicalBallSpeedMph: Double {
        switch self {
        case .driver: return 150
        case .wood3: return 135
        case .iron5: return 120
        case .iron7: return 110
        case .iron9: return 100
        case .pitchingWedge: return 90
        case .sandWedge: return 75
        }
    }
}
