const SOUND_VELOCITY = 5900

export function computeDefectSizing(gridData, roiBounds) {
  const { startX, startY, endX, endY } = roiBounds
  const xMin = Math.min(startX, endX)
  const xMax = Math.max(startX, endX)
  const yMin = Math.min(startY, endY)
  const yMax = Math.max(startY, endY)

  const points = gridData.filter(
    (p) => p.encoderX >= xMin && p.encoderX <= xMax && p.encoderY >= yMin && p.encoderY <= yMax
  )
  if (points.length === 0) return null

  let peakPoint = points[0]
  let peakAmp = 0
  for (let i = 0; i < points.length; i++) {
    const amp = points[i].peakAmplitude || 0
    if (amp > peakAmp) {
      peakAmp = amp
      peakPoint = points[i]
    }
  }

  const halfAmpDb6 = peakAmp / 2

  const xCoords = []
  const yCoords = []
  for (let i = 0; i < points.length; i++) {
    xCoords.push(points[i].encoderX)
    yCoords.push(points[i].encoderY)
  }
  const uniqueX = [...new Set(xCoords)].sort((a, b) => a - b)
  const uniqueY = [...new Set(yCoords)].sort((a, b) => a - b)

  const ampGrid = new Map()
  for (let i = 0; i < points.length; i++) {
    const key = `${points[i].encoderX.toFixed(3)},${points[i].encoderY.toFixed(3)}`
    const existing = ampGrid.get(key)
    if (!existing || points[i].peakAmplitude > existing.peakAmplitude) {
      ampGrid.set(key, points[i])
    }
  }

  function getAmplitude(x, y) {
    const key = `${x.toFixed(3)},${y.toFixed(3)}`
    const entry = ampGrid.get(key)
    return entry ? entry.peakAmplitude : 0
  }

  const peakX = peakPoint.encoderX
  const peakY = peakPoint.encoderY

  const xPlus6db = searchMinus6dbBoundary(uniqueX, peakX, peakY, getAmplitude, halfAmpDb6, 1)
  const xMinus6db = searchMinus6dbBoundary(uniqueX, peakX, peakY, getAmplitude, halfAmpDb6, -1)
  const yPlus6db = searchMinus6dbBoundary(uniqueY, peakY, peakX, getAmplitudeTranspose(uniqueY, getAmplitude), halfAmpDb6, 1)
  const yMinus6db = searchMinus6dbBoundary(uniqueY, peakY, peakX, getAmplitudeTranspose(uniqueY, getAmplitude), halfAmpDb6, -1)

  const defectLength = Math.abs(xPlus6db - xMinus6db)
  const defectWidth = Math.abs(yPlus6db - yMinus6db)

  const sampleRate = peakPoint.sampleRate || 100e6
  const peakIndex = peakPoint.peakIndex || 0
  const depthPerSample = SOUND_VELOCITY / (2 * sampleRate)
  const defectDepth = peakIndex * depthPerSample

  const peakAmplitudePctFSH = (peakAmp / 65535) * 100

  const defectArea = defectLength * defectWidth

  const volume = defectArea * defectDepth * 0.5

  const equivalentDiameter = 2 * Math.sqrt(defectArea / Math.PI)

  const asmeLevel = classifyASMELevel(defectLength, defectDepth)

  const boundaryPoints = {
    xPlus: xPlus6db,
    xMinus: xMinus6db,
    yPlus: yPlus6db,
    yMinus: yMinus6db,
  }

  const ascanRef = peakPoint

  return {
    peakAmplitude: peakAmp,
    peakAmplitudePctFSH,
    peakEncoderX: peakX,
    peakEncoderY: peakY,
    defectLength,
    defectWidth,
    defectDepth,
    halfAmpDb6,
    boundaryPoints,
    defectArea,
    volume,
    equivalentDiameter,
    asmeLevel,
    ascanRef,
    roiBounds: { xMin, xMax, yMin, yMax },
    pointCount: points.length,
  }
}

function searchMinus6dbBoundary(sortedCoords, peakCoord, fixedCoord, getAmpFn, threshold, direction) {
  const peakIdx = sortedCoords.indexOf(peakCoord)
  if (peakIdx === -1) {
    const nearestIdx = findNearestIndex(sortedCoords, peakCoord)
    return interpolateBoundary(sortedCoords, nearestIdx, fixedCoord, getAmpFn, threshold, direction)
  }
  return interpolateBoundary(sortedCoords, peakIdx, fixedCoord, getAmpFn, threshold, direction)
}

function findNearestIndex(sorted, val) {
  let best = 0
  let bestDist = Math.abs(sorted[0] - val)
  for (let i = 1; i < sorted.length; i++) {
    const d = Math.abs(sorted[i] - val)
    if (d < bestDist) {
      bestDist = d
      best = i
    }
  }
  return best
}

function interpolateBoundary(sortedCoords, startIdx, fixedCoord, getAmpFn, halfAmp, direction) {
  let prevIdx = startIdx
  let prevAmp = getAmpFn(sortedCoords[prevIdx], fixedCoord)

  let i = startIdx + direction
  while (i >= 0 && i < sortedCoords.length) {
    const amp = getAmpFn(sortedCoords[i], fixedCoord)
    if (amp <= halfAmp) {
      if (prevAmp > halfAmp && prevAmp !== amp) {
        const t = (halfAmp - prevAmp) / (amp - prevAmp)
        return sortedCoords[prevIdx] + t * (sortedCoords[i] - sortedCoords[prevIdx])
      }
      return sortedCoords[i]
    }
    prevIdx = i
    prevAmp = amp
    i += direction
  }

  return sortedCoords[direction > 0 ? sortedCoords.length - 1 : 0]
}

function getAmplitudeTranspose(sortedY, getAmplitude) {
  return function (y, x) {
    return getAmplitude(x, y)
  }
}

function classifyASMELevel(length, depth) {
  if (length <= 6.0 && depth <= 2.0) return { level: 'I', acceptance: '合格', color: '#00ff64' }
  if (length <= 12.0 && depth <= 4.0) return { level: 'II', acceptance: '有条件合格', color: '#ffff00' }
  if (length <= 20.0 && depth <= 6.0) return { level: 'III', acceptance: '需评定', color: '#ff8800' }
  return { level: 'IV', acceptance: '不合格', color: '#ff3333' }
}

export function generateASMEReport(sizing) {
  if (!sizing) return ''

  const timestamp = new Date().toISOString().replace('T', ' ').substring(0, 19)
  const lines = [
    '═══════════════════════════════════════════',
    '  PAUT 缺陷当量评定报告 (ASME V Art.4)',
    '═══════════════════════════════════════════',
    '',
    `  报告编号: PAUT-${Date.now().toString(36).toUpperCase()}`,
    `  评定时间: ${timestamp}`,
    `  评定标准: ASME Section V Article 4`,
    '',
    '─── 缺陷定位 ───────────────────────────',
    `  编码器 X: ${sizing.peakEncoderX.toFixed(2)} mm`,
    `  编码器 Y: ${sizing.peakEncoderY.toFixed(2)} mm`,
    `  埋藏深度: ${sizing.defectDepth.toFixed(2)} mm`,
    '',
    '─── -6dB 法定量尺寸 ────────────────────',
    `  缺陷长度(X): ${sizing.defectLength.toFixed(2)} mm`,
    `  缺陷宽度(Y): ${sizing.defectWidth.toFixed(2)} mm`,
    `  缺陷深度(Z): ${sizing.defectDepth.toFixed(2)} mm`,
    '',
    `  -6dB 边界 X+: ${sizing.boundaryPoints.xPlus.toFixed(2)} mm`,
    `  -6dB 边界 X-: ${sizing.boundaryPoints.xMinus.toFixed(2)} mm`,
    `  -6dB 边界 Y+: ${sizing.boundaryPoints.yPlus.toFixed(2)} mm`,
    `  -6dB 边界 Y-: ${sizing.boundaryPoints.yMinus.toFixed(2)} mm`,
    '',
    '─── 当量计算 ────────────────────────────',
    `  峰值幅度: ${sizing.peakAmplitude} (${sizing.peakAmplitudePctFSH.toFixed(1)}% FSH)`,
    `  -6dB 参考幅度: ${sizing.halfAmpDb6.toFixed(0)}`,
    `  投影面积: ${sizing.defectArea.toFixed(2)} mm²`,
    `  等效圆直径: ${sizing.equivalentDiameter.toFixed(2)} mm`,
    `  估算体积: ${sizing.volume.toFixed(2)} mm³`,
    '',
    '─── ASME 验收评定 ──────────────────────',
    `  评定等级: ${sizing.asmeLevel.level}级`,
    `  验收结论: ${sizing.asmeLevel.acceptance}`,
    '',
    '─── 选用参数 ────────────────────────────',
    `  声速: ${SOUND_VELOCITY} m/s (钢)`,
    `  评定方法: -6dB 降幅法`,
    `  选区采样点: ${sizing.pointCount}`,
    '',
    '═══════════════════════════════════════════',
  ]

  return lines.join('\n')
}
