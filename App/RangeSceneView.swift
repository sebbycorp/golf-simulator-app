import GolfCore
import SceneKit
import SwiftUI
import UIKit

struct RangeSceneView: UIViewRepresentable {
    let result: FlightResult
    var pinYards: Double = 152
    var onLanded: (() -> Void)?

    func makeUIView(context: Context) -> SCNView {
        let view = SCNView()
        view.scene = ComicRangeScene.build(pinYards: pinYards)
        view.backgroundColor = UIColor(red: 0.33, green: 0.72, blue: 0.98, alpha: 1)
        view.antialiasingMode = .multisampling4X
        view.autoenablesDefaultLighting = false
        view.isPlaying = true
        context.coordinator.attach(view: view, result: result, pinYards: pinYards, onLanded: onLanded)
        return view
    }

    func updateUIView(_ uiView: SCNView, context: Context) {
        context.coordinator.attach(view: uiView, result: result, pinYards: pinYards, onLanded: onLanded)
    }

    func makeCoordinator() -> Coordinator { Coordinator() }

    final class Coordinator {
        private var lastCarry: Double?
        private var displayLink: CADisplayLink?
        private weak var view: SCNView?
        private var result: FlightResult?
        private var startTime: CFTimeInterval = 0
        private var onLanded: (() -> Void)?
        private var landed = false

        func attach(view: SCNView, result: FlightResult, pinYards: Double, onLanded: (() -> Void)?) {
            self.view = view
            self.onLanded = onLanded
            if lastCarry == result.carryYards, self.result?.lateralYards == result.lateralYards {
                return
            }
            lastCarry = result.carryYards
            self.result = result
            landed = false
            ComicRangeScene.resetShot(in: view.scene, pinYards: pinYards)
            startTime = CACurrentMediaTime()
            displayLink?.invalidate()
            let link = CADisplayLink(target: self, selector: #selector(tick))
            link.add(to: .main, forMode: .common)
            displayLink = link
        }

        @objc private func tick() {
            guard let view, let scene = view.scene, let result else { return }
            let elapsed = CACurrentMediaTime() - startTime
            let flightDuration = max(result.trajectory.last?.timeSeconds ?? 4, 0.8)
            let playback = flightDuration / 3.2
            let t = min(elapsed * playback, flightDuration)
            ComicRangeScene.placeBall(in: scene, result: result, time: t)
            if t >= flightDuration, !landed {
                landed = true
                ComicRangeScene.land(in: scene, result: result)
                displayLink?.invalidate()
                onLanded?()
            }
        }

        deinit {
            displayLink?.invalidate()
        }
    }
}

enum ComicRangeScene {
    static func build(pinYards: Double) -> SCNScene {
        let scene = SCNScene()
        scene.background.contents = UIColor(red: 0.33, green: 0.72, blue: 0.98, alpha: 1)
        scene.fogStartDistance = 180
        scene.fogEndDistance = 340
        scene.fogColor = UIColor(red: 0.55, green: 0.82, blue: 0.98, alpha: 1)

        let ambient = SCNNode()
        ambient.light = SCNLight()
        ambient.light?.type = .ambient
        ambient.light?.intensity = 700
        ambient.light?.color = UIColor(white: 0.95, alpha: 1)
        scene.rootNode.addChildNode(ambient)

        let sun = SCNNode()
        sun.light = SCNLight()
        sun.light?.type = .directional
        sun.light?.intensity = 900
        sun.light?.color = UIColor(red: 1, green: 0.96, blue: 0.82, alpha: 1)
        sun.eulerAngles = SCNVector3(-0.9, 0.4, 0)
        scene.rootNode.addChildNode(sun)

        scene.rootNode.addChildNode(ground())
        scene.rootNode.addChildNode(fairway())
        scene.rootNode.addChildNode(green(pinYards: pinYards))
        scene.rootNode.addChildNode(bunker())
        scene.rootNode.addChildNode(teeBox())
        addYardage(to: scene.rootNode)
        addTrees(to: scene.rootNode)
        addClouds(to: scene.rootNode)
        scene.rootNode.addChildNode(flag(pinYards: pinYards))
        scene.rootNode.addChildNode(ballNode())
        scene.rootNode.addChildNode(tracerNode())

        let camera = SCNNode()
        camera.name = "camera"
        camera.camera = SCNCamera()
        camera.camera?.fieldOfView = 58
        camera.camera?.zFar = 500
        camera.position = SCNVector3(0, 4.2, 11)
        camera.look(at: SCNVector3(0, 2.4, -40))
        scene.rootNode.addChildNode(camera)

        return scene
    }

    static func resetShot(in scene: SCNScene?, pinYards: Double) {
        guard let scene else { return }
        scene.rootNode.childNode(withName: "ball", recursively: true)?.position = SCNVector3(0, 0.18, 0)
        scene.rootNode.childNode(withName: "tracer", recursively: true)?.geometry = SCNGeometry()
        scene.rootNode.childNode(withName: "puff", recursively: true)?.removeFromParentNode()
        if let flag = scene.rootNode.childNode(withName: "flag", recursively: true) {
            flag.position = SCNVector3(0, 0, Float(-pinYards))
        }
        if let green = scene.rootNode.childNode(withName: "green", recursively: true) {
            green.position = SCNVector3(0, 0.04, Float(-pinYards))
        }
    }

    static func placeBall(in scene: SCNScene, result: FlightResult, time: Double) {
        guard let ball = scene.rootNode.childNode(withName: "ball", recursively: true) else { return }
        let point = sample(result.trajectory, time: time)
        ball.position = SCNVector3(Float(point.lateralYards), Float(point.heightYards) + 0.18, Float(-point.carryYards))
        updateTracer(in: scene, result: result, time: time)
        if let camera = scene.rootNode.childNode(withName: "camera", recursively: true) {
            let follow = Float(-min(point.carryYards * 0.18, 28))
            camera.position = SCNVector3(Float(point.lateralYards) * 0.15, 4.2 + Float(point.heightYards) * 0.08, 11 + follow)
            camera.look(at: SCNVector3(Float(point.lateralYards) * 0.3, 1.6 + Float(point.heightYards) * 0.2, Float(-point.carryYards) - 18))
        }
    }

    static func land(in scene: SCNScene, result: FlightResult) {
        guard let ball = scene.rootNode.childNode(withName: "ball", recursively: true) else { return }
        let rest = SCNVector3(
            Float(result.displayLateralYards),
            0.18,
            Float(-result.displayCarryYards)
        )
        ball.runAction(.move(to: rest, duration: 0.45))
        let puff = landingPuff(surface: result.surface)
        puff.position = rest
        scene.rootNode.addChildNode(puff)
    }

    private static func sample(_ points: [TrajectoryPoint], time: Double) -> TrajectoryPoint {
        guard let first = points.first else {
            return TrajectoryPoint(timeSeconds: 0, carryYards: 0, heightYards: 0, lateralYards: 0)
        }
        if time <= first.timeSeconds { return first }
        for index in 1..<points.count {
            let previous = points[index - 1]
            let next = points[index]
            if time <= next.timeSeconds {
                let span = max(next.timeSeconds - previous.timeSeconds, 0.0001)
                let u = (time - previous.timeSeconds) / span
                return TrajectoryPoint(
                    timeSeconds: time,
                    carryYards: previous.carryYards + (next.carryYards - previous.carryYards) * u,
                    heightYards: previous.heightYards + (next.heightYards - previous.heightYards) * u,
                    lateralYards: previous.lateralYards + (next.lateralYards - previous.lateralYards) * u
                )
            }
        }
        return points.last ?? first
    }

    private static func updateTracer(in scene: SCNScene, result: FlightResult, time: Double) {
        let visible = result.trajectory.filter { $0.timeSeconds <= time }
        guard visible.count >= 2, let tracer = scene.rootNode.childNode(withName: "tracer", recursively: true) else { return }
        tracer.childNodes.forEach { $0.removeFromParentNode() }
        let gold = UIColor(red: 1, green: 0.86, blue: 0.18, alpha: 1)
        let ink = UIColor(red: 0.08, green: 0.07, blue: 0.10, alpha: 1)
        let strideBy = max(visible.count / 36, 1)
        var index = strideBy
        while index < visible.count {
            let start = visible[index - strideBy]
            let end = visible[index]
            let a = SCNVector3(Float(start.lateralYards), Float(start.heightYards) + 0.2, Float(-start.carryYards))
            let b = SCNVector3(Float(end.lateralYards), Float(end.heightYards) + 0.2, Float(-end.carryYards))
            tracer.addChildNode(tracerSegment(from: a, to: b, radius: 0.16, color: ink))
            tracer.addChildNode(tracerSegment(from: a, to: b, radius: 0.10, color: gold))
            index += strideBy
        }
    }

    private static func tracerSegment(from start: SCNVector3, to end: SCNVector3, radius: CGFloat, color: UIColor) -> SCNNode {
        let dx = end.x - start.x
        let dy = end.y - start.y
        let dz = end.z - start.z
        let length = CGFloat(sqrt(dx * dx + dy * dy + dz * dz))
        let cylinder = SCNCylinder(radius: radius, height: max(length, 0.05))
        let material = SCNMaterial()
        material.diffuse.contents = color
        material.emission.contents = color
        material.lightingModel = .constant
        cylinder.materials = [material]
        let node = SCNNode(geometry: cylinder)
        node.position = SCNVector3((start.x + end.x) / 2, (start.y + end.y) / 2, (start.z + end.z) / 2)
        node.look(at: end, up: SCNVector3(0, 1, 0), localFront: SCNVector3(0, 1, 0))
        return node
    }

    private static func ground() -> SCNNode {
        let plane = SCNPlane(width: 120, height: 340)
        plane.materials = [toon(UIColor(red: 0.10, green: 0.48, blue: 0.22, alpha: 1))]
        let node = SCNNode(geometry: plane)
        node.eulerAngles.x = -.pi / 2
        node.position = SCNVector3(0, 0, -150)
        return node
    }

    private static func fairway() -> SCNNode {
        let plane = SCNPlane(width: 36, height: 300)
        plane.cornerRadius = 8
        plane.materials = [toon(UIColor(red: 0.22, green: 0.78, blue: 0.32, alpha: 1))]
        let node = SCNNode(geometry: plane)
        node.eulerAngles.x = -.pi / 2
        node.position = SCNVector3(0, 0.02, -140)
        return outlined(node, scale: 1.01)
    }

    private static func green(pinYards: Double) -> SCNNode {
        let cylinder = SCNCylinder(radius: 12, height: 0.08)
        cylinder.materials = [toon(UIColor(red: 0.45, green: 0.92, blue: 0.38, alpha: 1))]
        let node = SCNNode(geometry: cylinder)
        node.name = "green"
        node.position = SCNVector3(0, 0.04, Float(-pinYards))
        return outlined(node, scale: 1.04)
    }

    private static func bunker() -> SCNNode {
        let cylinder = SCNCylinder(radius: 5.2, height: 0.1)
        cylinder.materials = [toon(UIColor(red: 0.98, green: 0.82, blue: 0.38, alpha: 1))]
        let node = SCNNode(geometry: cylinder)
        node.scale = SCNVector3(1.3, 1, 0.8)
        node.position = SCNVector3(17, 0.05, -152)
        return outlined(node, scale: 1.06)
    }

    private static func teeBox() -> SCNNode {
        let box = SCNBox(width: 6, height: 0.12, length: 4, chamferRadius: 0.2)
        box.materials = [toon(UIColor(red: 0.18, green: 0.62, blue: 0.28, alpha: 1))]
        let node = SCNNode(geometry: box)
        node.position = SCNVector3(0, 0.06, 1.2)
        return outlined(node, scale: 1.04)
    }

    private static func flag(pinYards: Double) -> SCNNode {
        let root = SCNNode()
        root.name = "flag"
        root.position = SCNVector3(0, 0, Float(-pinYards))

        let pole = SCNCylinder(radius: 0.08, height: 4.2)
        pole.materials = [toon(UIColor(white: 0.95, alpha: 1))]
        let poleNode = outlined(SCNNode(geometry: pole), scale: 1.18)
        poleNode.position = SCNVector3(0, 2.1, 0)
        root.addChildNode(poleNode)

        let cloth = SCNPlane(width: 1.8, height: 1.1)
        cloth.materials = [toon(UIColor(red: 0.95, green: 0.18, blue: 0.22, alpha: 1))]
        let flagNode = outlined(SCNNode(geometry: cloth), scale: 1.08)
        flagNode.position = SCNVector3(0.95, 3.5, 0)
        let wave = SCNAction.repeatForever(.sequence([
            .rotateBy(x: 0, y: 0.18, z: 0.08, duration: 0.35),
            .rotateBy(x: 0, y: -0.18, z: -0.08, duration: 0.35)
        ]))
        flagNode.runAction(wave)
        root.addChildNode(flagNode)
        return root
    }

    private static func addYardage(to root: SCNNode) {
        for yards in stride(from: 50, through: 250, by: 50) {
            let sign = SCNBox(width: 3.4, height: 1.6, length: 0.18, chamferRadius: 0.08)
            sign.materials = [toon(UIColor(red: 1, green: 0.97, blue: 0.86, alpha: 1))]
            let node = outlined(SCNNode(geometry: sign), scale: 1.08)
            node.position = SCNVector3(-16, 1.1, Float(-yards))

            let text = SCNText(string: "\(yards)", extrusionDepth: 0.12)
            text.font = UIFont.systemFont(ofSize: 1.1, weight: .black)
            text.materials = [toon(UIColor(red: 0.08, green: 0.07, blue: 0.10, alpha: 1))]
            let textNode = SCNNode(geometry: text)
            textNode.scale = SCNVector3(0.9, 0.9, 0.9)
            textNode.position = SCNVector3(-17.3, 0.7, Float(-yards) + 0.12)
            root.addChildNode(node)
            root.addChildNode(textNode)

            let paint = SCNPlane(width: 8, height: 1.4)
            paint.materials = [toon(UIColor(red: 1, green: 0.95, blue: 0.55, alpha: 1))]
            let stripe = SCNNode(geometry: paint)
            stripe.eulerAngles.x = -.pi / 2
            stripe.position = SCNVector3(0, 0.03, Float(-yards))
            root.addChildNode(stripe)
        }
    }

    private static func addTrees(to root: SCNNode) {
        let spots: [(Float, Float, Float)] = [
            (-28, -30, 1.1), (30, -48, 0.9), (-32, -90, 1.3), (34, -120, 1.0),
            (-30, -170, 1.2), (31, -200, 0.95), (-34, -240, 1.15), (29, -80, 1.05)
        ]
        for (index, spot) in spots.enumerated() {
            let tree = comicTree(scale: spot.2)
            tree.position = SCNVector3(spot.0, 0, spot.1)
            let sway = SCNAction.repeatForever(.sequence([
                .rotateBy(x: 0.03, y: 0, z: 0.04, duration: 1.1 + Double(index) * 0.05),
                .rotateBy(x: -0.03, y: 0, z: -0.04, duration: 1.1 + Double(index) * 0.05)
            ]))
            tree.runAction(sway)
            root.addChildNode(tree)
        }
    }

    private static func comicTree(scale: Float) -> SCNNode {
        let root = SCNNode()
        let trunk = SCNCylinder(radius: 0.35, height: 2.4)
        trunk.materials = [toon(UIColor(red: 0.45, green: 0.26, blue: 0.12, alpha: 1))]
        let trunkNode = outlined(SCNNode(geometry: trunk), scale: 1.12)
        trunkNode.position = SCNVector3(0, 1.2, 0)
        root.addChildNode(trunkNode)

        let canopy = SCNSphere(radius: 1.8)
        canopy.materials = [toon(UIColor(red: 0.16, green: 0.70, blue: 0.28, alpha: 1))]
        let canopyNode = outlined(SCNNode(geometry: canopy), scale: 1.08)
        canopyNode.position = SCNVector3(0, 3.1, 0)
        root.addChildNode(canopyNode)
        root.scale = SCNVector3(scale, scale, scale)
        return root
    }

    private static func addClouds(to root: SCNNode) {
        for i in 0..<5 {
            let cloud = comicCloud()
            cloud.position = SCNVector3(Float(-40 + i * 18), Float(18 + (i % 3) * 3), Float(-40 - i * 35))
            let drift = SCNAction.repeatForever(.sequence([
                .moveBy(x: 10, y: 0.4, z: 0, duration: 8 + Double(i)),
                .moveBy(x: -10, y: -0.4, z: 0, duration: 8 + Double(i))
            ]))
            cloud.runAction(drift)
            root.addChildNode(cloud)
        }
    }

    private static func comicCloud() -> SCNNode {
        let root = SCNNode()
        let offsets: [(Float, Float, Float)] = [(0, 0, 1.6), (1.4, 0.2, 1.2), (-1.3, 0.1, 1.3), (0.4, 0.7, 1.1)]
        for offset in offsets {
            let puff = SCNSphere(radius: CGFloat(offset.2))
            puff.materials = [toon(UIColor(white: 0.98, alpha: 1))]
            let node = outlined(SCNNode(geometry: puff), scale: 1.06)
            node.position = SCNVector3(offset.0, offset.1, 0)
            root.addChildNode(node)
        }
        return root
    }

    private static func ballNode() -> SCNNode {
        let sphere = SCNSphere(radius: 0.22)
        sphere.materials = [toon(UIColor.white)]
        let node = outlined(SCNNode(geometry: sphere), scale: 1.18)
        node.name = "ball"
        node.position = SCNVector3(0, 0.18, 0)
        return node
    }

    private static func tracerNode() -> SCNNode {
        let node = SCNNode()
        node.name = "tracer"
        return node
    }

    private static func landingPuff(surface: LandingSurface) -> SCNNode {
        let node = SCNNode()
        node.name = "puff"
        let particles = SCNParticleSystem()
        particles.birthRate = 180
        particles.emissionDuration = 0.18
        particles.particleLifeSpan = 0.7
        particles.spreadingAngle = 70
        particles.particleVelocity = 4
        particles.particleSize = surface == .green ? 0.28 : 0.38
        particles.blendMode = .alpha
        switch surface {
        case .bunker:
            particles.particleColor = UIColor(red: 0.98, green: 0.82, blue: 0.38, alpha: 1)
        case .green:
            particles.particleColor = UIColor(red: 1, green: 0.86, blue: 0.2, alpha: 1)
            particles.particleSize = 0.22
        case .rough:
            particles.particleColor = UIColor(red: 0.18, green: 0.55, blue: 0.22, alpha: 1)
        case .fairway:
            particles.particleColor = UIColor(red: 0.55, green: 0.9, blue: 0.4, alpha: 1)
        }
        node.addParticleSystem(particles)
        return node
    }

    private static func toon(_ color: UIColor) -> SCNMaterial {
        let material = SCNMaterial()
        material.diffuse.contents = color
        material.lightingModel = .lambert
        material.shaderModifiers = [
            .fragment: """
            float intensity = max(dot(_surface.normal, _light.direction), 0.0);
            float band = intensity > 0.62 ? 1.0 : (intensity > 0.28 ? 0.74 : 0.52);
            _output.color.rgb = _output.color.rgb * band;
            """
        ]
        return material
    }

    private static func outlined(_ node: SCNNode, scale: Float) -> SCNNode {
        let hull = node.clone()
        let ink = SCNMaterial()
        ink.diffuse.contents = UIColor(red: 0.08, green: 0.07, blue: 0.10, alpha: 1)
        ink.lightingModel = .constant
        ink.cullMode = .front
        hull.geometry = node.geometry?.copy() as? SCNGeometry
        hull.geometry?.materials = [ink]
        hull.scale = SCNVector3(scale, scale, scale)
        node.addChildNode(hull)
        return node
    }
}
