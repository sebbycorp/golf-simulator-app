import { WebSocketServer, type WebSocket } from 'ws'

export interface ShotPayload {
  type: 'shot'
  sport: 'golf' | 'baseball'
  speedMph: number
  launchDeg: number
  sprayDeg: number
}

export class MockTracker {
  private server: WebSocketServer | null = null
  private clients = new Set<WebSocket>()

  async start(port = 8765): Promise<void> {
    await this.stop()
    this.server = new WebSocketServer({ host: '127.0.0.1', port })
    this.server.on('connection', (socket) => {
      this.clients.add(socket)
      socket.send(JSON.stringify({
        type: 'status',
        cameras: 'DUAL AR0234 200FPS',
        ball: 'PLACE BALL',
        sport: 'golf',
      }))
      socket.on('close', () => this.clients.delete(socket))
    })
    await new Promise<void>((resolve, reject) => {
      this.server?.once('listening', () => resolve())
      this.server?.once('error', reject)
    })
  }

  async waitForClient(timeoutMs = 15_000): Promise<void> {
    const start = Date.now()
    while (this.clients.size === 0) {
      if (Date.now() - start > timeoutMs) throw new Error('game did not connect to mock tracker')
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
  }

  send(payload: Record<string, unknown>): void {
    const raw = JSON.stringify(payload)
    for (const client of this.clients) client.send(raw)
  }

  sendShot(shot: ShotPayload): void {
    this.send({ type: 'status', cameras: 'DUAL AR0234 200FPS', ball: 'TRACKING', sport: shot.sport })
    this.send(shot)
  }

  async stop(): Promise<void> {
    for (const client of this.clients) client.close()
    this.clients.clear()
    const server = this.server
    this.server = null
    if (!server) return
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }
}
