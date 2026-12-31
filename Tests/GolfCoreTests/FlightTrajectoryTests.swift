import XCTest
@testable import GolfCore

final class FlightTrajectoryTests: XCTestCase {
    func testTrajectoryStartsAtTheBallAndEndsOnTheGround() {
        let result = FlightModel.fly(ShotInput(ballSpeedMph: 140, startDirectionDegrees: 0, launchAngleDegrees: 18))
        XCTAssertGreaterThan(result.trajectory.count, 8)
        XCTAssertEqual(result.trajectory.first?.carryYards ?? -1, 0, accuracy: 0.01)
        XCTAssertEqual(result.trajectory.first?.heightYards ?? -1, 0, accuracy: 0.01)
        XCTAssertEqual(result.trajectory.last?.heightYards ?? -1, 0, accuracy: 0.05)
        XCTAssertEqual(result.trajectory.last?.carryYards ?? 0, result.carryYards, accuracy: 1.5)
    }

    func testCenteredShotLandsOnTheFairwayOrGreen() {
        let result = FlightModel.fly(ShotInput(ballSpeedMph: 120, startDirectionDegrees: 0.4, launchAngleDegrees: 18))
        XCTAssertLessThan(abs(result.lateralYards), 8)
        XCTAssertTrue(result.surface == .fairway || result.surface == .green)
    }

    func testApexIsAboveTheGround() {
        let result = FlightModel.fly(ShotInput(ballSpeedMph: 140, startDirectionDegrees: 0, launchAngleDegrees: 18))
        XCTAssertGreaterThan(result.apexYards, 8)
        let peak = result.trajectory.map(\.heightYards).max() ?? 0
        XCTAssertEqual(peak, result.apexYards, accuracy: 1.5)
    }

    func testTotalDistanceIncludesRoll() {
        let result = FlightModel.fly(
            ShotInput.fromClub(.driver, ballSpeedMph: 155, startDirectionDegrees: 0)
        )
        XCTAssertGreaterThan(result.rollYards, 4)
        XCTAssertGreaterThan(result.totalYards, result.carryYards)
    }

    func testSandWedgeRollsLessThanDriver() {
        let driver = FlightModel.fly(ShotInput.fromClub(.driver, ballSpeedMph: 150, startDirectionDegrees: 0))
        let wedge = FlightModel.fly(ShotInput.fromClub(.sandWedge, ballSpeedMph: 80, startDirectionDegrees: 0))
        XCTAssertGreaterThan(driver.rollYards, wedge.rollYards)
    }

    func testHigherSpinHoldsTheBallUp() {
        let low = FlightModel.fly(ShotInput(ballSpeedMph: 120, startDirectionDegrees: 0, launchAngleDegrees: 16, spinRpm: 2500))
        let high = FlightModel.fly(ShotInput(ballSpeedMph: 120, startDirectionDegrees: 0, launchAngleDegrees: 16, spinRpm: 8000))
        XCTAssertGreaterThan(high.apexYards, low.apexYards)
    }

    func testBunkerKillsRoll() {
        let fairway = RollModel.rollYards(horizontalSpeedMps: 30, club: .driver, surface: .fairway)
        let bunker = RollModel.rollYards(horizontalSpeedMps: 30, club: .driver, surface: .bunker)
        XCTAssertGreaterThan(fairway, bunker)
        XCTAssertLessThan(bunker, 3)
    }
}
