import type { GolfClub } from '../physics/golf'
import type { SportMode } from '../protocol/messages'

export interface GolfPreset {
  id: string
  label: string
  club: GolfClub
  speedMph: number
  launchDeg: number
  sprayDeg: number
}

export interface BaseballPreset {
  id: string
  label: string
  speedMph: number
  launchDeg: number
  sprayDeg: number
}

export const GOLF_PRESETS: GolfPreset[] = [
  { id: 'driver-bomb', label: 'Driver Bomb', club: 'Driver', speedMph: 167, launchDeg: 11.2, sprayDeg: 1.4 },
  { id: 'seven-dart', label: '7-Iron Dart', club: '7I', speedMph: 108, launchDeg: 18.2, sprayDeg: -0.6 },
  { id: 'big-slice', label: 'Big Slice', club: 'Driver', speedMph: 148, launchDeg: 13.0, sprayDeg: 12.5 },
  { id: 'pull-hook', label: 'Pull Hook', club: '5I', speedMph: 122, launchDeg: 14.2, sprayDeg: -11.0 },
]

export const BASEBALL_PRESETS: BaseballPreset[] = [
  { id: 'moonshot', label: '450ft Moonshot', speedMph: 109, launchDeg: 29, sprayDeg: 1 },
  { id: 'line-hr', label: 'Line-Drive HR', speedMph: 105, launchDeg: 25, sprayDeg: -6 },
  { id: 'warning', label: 'Warning Track Flyout', speedMph: 97, launchDeg: 33, sprayDeg: 3 },
  { id: 'foul', label: 'Foul Ball', speedMph: 92, launchDeg: 26, sprayDeg: 54 },
]

export function defaultSliders(mode: SportMode): { speedMph: number; launchDeg: number; sprayDeg: number } {
  if (mode === 'baseball') return { speedMph: 104, launchDeg: 28, sprayDeg: 0 }
  return { speedMph: 150, launchDeg: 12, sprayDeg: 0 }
}
