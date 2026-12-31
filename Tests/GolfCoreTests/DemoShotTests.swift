import XCTest
@testable import GolfCore

final class DemoShotTests: XCTestCase {
    func testDemoDriverBombsDownTheFairway() {
        let input = DemoShot.input(club: .driver, shotIndex: 0)
        let flight = FlightModel.fly(input)
        XCTAssertGreaterThan(flight.carryYards, 180)
        XCTAssertLessThan(abs(flight.lateralYards), 12)
        XCTAssertGreaterThan(flight.apexYards, 10)
        XCTAssertEqual(ShotCallout.banner(result: flight), "BOMBED IT!")
    }

    func testDemoSevenIronProducesAReadableApex() {
        let flight = FlightModel.fly(DemoShot.input(club: .iron7))
        XCTAssertGreaterThan(flight.apexYards, 12)
        XCTAssertGreaterThan(flight.totalYards, flight.carryYards)
        XCTAssertTrue(flight.surface == .fairway || flight.surface == .green)
    }

    func testDemoEstimateIsMeasuredClubNumbers() {
        let estimate = DemoShot.estimate(club: .sandWedge, shotIndex: 1)
        XCTAssertEqual(estimate.ballSpeedMph, DemoShot.demoSpeed(.sandWedge))
        XCTAssertEqual(estimate.launchAngleDegrees, Club.sandWedge.defaultLaunchAngleDegrees)
        XCTAssertFalse(estimate.isEstimated)
    }
}
