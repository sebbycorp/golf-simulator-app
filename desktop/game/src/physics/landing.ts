import type { GolfClub, GolfSurface } from './golf'
import type { TrajectoryPoint, Vec3 } from './integrate'
import { metersToYards, radToDeg } from './units'

export type LandingSurface = GolfSurface | 'grass' | 'dirt'

export interface BounceRollInput {
  landing: TrajectoryPoint
  landingVelocity: Vec3
  surface: LandingSurface
  club?: GolfClub
  spinRpm?: number
}

export interface BounceRollResult {
  trajectory: TrajectoryPoint[]
  rest: TrajectoryPoint
  bounceCount: number
  restitution: number
  rollYards: number
}

const SURFACE_RESTITUTION: Record<LandingSurface, number> = {
  fairway: 0.42,
  tee: 0.38,
  green: 0.32,
  rough: 0.2,
  bunker: 0.07,
  grass: 0.4,
  dirt: 0.28,
}

const SURFACE_FRICTION: Record<LandingSurface, number> = {
  fairway: 6.4,
  tee: 6.8,
  green: 4.2,
  rough: 11.5,
  bunker: 18,
  grass: 7.2,
  dirt: 8.4,
}

export function descentAngleDeg(velocity: Vec3): number {
  const horizontal = Math.hypot(velocity.x, velocity.z)
  return radToDeg(Math.atan2(Math.abs(velocity.y), Math.max(horizontal, 1e-4)))
}

export function landingRestitution(input: {
  surface: LandingSurface
  descentAngleDeg: number
  spinRpm?: number
  club?: GolfClub
}): number {
  let restitution = SURFACE_RESTITUTION[input.surface]
  const steep = input.descentAngleDeg >= 40
  const highSpin = (input.spinRpm ?? 0) >= 7000
  const wedge = input.club === 'PW' || input.club === '7I'
  if (input.surface === 'green' && steep && highSpin) return 0.08
  if (steep && highSpin && wedge) return Math.min(restitution, 0.1)
  if (steep && highSpin) restitution *= 0.55
  else if (steep) restitution *= 0.78
  return restitution
}

export function simulateBounceRoll(input: BounceRollInput): BounceRollResult {
  const angle = descentAngleDeg(input.landingVelocity)
  const restitution = landingRestitution({
    surface: input.surface,
    descentAngleDeg: angle,
    spinRpm: input.spinRpm,
    club: input.club,
  })
  const friction = SURFACE_FRICTION[input.surface]
  const trajectory: TrajectoryPoint[] = [{ ...input.landing, y: 0 }]
  let x = input.landing.x
  let z = input.landing.z
  let vx = input.landingVelocity.x
  let vz = input.landingVelocity.z
  let vy = Math.abs(input.landingVelocity.y) * restitution
  let y = 0
  let t = input.landing.t
  let bounces = 0
  const dt = 0.016
  const maxHops = restitution < 0.16 ? 2 : 3
  const spin = input.spinRpm ?? 0

  if (input.surface === 'green' && spin >= 6500 && angle >= 38) {
    const check = Math.min(0.55, (spin - 5000) / 9000)
    vx *= 1 - check
    vz *= 1 - check
    if (spin >= 8500 && Math.hypot(vx, vz) < 8) {
      vx *= -0.18
      vz *= -0.18
    }
  }

  while (bounces < maxHops && trajectory.length < 360) {
    vy -= 9.80665 * dt
    x += vx * dt
    z += vz * dt
    y += vy * dt
    t += dt
    if (y <= 0 && vy <= 0) {
      y = 0
      bounces += 1
      vy = Math.abs(vy) * restitution * 0.72
      const bite = input.surface === 'green' ? 0.62 : input.surface === 'bunker' ? 0.35 : 0.78
      vx *= bite
      vz *= bite
      trajectory.push({ t, x, y: 0, z })
      if (vy <= 0.7) break
      continue
    }
    trajectory.push({ t, x, y: Math.max(y, 0), z })
  }

  y = 0
  let speed = Math.hypot(vx, vz)
  const rollFriction = input.surface === 'green' && spin >= 7000 ? friction + 1.8 : friction
  while (speed > 0.28 && trajectory.length < 900) {
    const drop = Math.min(speed, rollFriction * dt)
    const scale = (speed - drop) / speed
    vx *= scale
    vz *= scale
    speed = Math.hypot(vx, vz)
    x += vx * dt
    z += vz * dt
    t += dt
    trajectory.push({ t, x, y: 0, z })
  }

  const rest = trajectory[trajectory.length - 1]
  const carryYards = metersToYards(Math.max(input.landing.x, 0))
  const restYards = metersToYards(Math.max(rest.x, 0))
  return {
    trajectory,
    rest,
    bounceCount: bounces,
    restitution,
    rollYards: restYards - carryYards,
  }
}
