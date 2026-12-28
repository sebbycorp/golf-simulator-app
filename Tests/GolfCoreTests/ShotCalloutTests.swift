import XCTest
@testable import GolfCore

final class ShotCalloutTests: XCTestCase {
    func testGreenLandingCallsTheGreen() {
        let result = FlightResult(
            carryYards: 150,
            lateralYards: 2,
            surface: .green,
            displayCarryYards: 150,
            displayLateralYards: 2
        )
        XCTAssertEqual(ShotCallout.banner(result: result), "ON THE GREEN!")
    }

    func testClosePinBeatsTheSurfaceBanner() {
        let result = FlightResult(
            carryYards: 148,
            lateralYards: 1,
            surface: .green,
            displayCarryYards: 148,
            displayLateralYards: 1
        )
        XCTAssertEqual(ShotCallout.banner(result: result, pinDistanceYards: 4), "PIN SEEKER!")
    }

    func testBunkerCallsSandTrap() {
        let result = FlightResult(
            carryYards: 150,
            lateralYards: 16,
            surface: .bunker,
            displayCarryYards: 150,
            displayLateralYards: 16
        )
        XCTAssertEqual(ShotCallout.banner(result: result), "SAND TRAP!")
    }
}
