import type { GolfClub } from './golf'
import { clamp } from './units'

export const CLUB_BACKSPIN_RPM: Record<GolfClub, number> = {
  Driver: 2550,
  '3W': 3400,
  '5I': 5200,
  '7I': 7000,
  PW: 9200,
}

export interface SpinEstimate {
  backspinRpm: number
  sidespinRpm: number
}

/** Positive sidespin curves right. Spray is the launch direction the tracker already measured. */
export function estimateGolfSpin(input: {
  club: GolfClub
  ballSpeedMph: number
  launchAngleDeg: number
  sprayAngleDeg: number
  spinRpm?: number
  sidespinRpm?: number
}): SpinEstimate {
  const base = CLUB_BACKSPIN_RPM[input.club]
  const speedScale = clamp(input.ballSpeedMph / clubSpeed(input.club), 0.75, 1.25)
  const launchScale = clamp(1 + (clubLaunch(input.club) - input.launchAngleDeg) * 0.012, 0.82, 1.18)
  const backspinRpm = input.spinRpm ?? Math.round(base * speedScale * launchScale)
  const sidespinRpm = input.sidespinRpm ?? Math.round(input.sprayAngleDeg * sidespinPerDegree(input.club))
  return { backspinRpm, sidespinRpm }
}

export function estimateBaseballSpin(input: {
  exitVelocityMph: number
  launchAngleDeg: number
  sprayAngleDeg: number
  spinRpm?: number
}): SpinEstimate {
  const backspinRpm = input.spinRpm ?? Math.round(1400 + Math.max(input.launchAngleDeg, 0) * 28 + input.exitVelocityMph * 4)
  const sidespinRpm = Math.round(input.sprayAngleDeg * 18)
  return { backspinRpm, sidespinRpm }
}

function clubSpeed(club: GolfClub): number {
  if (club === 'Driver') return 150
  if (club === '3W') return 140
  if (club === '5I') return 128
  if (club === '7I') return 120
  return 102
}

function clubLaunch(club: GolfClub): number {
  if (club === 'Driver') return 11
  if (club === '3W') return 12.5
  if (club === '5I') return 15
  if (club === '7I') return 17
  return 24
}

function sidespinPerDegree(club: GolfClub): number {
  if (club === 'Driver' || club === '3W') return 95
  if (club === 'PW') return 70
  return 80
}
