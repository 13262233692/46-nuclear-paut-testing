import { useRef, useEffect, useState, useCallback, forwardRef, useImperativeHandle } from 'react'
import { amplitudeToColor } from '../utils/colorMap'
import './CScanHeatmap.css'

const ZOOM_LEVELS = [0.5, 1, 2]
const COLOR_BAR_WIDTH = 20
const MAX_PENDING_QUEUE = 1024
const BATCH_PROCESS_LIMIT = 128
const MAX_GRID_DATA = 65536

const CScanHeatmap = forwardRef(function CScanHeatmap({ width, height, onConsumed, onROISelected }, ref) {
  const canvasRef = useRef(null)
  const offscreenRef = useRef(null)
  const rafRef = useRef(null)
  const pendingDataRef = useRef([])
  const consumedRef = useRef(0)
  const gridDataRef = useRef([])
  const selectionModeRef = useRef(false)

  const stateRef = useRef({
    scrollOffsetX: 0,
    scrollOffsetY: 0,
    mmPerPixel: 1,
    maxEncoderX: 0,
    maxEncoderY: 0,
    maxAmplitude: 0,
    totalScanWidth: 0,
    isPanning: false,
    isSelecting: false,
    panStartX: 0,
    panStartY: 0,
    panStartOffsetX: 0,
    panStartOffsetY: 0,
    autoScroll: true,
    droppedFrames: 0,
    selectionStartPx: null,
    selectionEndPx: null,
    roiBounds: null,
    sizingResult: null,
  })

  const [zoomIndex, setZoomIndex] = useState(1)
  const [stats, setStats] = useState({
    scanWidth: 0,
    position: '0.0, 0.0',
    maxAmp: 0,
    queueLen: 0,
    dropped: 0,
    selectMode: false,
  })

  const pixelToEncoder = useCallback((pxX, pxY) => {
    const state = stateRef.current
    const encX = (pxX + state.scrollOffsetX) * state.mmPerPixel
    const encY = (pxY + state.scrollOffsetY) * state.mmPerPixel
    return { x: encX, y: encY }
  }, [])

  const ensureOffscreenSize = useCallback((canvas, neededWidth, neededHeight) => {
    const curW = canvas.width
    const curH = canvas.height
    const newW = Math.max(curW, neededWidth + 256)
    const newH = Math.max(curH, neededHeight + 64)
    if (newW > curW || newH > curH) {
      const temp = document.createElement('canvas')
      temp.width = curW
      temp.height = curH
      temp.getContext('2d').drawImage(canvas, 0, 0)
      canvas.width = newW
      canvas.height = newH
      canvas.getContext('2d').drawImage(temp, 0, 0)
    }
  }, [])

  const renderFrame = useCallback(() => {
    const canvas = canvasRef.current
    const offscreen = offscreenRef.current
    if (!canvas || !offscreen) return

    const ctx = canvas.getContext('2d')
    const offCtx = offscreen.getContext('2d')
    const state = stateRef.current
    const mmPerPixel = state.mmPerPixel
    const pending = pendingDataRef.current

    let processed = 0
    if (pending.length > 0) {
      const limit = Math.min(pending.length, BATCH_PROCESS_LIMIT)
      for (let i = 0; i < limit; i++) {
        const data = pending[i]
        const col = Math.floor(data.encoderX / mmPerPixel)
        const row = Math.floor(data.encoderY / mmPerPixel)
        const pixelSize = Math.max(1, Math.ceil(1 / mmPerPixel))

        ensureOffscreenSize(offscreen, col + pixelSize, row + pixelSize)

        const peakAmp = data.peakAmplitude != null
          ? data.peakAmplitude
          : Math.max(...data.amplitudes)
        const [r, g, b] = amplitudeToColor(peakAmp)
        offCtx.fillStyle = `rgb(${r},${g},${b})`
        offCtx.fillRect(col, row, pixelSize, pixelSize)

        if (data.encoderX > state.maxEncoderX) state.maxEncoderX = data.encoderX
        if (data.encoderY > state.maxEncoderY) state.maxEncoderY = data.encoderY
        if (peakAmp > state.maxAmplitude) state.maxAmplitude = peakAmp

        if (gridDataRef.current.length < MAX_GRID_DATA) {
          gridDataRef.current.push({
            encoderX: data.encoderX,
            encoderY: data.encoderY,
            peakAmplitude: peakAmp,
            peakIndex: data.peakIndex,
            sampleRate: data.sampleRate,
            sampleCount: data.sampleCount,
            amplitudes: data.amplitudes,
          })
        }

        processed++
      }

      if (pending.length > limit) {
        state.droppedFrames += pending.length - limit
      }

      state.totalScanWidth = state.maxEncoderX
      pendingDataRef.current = []
    }

    if (processed > 0) {
      consumedRef.current += processed
      if (onConsumed) {
        onConsumed(processed)
      }
    }

    const viewW = width - COLOR_BAR_WIDTH
    const viewH = height

    ctx.fillStyle = '#0a0a0f'
    ctx.fillRect(0, 0, width, height)

    if (state.autoScroll) {
      const maxVisibleCol = state.maxEncoderX / mmPerPixel
      state.scrollOffsetX = Math.max(0, maxVisibleCol - viewW)
    }

    ctx.drawImage(
      offscreen,
      state.scrollOffsetX, state.scrollOffsetY, viewW, viewH,
      0, 0, viewW, viewH
    )

    if (state.selectionStartPx && state.selectionEndPx) {
      const sx = Math.min(state.selectionStartPx.x, state.selectionEndPx.x)
      const sy = Math.min(state.selectionStartPx.y, state.selectionEndPx.y)
      const sw = Math.abs(state.selectionEndPx.x - state.selectionStartPx.x)
      const sh = Math.abs(state.selectionEndPx.y - state.selectionStartPx.y)

      ctx.strokeStyle = '#00ffff'
      ctx.lineWidth = 2
      ctx.setLineDash([6, 3])
      ctx.strokeRect(sx, sy, sw, sh)
      ctx.setLineDash([])

      ctx.fillStyle = 'rgba(0, 255, 255, 0.08)'
      ctx.fillRect(sx, sy, sw, sh)
    }

    if (state.roiBounds) {
      const rb = state.roiBounds
      const rx = rb.xMin / mmPerPixel - state.scrollOffsetX
      const ry = rb.yMin / mmPerPixel - state.scrollOffsetY
      const rw = (rb.xMax - rb.xMin) / mmPerPixel
      const rh = (rb.yMax - rb.yMin) / mmPerPixel

      ctx.strokeStyle = '#00ffff'
      ctx.lineWidth = 2
      ctx.strokeRect(rx, ry, rw, rh)
    }

    if (state.sizingResult) {
      const sr = state.sizingResult
      const bp = sr.boundaryPoints
      const mmPP = mmPerPixel

      drawCrosshair(ctx,
        bp.xMinus / mmPP - state.scrollOffsetX,
        sr.peakEncoderY / mmPP - state.scrollOffsetY,
        '#ff8800'
      )
      drawCrosshair(ctx,
        bp.xPlus / mmPP - state.scrollOffsetX,
        sr.peakEncoderY / mmPP - state.scrollOffsetY,
        '#ff8800'
      )
      drawCrosshair(ctx,
        sr.peakEncoderX / mmPP - state.scrollOffsetX,
        bp.yMinus / mmPP - state.scrollOffsetY,
        '#ff8800'
      )
      drawCrosshair(ctx,
        sr.peakEncoderX / mmPP - state.scrollOffsetX,
        bp.yPlus / mmPP - state.scrollOffsetY,
        '#ff8800'
      )

      drawCrosshair(ctx,
        sr.peakEncoderX / mmPP - state.scrollOffsetX,
        sr.peakEncoderY / mmPP - state.scrollOffsetY,
        '#ff3333'
      )

      const peakPxX = sr.peakEncoderX / mmPP - state.scrollOffsetX
      const peakPxY = sr.peakEncoderY / mmPP - state.scrollOffsetY

      ctx.strokeStyle = '#00ffff'
      ctx.lineWidth = 1
      ctx.setLineDash([4, 4])

      ctx.beginPath()
      ctx.moveTo(bp.xMinus / mmPP - state.scrollOffsetX, peakPxY)
      ctx.lineTo(bp.xPlus / mmPP - state.scrollOffsetX, peakPxY)
      ctx.stroke()

      ctx.beginPath()
      ctx.moveTo(peakPxX, bp.yMinus / mmPP - state.scrollOffsetY)
      ctx.lineTo(peakPxX, bp.yPlus / mmPP - state.scrollOffsetY)
      ctx.stroke()

      ctx.setLineDash([])
    }

    ctx.fillStyle = 'rgba(255,255,255,0.7)'
    ctx.font = '11px monospace'
    ctx.fillText(`X: ${(state.scrollOffsetX * mmPerPixel).toFixed(1)} mm`, 4, viewH - 8)

    drawColorBar(ctx, viewW, 0, COLOR_BAR_WIDTH, viewH)

    setStats({
      scanWidth: state.totalScanWidth.toFixed(1),
      position: `${state.maxEncoderX.toFixed(1)}, ${state.maxEncoderY.toFixed(1)}`,
      maxAmp: state.maxAmplitude,
      queueLen: pendingDataRef.current.length,
      dropped: state.droppedFrames,
      selectMode: selectionModeRef.current,
    })

    rafRef.current = requestAnimationFrame(renderFrame)
  }, [width, height, ensureOffscreenSize, onConsumed, pixelToEncoder])

  useEffect(() => {
    const offscreen = document.createElement('canvas')
    offscreen.width = 2048
    offscreen.height = 512
    offscreen.getContext('2d').fillStyle = '#0a0a0f'
    offscreen.getContext('2d').fillRect(0, 0, offscreen.width, offscreen.height)
    offscreenRef.current = offscreen

    rafRef.current = requestAnimationFrame(renderFrame)
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [renderFrame])

  useEffect(() => {
    stateRef.current.mmPerPixel = 1 / ZOOM_LEVELS[zoomIndex]
  }, [zoomIndex])

  const addData = useCallback((data) => {
    if (pendingDataRef.current.length < MAX_PENDING_QUEUE) {
      pendingDataRef.current.push(data)
    } else {
      stateRef.current.droppedFrames++
    }
  }, [])

  const getGridData = useCallback(() => {
    return gridDataRef.current
  }, [])

  const setSizingResult = useCallback((result) => {
    stateRef.current.sizingResult = result
  }, [])

  const clearSizingResult = useCallback(() => {
    stateRef.current.sizingResult = null
    stateRef.current.roiBounds = null
  }, [])

  const toggleSelectionMode = useCallback(() => {
    selectionModeRef.current = !selectionModeRef.current
  }, [])

  useImperativeHandle(ref, () => ({
    addData,
    getGridData,
    setSizingResult,
    clearSizingResult,
    toggleSelectionMode,
    isSelectionMode: () => selectionModeRef.current,
  }), [addData, getGridData, setSizingResult, clearSizingResult, toggleSelectionMode])

  const getCanvasCoords = useCallback((e) => {
    const rect = canvasRef.current.getBoundingClientRect()
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    }
  }, [])

  const handleMouseDown = useCallback((e) => {
    const state = stateRef.current
    const pt = getCanvasCoords(e)

    if (selectionModeRef.current) {
      state.isSelecting = true
      state.selectionStartPx = pt
      state.selectionEndPx = pt
      return
    }

    state.isPanning = true
    state.panStartX = e.clientX
    state.panStartY = e.clientY
    state.panStartOffsetX = state.scrollOffsetX
    state.panStartOffsetY = state.scrollOffsetY
    state.autoScroll = false
  }, [getCanvasCoords])

  const handleMouseMove = useCallback((e) => {
    const state = stateRef.current
    if (state.isSelecting) {
      state.selectionEndPx = getCanvasCoords(e)
      return
    }
    if (!state.isPanning) return
    const dx = e.clientX - state.panStartX
    const dy = e.clientY - state.panStartY
    state.scrollOffsetX = Math.max(0, state.panStartOffsetX - dx)
    state.scrollOffsetY = Math.max(0, state.panStartOffsetY - dy)
  }, [getCanvasCoords])

  const handleMouseUp = useCallback(() => {
    const state = stateRef.current
    if (state.isSelecting && state.selectionStartPx && state.selectionEndPx) {
      const startEnc = pixelToEncoder(
        Math.min(state.selectionStartPx.x, state.selectionEndPx.x),
        Math.min(state.selectionStartPx.y, state.selectionEndPx.y)
      )
      const endEnc = pixelToEncoder(
        Math.max(state.selectionStartPx.x, state.selectionEndPx.x),
        Math.max(state.selectionStartPx.y, state.selectionEndPx.y)
      )

      const dx = Math.abs(state.selectionEndPx.x - state.selectionStartPx.x)
      const dy = Math.abs(state.selectionEndPx.y - state.selectionStartPx.y)

      if (dx > 5 && dy > 5 && onROISelected) {
        onROISelected({
          startX: startEnc.x,
          startY: startEnc.y,
          endX: endEnc.x,
          endY: endEnc.y,
        })
      }

      state.isSelecting = false
      state.selectionStartPx = null
      state.selectionEndPx = null
      return
    }
    state.isPanning = false
  }, [pixelToEncoder, onROISelected])

  const handleZoomIn = useCallback(() => {
    setZoomIndex((i) => Math.min(i + 1, ZOOM_LEVELS.length - 1))
  }, [])

  const handleZoomOut = useCallback(() => {
    setZoomIndex((i) => Math.max(i - 1, 0))
  }, [])

  const handleAutoScroll = useCallback(() => {
    stateRef.current.autoScroll = true
  }, [])

  const handleToggleSelect = useCallback(() => {
    selectionModeRef.current = !selectionModeRef.current
  }, [])

  const handleClearROI = useCallback(() => {
    stateRef.current.sizingResult = null
    stateRef.current.roiBounds = null
    stateRef.current.selectionStartPx = null
    stateRef.current.selectionEndPx = null
  }, [])

  return (
    <div className="cscan-container">
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        className={selectionModeRef.current ? 'select-mode' : ''}
      />
      <div className="cscan-stats">
        <div>扫描宽度: {stats.scanWidth} mm</div>
        <div>当前位置: {stats.position} mm</div>
        <div>最大幅值: {stats.maxAmp}</div>
        <div>队列: {stats.queueLen}</div>
        <div>丢弃帧: {stats.dropped}</div>
        <div>缩放: {ZOOM_LEVELS[zoomIndex]}x</div>
      </div>
      <div className="cscan-controls">
        <button onClick={handleZoomIn}>+</button>
        <button onClick={handleZoomOut}>-</button>
        <button onClick={handleAutoScroll}>自动</button>
        <button
          onClick={handleToggleSelect}
          className={selectionModeRef.current ? 'active' : ''}
          title="拉框选区模式"
        >
          □
        </button>
        <button onClick={handleClearROI} title="清除选区">✕</button>
      </div>
    </div>
  )
})

export default CScanHeatmap

function drawCrosshair(ctx, x, y, color) {
  const size = 8
  ctx.strokeStyle = color
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(x - size, y)
  ctx.lineTo(x + size, y)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(x, y - size)
  ctx.lineTo(x, y + size)
  ctx.stroke()
}

function drawColorBar(ctx, x, y, w, h) {
  for (let i = 0; i < h; i++) {
    const ratio = 1 - i / h
    const [r, g, b] = amplitudeToColor(ratio * 65535)
    ctx.fillStyle = `rgb(${r},${g},${b})`
    ctx.fillRect(x, y + i, w, 1)
  }
  ctx.fillStyle = 'rgba(255,255,255,0.6)'
  ctx.font = '9px monospace'
  ctx.fillText('100%', x + 1, y + 10)
  ctx.fillText('50%', x + 2, y + h / 2)
  ctx.fillText('0%', x + 4, y + h - 2)
}
