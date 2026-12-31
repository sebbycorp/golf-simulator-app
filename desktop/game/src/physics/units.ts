export const MPH_TO_MPS = 0.44704
export const MPS_TO_MPH = 1 / MPH_TO_MPS
export const YARD_TO_M = 0.9144
export const M_TO_YARD = 1 / YARD_TO_M
export const FT_TO_M = 0.3048
export const M_TO_FT = 1 / FT_TO_M
export const G = 9.80665
export const RHO = 1.225

export function mphToMps(mph: number): number {
  return mph * MPH_TO_MPS
}

export function mpsToMph(mps: number): number {
  return mps * MPS_TO_MPH
}

export function metersToYards(m: number): number {
  return m * M_TO_YARD
}

export function yardsToMeters(yd: number): number {
  return yd * YARD_TO_M
}

export function metersToFeet(m: number): number {
  return m * M_TO_FT
}

export function feetToMeters(ft: number): number {
  return ft * FT_TO_M
}

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180
}

export function radToDeg(rad: number): number {
  return (rad * 180) / Math.PI
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function hypot3(x: number, y: number, z: number): number {
  return Math.hypot(x, y, z)
}
