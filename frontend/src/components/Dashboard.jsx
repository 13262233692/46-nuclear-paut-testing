import { useRef, useEffect, useState, useCallback } from 'react'
import CScanHeatmap from './CScanHeatmap'
import AScanWaveform from './AScanWaveform'
import DefectSizingPanel from './DefectSizingPanel'
import wsService from '../services/websocket'
import { computeDefectSizing } from '../utils/defectSizing'
import './Dashboard.css'

const DEFECT_THRESHOLD = 45000
const CREDIT_WINDOW = 128
const CREDIT_LOW_WATERMARK = 32

export default function Dashboard() {
  const [connected, setConnected] = useState(false)
  const [sizingResult, setSizingResult] = useState(null)
  const [params, setParams] = useState({
    sampleRate: 0,
    encoderX: 0,
    encoderY: 0,
    peakAmplitude: 0,
    totalScanDistance: 0,
    defectCount: 0,
    queueLen: 0,
  })
  const containerRef = useRef(null)
  const cscanRef = useRef(null)
  const ascanRef = useRef(null)
  const defectCountRef = useRef(0)
  const lastCreditRef = useRef(0)

  const handleConsumed = useCallback((count) => {
    lastCreditRef.current += count
    if (lastCreditRef.current >= CREDIT_LOW_WATERMARK) {
      wsService.forceReplenishCredit()
      lastCreditRef.current = 0
    }
  }, [])

  const handleAscanData = useCallback((data) => {
    if (cscanRef.current) {
      cscanRef.current.addData(data)
    }
    if (ascanRef.current) {
      ascanRef.current.updateData(data)
    }

    if (data.peakAmplitude > DEFECT_THRESHOLD) {
      defectCountRef.current++
    }

    setParams((prev) => ({
      sampleRate: data.sampleRate || prev.sampleRate,
      encoderX: data.encoderX,
      encoderY: data.encoderY,
      peakAmplitude: data.peakAmplitude,
      totalScanDistance: Math.max(prev.totalScanDistance, data.encoderX),
      defectCount: defectCountRef.current,
      queueLen: wsService.getQueueLength(),
    }))
  }, [])

  useEffect(() => {
    wsService.setCreditParams(CREDIT_WINDOW, CREDIT_LOW_WATERMARK)

    const unsubAscan = wsService.onAscanData(handleAscanData)
    const unsubConn = wsService.onConnectionChange(setConnected)
    wsService.connect()

    return () => {
      unsubAscan()
      unsubConn()
      wsService.disconnect()
    }
  }, [handleAscanData])

  const handleROISelected = useCallback((roiBounds) => {
    if (!cscanRef.current) return

    const gridData = cscanRef.current.getGridData()
    if (!gridData || gridData.length === 0) return

    const result = computeDefectSizing(gridData, roiBounds)
    if (result) {
      setSizingResult(result)
      cscanRef.current.setSizingResult(result)

      if (ascanRef.current && result.ascanRef) {
        ascanRef.current.updateData(result.ascanRef)
      }
    }
  }, [])

  const handleCloseSizing = useCallback(() => {
    setSizingResult(null)
    if (cscanRef.current) {
      cscanRef.current.clearSizingResult()
    }
  }, [])

  const [dimensions, setDimensions] = useState({ w: 800, h: 600 })

  useEffect(() => {
    const updateSize = () => {
      if (!containerRef.current) return
      const rect = containerRef.current.getBoundingClientRect()
      setDimensions({ w: Math.floor(rect.width), h: Math.floor(rect.height) })
    }
    updateSize()
    window.addEventListener('resize', updateSize)
    return () => window.removeEventListener('resize', updateSize)
  }, [])

  const cscanW = Math.floor(dimensions.w * 0.6)
  const cscanH = dimensions.h
  const ascanW = Math.floor(dimensions.w * 0.4)
  const ascanH = Math.floor(dimensions.h * 0.35)

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <h1 className="dashboard-title">PAUT 核安全检测系统</h1>
        <div className="dashboard-status">
          <span className={`status-dot ${connected ? 'connected' : 'disconnected'}`} />
          <span>{connected ? '已连接' : '未连接'}</span>
        </div>
        <div className="dashboard-device">
          设备: PAUT-64-128 | 通道: 64 | 频率: 5MHz | 背压窗口: {CREDIT_WINDOW}
        </div>
      </header>

      <div className="dashboard-main" ref={containerRef}>
        <div className="dashboard-cscan">
          <CScanHeatmap
            ref={cscanRef}
            width={cscanW}
            height={cscanH}
            onConsumed={handleConsumed}
            onROISelected={handleROISelected}
          />
        </div>
        <div className="dashboard-right">
          <div className="dashboard-ascan">
            <AScanWaveform ref={ascanRef} width={ascanW} height={ascanH} />
          </div>
          <div className="dashboard-defect-panel">
            <DefectSizingPanel
              sizingResult={sizingResult}
              onClose={handleCloseSizing}
            />
          </div>
          <div className="dashboard-params">
            <h3>扫描参数</h3>
            <div className="param-row">
              <span className="param-label">采样率</span>
              <span className="param-value">{params.sampleRate ? (params.sampleRate / 1e6).toFixed(1) + ' MHz' : '--'}</span>
            </div>
            <div className="param-row">
              <span className="param-label">编码器位置</span>
              <span className="param-value">{params.encoderX.toFixed(2)} × {params.encoderY.toFixed(2)} mm</span>
            </div>
            <div className="param-row">
              <span className="param-label">峰值幅值</span>
              <span className="param-value">{params.peakAmplitude}</span>
            </div>
            <div className="param-row">
              <span className="param-label">扫描距离</span>
              <span className="param-value">{params.totalScanDistance.toFixed(1)} mm</span>
            </div>
            <div className="param-row">
              <span className="param-label">缺陷计数</span>
              <span className="param-value defect">{params.defectCount}</span>
            </div>
            <div className="param-row">
              <span className="param-label">WS队列</span>
              <span className="param-value">{params.queueLen}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
