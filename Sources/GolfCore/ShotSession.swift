import Foundation

public enum ShotSessionPhase: String, Equatable, Sendable {
    case waitingForBall
    case ready
    case inFlight
    case placeNewBall
}

public struct ShotSession: Equatable, Sendable {
    public var playerLabel: String
    public var shotNumber: Int
    public var phase: ShotSessionPhase

    public init(
        playerLabel: String = "Player 1",
        shotNumber: Int = 1,
        phase: ShotSessionPhase = .waitingForBall
    ) {
        self.playerLabel = playerLabel
        self.shotNumber = shotNumber
        self.phase = phase
    }

    public var counterBadge: String {
        "\(playerLabel.uppercased()) · SHOT \(shotNumber)"
    }

    public var prompt: String {
        switch phase {
        case .waitingForBall:
            return shotNumber == 1 ? "PLACE A BALL DOWN" : "PLACE A NEW BALL DOWN"
        case .ready:
            return "SHOT \(shotNumber) — BALL READY, SWING!"
        case .inFlight:
            return "TRACKING THE SHOT"
        case .placeNewBall:
            return "PLACE A NEW BALL DOWN"
        }
    }

    public mutating func ballBecameReady() {
        phase = .ready
    }

    public mutating func shotFired() {
        phase = .inFlight
    }

    public mutating func shotLanded() {
        phase = .placeNewBall
    }

    /// A newly settled ball after a completed shot arms the next swing.
    public mutating func newBallPlaced() {
        if phase == .placeNewBall {
            shotNumber += 1
        }
        phase = .ready
    }

    public mutating func prepareNextShotSlot() {
        if phase == .placeNewBall || phase == .inFlight {
            shotNumber += 1
        }
        phase = .waitingForBall
    }
}
