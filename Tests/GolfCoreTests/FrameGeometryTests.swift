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
        // Ball moving up the portrait frame: buffer x increases after the 90° map.
        let samples = [
            BallSample(timeSeconds: 0.00, xPixels: 800, yPixels: 900),
            BallSample(timeSeconds: 0.02, xPixels: 1100, yPixels: 860)
        ]
        let estimate = ShotReader.estimatePortrait(
            samples: samples,
            cameraDistanceFeet: 10,
            bufferWidthPixels: 1920,
            bufferHeightPixels: 1080,
            transform: transform
        )
        guard case let .measured(speed, _) = estimate else {
            return XCTFail("Expected a measured portrait shot")
        }
        XCTAssertGreaterThan(speed, 20)
    }
}
