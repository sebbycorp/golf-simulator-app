import XCTest
@testable import GolfCore

final class FrameGeometryTests: XCTestCase {
    func testLandscapeKeepsBufferWidth() {
        let size = FrameGeometry.visualSize(bufferWidth: 1920, bufferHeight: 1080, transform: .identity)
        XCTAssertEqual(size.width, 1920)
        XCTAssertEqual(size.height, 1080)
    }

    func testPortraitUsesBufferHeightAsVisualWidth() {
        let transform = FrameGeometry.portraitTransform(bufferWidth: 1920, bufferHeight: 1080)
        XCTAssertTrue(transform.isPortrait)
        let size = FrameGeometry.visualSize(bufferWidth: 1920, bufferHeight: 1080, transform: transform)
        XCTAssertEqual(size.width, 1080)
        XCTAssertEqual(size.height, 1920)
    }

    func testPortraitMapsALandscapePixelIntoTheUprightFrame() {
        let transform = FrameGeometry.portraitTransform(bufferWidth: 1920, bufferHeight: 1080)
        let point = FrameGeometry.visualPoint(
            x: 100,
            y: 20,
            bufferWidth: 1920,
            bufferHeight: 1080,
            transform: transform
        )
        XCTAssertEqual(point.x, 1060, accuracy: 0.01)
        XCTAssertEqual(point.y, 100, accuracy: 0.01)
    }

    func testPortraitEstimateUsesVisualWidth() {
        let transform = FrameGeometry.portraitTransform(bufferWidth: 1920, bufferHeight: 1080)
        // Visual path left-to-right and rising. Portrait map: visualX = bufferHeight - bufferY, visualY = bufferX.
        let samples = [
            BallSample(timeSeconds: 0.00, xPixels: 1400, yPixels: 680),
            BallSample(timeSeconds: 0.01, xPixels: 1368, yPixels: 640),
            BallSample(timeSeconds: 0.02, xPixels: 1336, yPixels: 600)
        ]
        let estimate = ShotReader.estimatePortrait(
            samples: samples,
            cameraDistanceFeet: 7,
            bufferWidthPixels: 1920,
            bufferHeightPixels: 1080,
            transform: transform,
            hitterDirection: .leftToRight
        )
        guard case let .measured(speed, _, launch) = estimate else {
            return XCTFail("Expected a measured portrait side-view shot")
        }
        XCTAssertGreaterThan(speed, 20)
        XCTAssertGreaterThan(launch, 0)
    }
}
