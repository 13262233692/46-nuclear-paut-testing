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

    this.creditWindow = 64
    this.creditLowWatermark = 16
    this.consumedCount = 0
    this.creditReplenishTimer = null
    this.maxPendingQueueSize = 512
    this.pendingQueue = []
    this.queueDrainCallbacks = []
  }

  connect() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const host = window.location.hostname
    const port = import.meta.env.DEV ? '8080' : window.location.port
    const url = `${protocol}//${host}:${port}/ws`

    this.ws = new WebSocket(url)

    this.ws.onopen = () => {
      this.reconnectAttempts = 0
      this.consumedCount = 0
      this._sendCredit(this.creditWindow)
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
          this._handleAscan(data)
        }
      } catch {}
    }
  }

  _handleAscan(data) {
    if (this.pendingQueue.length < this.maxPendingQueueSize) {
      this.pendingQueue.push(data)
    }

    this.consumedCount++

    if (this.consumedCount >= this.creditLowWatermark) {
      this._sendCredit(this.consumedCount)
      this.consumedCount = 0
    }

    this._drainQueue()
  }

  _drainQueue() {
    if (this.pendingQueue.length === 0) return

    const batch = this.pendingQueue.splice(0, this.pendingQueue.length)
    for (let i = 0; i < this.ascanCallbacks.length; i++) {
      for (let j = 0; j < batch.length; j++) {
        this.ascanCallbacks[i](batch[j])
      }
    }
  }

  _sendCredit(windowSize) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'credit', windowSize }))
    }
  }

  setCreditParams(windowSize, lowWatermark) {
    this.creditWindow = windowSize
    this.creditLowWatermark = lowWatermark
  }

  forceReplenishCredit() {
    if (this.consumedCount > 0) {
      this._sendCredit(this.consumedCount)
      this.consumedCount = 0
    } else {
      this._sendCredit(this.creditLowWatermark)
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

  getQueueLength() {
    return this.pendingQueue.length
  }
}

const wsService = new WebSocketService()
export default wsService
