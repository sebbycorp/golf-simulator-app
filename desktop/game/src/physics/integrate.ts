import { airDensity, airViscosity, CALM_AIR, windVelocity, type Atmosphere } from './atmosphere'
import { G, hypot3 } from './units'

export interface Vec3 {
  x: number
  y: number
  z: number
}

export interface TrajectoryPoint {
  t: number
  x: number
  y: number
  z: number
}

export interface AeroParams {
  mass: number
  radius: number
  dragCd: number
  liftCl: number
  liftSpinScale?: number
  spinRadPerSec: number
  sidespinRadPerSec?: number
  atmosphere?: Atmosphere
  dragCrisis?: boolean
  dt?: number
  maxSteps?: number
  onStep?: (pos: Vec3, vel: Vec3, prev: Vec3) => { pos: Vec3; vel: Vec3 } | null
}

export interface FlightSample {
  trajectory: TrajectoryPoint[]
  apexMeters: number
  landing: TrajectoryPoint
  landingVelocity: Vec3
  flightTime: number
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  }
}

function normalize(v: Vec3): Vec3 {
  const length = Math.max(hypot3(v.x, v.y, v.z), 1e-6)
  return { x: v.x / length, y: v.y / length, z: v.z / length }
}

export function golfDragCoefficient(speed: number, radius: number, atmosphere: Atmosphere): number {
  const rho = airDensity(atmosphere)
  const reynolds = (rho * speed * radius * 2) / airViscosity(atmosphere.temperatureC)
  const crisis = 1 / (1 + Math.exp((reynolds - 118000) / 7000))
  return 0.146 + 0.16 * crisis
}

export function baseballDragCoefficient(speed: number): number {
  const mph = speed / 0.44704
  if (mph > 95) return 0.30
  if (mph < 55) return 0.42
  return 0.42 - ((mph - 55) / 40) * 0.12
}

function accel(v: Vec3, params: AeroParams): Vec3 {
  const atmosphere = params.atmosphere ?? CALM_AIR
  const wind = windVelocity(atmosphere)
  const rel = { x: v.x - wind.x, y: v.y - wind.y, z: v.z - wind.z }
  const speed = Math.max(hypot3(rel.x, rel.y, rel.z), 0.001)
  const rho = airDensity(atmosphere)
  const rhoLift = 1.204
  const area = Math.PI * params.radius * params.radius
  const spinRate = Math.hypot(params.spinRadPerSec, params.sidespinRadPerSec ?? 0)
  const spinDrag = params.mass > 0.1 ? 0 : Math.min(0.14, 0.28 * ((params.radius * spinRate) / speed))
  const cd = (params.dragCrisis === false
    ? params.dragCd
    : params.mass > 0.1
      ? baseballDragCoefficient(speed)
      : golfDragCoefficient(speed, params.radius, atmosphere)) + spinDrag
  const drag = 0.5 * rho * cd * area * speed * speed

  const horizontal = Math.hypot(rel.x, rel.z)
  const backAxis = horizontal > 1e-4
    ? { x: -rel.z / horizontal, y: 0, z: rel.x / horizontal }
    : { x: 0, y: 0, z: 1 }
  const backspin = params.spinRadPerSec
  const sidespin = params.sidespinRadPerSec ?? 0
  const omega = {
    x: backAxis.x * backspin,
    y: -sidespin,
    z: backAxis.z * backspin,
  }
  const magnus = cross(omega, rel)
  const magnusSpeed = hypot3(magnus.x, magnus.y, magnus.z)
  const spinRatio = (params.radius * hypot3(omega.x, omega.y, omega.z)) / speed
  const cl = Math.min((params.liftSpinScale ?? 1.15) * spinRatio, params.liftCl)
  const lift = magnusSpeed > 1e-6 ? 0.5 * rhoLift * cl * area * speed * speed : 0
  const liftDir = magnusSpeed > 1e-6 ? normalize(magnus) : { x: 0, y: 0, z: 0 }
  const invMass = 1 / params.mass

  return {
    x: -(drag * invMass) * (rel.x / speed) + liftDir.x * lift * invMass,
    y: -G - (drag * invMass) * (rel.y / speed) + liftDir.y * lift * invMass,
    z: -(drag * invMass) * (rel.z / speed) + liftDir.z * lift * invMass,
  }
}

export function integrateFlight(startVelocity: Vec3, params: AeroParams): FlightSample {
  const dt = params.dt ?? 0.003
  const maxSteps = params.maxSteps ?? 24_000
  let pos: Vec3 = { x: 0, y: 0.04, z: 0 }
  let vel: Vec3 = { ...startVelocity }
  const trajectory: TrajectoryPoint[] = [{ t: 0, ...pos }]
  let apexMeters = pos.y
  let time = 0
  let steps = 0

  while (steps < maxSteps) {
    steps += 1
    const a = accel(vel, params)
    const prev = { ...pos }
    vel = {
      x: vel.x + a.x * dt,
      y: vel.y + a.y * dt,
      z: vel.z + a.z * dt,
    }
    pos = {
      x: pos.x + vel.x * dt,
      y: pos.y + vel.y * dt,
      z: pos.z + vel.z * dt,
    }
    const hit = params.onStep?.(pos, vel, prev)
    if (hit) {
      pos = hit.pos
      vel = hit.vel
    }
    time += dt
    apexMeters = Math.max(apexMeters, pos.y)

    if (steps % 3 === 0) {
      trajectory.push({ t: time, x: pos.x, y: Math.max(pos.y, 0), z: pos.z })
    }

    if (pos.y <= 0 && steps > 2) {
      const fraction = prev.y / Math.max(prev.y - pos.y, 1e-6)
      pos = {
        x: pos.x - vel.x * dt * (1 - fraction),
        y: 0,
        z: pos.z - vel.z * dt * (1 - fraction),
      }
      const landing = { t: time, ...pos }
      trajectory.push(landing)
      return {
        trajectory,
        apexMeters,
        landing,
        landingVelocity: { ...vel },
        flightTime: time,
      }
    }
  }

  const landing = { t: time, x: pos.x, y: Math.max(pos.y, 0), z: pos.z }
  trajectory.push(landing)
  return {
    trajectory,
    apexMeters,
    landing,
    landingVelocity: { ...vel },
    flightTime: time,
  }
}

export function sampleTrajectory(points: TrajectoryPoint[], time: number): TrajectoryPoint {
  if (points.length === 0) {
    return { t: 0, x: 0, y: 0, z: 0 }
  }
  if (time <= points[0].t) return points[0]
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1]
    const next = points[i]
    if (time <= next.t) {
      const span = Math.max(next.t - prev.t, 1e-6)
      const u = (time - prev.t) / span
      return {
        t: time,
        x: prev.x + (next.x - prev.x) * u,
        y: prev.y + (next.y - prev.y) * u,
        z: prev.z + (next.z - prev.z) * u,
      }
    }
  }
  return points[points.length - 1]
}
