import Foundation

/// Which way the ball flies across a side-view (face-on) camera frame.
public enum HitterDirection: String, CaseIterable, Sendable, Codable, Identifiable {
    case leftToRight
    case rightToLeft

    public var id: String { rawValue }

    public var displayName: String {
        switch self {
        case .leftToRight: return "Left to Right"
        case .rightToLeft: return "Right to Left"
        }
    }

    public var shortName: String {
        switch self {
        case .leftToRight: return "L → R"
        case .rightToLeft: return "R → L"
        }
    }

    /// +1 when the ball travels toward increasing x in the upright frame.
    public var forwardSign: Double {
        self == .leftToRight ? 1 : -1
    }
}
