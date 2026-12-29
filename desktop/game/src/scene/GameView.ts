import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import type { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { sounds } from '../audio/sfx'
import { sampleTrajectory, type TrajectoryPoint } from '../physics/integrate'
import { metersToYards } from '../physics/units'
import type { SportMode } from '../protocol/messages'
import { animateBaseballWorld, buildBaseballWorld, updateScoreboard, type BaseballWorld } from './baseballWorld'
import { animateGolfWorld, buildGolfWorld, golfHeight, type GolfWorld } from './golfWorld'
import { applyHdri, getLibrary, loadAssets } from './assetLibrary'
import { clearGrassNearBall, dressBatter, dressGolfer, makeAthlete, makeGradePass, makeHeldBat, makeHeldClub, placeBatterBat, placeBatterHelmet, placeBatterNumber, placeGolferCap, poseBatterStance, poseGolferAddress, swingAthlete, type Athlete } from './fortniteLook'
import { sparkTexture } from './pbr'

export interface FlightPlayback {
  trajectory: TrajectoryPoint[]
  flightTime: number
  totalYards?: number
  marker?: string
  freezeAt?: number
  onLanded?: () => void
}

export interface BallRestState {
  ballY: number
  terrainY: number
  restYards: number
  totalYards: number
  mode: SportMode
}

export class GameView {
  readonly renderer: THREE.WebGLRenderer
  readonly camera: THREE.PerspectiveCamera
  private golf: GolfWorld
  private baseball: BaseballWorld
  private mode: SportMode = 'golf'
  private clock = new THREE.Clock()
  private playback: FlightPlayback | null = null
  private playTime = 0
  private playStartedAt = 0
  private playing = false
  private landed = false
  private frozen = false
  private raf = 0
  private fireworks: THREE.Points[] = []
  private confetti: THREE.Points | null = null
  private sparks: THREE.Points | null = null
  private fireworkMeshes: THREE.Mesh[] = []
  private capture = false
  private captureBounce = false
  private lookTarget = new THREE.Vector3(0, 3.4, 42)
  private sparkMap: THREE.CanvasTexture
  private readonly canvas: HTMLCanvasElement
  private composer: EffectComposer
  private bloom: UnrealBloomPass
  private grade: ShaderPass
  private quality: 'standard' | 'high' = 'standard'
  private renderPass: RenderPass
  private shockwave: THREE.Mesh | null = null
  private golfer: Athlete
  private batter: Athlete
  private golferSwinging = false
  private batterSwinging = false
  private ballShadow: THREE.Mesh
  private yardMarker: THREE.Sprite | null = null
  private landingFx: THREE.Object3D[] = []
  private holdUntil = 0
  private lastBallY = 1
  private apexTime = 0
  private landingTime = 0

  static async create(canvas: HTMLCanvasElement, onProgress: (ratio: number, label: string) => void): Promise<GameView> {
    await loadAssets(onProgress)
    return new GameView(canvas)
  }

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const capture = new URLSearchParams(window.location.search).get('capture')
    this.capture = capture === 'golf' || capture === 'baseball'
    this.captureBounce = capture === 'bounce'
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true })
    this.renderer.setPixelRatio(1)
    this.renderer.info.autoReset = false
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    const gl = this.renderer.getContext()
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info')
    const rendererName = debugInfo ? String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER))
    const software = /swiftshader|llvmpipe|software/i.test(rendererName)
    this.renderer.shadowMap.enabled = !software
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 1.18
    this.camera = new THREE.PerspectiveCamera(52, 16 / 9, 0.1, 980)
    this.golf = buildGolfWorld()
    this.baseball = buildBaseballWorld()
    const library = getLibrary()
    applyHdri(this.renderer, this.golf.scene, library.golfHdri)
    applyHdri(this.renderer, this.baseball.scene, library.derbyHdri)
    this.sparkMap = sparkTexture()
    this.renderPass = new RenderPass(this.golf.scene, this.camera)
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.16, 0.35, 0.94)
    this.composer = new EffectComposer(this.renderer)
    this.composer.addPass(this.renderPass)
    this.composer.addPass(this.bloom)
    this.composer.addPass(new OutputPass())
    this.grade = makeGradePass()
    this.composer.addPass(this.grade)
    this.golfer = makeAthlete(0)
    dressGolfer(this.golfer)
    this.batter = makeAthlete(2)
    dressBatter(this.batter)
    this.golf.scene.add(this.golfer.root)
    this.baseball.scene.add(this.batter.root)
    const club = makeHeldClub()
    const golferUnit = 1 / Math.max(this.golfer.root.scale.x, 0.0001)
    club.position.set(0.18 * golferUnit, 0.78 * golferUnit, 0.42 * golferUnit)
    club.scale.setScalar(1.05 * golferUnit)
    club.rotation.z = 0.55
    club.rotation.x = 0.85
    this.golfer.root.add(club)
    const bat = makeHeldBat()
    const batterUnit = 1 / Math.max(this.batter.root.scale.x, 0.0001)
    bat.scale.setScalar(1.2 * batterUnit)
    this.batter.root.add(bat)
    placeBatterBat(this.batter)
    this.ballShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.28, 24),
      new THREE.MeshBasicMaterial({ color: 0x102010, transparent: true, opacity: 0.38, depthWrite: false }),
    )
    this.ballShadow.rotation.x = -Math.PI / 2
    this.ballShadow.visible = false
    this.placeAthletes()
    this.resize()
    this.setMode('golf')
    this.loop = this.loop.bind(this)
    this.raf = requestAnimationFrame(this.loop)
  }

  setQuality(quality: 'standard' | 'high'): void {
    this.quality = quality
    this.applyLook()
  }

  setMode(mode: SportMode): void {
    this.mode = mode
    this.applyLook()
    this.stopFlight()
    this.landed = false
    this.holdUntil = 0
    this.activeScene().add(this.ballShadow)
    this.resetBall()
    this.resetCamera()
    this.baseball.celebrating = false
    this.renderPass.scene = this.activeScene()
  }

  private applyLook(): void {
    const high = this.quality === 'high'
    const baseball = this.mode === 'baseball'
    this.renderer.toneMappingExposure = high ? (baseball ? 0.94 : 0.96) : baseball ? 0.9 : 0.92
    this.bloom.strength = high ? (baseball ? 0.06 : 0.05) : baseball ? 0.04 : 0.035
    this.bloom.threshold = high ? 0.97 : 0.985
    this.bloom.radius = high ? 0.32 : 0.28
    this.grade.uniforms.uSat.value = high ? 1.1 : 1.06
    this.grade.uniforms.uContrast.value = high ? 1.14 : 1.12
    this.grade.uniforms.uCool.value = 1
    const scene = baseball ? this.baseball.scene : this.golf.scene
    scene.backgroundIntensity = high ? 0.98 : baseball ? 0.92 : 0.94
    scene.environmentIntensity = high ? 0.82 : baseball ? 0.74 : 0.76
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.near = high ? (baseball ? 200 : 210) : baseball ? 260 : 280
      scene.fog.far = high ? (baseball ? 720 : 760) : baseball ? 780 : 820
    }
  }

  setScoreboard(text: string, flash = ''): void {
    updateScoreboard(this.baseball.scoreboard, text, flash)
  }

  resize(): void {
    const width = this.canvas.clientWidth || window.innerWidth
    const height = this.canvas.clientHeight || window.innerHeight
    this.renderer.setSize(width, height, false)
    this.composer.setSize(width, height)
    this.bloom.setSize(width, height)
    this.camera.aspect = width / Math.max(height, 1)
    this.camera.updateProjectionMatrix()
  }

  play(playback: FlightPlayback): void {
    this.playback = playback
    this.playTime = 0
    this.playStartedAt = this.clock.elapsedTime
    this.playing = true
    this.landed = false
    this.frozen = false
    this.holdUntil = 0
    this.lastBallY = 1
    this.apexTime = playback.trajectory.reduce((best, point) => (point.y > best.y ? point : best), playback.trajectory[0]).t
    this.landingTime = playback.trajectory.find((point) => point.t > this.apexTime && point.y <= 0.02)?.t ?? playback.flightTime
    this.clearLandingFx()
    this.hideYardMarker()
    this.clearTracer()
    this.publishRest(null)
    this.resetCamera()
    this.burstSparks(this.mode === 'golf' ? 0x9be7ff : 0xffb15a)
    this.spawnShockwave()
    swingAthlete(this.mode === 'golf' ? this.golfer : this.batter)
    if (this.mode === 'golf') {
      this.golferSwinging = true
      window.setTimeout(() => {
        this.golferSwinging = false
      }, 920)
    } else {
      this.batterSwinging = true
      window.setTimeout(() => {
        this.batterSwinging = false
      }, 920)
    }
  }

  ballMarker(): { x: number; z: number; mode: SportMode } {
    const ball = this.worldBall()
    return { x: ball.position.x, z: ball.position.z, mode: this.mode }
  }

  private placeAthletes(): void {
    const tee = golfHeight(0, 0)
    this.golfer.root.position.set(-1.55, tee + 0.46, -0.35)
    this.golfer.root.rotation.y = 0.15
    this.batter.root.position.set(-1.2, 0, -0.1)
    this.batter.root.rotation.y = 0.95
  }

  burstCelebration(): void {
    this.baseball.celebrating = true
    this.spawnBurst(0xffd638, 180, true, undefined, -18)
    this.spawnBurst(0xff5a4a, 150, true, undefined, 18)
    this.spawnBurst(0xffffff, 80, true, undefined, 0)
    this.spawnBurst(0x7af0ff, 90, false)
    this.spawnFireworkStreaks(-20, 0xffd638)
    this.spawnFireworkStreaks(20, 0xff5a4a)
  }

  dispose(): void {
    cancelAnimationFrame(this.raf)
    this.composer.dispose()
    this.renderer.dispose()
  }

  private worldBall(): THREE.Mesh {
    return this.mode === 'golf' ? this.golf.ball : this.baseball.ball
  }

  private worldTracer(): THREE.Group {
    return this.mode === 'golf' ? this.golf.tracer : this.baseball.tracer
  }

  private activeScene(): THREE.Scene {
    return this.mode === 'golf' ? this.golf.scene : this.baseball.scene
  }

  private resetBall(): void {
    const ball = this.worldBall()
    ball.scale.setScalar(1)
    if (this.mode === 'golf') ball.position.set(0, golfHeight(0, 0) + 0.48, 0.4)
    else ball.position.set(0, 0.98, 0.2)
    this.ballShadow.visible = false
    this.hideYardMarker()
    this.clearLandingFx()
    clearGrassNearBall(this.golf.grass, 0, 0, false)
    this.clearTracer()
  }

  private resetCamera(): void {
    if (this.mode === 'golf') {
      this.camera.position.set(-3.4, golfHeight(0, 0) + 2.05, -5.2)
      this.lookTarget.set(0.4, golfHeight(0, 0) + 1.15, 48)
      this.camera.lookAt(this.lookTarget)
    } else {
      this.camera.position.set(-4.15, 2.35, -5.35)
      this.lookTarget.set(0.15, 1.05, 10)
      this.camera.lookAt(this.lookTarget)
    }
  }

  private stopFlight(): void {
    this.playing = false
    this.playback = null
  }

  private groundY(point: TrajectoryPoint): number {
    return this.mode === 'golf' ? golfHeight(point.z, point.x) : 0
  }

  private placeBall(point: TrajectoryPoint): void {
    const ball = this.worldBall()
    const radius = this.mode === 'golf' ? 0.11 : 0.08
    const ground = this.groundY(point)
    ball.position.set(point.z, ground + Math.max(point.y, 0) + radius, point.x)
    const distance = this.camera.position.distanceTo(ball.position)
    const scale = Math.max(1, (distance * 0.016) / radius)
    ball.scale.setScalar(scale)
    ball.position.y = ground + Math.max(point.y, 0) + radius * scale
    ball.renderOrder = 4
    const material = ball.material as THREE.MeshPhysicalMaterial
    material.depthTest = true
    this.ballShadow.position.set(ball.position.x, ground + 0.03, ball.position.z)
    this.ballShadow.scale.setScalar(Math.max(1, scale * 0.9))
    this.ballShadow.visible = true
    if (this.mode === 'golf') clearGrassNearBall(this.golf.grass, ball.position.x, ball.position.z, true)
    if (this.lastBallY > 0.12 && point.y <= 0.04 && this.playTime >= this.landingTime - 0.05) {
      this.spawnLandingFx(ball.position, ground)
      sounds.bounce()
    }
    this.lastBallY = point.y
    const live = window as unknown as { __rangeShotLive?: { height: number; landed: boolean; resting: boolean } }
    live.__rangeShotLive = {
      height: point.y,
      landed: this.playTime >= this.landingTime,
      resting: this.landed,
    }
    if (this.yardMarker) {
      const dist = this.camera.position.distanceTo(ball.position)
      this.yardMarker.position.set(ball.position.x, ball.position.y + Math.max(1.6, dist * 0.045), ball.position.z)
      this.yardMarker.scale.set(Math.max(6.4, dist * 0.22), Math.max(2, dist * 0.07), 1)
    }
  }

  private spawnLandingFx(position: THREE.Vector3, ground: number): void {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.34, 28),
      new THREE.MeshBasicMaterial({
        color: 0xf4f7ea,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    )
    ring.rotation.x = -Math.PI / 2
    ring.position.set(position.x, ground + 0.04, position.z)
    ring.userData.life = 0.45
    ring.userData.kind = 'ring'
    this.activeScene().add(ring)
    this.landingFx.push(ring)

    const count = 46
    const positions = new Float32Array(count * 3)
    const velocities: THREE.Vector3[] = []
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = position.x
      positions[i * 3 + 1] = ground + 0.08
      positions[i * 3 + 2] = position.z
      velocities.push(new THREE.Vector3((Math.random() - 0.5) * 3.2, 1.2 + Math.random() * 2.2, (Math.random() - 0.5) * 3.2))
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    const puff = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        map: this.sparkMap,
        color: 0xf0e2c4,
        size: 1.7,
        transparent: true,
        depthWrite: false,
      }),
    )
    puff.userData.velocities = velocities
    puff.userData.life = 0.55
    puff.userData.kind = 'puff'
    this.activeScene().add(puff)
    this.landingFx.push(puff)
  }

  private tickLandingFx(dt: number): void {
    this.landingFx = this.landingFx.filter((fx) => {
      fx.userData.life -= dt
      if (fx.userData.kind === 'ring' && fx instanceof THREE.Mesh) {
        fx.scale.setScalar(1 + (0.45 - Math.max(fx.userData.life, 0)) * 6)
        const mat = fx.material as THREE.MeshBasicMaterial
        mat.opacity = Math.max(fx.userData.life, 0) * 1.8
      }
      if (fx.userData.kind === 'puff' && fx instanceof THREE.Points) {
        const positions = fx.geometry.getAttribute('position') as THREE.BufferAttribute
        const velocities = fx.userData.velocities as THREE.Vector3[]
        for (let i = 0; i < velocities.length; i += 1) {
          velocities[i].y -= 6 * dt
          positions.setXYZ(
            i,
            positions.getX(i) + velocities[i].x * dt,
            positions.getY(i) + velocities[i].y * dt,
            positions.getZ(i) + velocities[i].z * dt,
          )
        }
        positions.needsUpdate = true
        const mat = fx.material as THREE.PointsMaterial
        mat.opacity = Math.max(fx.userData.life, 0) * 1.6
      }
      if (fx.userData.life <= 0) {
        this.activeScene().remove(fx)
        if (fx instanceof THREE.Mesh || fx instanceof THREE.Points) fx.geometry.dispose()
        return false
      }
      return true
    })
  }

  private clearLandingFx(): void {
    for (const fx of this.landingFx) {
      this.golf.scene.remove(fx)
      this.baseball.scene.remove(fx)
    }
    this.landingFx = []
  }

  private showYardMarker(point: TrajectoryPoint): void {
    this.hideYardMarker()
    const label = this.playback?.marker ?? `${Math.round(this.playback?.totalYards ?? metersToYards(point.x))} YDS`
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 160
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.fillStyle = 'rgba(8, 18, 28, 0.82)'
    ctx.fillRect(16, 24, 480, 112)
    ctx.fillStyle = '#f7fbff'
    ctx.font = '700 72px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, 256, 82)
    const texture = new THREE.CanvasTexture(canvas)
    const marker = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }))
    const ball = this.worldBall()
    const dist = this.camera.position.distanceTo(ball.position)
    marker.scale.set(Math.max(6.4, dist * 0.22), Math.max(2, dist * 0.07), 1)
    marker.position.set(ball.position.x, ball.position.y + Math.max(1.6, dist * 0.045), ball.position.z)
    this.activeScene().add(marker)
    this.yardMarker = marker
  }

  private hideYardMarker(): void {
    if (!this.yardMarker) return
    this.golf.scene.remove(this.yardMarker)
    this.baseball.scene.remove(this.yardMarker)
    this.yardMarker = null
  }

  private publishRest(point: TrajectoryPoint | null): void {
    const host = window as unknown as { __rangeShotRest?: BallRestState | null }
    if (!point) {
      host.__rangeShotRest = null
      return
    }
    const ball = this.worldBall()
    host.__rangeShotRest = {
      ballY: ball.position.y,
      terrainY: this.groundY(point),
      restYards: metersToYards(Math.max(point.x, 0)),
      totalYards: this.playback?.totalYards ?? metersToYards(Math.max(point.x, 0)),
      mode: this.mode,
    }
  }

  private clearTracer(): void {
    const tracer = this.worldTracer()
    while (tracer.children.length) {
      const child = tracer.children[0]
      tracer.remove(child)
      if (child instanceof THREE.Mesh || child instanceof THREE.Points) child.geometry.dispose()
    }
  }

  private updateTracer(points: TrajectoryPoint[], time: number): void {
    const rolling = time >= this.landingTime
    const visible = points.filter((p) => p.t <= time && p.y >= 0 && (!rolling || time - p.t <= 0.7))
    if (visible.length < 3) return
    this.clearTracer()
    const raw = visible.map((p) => new THREE.Vector3(p.z, this.groundY(p) + p.y + 0.22, p.x))
    const curve = new THREE.CatmullRomCurve3(raw, false, 'centripetal', 0.35)
    const sampled = curve.getPoints(Math.min(180, Math.max(64, raw.length * 3)))
    const outer = this.mode === 'baseball' ? 0xff5a18 : 0x1ec8ff
    const mid = this.mode === 'baseball' ? 0xffb02a : 0x7af0ff
    const tubeCurve = new THREE.CatmullRomCurve3(sampled, false, 'centripetal', 0.2)
    this.worldTracer().add(this.energyTube(tubeCurve, this.mode === 'baseball' ? 0.85 : 0.28, outer, this.mode === 'baseball' ? 0.55 : 0.9))
    this.worldTracer().add(this.energyTube(tubeCurve, this.mode === 'baseball' ? 0.42 : 0.14, mid, this.mode === 'baseball' ? 0.85 : 1))
    this.worldTracer().add(this.energyTube(tubeCurve, this.mode === 'baseball' ? 0.16 : 0.06, 0xfffdf6, 1))
    if (this.mode === 'baseball') this.spawnTrailSparks(sampled)
  }

  private energyTube(curve: THREE.CatmullRomCurve3, radius: number, color: number, opacity: number): THREE.Mesh {
    const geometry = new THREE.TubeGeometry(curve, 140, radius, 12, false)
    return new THREE.Mesh(
      geometry,
      new THREE.MeshBasicMaterial({
        color,
        transparent: opacity < 1,
        opacity,
        depthWrite: false,
        blending: this.mode === 'golf' ? THREE.NormalBlending : THREE.AdditiveBlending,
      }),
    )
  }

  private spawnTrailSparks(points: THREE.Vector3[]): void {
    const count = Math.min(48, Math.floor(points.length / 3))
    const positions = new Float32Array(count * 3)
    for (let i = 0; i < count; i += 1) {
      const p = points[Math.floor((i / count) * (points.length - 1))]
      positions[i * 3] = p.x + (Math.random() - 0.5) * 0.45
      positions[i * 3 + 1] = p.y + (Math.random() - 0.5) * 0.35
      positions[i * 3 + 2] = p.z + (Math.random() - 0.5) * 0.45
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    const sparks = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        map: this.sparkMap,
        color: this.mode === 'golf' ? 0xb8f4ff : 0xffd27a,
        size: 0.62,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    )
    this.worldTracer().add(sparks)
  }

  private spawnShockwave(): void {
    if (this.shockwave) {
      this.activeScene().remove(this.shockwave)
      this.shockwave.geometry.dispose()
    }
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.4, 0.62, 48),
      new THREE.MeshBasicMaterial({
        color: this.mode === 'golf' ? 0xb8f4ff : 0xffc978,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    )
    ring.rotation.x = -Math.PI / 2
    ring.position.copy(this.worldBall().position)
    ring.position.y = Math.max(ring.position.y, 0.2)
    ring.userData.life = 0.45
    this.activeScene().add(ring)
    this.shockwave = ring
  }

  private followCamera(point: TrajectoryPoint, landing: boolean, dt: number): void {
    if (this.capture) {
      if (this.mode === 'golf') {
        this.camera.position.set(-3.5, golfHeight(0, 0) + 2.15, -5.0)
        this.lookTarget.set(0.3, Math.max(point.y * 0.16, 2.2), Math.min(point.x + 32, 100))
      } else {
        this.camera.position.set(8.5, 5.2, -9)
        this.lookTarget.set(-1.5, 9.5, 62)
      }
      this.camera.lookAt(this.lookTarget)
      return
    }
    const descending = this.playTime >= this.apexTime
    const grounded = landing || this.playTime >= this.landingTime || this.holdUntil > 0
    const behind = grounded ? 11 : descending ? 16 : this.mode === 'baseball' ? 26 : 24
    const height = grounded
      ? this.groundY(point) + 2.6
      : (this.mode === 'baseball' ? 11 : 8.4) + Math.min(point.y * 0.1, 5)
    const desired = new THREE.Vector3(
      point.z + (this.mode === 'baseball' ? 4 : 6),
      height,
      point.x - behind,
    )
    const look = new THREE.Vector3(
      point.z,
      this.groundY(point) + Math.max(point.y * (grounded ? 0.35 : 0.5), grounded ? 0.6 : 2.8),
      point.x + (grounded ? 2.5 : 14),
    )
    const damp = 1 - Math.exp(-dt * (grounded ? 7.5 : 4.2))
    const catchUp = this.camera.position.distanceTo(desired) > 16 ? Math.max(damp, 0.28) : damp
    this.camera.position.lerp(desired, catchUp)
    this.lookTarget.lerp(look, Math.max(damp, catchUp))
    this.camera.lookAt(this.lookTarget)
  }

  private burstSparks(color: number): void {
    this.spawnBurst(color, 64, false, this.sparks)
  }

  private spawnBurst(
    color: number,
    count: number,
    fireworks: boolean,
    replace?: THREE.Points | null,
    offsetX = 0,
  ): void {
    const positions = new Float32Array(count * 3)
    const velocities: THREE.Vector3[] = []
    const origin = fireworks
      ? new THREE.Vector3(offsetX * 1.6, 28, 74)
      : this.worldBall().position
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = origin.x
      positions[i * 3 + 1] = origin.y + (fireworks ? 0 : 0.4)
      positions[i * 3 + 2] = origin.z
      const theta = Math.random() * Math.PI * 2
      const phi = Math.random() * Math.PI
      const speed = fireworks ? 10 + Math.random() * 12 : 4 + Math.random() * 7
      velocities.push(
        new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta) * speed,
          Math.cos(phi) * speed * 0.7 + 4,
          Math.sin(phi) * Math.sin(theta) * speed,
        ),
      )
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    const points = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        map: this.sparkMap,
        color,
        size: fireworks ? 7.5 : 0.48,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    )
    points.userData.velocities = velocities
    points.userData.life = fireworks ? 2.4 : 0.9
    this.activeScene().add(points)
    if (replace !== undefined) this.sparks = points
    else if (fireworks) this.fireworks.push(points)
    else this.confetti = points
  }

  private spawnFireworkStreaks(offsetX: number, color: number): void {
    for (let i = 0; i < 18; i += 1) {
      const streak = new THREE.Mesh(
        new THREE.PlaneGeometry(0.1, 5.2),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.95,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        }),
      )
      const angle = (i / 18) * Math.PI * 2
      streak.position.set(offsetX * 1.6 + Math.cos(angle) * 2.2, 28 + Math.sin(angle) * 2.2, 74)
      streak.rotation.z = angle
      streak.userData.life = 1.4
      streak.userData.vx = Math.cos(angle) * 8
      streak.userData.vy = Math.sin(angle) * 8
      this.baseball.scene.add(streak)
      this.fireworkMeshes.push(streak)
    }
  }

  private tickBursts(dt: number): void {
    if (this.shockwave) {
      this.shockwave.userData.life -= dt
      const life = Math.max(this.shockwave.userData.life, 0)
      const scale = 1 + (0.45 - life) * 10
      this.shockwave.scale.setScalar(scale)
      const mat = this.shockwave.material as THREE.MeshBasicMaterial
      mat.opacity = life * 1.6
      if (life <= 0) {
        this.activeScene().remove(this.shockwave)
        this.shockwave.geometry.dispose()
        this.shockwave = null
      }
    }
    const bursts = [this.confetti, this.sparks, ...this.fireworks]
    for (const burst of bursts) {
      if (!burst) continue
      const positions = burst.geometry.getAttribute('position') as THREE.BufferAttribute
      const velocities = burst.userData.velocities as THREE.Vector3[]
      if (!(this.capture && this.frozen && this.fireworks.includes(burst))) burst.userData.life -= dt
      for (let i = 0; i < velocities.length; i += 1) {
        velocities[i].y -= 9.8 * dt
        positions.setXYZ(
          i,
          positions.getX(i) + velocities[i].x * dt,
          positions.getY(i) + velocities[i].y * dt,
          positions.getZ(i) + velocities[i].z * dt,
        )
      }
      positions.needsUpdate = true
      const mat = burst.material as THREE.PointsMaterial
      mat.opacity = Math.max(burst.userData.life, 0)
      if (burst.userData.life <= 0) {
        this.activeScene().remove(burst)
        burst.geometry.dispose()
        if (burst === this.confetti) this.confetti = null
        if (burst === this.sparks) this.sparks = null
        this.fireworks = this.fireworks.filter((item) => item !== burst)
      }
    }
    this.fireworkMeshes = this.fireworkMeshes.filter((mesh) => {
      if (!(this.capture && this.frozen)) mesh.userData.life -= dt
      mesh.position.x += mesh.userData.vx * dt
      mesh.position.y += mesh.userData.vy * dt
      mesh.userData.vy -= 6 * dt
      const mat = mesh.material as THREE.MeshBasicMaterial
      mat.opacity = Math.max(mesh.userData.life, 0)
      if (mesh.userData.life <= 0) {
        this.baseball.scene.remove(mesh)
        mesh.geometry.dispose()
        return false
      }
      return true
    })
  }

  private loop(): void {
    this.raf = requestAnimationFrame(this.loop)
    const dt = Math.min(this.clock.getDelta(), 0.05)
    const t = this.clock.elapsedTime
    if (this.mode === 'golf') {
      animateGolfWorld(this.golf, t)
      this.golfer.mixer.update(dt)
      if (this.golferSwinging) placeGolferCap(this.golfer)
      else poseGolferAddress(this.golfer)
    } else {
      animateBaseballWorld(this.baseball, t)
      this.batter.mixer.update(dt)
      if (this.batterSwinging) {
        placeBatterHelmet(this.batter)
        placeBatterNumber(this.batter)
      } else poseBatterStance(this.batter)
      placeBatterBat(this.batter)
    }

    if (this.playback && (this.playing || this.frozen)) {
      const duration = Math.max(this.playback.flightTime, 0.8)
      const playbackRate = duration / Math.min(Math.max(duration * 0.55, 2.6), 4.4)
      if (this.playing) this.playTime = (this.clock.elapsedTime - this.playStartedAt) * playbackRate
      const freezeAt = this.playback.freezeAt
      if (freezeAt !== undefined && this.playTime >= duration * freezeAt) {
        this.playTime = duration * freezeAt
        this.playing = false
        if (!this.frozen && this.mode === 'baseball' && this.capture) this.burstCelebration()
        this.frozen = true
      }
      const point = sampleTrajectory(this.playback.trajectory, Math.min(this.playTime, duration))
      this.placeBall(point)
      this.updateTracer(this.playback.trajectory, this.playTime)
      const landing = this.playTime >= this.landingTime
      this.followCamera(point, landing, dt)
      if (this.captureBounce && landing && point.y > 0.28 && !this.frozen) {
        this.playing = false
        this.frozen = true
        this.spawnLandingFx(this.worldBall().position, this.groundY(point))
      }
      if (this.playTime >= duration && !this.landed && freezeAt === undefined) {
        this.landed = true
        this.playing = false
        this.holdUntil = this.clock.elapsedTime + 2.4
        this.showYardMarker(point)
        this.publishRest(point)
      }
      if (this.landed && this.holdUntil > 0 && this.clock.elapsedTime >= this.holdUntil) {
        this.holdUntil = 0
        this.playback.onLanded?.()
      }
    } else if (this.landed && this.playback && this.holdUntil > 0) {
      const point = this.playback.trajectory[this.playback.trajectory.length - 1]
      this.placeBall(point)
      this.followCamera(point, true, dt)
      if (this.clock.elapsedTime >= this.holdUntil) {
        this.holdUntil = 0
        this.playback.onLanded?.()
      }
    }

    this.tickBursts(dt)
    this.tickLandingFx(dt)
    this.renderPass.scene = this.activeScene()
    this.renderer.info.reset()
    this.composer.render()
    const perf = window as unknown as { __rangeShotPerf?: { calls: number; triangles: number } }
    perf.__rangeShotPerf = {
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
    }
  }
}
