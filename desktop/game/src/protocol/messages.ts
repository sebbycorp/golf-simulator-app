export type SportMode = 'golf' | 'baseball'
export type BallColor = 'yellow' | 'white' | 'calibrate'
export type TrackerCameraStatus = 'DUAL AR0234 200FPS' | 'SINGLE CAM' | 'DEMO MODE' | 'DISCONNECTED'
export type BallLockStatus = 'BALL LOCKED' | 'PLACE BALL' | 'TRACKING' | 'SEARCHING'

export interface ShotMessage {
  type: 'shot'
  sport: SportMode
  speedMph: number
  launchDeg: number
  sprayDeg: number
  spinRpm?: number
}

export interface StatusMessage {
  type: 'status'
  cameras: TrackerCameraStatus
  ball: BallLockStatus
  sport?: SportMode
  color?: BallColor
  message?: string
}

export type TrackerMessage = ShotMessage | StatusMessage

export interface TrackerCommand {
  type: 'set_sport' | 'set_ball_color' | 'calibrate_color' | 'trigger_sim_shot'
  sport?: SportMode
  color?: BallColor
  speedMph?: number
  launchDeg?: number
  sprayDeg?: number
}

function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
    return Number(value)
  }
  return null
}

export function parseTrackerMessage(raw: unknown): TrackerMessage | null {
  let data: unknown = raw
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw) as unknown
    } catch {
      return null
    }
  }
  if (!data || typeof data !== 'object') return null
  const msg = data as Record<string, unknown>
  const type = msg.type
  if (type === 'shot') {
    const speed = asNumber(msg.speedMph ?? msg.speed_mph ?? msg.exitVelocityMph)
    const launch = asNumber(msg.launchDeg ?? msg.launch_deg ?? msg.launchAngleDeg)
    const spray = asNumber(msg.sprayDeg ?? msg.spray_deg ?? msg.sprayAngleDeg)
    if (speed === null || launch === null || spray === null) return null
    const sport: SportMode = msg.sport === 'baseball' ? 'baseball' : 'golf'
    const spin = asNumber(msg.spinRpm ?? msg.spin_rpm)
    return {
      type: 'shot',
      sport,
      speedMph: speed,
      launchDeg: launch,
      sprayDeg: spray,
      spinRpm: spin ?? undefined,
    }
  }
  if (type === 'status') {
    const camerasRaw = String(msg.cameras ?? msg.camera ?? 'DEMO MODE')
    const cameras: TrackerCameraStatus =
      camerasRaw === 'DUAL AR0234 200FPS' || camerasRaw === 'SINGLE CAM' || camerasRaw === 'DEMO MODE'
        ? camerasRaw
        : 'DEMO MODE'
    const ballRaw = String(msg.ball ?? msg.lock ?? 'SEARCHING')
    const ball: BallLockStatus =
      ballRaw === 'BALL LOCKED' || ballRaw === 'PLACE BALL' || ballRaw === 'TRACKING'
        ? ballRaw
        : 'SEARCHING'
    return {
      type: 'status',
      cameras,
      ball,
      sport: msg.sport === 'baseball' ? 'baseball' : msg.sport === 'golf' ? 'golf' : undefined,
      color:
        msg.color === 'white' || msg.color === 'calibrate' || msg.color === 'yellow'
          ? msg.color
          : undefined,
      message: typeof msg.message === 'string' ? msg.message : undefined,
    }
  }
  return null
}

export function encodeCommand(command: TrackerCommand): string {
  return JSON.stringify(command)
}
