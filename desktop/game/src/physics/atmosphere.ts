import { degToRad, mphToMps } from './units'

export interface Atmosphere {
  temperatureC: number
  altitudeM: number
  windSpeedMph: number
  windFromDeg: number
}

export const CALM_AIR: Atmosphere = {
  temperatureC: 20,
  altitudeM: 0,
  windSpeedMph: 0,
  windFromDeg: 0,
}

export function airDensity(atmosphere: Atmosphere): number {
  const temperatureK = atmosphere.temperatureC + 273.15
  const pressure = 101325 * (1 - 2.25577e-5 * atmosphere.altitudeM) ** 5.25588
  return pressure / (287.058 * temperatureK)
}

export function airViscosity(temperatureC: number): number {
  const temperatureK = temperatureC + 273.15
  return 1.458e-6 * temperatureK ** 1.5 / (temperatureK + 110.4)
}

/** Wind velocity in the shot frame: +x downrange, +z right. 0° is a headwind from the target. */
export function windVelocity(atmosphere: Atmosphere): { x: number; y: number; z: number } {
  const speed = mphToMps(Math.max(atmosphere.windSpeedMph, 0))
  const from = degToRad(atmosphere.windFromDeg)
  return {
    x: -speed * Math.cos(from),
    y: 0,
    z: -speed * Math.sin(from),
  }
}

export function windLabel(atmosphere: Atmosphere): string {
  const speed = Math.round(atmosphere.windSpeedMph)
  if (speed <= 0) return '0 MPH · CALM'
  const from = ((atmosphere.windFromDeg % 360) + 360) % 360
  const names = ['HEAD', 'FROM R', 'TAIL', 'FROM L']
  const sector = Math.round(from / 90) % 4
  return `${speed} MPH · ${names[sector]}`
}
