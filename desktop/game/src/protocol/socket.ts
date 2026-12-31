import {
  encodeCommand,
  parseTrackerMessage,
  type BallColor,
  type BallLockStatus,
  type SportMode,
  type TrackerCameraStatus,
  type TrackerCommand,
  type TrackerMessage,
} from './messages'

export interface TrackerClientHandlers {
  onMessage: (message: TrackerMessage) => void
  onConnection: (connected: boolean) => void
}

export class TrackerClient {
  private socket: WebSocket | null = null
  private closed = false
  private retry = 0
  private timer: number | null = null
  private readonly url: string
  private readonly handlers: TrackerClientHandlers

  constructor(handlers: TrackerClientHandlers, url = 'ws://localhost:8765') {
    this.handlers = handlers
    this.url = url
  }

  connect(): void {
    this.closed = false
    this.open()
  }

  disconnect(): void {
    this.closed = true
    if (this.timer !== null) window.clearTimeout(this.timer)
    this.socket?.close()
    this.socket = null
  }

  send(command: TrackerCommand): void {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(encodeCommand(command))
    }
  }

  setSport(sport: SportMode): void {
    this.send({ type: 'set_sport', sport })
  }

  setBallColor(color: BallColor): void {
    this.send({ type: 'set_ball_color', color })
  }

  calibrateColor(): void {
    this.send({ type: 'calibrate_color' })
  }

  private open(): void {
    if (this.closed) return
    try {
      this.socket = new WebSocket(this.url)
    } catch {
      this.scheduleReconnect()
      return
    }
    this.socket.onopen = () => {
      this.retry = 0
      this.handlers.onConnection(true)
    }
    this.socket.onmessage = (event) => {
      const parsed = parseTrackerMessage(event.data)
      if (parsed) this.handlers.onMessage(parsed)
    }
    this.socket.onclose = () => {
      this.handlers.onConnection(false)
      this.scheduleReconnect()
    }
    this.socket.onerror = () => {
      this.socket?.close()
    }
  }

  private scheduleReconnect(): void {
    if (this.closed) return
    const delay = Math.min(1000 * 2 ** this.retry, 8000)
    this.retry += 1
    this.timer = window.setTimeout(() => this.open(), delay)
  }
}

export const DEFAULT_CAMERA_STATUS: TrackerCameraStatus = 'DEMO MODE'
export const DEFAULT_BALL_STATUS: BallLockStatus = 'PLACE BALL'
