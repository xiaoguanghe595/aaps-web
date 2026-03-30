/**
 * OrderAdjustment.jsx
 * 订单调整页面 —— 分工序交互调整排产结果
 *
 * 功能：
 *  1. 四个视图模式：整单 / 焊装 / 涂装 / 总装
 *  2. 甘特图展示三道工序时间轴（颜色区分）
 *  3. 拖拽 / 移动到 操作调整顺序
 *  4. 时序约束校验（焊→涂→总 不可逆序，违规报警+阻止）
 *  5. 重置功能（回到优化结果原始顺序）
 */
import { useState, useMemo, useCallback, useRef, useEffect } from 'react'
import { useStore } from '../store'
import { useT } from '../i18n'
import {
  computeTimeline, rescheduleWorkshop, fmtDateTime, fmtTime,
  addNaturalMinutes
} from '../scheduleUtils'
import {
  AlertTriangle, RotateCcw, GripVertical, ChevronUp, ChevronDown,
  ArrowRight, Info, CheckCircle, XCircle, Calendar, Clock,
  Layers, Hammer, Paintbrush, Wrench, Filter
} from 'lucide-react'

// ── 常量 ─────────────────────────────────────────────────────────

const WORKSHOP_KEYS = ['welding', 'painting', 'assembly']
const WORKSHOP_LABELS = { welding: '焊装', painting: '涂装', assembly: '总装' }
const WORKSHOP_LABELS_EN = { welding: 'Welding', painting: 'Painting', assembly: 'Assembly' }
const WORKSHOP_ICONS = { welding: Hammer, painting: Paintbrush, assembly: Wrench }

// 甘特图颜色（三道工序）
const GANTT_COLORS = {
  welding:  { bg: 'bg-blue-500',   border: 'border-blue-600',   text: 'text-blue-700',   light: 'bg-blue-50',   hex: '#3b82f6' },
  painting: { bg: 'bg-orange-500', border: 'border-orange-600', text: 'text-orange-700', light: 'bg-orange-50', hex: '#f97316' },
  assembly: { bg: 'bg-green-500',  border: 'border-green-600',  text: 'text-green-700',  light: 'bg-green-50',  hex: '#22c55e' },
}

// ── 工具 ─────────────────────────────────────────────────────────

function fmtShort(d) {
  if (!d) return '--:--'
  const dt = d instanceof Date ? d : new Date(d)
  return `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`
}

function fmtDateShort(d) {
  if (!d) return ''
  const dt = d instanceof Date ? d : new Date(d)
  return `${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

// ── 甘特图时间轴组件 ──────────────────────────────────────────────

/**
 * 计算甘特图中各工序块的位置（百分比）
 * @param {Object} times - timeMap[vehicleId]
 * @param {Date}   dayStart - 当天最早开始时间（x=0 基准）
 * @param {Date}   dayEnd   - 当天最晚结束时间（x=100 基准）
 * @returns {Object} { welding, painting, assembly } 每个含 { left, width }（%）
 */
function calcGanttPos(times, dayStart, dayEnd) {
  const total = dayEnd - dayStart
  if (!total || total <= 0) return {}

  function pct(d) {
    if (!d) return 0
    return Math.max(0, Math.min(100, ((d - dayStart) / total) * 100))
  }

  const result = {}
  if (times?.weld) {
    const left = pct(times.weld.enter)
    const right = pct(times.weld.leave)
    result.welding = { left, width: Math.max(0.5, right - left) }
  }
  if (times?.paint) {
    const left = pct(times.paint.enter)
    const right = pct(times.paint.leave)
    result.painting = { left, width: Math.max(0.5, right - left) }
  }
  if (times?.assem) {
    const left = pct(times.assem.enter)
    const right = pct(times.assem.leave)
    result.assembly = { left, width: Math.max(0.5, right - left) }
  }
  return result
}

// ── 拖拽排序 Hook ─────────────────────────────────────────────────

function useDragSort(seq, onReorder) {
  const dragIdx = useRef(null)
  const [dragOver, setDragOver] = useState(null)

  const handleDragStart = useCallback((idx) => {
    dragIdx.current = idx
  }, [])

  const handleDragEnter = useCallback((idx) => {
    setDragOver(idx)
  }, [])

  const handleDragEnd = useCallback(() => {
    const from = dragIdx.current
    const to = dragOver
    if (from !== null && to !== null && from !== to) {
      const newSeq = [...seq]
      const [item] = newSeq.splice(from, 1)
      newSeq.splice(to, 0, item)
      onReorder(newSeq, from, to)
    }
    dragIdx.current = null
    setDragOver(null)
  }, [dragOver, seq, onReorder])

  const handleDragOver = useCallback((e) => {
    e.preventDefault()
  }, [])

  return { dragOver, handleDragStart, handleDragEnter, handleDragEnd, handleDragOver }
}

// ── 报警面板 ─────────────────────────────────────────────────────

function AlertPanel({ violations, onDismiss }) {
  if (!violations || violations.length === 0) return null
  return (
    <div className="mb-4 rounded-lg border border-red-300 bg-red-50 p-3">
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-red-700 mb-1">⚠ 时序约束违规，操作已被阻止</p>
          {violations.map((v, i) => (
            <div key={i} className="mb-1">
              <span className="text-xs font-medium text-red-600">{v.vehicleId}：</span>
              {v.messages.map((m, j) => (
                <p key={j} className="text-xs text-red-600 pl-2">{m}</p>
              ))}
            </div>
          ))}
        </div>
        <button onClick={onDismiss} className="shrink-0 text-red-400 hover:text-red-600">
          <XCircle className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}

// ── 单行：序列表格行 ──────────────────────────────────────────────

function SeqRow({
  vehicle, idx, times, activeView,
  dayStart, dayEnd,
  isDragOver, onDragStart, onDragEnter, onDragEnd, onDragOver,
  showGantt, onMoveUp, onMoveDown, isFirst, isLast,
}) {
  const c = GANTT_COLORS
  const ganttPos = showGantt ? calcGanttPos(times, dayStart, dayEnd) : {}

  // 当前视图要高亮哪个工序
  const highlightMap = {
    welding: 'welding', painting: 'painting', assembly: 'assembly', all: null
  }
  const highlight = highlightMap[activeView]

  return (
    <div
      className={`group relative flex items-stretch border-b border-gray-100 transition-colors ${
        isDragOver ? 'bg-blue-50 border-blue-300' : 'hover:bg-gray-50'
      }`}
      draggable
      onDragStart={() => onDragStart(idx)}
      onDragEnter={() => onDragEnter(idx)}
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
    >
      {/* 拖拽手柄 */}
      <div className="flex w-7 shrink-0 cursor-grab items-center justify-center text-gray-300 active:cursor-grabbing">
        <GripVertical className="h-4 w-4" />
      </div>

      {/* 序号 */}
      <div className="flex w-8 shrink-0 items-center justify-center text-xs text-gray-400 font-mono">
        {idx + 1}
      </div>

      {/* 订单号 */}
      <div className="flex w-28 shrink-0 items-center px-1">
        <span className="truncate text-xs font-medium text-gray-700" title={vehicle.id}>
          {vehicle.id}
        </span>
      </div>

      {/* 车型+颜色 */}
      <div className="flex w-24 shrink-0 items-center px-1 gap-1">
        <span className="truncate text-xs text-gray-600">{vehicle.model}</span>
        <span className="shrink-0 truncate text-xs text-gray-400">{vehicle.color}</span>
      </div>

      {/* 时间信息 */}
      <div className="flex w-48 shrink-0 items-center gap-1 px-1">
        {['welding', 'painting', 'assembly'].map(wk => {
          const timeKey = { welding: 'weld', painting: 'paint', assembly: 'assem' }[wk]
          const t = times?.[timeKey]
          const col = c[wk]
          const isHL = !highlight || highlight === wk
          return (
            <div
              key={wk}
              className={`flex flex-col items-center rounded px-1 py-0.5 text-center transition-opacity ${
                isHL ? '' : 'opacity-30'
              }`}
              style={{ minWidth: 52 }}
            >
              <span className={`text-[10px] font-medium ${col.text}`}>{WORKSHOP_LABELS[wk]}</span>
              <span className="text-[10px] text-gray-500">{t ? fmtShort(t.enter) : '--:--'}</span>
            </div>
          )
        })}
      </div>

      {/* 甘特图 */}
      {showGantt && (
        <div className="flex-1 relative mx-2 my-1.5 rounded bg-gray-100" style={{ minWidth: 120, height: 20 }}>
          {(['welding', 'painting', 'assembly']).map(wk => {
            const pos = ganttPos[wk]
            if (!pos) return null
            const col = c[wk]
            const isHL = !highlight || highlight === wk
            return (
              <div
                key={wk}
                className={`absolute top-0 h-full rounded transition-opacity ${col.bg} ${isHL ? 'opacity-80' : 'opacity-20'}`}
                style={{ left: `${pos.left}%`, width: `${pos.width}%`, minWidth: 3 }}
                title={`${WORKSHOP_LABELS[wk]}: ${times?.[{welding:'weld',painting:'paint',assembly:'assem'}[wk]]?.enter ? fmtDateTime(times[{welding:'weld',painting:'paint',assembly:'assem'}[wk]].enter) : ''}`}
              />
            )
          })}
        </div>
      )}

      {/* 上移/下移按钮 */}
      <div className="flex shrink-0 items-center gap-0.5 pr-2 opacity-0 group-hover:opacity-100">
        <button
          disabled={isFirst}
          onClick={onMoveUp}
          className="rounded p-0.5 text-gray-400 hover:bg-gray-200 hover:text-gray-600 disabled:opacity-20"
        >
          <ChevronUp className="h-3.5 w-3.5" />
        </button>
        <button
          disabled={isLast}
          onClick={onMoveDown}
          className="rounded p-0.5 text-gray-400 hover:bg-gray-200 hover:text-gray-600 disabled:opacity-20"
        >
          <ChevronDown className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}

// ── 主页面 ────────────────────────────────────────────────────────

export default function OrderAdjustment() {
  const t = useT()
  const {
    optimizedSequence, vehicles, factories, activeFactoryId,
    masterData, productionStart, productionStartByFactory,
  } = useStore()

  // 当前工厂
  const factory = factories.find(f => f.id === activeFactoryId) || factories[0]
  const workshopConfig = useMemo(() => ({
    ...factory?.workshops,
    _shifts: factory?.shifts || [{ start: '08:00', end: '17:00' }],
  }), [factory])
  const colorPriorities = masterData?.colors || []

  // 当前工厂排产开始时间
  const prodStart = productionStartByFactory?.[activeFactoryId] || productionStart || ''

  // 基础序列（优化结果或当前车辆列表）
  const baseSeq = useMemo(() => optimizedSequence || vehicles || [], [optimizedSequence, vehicles])

  // ── 三个工序各自维护独立序列 ──
  // 初始：焊装=优化序列，涂装=按颜色重排，总装=涂装顺序
  const [weldSeq, setWeldSeq] = useState(null)
  const [paintSeq, setPaintSeq] = useState(null)
  const [assembSeq, setAssemSeq] = useState(null)

  // 当 baseSeq 变化时重新初始化
  useEffect(() => {
    if (baseSeq.length === 0) return
    const { weldingSeq, paintingSeq, assemblySeq } = computeTimeline(
      baseSeq, workshopConfig, prodStart, colorPriorities
    )
    setWeldSeq([...weldingSeq])
    setPaintSeq([...paintingSeq])
    setAssemSeq([...assemblySeq])
  }, [baseSeq]) // 只在 baseSeq 变化时重置

  // 有效序列（如果还未初始化则用 baseSeq）
  const effectiveWeld  = weldSeq  || baseSeq
  const effectivePaint = paintSeq || baseSeq
  const effectiveAssem = assembSeq || baseSeq

  // ── 计算全流程时间线 ──
  const timeline = useMemo(() => {
    if (effectiveWeld.length === 0) return { timeMap: {} }
    return computeTimeline(effectiveWeld, workshopConfig, prodStart, colorPriorities)
  }, [effectiveWeld, workshopConfig, prodStart, colorPriorities])

  // 涂装/总装 各自独立排程（用于分工序视图）
  const paintTimeline = useMemo(() => {
    if (effectivePaint.length === 0) return {}
    const { timeMap: baseMap } = computeTimeline(effectiveWeld, workshopConfig, prodStart, colorPriorities)
    const { times } = rescheduleWorkshop('painting', effectivePaint, workshopConfig, baseMap)
    const map = {}
    effectivePaint.forEach((v, i) => {
      map[v.id] = { ...baseMap[v.id], paint: times[i] }
    })
    return map
  }, [effectivePaint, effectiveWeld, workshopConfig, prodStart, colorPriorities])

  const assembTimeline = useMemo(() => {
    if (effectiveAssem.length === 0) return {}
    const { timeMap: baseMap } = computeTimeline(effectiveWeld, workshopConfig, prodStart, colorPriorities)
    // 先更新涂装
    const { times: paintTimes } = rescheduleWorkshop('painting', effectivePaint, workshopConfig, baseMap)
    const midMap = {}
    effectivePaint.forEach((v, i) => {
      midMap[v.id] = { ...baseMap[v.id], paint: paintTimes[i] }
    })
    const { times: assembTimes } = rescheduleWorkshop('assembly', effectiveAssem, workshopConfig, midMap)
    const map = {}
    effectiveAssem.forEach((v, i) => {
      map[v.id] = { ...midMap[v.id], assem: assembTimes[i] }
    })
    return map
  }, [effectiveAssem, effectivePaint, effectiveWeld, workshopConfig, prodStart, colorPriorities])

  // 合并 timeMap（最终用于甘特图渲染）
  const mergedTimeMap = useMemo(() => {
    const merged = {}
    const allIds = new Set([
      ...effectiveWeld.map(v => v.id),
      ...effectivePaint.map(v => v.id),
      ...effectiveAssem.map(v => v.id),
    ])
    allIds.forEach(id => {
      merged[id] = {
        ...(timeline.timeMap[id] || {}),
        ...(paintTimeline[id] || {}),
        ...(assembTimeline[id] || {}),
      }
    })
    return merged
  }, [timeline, paintTimeline, assembTimeline, effectiveWeld, effectivePaint, effectiveAssem])

  // ── 视图状态 ──
  const [activeView, setActiveView] = useState('all') // 'all' | 'welding' | 'painting' | 'assembly'
  const [showGantt, setShowGantt] = useState(true)
  const [violations, setViolations] = useState([])
  const [successMsg, setSuccessMsg] = useState('')

  // 移动到目标位置
  const [moveTarget, setMoveTarget] = useState('')

  // 选中的订单（用于移动到）
  const [selectedId, setSelectedId] = useState(null)

  // ── 甘特图时间轴范围 ──
  const { dayStart, dayEnd } = useMemo(() => {
    if (!mergedTimeMap || Object.keys(mergedTimeMap).length === 0) {
      const now = new Date()
      now.setHours(8, 0, 0, 0)
      const end = new Date(now)
      end.setHours(17, 0, 0, 0)
      return { dayStart: now, dayEnd: end }
    }
    let minT = null, maxT = null
    Object.values(mergedTimeMap).forEach(t => {
      if (!t) return
      ;[t.weld?.enter, t.paint?.enter, t.assem?.enter].forEach(d => {
        if (d) {
          if (!minT || d < minT) minT = d
        }
      })
      ;[t.weld?.leave, t.paint?.leave, t.assem?.leave].forEach(d => {
        if (d) {
          if (!maxT || d > maxT) maxT = d
        }
      })
    })
    if (!minT || !maxT) {
      const now = new Date()
      now.setHours(8, 0, 0, 0)
      const end = new Date(now); end.setHours(17, 0, 0, 0)
      return { dayStart: now, dayEnd: end }
    }
    // 留一点余量
    const ds = new Date(minT.getTime() - 5 * 60000)
    const de = new Date(maxT.getTime() + 5 * 60000)
    return { dayStart: ds, dayEnd: de }
  }, [mergedTimeMap])

  // ── 当前视图对应的序列 ──
  const currentSeq = useMemo(() => {
    if (activeView === 'welding') return effectiveWeld
    if (activeView === 'painting') return effectivePaint
    if (activeView === 'assembly') return effectiveAssem
    return effectiveWeld // 整单视图用焊装序列展示
  }, [activeView, effectiveWeld, effectivePaint, effectiveAssem])

  // ── 通用：执行顺序调整并校验 ──
  const applyReorder = useCallback((newSeq, workshopKey) => {
    const { violations: vols } = rescheduleWorkshop(
      workshopKey, newSeq, workshopConfig, mergedTimeMap
    )
    if (vols.length > 0) {
      setViolations(vols)
      setSuccessMsg('')
      return false
    }
    setViolations([])
    // 应用新序列
    if (workshopKey === 'welding' || activeView === 'all') {
      setWeldSeq(newSeq)
    } else if (workshopKey === 'painting') {
      setPaintSeq(newSeq)
    } else if (workshopKey === 'assembly') {
      setAssemSeq(newSeq)
    }
    setSuccessMsg(`已成功调整 ${workshopKey === 'welding' ? '焊装' : workshopKey === 'painting' ? '涂装' : '总装'} 序列`)
    setTimeout(() => setSuccessMsg(''), 3000)
    return true
  }, [activeView, workshopConfig, mergedTimeMap])

  // ── 拖拽重排（当前视图工序） ──
  const getViewWorkshop = () => {
    if (activeView === 'all') return 'welding'
    return activeView
  }

  const handleReorder = useCallback((newSeq, from, to) => {
    applyReorder(newSeq, getViewWorkshop())
  }, [applyReorder, activeView])

  const { dragOver, handleDragStart, handleDragEnter, handleDragEnd, handleDragOver } =
    useDragSort(currentSeq, handleReorder)

  // ── 上移/下移 ──
  const handleMoveItem = useCallback((idx, direction) => {
    const seq = [...currentSeq]
    const targetIdx = idx + direction
    if (targetIdx < 0 || targetIdx >= seq.length) return
    ;[seq[idx], seq[targetIdx]] = [seq[targetIdx], seq[idx]]
    applyReorder(seq, getViewWorkshop())
  }, [currentSeq, applyReorder, activeView])

  // ── 移动到指定位置 ──
  const handleMoveTo = useCallback(() => {
    if (!selectedId) return
    const target = parseInt(moveTarget, 10) - 1
    if (isNaN(target) || target < 0 || target >= currentSeq.length) return
    const fromIdx = currentSeq.findIndex(v => v.id === selectedId)
    if (fromIdx === -1) return
    const seq = [...currentSeq]
    const [item] = seq.splice(fromIdx, 1)
    seq.splice(target, 0, item)
    applyReorder(seq, getViewWorkshop())
    setSelectedId(null)
    setMoveTarget('')
  }, [selectedId, moveTarget, currentSeq, applyReorder, activeView])

  // ── 重置 ──
  const handleReset = useCallback(() => {
    if (baseSeq.length === 0) return
    const { weldingSeq, paintingSeq, assemblySeq } = computeTimeline(
      baseSeq, workshopConfig, prodStart, colorPriorities
    )
    setWeldSeq([...weldingSeq])
    setPaintSeq([...paintingSeq])
    setAssemSeq([...assemblySeq])
    setViolations([])
    setSuccessMsg('已重置为优化结果原始顺序')
    setTimeout(() => setSuccessMsg(''), 3000)
  }, [baseSeq, workshopConfig, prodStart, colorPriorities])

  // ── 空状态 ──
  if (baseSeq.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 text-gray-400">
        <Layers className="h-16 w-16 opacity-30" />
        <p className="text-lg font-medium">暂无优化结果</p>
        <p className="text-sm">请先在「序列优化」页面完成排产优化，再来此处进行人工调整</p>
      </div>
    )
  }

  // ── 视图模式 Tab ──
  const viewTabs = [
    { key: 'all',      label: t('整单视图'),    icon: Layers },
    { key: 'welding',  label: t('焊装视图'),    icon: Hammer },
    { key: 'painting', label: t('涂装视图'),    icon: Paintbrush },
    { key: 'assembly', label: t('总装视图'),    icon: Wrench },
  ]

  // ── 统计信息 ──
  const stats = useMemo(() => {
    const totalCount = baseSeq.length
    const weldCount = effectiveWeld.length
    const paintCount = effectivePaint.length
    const assembCount = effectiveAssem.length
    return { totalCount, weldCount, paintCount, assembCount }
  }, [baseSeq, effectiveWeld, effectivePaint, effectiveAssem])

  // 甘特图时间轴刻度（均匀分为6段）
  const ganttTicks = useMemo(() => {
    if (!dayStart || !dayEnd) return []
    const ticks = []
    const total = dayEnd - dayStart
    for (let i = 0; i <= 6; i++) {
      const d = new Date(dayStart.getTime() + (total * i) / 6)
      ticks.push({ pct: (i / 6) * 100, label: fmtShort(d) })
    }
    return ticks
  }, [dayStart, dayEnd])

  return (
    <div className="flex h-full flex-col gap-0 overflow-hidden">
      {/* ── 顶部标题+操作栏 ── */}
      <div className="shrink-0 border-b border-gray-200 bg-white px-6 py-3">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold text-gray-800">{t('订单调整')}</h1>
            <p className="text-xs text-gray-500 mt-0.5">
              {factory?.name} · 共 {stats.totalCount} 辆
              {prodStart ? ` · 排产开始: ${prodStart.replace('T', ' ').slice(0, 16)}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {/* 显示/隐藏甘特图 */}
            <button
              onClick={() => setShowGantt(v => !v)}
              className={`flex items-center gap-1 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                showGantt
                  ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                  : 'border-gray-300 bg-white text-gray-600 hover:bg-gray-50'
              }`}
            >
              <Calendar className="h-3.5 w-3.5" />
              {t('甘特图')}
            </button>

            {/* 重置 */}
            <button
              onClick={handleReset}
              className="flex items-center gap-1 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t('重置')}
            </button>
          </div>
        </div>

        {/* 视图模式 Tab */}
        <div className="mt-3 flex gap-1">
          {viewTabs.map(tab => {
            const Icon = tab.icon
            return (
              <button
                key={tab.key}
                onClick={() => { setActiveView(tab.key); setViolations([]) }}
                className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  activeView === tab.key
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            )
          })}

          <div className="ml-auto flex items-center gap-3 text-xs text-gray-500">
            {[['welding', effectiveWeld.length], ['painting', effectivePaint.length], ['assembly', effectiveAssem.length]].map(([wk, cnt]) => (
              <span key={wk} className="flex items-center gap-1">
                <span className={`inline-block h-2 w-2 rounded-full ${GANTT_COLORS[wk].bg}`} />
                {WORKSHOP_LABELS[wk]} {cnt}辆
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* ── 报警/成功提示 ── */}
      <div className="shrink-0 px-6 pt-3">
        <AlertPanel violations={violations} onDismiss={() => setViolations([])} />
        {successMsg && (
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-green-300 bg-green-50 px-3 py-2 text-sm text-green-700">
            <CheckCircle className="h-4 w-4 shrink-0" />
            {successMsg}
          </div>
        )}
      </div>

      {/* ── 操作区（移动到指定位置） ── */}
      <div className="shrink-0 border-b border-gray-100 bg-gray-50 px-6 py-2">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-xs text-gray-500 font-medium">{t('移动订单')}：</span>

          {/* 选择订单 */}
          <select
            value={selectedId || ''}
            onChange={e => setSelectedId(e.target.value || null)}
            className="rounded border border-gray-300 bg-white px-2 py-1 text-xs text-gray-700 focus:border-indigo-400 focus:outline-none"
            style={{ maxWidth: 180 }}
          >
            <option value="">{t('选择订单...')}</option>
            {currentSeq.map((v, i) => (
              <option key={v.id} value={v.id}>#{i + 1} {v.id} {v.model} {v.color}</option>
            ))}
          </select>

          <ArrowRight className="h-3.5 w-3.5 text-gray-400" />

          {/* 目标位置 */}
          <div className="flex items-center gap-1">
            <span className="text-xs text-gray-500">{t('第')}</span>
            <input
              type="number"
              min={1}
              max={currentSeq.length}
              value={moveTarget}
              onChange={e => setMoveTarget(e.target.value)}
              className="w-16 rounded border border-gray-300 bg-white px-2 py-1 text-xs text-center focus:border-indigo-400 focus:outline-none"
              placeholder="1"
            />
            <span className="text-xs text-gray-500">{t('位')}</span>
          </div>

          <button
            onClick={handleMoveTo}
            disabled={!selectedId || !moveTarget}
            className="rounded-md bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-40"
          >
            {t('确认移动')}
          </button>

          <div className="ml-2 flex items-center gap-1 text-xs text-gray-400">
            <Info className="h-3 w-3" />
            <span>
              {activeView === 'all'
                ? '整单视图：三道工序同步移动'
                : `${WORKSHOP_LABELS[activeView]}视图：仅调整${WORKSHOP_LABELS[activeView]}工序顺序，违反流水线时序则阻止`}
            </span>
          </div>
        </div>
      </div>

      {/* ── 序列列表 ── */}
      <div className="flex-1 overflow-auto">
        {/* 表头 */}
        <div className="sticky top-0 z-10 flex items-center border-b border-gray-200 bg-gray-50 px-0 py-1.5 text-xs font-medium text-gray-500">
          <div className="w-7 shrink-0" />
          <div className="w-8 shrink-0 text-center">#</div>
          <div className="w-28 shrink-0 px-1">订单号</div>
          <div className="w-24 shrink-0 px-1">车型/颜色</div>
          <div className="w-48 shrink-0 px-1">
            <span className="text-blue-600">焊</span> /
            <span className="text-orange-600"> 涂</span> /
            <span className="text-green-600"> 总</span> 进入时间
          </div>
          {showGantt && (
            <div className="flex-1 relative px-2" style={{ minWidth: 120 }}>
              {/* 时间轴刻度 */}
              <div className="flex justify-between text-[9px] text-gray-400 px-0">
                {ganttTicks.map((tk, i) => (
                  <span key={i} style={{ position: 'absolute', left: `${tk.pct}%`, transform: 'translateX(-50%)' }}>
                    {tk.label}
                  </span>
                ))}
              </div>
            </div>
          )}
          <div className="w-16 shrink-0" />
        </div>

        {/* 数据行 */}
        {currentSeq.map((vehicle, idx) => (
          <SeqRow
            key={vehicle.id}
            vehicle={vehicle}
            idx={idx}
            times={mergedTimeMap[vehicle.id]}
            activeView={activeView}
            dayStart={dayStart}
            dayEnd={dayEnd}
            isDragOver={dragOver === idx}
            onDragStart={handleDragStart}
            onDragEnter={handleDragEnter}
            onDragEnd={handleDragEnd}
            onDragOver={handleDragOver}
            showGantt={showGantt}
            onMoveUp={() => handleMoveItem(idx, -1)}
            onMoveDown={() => handleMoveItem(idx, 1)}
            isFirst={idx === 0}
            isLast={idx === currentSeq.length - 1}
          />
        ))}
      </div>

      {/* ── 底部统计 ── */}
      <div className="shrink-0 border-t border-gray-200 bg-gray-50 px-6 py-2">
        <div className="flex items-center gap-6 text-xs text-gray-500">
          <span className="font-medium text-gray-700">
            当前视图：
            {activeView === 'all' ? '整单' : WORKSHOP_LABELS[activeView]}
            · {currentSeq.length} 辆
          </span>
          {currentSeq.length > 0 && mergedTimeMap[currentSeq[0]?.id] && (
            <>
              <span>
                开始：
                <span className="text-blue-600 font-medium">
                  {fmtDateTime(mergedTimeMap[currentSeq[0].id]?.weld?.enter)}
                </span>
              </span>
              <span>
                结束：
                <span className="text-green-600 font-medium">
                  {fmtDateTime(mergedTimeMap[currentSeq[currentSeq.length - 1]?.id]?.assem?.leave)}
                </span>
              </span>
            </>
          )}

          <span className="ml-auto flex items-center gap-2">
            <span className="flex items-center gap-1">
              <span className="h-2 w-4 rounded-sm bg-blue-500 inline-block" /> 焊装
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-4 rounded-sm bg-orange-500 inline-block" /> 涂装
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-4 rounded-sm bg-green-500 inline-block" /> 总装
            </span>
          </span>
        </div>
      </div>
    </div>
  )
}
