import { useMemo } from 'react'
import { generateASMEReport } from '../utils/defectSizing'
import './DefectSizingPanel.css'

export default function DefectSizingPanel({ sizingResult, onClose }) {
  const reportText = useMemo(() => {
    if (!sizingResult) return ''
    return generateASMEReport(sizingResult)
  }, [sizingResult])

  if (!sizingResult) {
    return (
      <div className="defect-panel empty">
        <div className="defect-panel-header">
          <h3>缺陷当量评定</h3>
        </div>
        <div className="defect-panel-empty">
          <p>在 C-scan 上拉框选中可疑回波区域</p>
          <p>系统将自动执行 -6dB 降幅法定量测算</p>
        </div>
      </div>
    )
  }

  const sr = sizingResult
  const bp = sr.boundaryPoints

  return (
    <div className="defect-panel">
      <div className="defect-panel-header">
        <h3>缺陷当量评定</h3>
        <button className="defect-close" onClick={onClose}>✕</button>
      </div>

      <div className="defect-level" style={{ borderColor: sr.asmeLevel.color }}>
        <span className="level-badge" style={{ background: sr.asmeLevel.color }}>
          ASME {sr.asmeLevel.level}级
        </span>
        <span className="level-verdict" style={{ color: sr.asmeLevel.color }}>
          {sr.asmeLevel.acceptance}
        </span>
      </div>

      <div className="defect-dims">
        <div className="dim-item">
          <span className="dim-label">长度 (X)</span>
          <span className="dim-value">{sr.defectLength.toFixed(2)} mm</span>
        </div>
        <div className="dim-item">
          <span className="dim-label">宽度 (Y)</span>
          <span className="dim-value">{sr.defectWidth.toFixed(2)} mm</span>
        </div>
        <div className="dim-item">
          <span className="dim-label">深度 (Z)</span>
          <span className="dim-value highlight">{sr.defectDepth.toFixed(2)} mm</span>
        </div>
      </div>

      <div className="defect-6db">
        <div className="section-title">-6dB 边界坐标</div>
        <div className="boundary-grid">
          <span>X- : {bp.xMinus.toFixed(2)} mm</span>
          <span>X+ : {bp.xPlus.toFixed(2)} mm</span>
          <span>Y- : {bp.yMinus.toFixed(2)} mm</span>
          <span>Y+ : {bp.yPlus.toFixed(2)} mm</span>
        </div>
      </div>

      <div className="defect-params">
        <div className="section-title">当量参数</div>
        <div className="param-row">
          <span className="param-label">峰值幅度</span>
          <span className="param-value">{sr.peakAmplitude} ({sr.peakAmplitudePctFSH.toFixed(1)}% FSH)</span>
        </div>
        <div className="param-row">
          <span className="param-label">-6dB 参考值</span>
          <span className="param-value">{sr.halfAmpDb6.toFixed(0)}</span>
        </div>
        <div className="param-row">
          <span className="param-label">投影面积</span>
          <span className="param-value">{sr.defectArea.toFixed(2)} mm²</span>
        </div>
        <div className="param-row">
          <span className="param-label">等效圆径</span>
          <span className="param-value">{sr.equivalentDiameter.toFixed(2)} mm</span>
        </div>
        <div className="param-row">
          <span className="param-label">估算体积</span>
          <span className="param-value">{sr.volume.toFixed(2)} mm³</span>
        </div>
      </div>

      <div className="defect-report">
        <div className="section-title">ASME 评定报告</div>
        <pre className="report-text">{reportText}</pre>
      </div>
    </div>
  )
}
