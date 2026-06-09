class WebSocketService {
  constructor() {
    this.ws = null
    this.ascanCallbacks = []
    this.connectionCallbacks = []
    this.reconnectAttempts = 0
    this.maxReconnectDelay = 30000
    this.baseDelay = 1000
    this.shouldReconnect = true
    this.reconnectTimer = null
  }

  connect() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const host = window.location.hostname
    const port = import.meta.env.DEV ? '8080' : window.location.port
    const url = `${protocol}//${host}:${port}/ws`

    this.ws = new WebSocket(url)

    this.ws.onopen = () => {
      this.reconnectAttempts = 0
      this._notifyConnection(true)
    }

    this.ws.onclose = () => {
      this._notifyConnection(false)
      if (this.shouldReconnect) {
        this._scheduleReconnect()
      }
    }

    this.ws.onerror = () => {
      this.ws.close()
    }

    this.ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)
        if (data.type === 'ascan') {
          this.ascanCallbacks.forEach((cb) => cb(data))
        }
      } catch {}
    }
  }

  _scheduleReconnect() {
    const delay = Math.min(
      this.baseDelay * Math.pow(2, this.reconnectAttempts),
      this.maxReconnectDelay
    )
    this.reconnectAttempts++
    this.reconnectTimer = setTimeout(() => {
      this.connect()
    }, delay)
  }

  _notifyConnection(connected) {
    this.connectionCallbacks.forEach((cb) => cb(connected))
  }

  onAscanData(callback) {
    this.ascanCallbacks.push(callback)
    return () => {
      this.ascanCallbacks = this.ascanCallbacks.filter((cb) => cb !== callback)
    }
  }

  onConnectionChange(callback) {
    this.connectionCallbacks.push(callback)
    return () => {
      this.connectionCallbacks = this.connectionCallbacks.filter(
        (cb) => cb !== callback
      )
    }
  }

  disconnect() {
    this.shouldReconnect = false
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
    }
    if (this.ws) {
      this.ws.close()
    }
  }
}

const wsService = new WebSocketService()
export default wsService
