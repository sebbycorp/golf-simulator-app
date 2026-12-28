import * as THREE from 'three'
import { sampleTrajectory, type TrajectoryPoint } from '../physics/integrate'
import type { SportMode } from '../protocol/messages'
import { GOLD, INK } from './comic'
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
  private golf: GolfWorld
  private baseball: BaseballWorld
  private mode: SportMode = 'golf'
  private clock = new THREE.Clock()
  private playback: FlightPlayback | null = null
  private playTime = 0
  private playing = false
  private landed = false
  private frozen = false
  private raf = 0
  private fireworks: THREE.Points | null = null
  private confetti: THREE.Points | null = null
  private readonly canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.1, 800)
    this.golf = buildGolfWorld()
    this.baseball = buildBaseballWorld()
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
  }

  setScoreboard(text: string): void {
    updateScoreboard(this.baseball.scoreboard, text)
  }

  resize(): void {
    const width = this.canvas.clientWidth || window.innerWidth
    const height = this.canvas.clientHeight || window.innerHeight
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / Math.max(height, 1)
    this.camera.updateProjectionMatrix()
  }

  play(playback: FlightPlayback): void {
    this.playback = playback
    this.playTime = 0
    this.playing = true
    this.landed = false
    this.frozen = false
    this.clearTracer()
    this.resetCamera()
  }

  burstCelebration(): void {
    this.spawnBurst(0xffd638, 180, true)
    this.spawnBurst(0xff5a4a, 140, false)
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
    if (this.mode === 'golf') ball.position.set(0, 0.28, 0.4)
    else ball.position.set(0, 0.95, 0.2)
    this.clearTracer()
  }

  private resetCamera(): void {
    if (this.mode === 'golf') {
      this.camera.position.set(14, 8.5, -14)
      this.camera.lookAt(0, 3.5, 42)
    } else {
      this.camera.position.set(18, 11, -18)
      this.camera.lookAt(0, 5.0, 72)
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
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose()
      }
    }
  }

  private updateTracer(points: TrajectoryPoint[], time: number): void {
    const visible = points.filter((p) => p.t <= time)
    if (visible.length < 2) return
    this.clearTracer()
    const stride = Math.max(Math.floor(visible.length / 36), 1)
    for (let i = stride; i < visible.length; i += stride) {
      const a = visible[i - stride]
      const b = visible[i]
      this.worldTracer().add(this.tracerSegment(a, b, 0.13, INK, true))
      this.worldTracer().add(this.tracerSegment(a, b, 0.08, GOLD))
    }
  }

  private tracerSegment(
    a: TrajectoryPoint,
    b: TrajectoryPoint,
    radius: number,
    color: number,
    outline = false,
  ): THREE.Mesh {
    const start = new THREE.Vector3(a.z, a.y + 0.2, a.x)
    const end = new THREE.Vector3(b.z, b.y + 0.2, b.x)
    const dir = new THREE.Vector3().subVectors(end, start)
    const length = Math.max(dir.length(), 0.05)
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, length, 6),
      new THREE.MeshBasicMaterial({ color, side: outline ? THREE.BackSide : THREE.FrontSide }),
    )
    mesh.position.copy(start).add(end).multiplyScalar(0.5)
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
    return mesh
  }

  private followCamera(point: TrajectoryPoint, landing: boolean): void {
    const behind = this.mode === 'baseball' ? (landing ? 55 : 34) : landing ? 34 : 30
    const height = (this.mode === 'baseball' ? (landing ? 22 : 14) : 11) + Math.min(point.y * 0.08, 4)
    const desired = new THREE.Vector3(point.z * 0.1 + 16, height, point.x - behind)
    this.camera.position.lerp(desired, 0.08)
    const look = new THREE.Vector3(
      point.z * 0.4,
      this.mode === 'baseball' && landing ? 12 : Math.max(point.y * 0.55, 2.5),
      point.x + (this.mode === 'baseball' ? 22 : 8),
    )
    this.camera.lookAt(look)
  }

  private spawnBurst(color: number, count: number, fireworks: boolean): void {
    const positions = new Float32Array(count * 3)
    const velocities: THREE.Vector3[] = []
    const origin = this.worldBall().position
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = origin.x
      positions[i * 3 + 1] = origin.y + 2
      positions[i * 3 + 2] = origin.z
      velocities.push(
        new THREE.Vector3((Math.random() - 0.5) * 18, Math.random() * 14 + 4, (Math.random() - 0.5) * 18),
      )
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    const points = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ color, size: fireworks ? 0.55 : 0.4, depthWrite: false }),
    )
    points.userData.velocities = velocities
    points.userData.life = 1.6
    this.activeScene().add(points)
    if (fireworks) this.fireworks = points
    else this.confetti = points
  }

  private tickBursts(dt: number): void {
    for (const burst of [this.fireworks, this.confetti]) {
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
      if (this.playing) this.playTime += dt * playbackRate
      const freezeAt = this.playback.freezeAt
      if (freezeAt !== undefined && this.playTime >= duration * freezeAt) {
        this.playTime = duration * freezeAt
        this.playing = false
        this.frozen = true
      }
      const point = sampleTrajectory(this.playback.trajectory, Math.min(this.playTime, duration))
      const ball = this.worldBall()
      ball.position.set(point.z, point.y + (this.mode === 'golf' ? 0.28 : 0.24), point.x)
      this.updateTracer(this.playback.trajectory, this.playTime)
      const landing = this.playTime >= duration * 0.82
      this.followCamera(point, landing)
      if (this.playTime >= duration && !this.landed && freezeAt === undefined) {
        this.landed = true
        this.playing = false
        this.playback.onLanded?.()
      }
    }

    this.tickBursts(dt)
    this.renderer.render(this.activeScene(), this.camera)
  }
}
