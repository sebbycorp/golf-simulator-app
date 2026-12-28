import * as THREE from 'three'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { sampleTrajectory, type TrajectoryPoint } from '../physics/integrate'
import type { SportMode } from '../protocol/messages'
import { INK } from './comic'
import { animateBaseballWorld, buildBaseballWorld, updateScoreboard, type BaseballWorld } from './baseballWorld'
import { animateGolfWorld, buildGolfWorld, type GolfWorld } from './golfWorld'

export interface FlightPlayback {
  trajectory: TrajectoryPoint[]
  flightTime: number
  freezeAt?: number
  onLanded?: () => void
}

export class GameView {
  readonly renderer: THREE.WebGLRenderer
  readonly camera: THREE.PerspectiveCamera
  private composer: EffectComposer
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
  private fireworks: THREE.Points | null = null
  private confetti: THREE.Points | null = null
  private sparks: THREE.Points | null = null
  private capture = false
  private readonly canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.capture = new URLSearchParams(window.location.search).has('capture')
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    this.camera = new THREE.PerspectiveCamera(52, 16 / 9, 0.1, 900)
    this.golf = buildGolfWorld()
    this.baseball = buildBaseballWorld()
    this.composer = new EffectComposer(this.renderer)
    this.composer.addPass(new RenderPass(this.golf.scene, this.camera))
    this.composer.addPass(new UnrealBloomPass(new THREE.Vector2(1920, 1080), 0.28, 0.55, 0.82))
    this.resize()
    this.resetCamera()
    this.loop = this.loop.bind(this)
    this.raf = requestAnimationFrame(this.loop)
  }

  setMode(mode: SportMode): void {
    this.mode = mode
    this.stopFlight()
    this.resetBall()
    this.resetCamera()
    this.baseball.celebrating = false
    const renderPass = this.composer.passes[0] as RenderPass
    renderPass.scene = this.activeScene()
  }

  setScoreboard(text: string, flash = ''): void {
    updateScoreboard(this.baseball.scoreboard, text, flash)
  }

  resize(): void {
    const width = this.canvas.clientWidth || window.innerWidth
    const height = this.canvas.clientHeight || window.innerHeight
    this.renderer.setSize(width, height, false)
    this.composer.setSize(width, height)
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
    this.clearTracer()
    this.resetCamera()
    this.burstSparks(this.mode === 'golf' ? 0xffd638 : 0xfff1a0)
  }

  burstCelebration(): void {
    this.baseball.celebrating = true
    this.spawnBurst(0xffd638, 220, true, undefined, -18)
    this.spawnBurst(0xff5a4a, 180, true, undefined, 18)
    this.spawnBurst(0xffffff, 90, true, undefined, 0)
    this.spawnBurst(0xff9a2a, 120, false)
    for (const [x, color] of [
      [-22, 0xffd638],
      [22, 0xff5a4a],
    ] as Array<[number, number]>) {
      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(3.2, 0),
        new THREE.MeshBasicMaterial({ color }),
      )
      star.position.set(x, 36, 116)
      this.baseball.scene.add(star)
    }
  }

  dispose(): void {
    cancelAnimationFrame(this.raf)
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
    if (this.mode === 'golf') ball.position.set(0, 0.55, 0.4)
    else ball.position.set(0, 0.95, 0.2)
    this.clearTracer()
  }

  private resetCamera(): void {
    if (this.mode === 'golf') {
      this.camera.position.set(18, 11, -16)
      this.camera.lookAt(0, 4.2, 48)
    } else {
      this.camera.position.set(0, 14, -22)
      this.camera.lookAt(0, 6, 78)
    }
  }

  private stopFlight(): void {
    this.playing = false
    this.playback = null
  }

  private clearTracer(): void {
    const tracer = this.worldTracer()
    while (tracer.children.length) {
      const child = tracer.children[0]
      tracer.remove(child)
      if (child instanceof THREE.Mesh) child.geometry.dispose()
    }
  }

  private updateTracer(points: TrajectoryPoint[], time: number): void {
    const visible = points.filter((p) => p.t <= time && p.y >= 0)
    if (visible.length < 2) return
    this.clearTracer()
    const stride = Math.max(Math.floor(visible.length / 42), 1)
    for (let i = stride; i < visible.length; i += stride) {
      const a = visible[i - stride]
      const b = visible[i]
      const fade = i / visible.length
      const radius = 0.14 + fade * 0.32
      this.worldTracer().add(this.tracerSegment(a, b, radius + 0.08, INK, true))
      this.worldTracer().add(this.tracerSegment(a, b, radius, this.mode === 'baseball' ? 0xff7a1a : 0xffc43a))
      this.worldTracer().add(this.tracerSegment(a, b, radius * 0.42, 0xfff6c8))
      if (i % (stride * 2) === 0) {
        const spark = new THREE.Mesh(
          new THREE.SphereGeometry(0.12 + fade * 0.1, 6, 5),
          new THREE.MeshBasicMaterial({ color: 0xfff1a0 }),
        )
        spark.position.set(b.z, b.y + 0.4, b.x)
        this.worldTracer().add(spark)
      }
    }
  }

  private tracerSegment(
    a: TrajectoryPoint,
    b: TrajectoryPoint,
    radius: number,
    color: number,
    outline = false,
  ): THREE.Mesh {
    const start = new THREE.Vector3(a.z, a.y + 0.28, a.x)
    const end = new THREE.Vector3(b.z, b.y + 0.28, b.x)
    const dir = new THREE.Vector3().subVectors(end, start)
    const length = Math.max(dir.length(), 0.05)
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius * 0.72, radius, length, 7),
      new THREE.MeshBasicMaterial({ color, side: outline ? THREE.BackSide : THREE.FrontSide }),
    )
    mesh.position.copy(start).add(end).multiplyScalar(0.5)
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
    return mesh
  }

  private followCamera(point: TrajectoryPoint, landing: boolean): void {
    if (this.capture) {
      if (this.mode === 'golf') {
        this.camera.position.set(24, 14, Math.max(point.x - 58, -20))
        this.camera.lookAt(point.z * 0.25, Math.max(point.y * 0.55, 6), point.x)
      } else {
        this.camera.position.set(6, 15, -16)
        this.camera.lookAt(0, 10, 92)
      }
      return
    }
    const behind = this.mode === 'baseball' ? 28 : landing ? 32 : 26
    const height = (this.mode === 'baseball' ? 12 : 10) + Math.min(point.y * 0.1, 5)
    const desired = new THREE.Vector3(
      this.mode === 'baseball' ? 6 : point.z * 0.12 + 14,
      height,
      point.x - behind,
    )
    this.camera.position.lerp(desired, 0.08)
    const look = new THREE.Vector3(point.z * 0.35, Math.max(point.y * 0.5, 2.8), point.x + 14)
    this.camera.lookAt(look)
  }

  private burstSparks(color: number): void {
    this.spawnBurst(color, 70, false, this.sparks)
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
      ? new THREE.Vector3(offsetX, 34, 118)
      : this.worldBall().position
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = origin.x
      positions[i * 3 + 1] = origin.y + (fireworks ? 0 : 0.4)
      positions[i * 3 + 2] = origin.z
      velocities.push(
        new THREE.Vector3((Math.random() - 0.5) * (fireworks ? 22 : 10), Math.random() * 16 + 4, (Math.random() - 0.5) * (fireworks ? 22 : 10)),
      )
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    const points = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ color, size: fireworks ? 2.4 : 0.38, depthWrite: false }),
    )
    points.userData.velocities = velocities
    points.userData.life = fireworks ? 2.2 : 0.9
    this.activeScene().add(points)
    if (replace !== undefined) this.sparks = points
    else if (fireworks) this.fireworks = points
    else this.confetti = points
  }

  private tickBursts(dt: number): void {
    for (const burst of [this.fireworks, this.confetti, this.sparks]) {
      if (!burst) continue
      const positions = burst.geometry.getAttribute('position') as THREE.BufferAttribute
      const velocities = burst.userData.velocities as THREE.Vector3[]
      burst.userData.life -= dt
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
      if (burst.userData.life <= 0) {
        this.activeScene().remove(burst)
        burst.geometry.dispose()
        if (burst === this.fireworks) this.fireworks = null
        if (burst === this.confetti) this.confetti = null
        if (burst === this.sparks) this.sparks = null
      }
    }
  }

  private loop(): void {
    this.raf = requestAnimationFrame(this.loop)
    const dt = Math.min(this.clock.getDelta(), 0.05)
    const t = this.clock.elapsedTime
    if (this.mode === 'golf') animateGolfWorld(this.golf, t)
    else animateBaseballWorld(this.baseball, t)

    if (this.playback && (this.playing || this.frozen)) {
      const duration = Math.max(this.playback.flightTime, 0.8)
      const playbackRate = duration / Math.min(Math.max(duration * 0.55, 2.6), 4.4)
      if (this.playing) this.playTime = (this.clock.elapsedTime - this.playStartedAt) * playbackRate
      const freezeAt = this.playback.freezeAt
      if (freezeAt !== undefined && this.playTime >= duration * freezeAt) {
        this.playTime = duration * freezeAt
        this.playing = false
        this.frozen = true
      }
      const point = sampleTrajectory(this.playback.trajectory, Math.min(this.playTime, duration))
      const ball = this.worldBall()
      ball.position.set(point.z, point.y + (this.mode === 'golf' ? 0.32 : 0.24), point.x)
      this.updateTracer(this.playback.trajectory, this.playTime)
      const landing = this.playTime >= duration * 0.82
      this.followCamera(point, landing)
      if (this.playTime >= duration && !this.landed && freezeAt === undefined) {
        this.landed = true
        this.playing = false
        this.burstSparks(0xf4f1e4)
        this.playback.onLanded?.()
      }
    }

    this.tickBursts(dt)
    this.composer.render()
  }
}
