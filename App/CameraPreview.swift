import AVFoundation
import SwiftUI
import UIKit

struct CameraPreview: UIViewRepresentable {
    let session: AVCaptureSession

    func makeUIView(context: Context) -> PreviewView {
        let view = PreviewView()
        view.previewLayer.session = session
        view.previewLayer.videoGravity = .resizeAspectFill
        view.applyCurrentOrientation()
        return view
    }

    func updateUIView(_ uiView: PreviewView, context: Context) {
        uiView.previewLayer.session = session
        uiView.applyCurrentOrientation()
    }

    final class PreviewView: UIView {
        override class var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self }
        var previewLayer: AVCaptureVideoPreviewLayer { layer as! AVCaptureVideoPreviewLayer }

        override func layoutSubviews() {
            super.layoutSubviews()
            applyCurrentOrientation()
        }

        func applyCurrentOrientation() {
            guard let connection = previewLayer.connection else { return }
            let angle = PreviewView.rotationAngle()
            if connection.isVideoRotationAngleSupported(angle) {
                connection.videoRotationAngle = angle
            }
        }

        static func rotationAngle() -> CGFloat {
            let orientation = UIApplication.shared.connectedScenes
                .compactMap { $0 as? UIWindowScene }
                .first?
                .interfaceOrientation ?? .portrait
            switch orientation {
            case .landscapeLeft: return 180
            case .landscapeRight: return 0
            case .portraitUpsideDown: return 270
            default: return 90
            }
        }
    }
}

struct BallReticle: View {
    var locked: Bool = false

    var body: some View {
        ZStack {
            Circle()
                .stroke(locked ? Theme.comicGold : Color.white, lineWidth: 5)
                .frame(width: 92, height: 92)
            Circle()
                .stroke(Theme.comicInk, lineWidth: 3)
                .frame(width: 104, height: 104)
            Circle()
                .fill(locked ? Theme.comicGold : Color.white.opacity(0.9))
                .frame(width: 8, height: 8)
            Text("PLACE BALL HERE")
                .font(.system(size: 13, weight: .black, design: .rounded))
                .foregroundStyle(Theme.comicInk)
                .padding(.horizontal, 8)
                .padding(.vertical, 4)
                .background(Theme.comicGold, in: Capsule())
                .offset(y: 72)
        }
        .shadow(color: .black.opacity(0.45), radius: 2, y: 1)
        .accessibilityLabel("Place ball here")
    }
}
