import * as THREE from 'three'
import { sampleTrajectory, type TrajectoryPoint } from '../physics/integrate'
import type { SportMode } from '../protocol/messages'
import { sparkTexture } from './comic'
import { animateBaseballWorld, buildBaseballWorld, updateScoreboard, type BaseballWorld } from './baseballWorld'
import { animateGolfWorld, buildGolfWorld, golfHeight, type GolfWorld } from './golfWorld'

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
  private lookTarget = new THREE.Vector3(0, 3.4, 42)
  private sparkMap: THREE.CanvasTexture
  private readonly canvas: HTMLCanvasElement

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.capture = new URLSearchParams(window.location.search).has('capture')
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.toneMapping = THREE.NoToneMapping
    this.camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 980)
    this.golf = buildGolfWorld()
    this.baseball = buildBaseballWorld()
    this.sparkMap = sparkTexture()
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
  }

  setScoreboard(text: string, flash = ''): void {
    updateScoreboard(this.baseball.scoreboard, text, flash)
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
    this.playStartedAt = this.clock.elapsedTime
    this.playing = true
    this.landed = false
    this.frozen = false
    this.clearTracer()
    this.resetCamera()
    this.burstSparks(this.mode === 'golf' ? 0xffd638 : 0xfff1a0)
    this.spawnSpeedLines()
  }

  burstCelebration(): void {
    this.baseball.celebrating = true
    this.spawnBurst(0xffd638, 180, true, undefined, -18)
    this.spawnBurst(0xff5a4a, 150, true, undefined, 18)
    this.spawnBurst(0xffffff, 80, true, undefined, 0)
    this.spawnBurst(0xff9a2a, 90, false)
    this.spawnFireworkStreaks(-20, 0xffd638)
    this.spawnFireworkStreaks(20, 0xff5a4a)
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
    if (this.mode === 'golf') ball.position.set(0, golfHeight(0, 0) + 0.72, 0.4)
    else ball.position.set(0, 0.95, 0.2)
    this.clearTracer()
  }

  private resetCamera(): void {
    if (this.mode === 'golf') {
      this.camera.position.set(3.4, golfHeight(0, 0) + 2.55, -8.2)
      this.lookTarget.set(0, 2.8, 42)
      this.camera.lookAt(this.lookTarget)
    } else {
      this.camera.position.set(0, 6.8, -13)
      this.lookTarget.set(0, 5.2, 72)
      this.camera.lookAt(this.lookTarget)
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
      if (child instanceof THREE.Mesh || child instanceof THREE.Points) child.geometry.dispose()
    }
  }

  private updateTracer(points: TrajectoryPoint[], time: number): void {
    const visible = points.filter((p) => p.t <= time && p.y >= 0)
    if (visible.length < 3) return
    this.clearTracer()
    const raw = visible.map((p) => new THREE.Vector3(p.z, p.y + 0.28, p.x))
    const curve = new THREE.CatmullRomCurve3(raw, false, 'centripetal', 0.35)
    const sampled = curve.getPoints(Math.min(140, Math.max(48, raw.length * 2)))
    const outer = this.mode === 'baseball' ? 0xff4d1a : 0xffc43a
    const mid = this.mode === 'baseball' ? 0xffb020 : 0xffe27a
    this.worldTracer().add(this.taperedTube(sampled, 1.08, 0x141218, THREE.BackSide))
    this.worldTracer().add(this.taperedTube(sampled, 0.9, outer))
    this.worldTracer().add(this.taperedTube(sampled, 0.48, mid))
    this.worldTracer().add(this.taperedTube(sampled, 0.2, 0xfff8dc))
    this.spawnTrailSparks(sampled)
  }

  private taperedTube(
    points: THREE.Vector3[],
    radius: number,
    color: number,
    side: THREE.Side = THREE.FrontSide,
  ): THREE.Mesh {
    const radial = 10
    const positions: number[] = []
    const indices: number[] = []
    for (let i = 0; i < points.length; i += 1) {
      const prev = points[Math.max(0, i - 1)]
      const next = points[Math.min(points.length - 1, i + 1)]
      const dir = new THREE.Vector3().subVectors(next, prev)
      if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1)
      dir.normalize()
      const helper = Math.abs(dir.y) < 0.92 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0)
      const side = new THREE.Vector3().crossVectors(dir, helper).normalize()
      const up = new THREE.Vector3().crossVectors(side, dir).normalize()
      const t = i / Math.max(points.length - 1, 1)
      const r = radius * (0.18 + t * t * 0.82)
      for (let k = 0; k < radial; k += 1) {
        const a = (k / radial) * Math.PI * 2
        const offset = side.clone().multiplyScalar(Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r)
        const p = points[i].clone().add(offset)
        positions.push(p.x, p.y, p.z)
      }
      if (i < points.length - 1) {
        for (let k = 0; k < radial; k += 1) {
          const a = i * radial + k
          const b = i * radial + ((k + 1) % radial)
          const c = (i + 1) * radial + k
          const d = (i + 1) * radial + ((k + 1) % radial)
          indices.push(a, c, b, b, c, d)
        }
      }
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, side }))
  }

  private spawnTrailSparks(points: THREE.Vector3[]): void {
    const count = Math.min(36, Math.floor(points.length / 3))
    const positions = new Float32Array(count * 3)
    for (let i = 0; i < count; i += 1) {
      const p = points[Math.floor((i / count) * (points.length - 1))]
      positions[i * 3] = p.x + (Math.random() - 0.5) * 0.4
      positions[i * 3 + 1] = p.y + (Math.random() - 0.5) * 0.3
      positions[i * 3 + 2] = p.z + (Math.random() - 0.5) * 0.4
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    const sparks = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({
        map: this.sparkMap,
        color: 0xfff1a0,
        size: 0.55,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    )
    this.worldTracer().add(sparks)
  }

  private spawnSpeedLines(): void {
    const origin = this.worldBall().position
    for (let i = 0; i < 8; i += 1) {
      const line = new THREE.Mesh(
        new THREE.PlaneGeometry(0.08, 3.4 + (i % 3)),
        new THREE.MeshBasicMaterial({
          color: 0xfff6c8,
          transparent: true,
          opacity: 0.55,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      )
      line.position.set(origin.x + (i - 4) * 0.35, origin.y + 0.4, origin.z + 1.2)
      line.rotation.x = -0.4
      line.userData.life = 0.28
      this.worldTracer().add(line)
    }
  }

  private followCamera(point: TrajectoryPoint, landing: boolean, dt: number): void {
    if (this.capture) {
      if (this.mode === 'golf') {
        this.camera.position.set(3.8, golfHeight(0, 0) + 2.85, -8.6)
        this.lookTarget.set(point.z * 0.16, Math.max(point.y * 0.28, 3.2), Math.min(point.x + 28, 96))
      } else {
        this.camera.position.set(7.5, 5.6, -10)
        this.lookTarget.set(-1.5, 4.4, 64)
      }
      this.camera.lookAt(this.lookTarget)
      return
    }
    const behind = this.mode === 'baseball' ? 26 : landing ? 30 : 24
    const height = (this.mode === 'baseball' ? 11 : 8.4) + Math.min(point.y * 0.1, 5)
    const desired = new THREE.Vector3(
      this.mode === 'baseball' ? 5 : point.z * 0.12 + 10,
      height,
      point.x - behind,
    )
    const look = new THREE.Vector3(point.z * 0.35, Math.max(point.y * 0.5, 2.8), point.x + 14)
    const damp = 1 - Math.exp(-dt * 4.2)
    this.camera.position.lerp(desired, damp)
    this.lookTarget.lerp(look, damp)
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
      ? new THREE.Vector3(offsetX, 36, 122)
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
        size: fireworks ? 2.1 : 0.42,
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
    for (let i = 0; i < 16; i += 1) {
      const streak = new THREE.Mesh(
        new THREE.PlaneGeometry(0.12, 4.8),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }),
      )
      const angle = (i / 16) * Math.PI * 2
      streak.position.set(offsetX + Math.cos(angle) * 2.2, 36 + Math.sin(angle) * 2.2, 122)
      streak.rotation.z = angle
      streak.userData.life = 1.4
      streak.userData.vx = Math.cos(angle) * 8
      streak.userData.vy = Math.sin(angle) * 8
      this.baseball.scene.add(streak)
      this.fireworkMeshes.push(streak)
    }
  }

  private tickBursts(dt: number): void {
    const bursts = [this.confetti, this.sparks, ...this.fireworks]
    for (const burst of bursts) {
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
      mesh.userData.life -= dt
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
        if (!this.frozen && this.mode === 'baseball' && this.capture) this.burstCelebration()
        this.frozen = true
      }
      const point = sampleTrajectory(this.playback.trajectory, Math.min(this.playTime, duration))
      const ball = this.worldBall()
      ball.position.set(point.z, point.y + (this.mode === 'golf' ? 0.32 : 0.24), point.x)
      this.updateTracer(this.playback.trajectory, this.playTime)
      const landing = this.playTime >= duration * 0.82
      this.followCamera(point, landing, dt)
      if (this.playTime >= duration && !this.landed && freezeAt === undefined) {
        this.landed = true
        this.playing = false
        this.burstSparks(0xf4f1e4)
        this.playback.onLanded?.()
      }
    }

    this.tickBursts(dt)
    this.renderer.render(this.activeScene(), this.camera)
  }
}
