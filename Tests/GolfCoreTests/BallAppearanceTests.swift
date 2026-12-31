import XCTest
@testable import GolfCore

final class BallAppearanceTests: XCTestCase {
    func testYellowBallPopsAgainstADarkMat() {
        let yellow = ColorPixel(r: 236, g: 214, b: 42)
        let mat = ColorPixel(r: 28, g: 32, b: 30)
        XCTAssertTrue(BallAppearance.matches(yellow, mode: .yellow, signature: nil))
        XCTAssertFalse(BallAppearance.matches(mat, mode: .yellow, signature: nil))
        XCTAssertFalse(BallAppearance.matches(yellow, mode: .white, signature: nil))
    }

    func testWhiteBallMatchesWhiteMode() {
        let white = ColorPixel(r: 242, g: 240, b: 236)
        XCTAssertTrue(BallAppearance.matches(white, mode: .white, signature: nil))
        XCTAssertFalse(BallAppearance.matches(white, mode: .yellow, signature: nil))
    }

    func testCalibratedSignatureLocksAMarkedBall() {
        let marked = ColorPixel(r: 210, g: 64, b: 58)
        let signature = BallSignature(red: 208, green: 66, blue: 60)
        XCTAssertTrue(BallAppearance.matches(marked, mode: .calibrate, signature: signature))
        XCTAssertFalse(BallAppearance.matches(ColorPixel(r: 30, g: 30, b: 30), mode: .calibrate, signature: signature))
    }

    func testColorLockFindsAYellowBallOffCenterInTheZone() {
        var frame = ColorFrame(
            width: 80,
            height: 80,
            pixels: Array(repeating: ColorPixel(r: 24, g: 28, b: 26), count: 6400)
        )
        paint(&frame, x: 46, y: 38, radius: 3, color: ColorPixel(r: 240, g: 216, b: 36))
        let blob = BallDetector.lock(
            current: frame,
            seedX: 40,
            seedY: 40,
            searchRadius: 18,
            mode: .yellow,
            signature: nil
        )
        XCTAssertNotNil(blob)
        XCTAssertEqual(blob?.x ?? 0, 46, accuracy: 2)
        XCTAssertEqual(blob?.y ?? 0, 38, accuracy: 2)
    }

    func testSampledSignatureRoundTrips() {
        var frame = ColorFrame(
            width: 40,
            height: 40,
            pixels: Array(repeating: ColorPixel(r: 20, g: 20, b: 20), count: 1600)
        )
        paint(&frame, x: 20, y: 20, radius: 3, color: ColorPixel(r: 200, g: 70, b: 64))
        let signature = BallSignature.sample(frame: frame, x: 20, y: 20, radius: 3)
        XCTAssertNotNil(signature)
        XCTAssertEqual(signature?.red ?? 0, 200, accuracy: 8)
        let blob = BallDetector.lock(
            current: frame,
            seedX: 20,
            seedY: 20,
            searchRadius: 12,
            mode: .calibrate,
            signature: signature
        )
        XCTAssertNotNil(blob)
    }

    private func paint(_ frame: inout ColorFrame, x: Int, y: Int, radius: Int, color: ColorPixel) {
        for py in (y - radius)...(y + radius) {
            for px in (x - radius)...(x + radius) {
                guard px >= 0, py >= 0, px < frame.width, py < frame.height else { continue }
                if hypot(Double(px - x), Double(py - y)) <= Double(radius) {
                    frame.pixels[py * frame.width + px] = color
                }
            }
        }
    }
}
