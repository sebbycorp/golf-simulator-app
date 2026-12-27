import XCTest
@testable import GolfCore

final class LandingMapTests: XCTestCase {
    func testGreenOnTheTargetLine() {
        XCTAssertEqual(LandingMap.surface(carryYards: 150, lateralYards: 0), .green)
    }

    func testBunkerToTheRight() {
        XCTAssertEqual(LandingMap.surface(carryYards: 150, lateralYards: 16), .bunker)
    }

    func testFairwayInsideEighteenYards() {
        XCTAssertEqual(LandingMap.surface(carryYards: 120, lateralYards: 10), .fairway)
    }

    func testRoughOutsideTheFairway() {
        XCTAssertEqual(LandingMap.surface(carryYards: 120, lateralYards: 25), .rough)
    }

    func testPastTheSceneIsRough() {
        XCTAssertEqual(LandingMap.surface(carryYards: 320, lateralYards: 0), .rough)
    }
}
