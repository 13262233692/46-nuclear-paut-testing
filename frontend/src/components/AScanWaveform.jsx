import { useRef, useEffect, useCallback, forwardRef, useImperativeHandle } from 'react'
import './AScanWaveform.css'

const SOUND_VELOCITY = 5900
const PADDING = { top: 20, right: 16, bottom: 30, left: 50 }
const TARGET_FPS = 30
const FRAME_INTERVAL = 1000 / TARGET_FPS

const AScanWaveform = forwardRef(function AScanWaveform({ width, height, gateStart = null, gateEnd = null }, ref) {
  const canvasRef = useRef(null)
  const latestDataRef = useRef(null)
  const lastRenderRef = useRef(0)
  const rafRef = useRef(null)

  const renderFrame = useCallback(
    (timestamp) => {
      const canvas = canvasRef.current
      const data = latestDataRef.current
      if (!canvas || !data) {
        rafRef.current = requestAnimationFrame(renderFrame)
        return
      }

      if (timestamp - lastRenderRef.current < FRAME_INTERVAL) {
        rafRef.current = requestAnimationFrame(renderFrame)
        return
      }
      lastRenderRef.current = timestamp

      const ctx = canvas.getContext('2d')
      const plotW = width - PADDING.left - PADDING.right
      const plotH = height - PADDING.top - PADDING.bottom
      const amplitudes = data.amplitudes
      const sampleCount = amplitudes.length
      const sampleRate = data.sampleRate || 100e6
      const maxAmp = Math.max(...amplitudes, 1)
      const depthPerSample = SOUND_VELOCITY / (2 * sampleRate)
      const maxDepth = depthPerSample * sampleCount

      ctx.fillStyle = '#0a0a0f'
      ctx.fillRect(0, 0, width, height)

      ctx.strokeStyle = '#1a1a2e'
      ctx.lineWidth = 0.5
      const gridCountX = 10
      const gridCountY = 8
      for (let i = 0; i <= gridCountX; i++) {
        const x = PADDING.left + (plotW / gridCountX) * i
        ctx.beginPath()
        ctx.moveTo(x, PADDING.top)
        ctx.lineTo(x, PADDING.top + plotH)
        ctx.stroke()
      }
      for (let i = 0; i <= gridCountY; i++) {
        const y = PADDING.top + (plotH / gridCountY) * i
        ctx.beginPath()
        ctx.moveTo(PADDING.left, y)
        ctx.lineTo(PADDING.left + plotW, y)
        ctx.stroke()
      }

      if (gateStart != null && gateEnd != null) {
        const gateStartX = PADDING.left + (gateStart / maxDepth) * plotW
        const gateEndX = PADDING.left + (gateEnd / maxDepth) * plotW
        ctx.fillStyle = 'rgba(255, 136, 0, 0.1)'
        ctx.fillRect(gateStartX, PADDING.top, gateEndX - gateStartX, plotH)
        ctx.strokeStyle = 'rgba(255, 136, 0, 0.5)'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(gateStartX, PADDING.top)
        ctx.lineTo(gateStartX, PADDING.top + plotH)
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(gateEndX, PADDING.top)
        ctx.lineTo(gateEndX, PADDING.top + plotH)
        ctx.stroke()
      }

      ctx.beginPath()
      ctx.moveTo(PADDING.left, PADDING.top + plotH)
      for (let i = 0; i < sampleCount; i++) {
        const x = PADDING.left + (i / sampleCount) * plotW
        const y = PADDING.top + plotH - (amplitudes[i] / maxAmp) * plotH
        if (i === 0) ctx.lineTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.lineTo(PADDING.left + plotW, PADDING.top + plotH)
      ctx.closePath()

      const gradient = ctx.createLinearGradient(0, PADDING.top, 0, PADDING.top + plotH)
      gradient.addColorStop(0, 'rgba(0, 255, 100, 0.6)')
      gradient.addColorStop(1, 'rgba(0, 255, 100, 0.02)')
      ctx.fillStyle = gradient
      ctx.fill()

      ctx.beginPath()
      for (let i = 0; i < sampleCount; i++) {
        const x = PADDING.left + (i / sampleCount) * plotW
        const y = PADDING.top + plotH - (amplitudes[i] / maxAmp) * plotH
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.strokeStyle = '#00ff64'
      ctx.lineWidth = 1.5
      ctx.shadowColor = '#00ff64'
      ctx.shadowBlur = 4
      ctx.stroke()
      ctx.shadowBlur = 0

      const peakIdx = data.peakIndex != null ? data.peakIndex : amplitudes.indexOf(maxAmp)
      if (peakIdx >= 0 && peakIdx < sampleCount) {
        const peakX = PADDING.left + (peakIdx / sampleCount) * plotW
        const peakY = PADDING.top + plotH - (amplitudes[peakIdx] / maxAmp) * plotH
        ctx.beginPath()
        ctx.arc(peakX, peakY, 4, 0, Math.PI * 2)
        ctx.fillStyle = '#ff3333'
        ctx.fill()
      }

      ctx.fillStyle = '#8892b0'
      ctx.font = '10px monospace'
      ctx.textAlign = 'center'
      for (let i = 0; i <= gridCountX; i++) {
        const x = PADDING.left + (plotW / gridCountX) * i
        const depth = (maxDepth / gridCountX) * i
        ctx.fillText(depth.toFixed(1), x, PADDING.top + plotH + 16)
      }
      ctx.fillText('深度 (mm)', PADDING.left + plotW / 2, PADDING.top + plotH + 28)

      ctx.textAlign = 'right'
      for (let i = 0; i <= gridCountY; i++) {
        const y = PADDING.top + (plotH / gridCountY) * i
        const ampPct = ((gridCountY - i) / gridCountY) * 100
        ctx.fillText(`${ampPct.toFixed(0)}%`, PADDING.left - 6, y + 4)
      }

      rafRef.current = requestAnimationFrame(renderFrame)
    },
    [width, height, gateStart, gateEnd]
  )

  useEffect(() => {
    rafRef.current = requestAnimationFrame(renderFrame)
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [renderFrame])

  const updateData = useCallback((data) => {
    latestDataRef.current = data
  }, [])

  useImperativeHandle(ref, () => ({ updateData }), [updateData])

  return (
    <div className="ascan-container">
      <canvas ref={canvasRef} width={width} height={height} />
    </div>
  )
})

export default AScanWaveform
