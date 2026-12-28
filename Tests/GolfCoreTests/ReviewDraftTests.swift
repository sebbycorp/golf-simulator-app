import XCTest
@testable import GolfCore

final class ReviewDraftTests: XCTestCase {
    func testEditedSpeedIsTheConfirmedValue() {
        var draft = ReviewDraft(
            estimate: .measured(ballSpeedMph: 120, startDirectionDegrees: 2, launchAngleDegrees: 18),
            cameraDistanceFeet: 10
        )
        draft.ballSpeedMph = 133
        draft.startDirectionDegrees = -4
        draft.launchAngleDegrees = 16
        let input = draft.confirmedInput()
        XCTAssertEqual(input.ballSpeedMph, 133)
        XCTAssertEqual(input.startDirectionDegrees, -4)
        XCTAssertEqual(input.launchAngleDegrees, 16)
    }

    func testDefaultLaunchAngleIsEighteen() {
        let draft = ReviewDraft(estimate: .failed, cameraDistanceFeet: 10)
        XCTAssertEqual(draft.launchAngleDegrees, 18)
        XCTAssertEqual(draft.club, .iron7)
        XCTAssertEqual(draft.spinRpm, Club.iron7.defaultSpinRpm)
    }

    func testChangingClubUpdatesLaunchAndSpin() {
        var draft = ReviewDraft(estimate: .failed, cameraDistanceFeet: 10)
        draft.applyClubDefaults(.driver)
        XCTAssertEqual(draft.launchAngleDegrees, Club.driver.defaultLaunchAngleDegrees)
        XCTAssertEqual(draft.spinRpm, Club.driver.defaultSpinRpm)
        XCTAssertEqual(draft.confirmedInput().club, .driver)
    }

    func testSlowSpeedIsOutsideANormalShot() {
        var draft = ReviewDraft(estimate: .failed, cameraDistanceFeet: 10)
        draft.ballSpeedMph = 20
        draft.startDirectionDegrees = 0
        XCTAssertTrue(draft.isOutsideNormalShot)
    }

    func testFailedEstimateFallsBackToClubNumbers() {
        let draft = ReviewDraft(estimate: .failed, cameraDistanceFeet: 7)
        XCTAssertTrue(draft.estimateFailed)
        XCTAssertEqual(draft.ballSpeedMph, Club.iron7.typicalBallSpeedMph)
        XCTAssertEqual(draft.startDirectionDegrees, 0)
        XCTAssertTrue(draft.canConfirm)
    }
}
