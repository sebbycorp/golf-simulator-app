import XCTest
@testable import GolfCore

final class ReviewDraftTests: XCTestCase {
    func testEditedSpeedIsTheConfirmedValue() {
        var draft = ReviewDraft(
            estimate: .measured(ballSpeedMph: 120, startDirectionDegrees: 2),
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
    }

    func testSlowSpeedIsOutsideANormalShot() {
        var draft = ReviewDraft(estimate: .failed, cameraDistanceFeet: 10)
        draft.ballSpeedMph = 20
        draft.startDirectionDegrees = 0
        XCTAssertTrue(draft.isOutsideNormalShot)
    }

    func testFailedEstimateNeedsManualNumbers() {
        let draft = ReviewDraft(estimate: .failed, cameraDistanceFeet: 10)
        XCTAssertTrue(draft.estimateFailed)
        XCTAssertNil(draft.ballSpeedMph)
    }
}
