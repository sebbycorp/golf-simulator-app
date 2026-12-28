import AVFoundation
import SwiftUI

struct CameraPreview: UIViewRepresentable {
    let session: AVCaptureSession

    func makeUIView(context: Context) -> PreviewView {
        let view = PreviewView()
        view.previewLayer.session = session
        view.previewLayer.videoGravity = .resizeAspectFill
        view.applyPortrait()
        return view
    }

    func updateUIView(_ uiView: PreviewView, context: Context) {
        uiView.previewLayer.session = session
        uiView.applyPortrait()
    }

    final class PreviewView: UIView {
        override class var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self }
        var previewLayer: AVCaptureVideoPreviewLayer { layer as! AVCaptureVideoPreviewLayer }

        func applyPortrait() {
            guard let connection = previewLayer.connection else { return }
            if connection.isVideoRotationAngleSupported(90) {
                connection.videoRotationAngle = 90
            }
        }
    }
}

struct BallReticle: View {
    var body: some View {
        ZStack {
            Circle()
                .stroke(Theme.comicGold, lineWidth: 3)
                .frame(width: 54, height: 54)
            Circle()
                .stroke(Theme.comicInk, lineWidth: 2)
                .frame(width: 62, height: 62)
            Circle()
                .fill(Theme.comicGold)
                .frame(width: 6, height: 6)
        }
        .shadow(color: .black.opacity(0.45), radius: 2, y: 1)
        .accessibilityLabel("Place ball here")
    }
}
