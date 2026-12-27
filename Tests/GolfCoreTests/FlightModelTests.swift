import XCTest
@testable import GolfCore

final class FlightModelTests: XCTestCase {
    func testSameInputGivesTheSameCarry() {
        let input = ShotInput(ballSpeedMph: 140, startDirectionDegrees: 0, launchAngleDegrees: 18)
        let first = FlightModel.fly(input)
        let second = FlightModel.fly(input)
        XCTAssertEqual(first.carryYards, second.carryYards, accuracy: 0.001)
        XCTAssertEqual(first.lateralYards, second.lateralYards, accuracy: 0.001)
    }

    func testFasterBallCarriesFarther() {
        let slow = FlightModel.fly(ShotInput(ballSpeedMph: 110, startDirectionDegrees: 0, launchAngleDegrees: 18))
        let fast = FlightModel.fly(ShotInput(ballSpeedMph: 150, startDirectionDegrees: 0, launchAngleDegrees: 18))
        XCTAssertGreaterThan(fast.carryYards, slow.carryYards)
    }

    func testPositiveDirectionLandsRight() {
        let result = FlightModel.fly(ShotInput(ballSpeedMph: 140, startDirectionDegrees: 8, launchAngleDegrees: 18))
        XCTAssertGreaterThan(result.lateralYards, 0)
    }

    func testStraightShotStaysOnTheLine() {
        let result = FlightModel.fly(ShotInput(ballSpeedMph: 140, startDirectionDegrees: 0, launchAngleDegrees: 18))
        XCTAssertEqual(result.lateralYards, 0, accuracy: 0.01)
    }

    func testTypicalDriveLandsOnTheScene() {
        let result = FlightModel.fly(ShotInput(ballSpeedMph: 140, startDirectionDegrees: 0, launchAngleDegrees: 18))
        XCTAssertGreaterThan(result.carryYards, 80)
        XCTAssertLessThan(result.carryYards, 320)
    }
}
