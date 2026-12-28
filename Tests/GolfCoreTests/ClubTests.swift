import XCTest
@testable import GolfCore

final class ClubTests: XCTestCase {
    func testEveryClubHasLaunchSpinAndRoll() {
        for club in Club.allCases {
            XCTAssertGreaterThan(club.defaultLaunchAngleDegrees, 8)
            XCTAssertLessThan(club.defaultLaunchAngleDegrees, 36)
            XCTAssertGreaterThan(club.defaultSpinRpm, 2000)
            XCTAssertGreaterThan(club.rollFactor, 0)
        }
    }

    func testDriverLaunchesLowerThanSandWedge() {
        XCTAssertLessThan(Club.driver.defaultLaunchAngleDegrees, Club.sandWedge.defaultLaunchAngleDegrees)
    }

    func testWedgeSpinsMoreThanDriver() {
        XCTAssertGreaterThan(Club.sandWedge.defaultSpinRpm, Club.driver.defaultSpinRpm)
    }

    func testDriverRollsMoreThanSandWedge() {
        XCTAssertGreaterThan(Club.driver.rollFactor, Club.sandWedge.rollFactor)
    }

    func testSevenIronKeepsEighteenDegreeLaunch() {
        XCTAssertEqual(Club.iron7.defaultLaunchAngleDegrees, 18)
    }
}
