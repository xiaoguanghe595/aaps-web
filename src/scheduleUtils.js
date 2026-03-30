/**
 * scheduleUtils.js
 * 从 exportResult.js 提取的纯时序计算函数，供 OrderAdjustment 页面复用。
 * 无副作用，全部为纯函数。
 */

// ── 时间工具 ──────────────────────────────────────────────────────

/** 解析班次配置 */
export function parseShifts(shifts) {
  if (!shifts || shifts.length === 0) {
    return [{ startH: 8, startM: 0, endH: 17, endM: 0 }]
  }
  return shifts.map(s => {
    const [sh, sm] = (s.start || '08:00').split(':').map(Number)
    const [eh, em] = (s.end || '17:00').split(':').map(Number)
    return { startH: sh, startM: sm, endH: eh, endM: em }
  })
}

/** 获取某天最早上班时间 */
export function earliestShiftStart(base, shifts) {
  const parsed = parseShifts(shifts)
  const first = parsed.reduce((a, b) =>
    (a.startH * 60 + a.startM) <= (b.startH * 60 + b.startM) ? a : b
  )
  const d = new Date(base)
  d.setHours(first.startH, first.startM, 0, 0)
  return d
}

/** 获取某天最晚下班时间 */
export function latestShiftEnd(base, shifts) {
  const parsed = parseShifts(shifts)
  const last = parsed.reduce((a, b) =>
    (a.endH * 60 + a.endM) >= (b.endH * 60 + b.endM) ? a : b
  )
  const d = new Date(base)
  d.setHours(last.endH, last.endM, 0, 0)
  return d
}

/** 将时间推进到下一个工作时间 */
export function snapToWorkTime(dt, shifts) {
  let d = new Date(dt)
  let safety = 0
  while (safety++ < 20) {
    while (d.getDay() === 0 || d.getDay() === 6) {
      d = earliestShiftStart(new Date(d.getTime() + 86400000), shifts)
    }
    const parsed = parseShifts(shifts)
    const totalMin = d.getHours() * 60 + d.getMinutes()
    const sorted = [...parsed].sort((a, b) => (a.startH * 60 + a.startM) - (b.startH * 60 + b.startM))
    let inShift = false
    let nextShiftStart = null
    for (const s of sorted) {
      const st = s.startH * 60 + s.startM
      const et = s.endH * 60 + s.endM
      if (totalMin >= st && totalMin < et) { inShift = true; break }
      if (totalMin < st) { nextShiftStart = { h: s.startH, m: s.startM }; break }
    }
    if (inShift) return d
    if (nextShiftStart) {
      d = new Date(d)
      d.setHours(nextShiftStart.h, nextShiftStart.m, 0, 0)
      return d
    }
    const tomorrow = new Date(d)
    tomorrow.setDate(tomorrow.getDate() + 1)
    d = earliestShiftStart(tomorrow, shifts)
  }
  return d
}

/** 在工作时间内加上 N 秒（跨下班顺延） */
export function addWorkSeconds(base, seconds, shifts) {
  let d = snapToWorkTime(new Date(base), shifts)
  let remaining = seconds
  let safety = 0
  while (remaining > 0 && safety++ < 500) {
    const parsed = parseShifts(shifts)
    const sorted = [...parsed].sort((a, b) => (a.startH * 60 + a.startM) - (b.startH * 60 + b.startM))
    const totalMin = d.getHours() * 60 + d.getMinutes()
    const totalSec = totalMin * 60 + d.getSeconds()
    let curShift = null
    for (const s of sorted) {
      const st = s.startH * 60 + s.startM
      const et = s.endH * 60 + s.endM
      if (totalMin >= st && totalMin < et) { curShift = s; break }
    }
    if (!curShift) { d = snapToWorkTime(d, shifts); continue }
    const endOfShiftSec = (curShift.endH * 60 + curShift.endM) * 60
    const availableSec = endOfShiftSec - totalSec
    if (remaining <= availableSec) {
      d = new Date(d.getTime() + remaining * 1000)
      remaining = 0
    } else {
      remaining -= availableSec
      const shiftEndMin = curShift.endH * 60 + curShift.endM
      let nextStart = null
      for (const s of sorted) {
        if ((s.startH * 60 + s.startM) > shiftEndMin) { nextStart = s; break }
      }
      if (nextStart) {
        d = new Date(d)
        d.setHours(nextStart.startH, nextStart.startM, 0, 0)
      } else {
        const tomorrow = new Date(d)
        tomorrow.setDate(tomorrow.getDate() + 1)
        d = earliestShiftStart(tomorrow, shifts)
        while (d.getDay() === 0 || d.getDay() === 6) {
          const next = new Date(d)
          next.setDate(next.getDate() + 1)
          d = earliestShiftStart(next, shifts)
        }
      }
    }
  }
  return d
}

/** 自然时间加分钟（缓冲区不受上下班约束） */
export function addNaturalMinutes(base, minutes) {
  return new Date(base.getTime() + minutes * 60 * 1000)
}

// ── 调度函数 ──────────────────────────────────────────────────────

/** 按工作节拍调度一组车辆 */
export function scheduleTakt(seq, taktSec, startTime, shifts) {
  const times = []
  const dayStart = earliestShiftStart(startTime, shifts)
  let cur = startTime < dayStart ? dayStart : new Date(startTime)
  cur = snapToWorkTime(cur, shifts)
  for (let i = 0; i < seq.length; i++) {
    const enter = new Date(cur)
    const leave = addWorkSeconds(enter, taktSec, shifts)
    times.push({ enter, leave })
    cur = addWorkSeconds(enter, taktSec, shifts)
  }
  return times
}

/** 连续流水线调度（涂装/总装） */
export function scheduleWithPrev(seq, taktSec, getPrevLeave, shifts) {
  if (seq.length === 0) return []
  let earliest = null
  for (const v of seq) {
    const t = getPrevLeave(v)
    if (t && (!earliest || t < earliest)) earliest = t
  }
  let firstEnter = earliest ? new Date(earliest) : new Date()
  firstEnter = snapToWorkTime(firstEnter, shifts)
  return scheduleTakt(seq, taktSec, firstEnter, shifts)
}

// ── 核心：计算全流程时间线 ─────────────────────────────────────────

/**
 * 根据焊装序列+工厂配置，计算每辆车三道工序的完整时间线
 *
 * @param {Array}  weldingSeq      - 焊装序列
 * @param {Object} workshopConfig  - factory.workshops { welding, painting, assembly, _shifts }
 * @param {string} prodStart       - 排产开始时间字符串
 * @param {Array}  colorPriorities - 颜色优先级列表（用于涂装重排）
 * @returns {Object} { weldingSeq, paintingSeq, assemblySeq, timeMap }
 *   timeMap[vehicleId] = {
 *     weld:  { enter: Date, leave: Date },
 *     wbs:   { enter: Date, leave: Date },
 *     paint: { enter: Date, leave: Date },
 *     pbs:   { enter: Date, leave: Date },
 *     assem: { enter: Date, leave: Date },
 *   }
 */
export function computeTimeline(weldingSeq, workshopConfig, prodStart, colorPriorities = []) {
  if (!weldingSeq || weldingSeq.length === 0) return { weldingSeq: [], paintingSeq: [], assemblySeq: [], timeMap: {} }

  const wCfg = workshopConfig?.welding  || {}
  const pCfg = workshopConfig?.painting || {}
  const aCfg = workshopConfig?.assembly || {}

  const WELD_TAKT_SEC  = (wCfg.taktTime  || 60)
  const PAINT_TAKT_SEC = (pCfg.taktTime  || 72)
  const ASSEM_TAKT_SEC = (aCfg.taktTime  || 60)
  const WBS_BUFFER_MIN = wCfg.bufferDuration || 30
  const PBS_BUFFER_MIN = pCfg.bufferDuration || 30

  const factoryShifts = workshopConfig?._shifts || [{ start: '08:00', end: '17:00' }]
  const baseStart = prodStart ? new Date(prodStart) : new Date()

  // 涂装重排（按颜色优先级）
  const colorPriorityMap = {}
  colorPriorities.forEach(c => { colorPriorityMap[c.name] = c.priority })

  const paintingSeq = [...weldingSeq].sort((a, b) => {
    const pa = colorPriorityMap[a.color] ?? 99
    const pb = colorPriorityMap[b.color] ?? 99
    if (pa !== pb) return pa - pb
    return weldingSeq.indexOf(a) - weldingSeq.indexOf(b)
  })
  const assemblySeq = [...paintingSeq]

  // 焊装时间
  const weldTimes = scheduleTakt(weldingSeq, WELD_TAKT_SEC, baseStart, factoryShifts)

  // WBS 缓冲
  const wbsTimeMap = {}
  weldingSeq.forEach((v, i) => {
    const enter = new Date(weldTimes[i].leave)
    const leave = addNaturalMinutes(enter, WBS_BUFFER_MIN)
    wbsTimeMap[v.id] = { enter, leave }
  })

  // 涂装时间
  const paintTimes = scheduleWithPrev(
    paintingSeq, PAINT_TAKT_SEC,
    v => wbsTimeMap[v.id]?.leave || baseStart,
    factoryShifts
  )

  // PBS 缓冲
  const pbsTimeMap = {}
  paintingSeq.forEach((v, i) => {
    const enter = new Date(paintTimes[i].leave)
    const leave = addNaturalMinutes(enter, PBS_BUFFER_MIN)
    pbsTimeMap[v.id] = { enter, leave }
  })

  // 总装时间
  const assemblyTimes = scheduleWithPrev(
    assemblySeq, ASSEM_TAKT_SEC,
    v => pbsTimeMap[v.id]?.leave || baseStart,
    factoryShifts
  )

  // 整合 timeMap
  const paintIdxMap = {}; paintingSeq.forEach((v, i) => { paintIdxMap[v.id] = i })
  const assemblyIdxMap = {}; assemblySeq.forEach((v, i) => { assemblyIdxMap[v.id] = i })

  const timeMap = {}
  weldingSeq.forEach((v, i) => {
    const pi = paintIdxMap[v.id]
    const ai = assemblyIdxMap[v.id]
    timeMap[v.id] = {
      weld:  weldTimes[i],
      wbs:   wbsTimeMap[v.id],
      paint: pi !== undefined ? paintTimes[pi]   : null,
      pbs:   pi !== undefined ? pbsTimeMap[v.id] : null,
      assem: ai !== undefined ? assemblyTimes[ai] : null,
    }
  })

  return { weldingSeq, paintingSeq, assemblySeq, timeMap }
}

// ── 约束校验 ─────────────────────────────────────────────────────

/**
 * 格式化时间为 HH:MM
 */
export function fmtTime(d) {
  if (!d) return '--:--'
  const dt = d instanceof Date ? d : new Date(d)
  return `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`
}

/**
 * 格式化时间为 YYYY-MM-DD HH:MM
 */
export function fmtDateTime(d) {
  if (!d) return ''
  const dt = d instanceof Date ? d : new Date(d)
  const y = dt.getFullYear()
  const mo = String(dt.getMonth() + 1).padStart(2, '0')
  const day = String(dt.getDate()).padStart(2, '0')
  const h = String(dt.getHours()).padStart(2, '0')
  const m = String(dt.getMinutes()).padStart(2, '0')
  return `${y}-${mo}-${day} ${h}:${m}`
}

/**
 * 校验调整后的顺序是否违反流水线时序约束
 *
 * 规则：
 *   1. 焊装结束 + WBS缓冲 ≤ 涂装开始（或涂装进入时间 ≥ WBS结束）
 *   2. 涂装结束 + PBS缓冲 ≤ 总装开始（或总装进入时间 ≥ PBS结束）
 *
 * 注意：timeMap 是重新计算后的结果（调整后的序列已经过 computeTimeline）
 * 此函数检查的是单辆车的时序是否合理
 *
 * @param {string} vehicleId
 * @param {Object} timeMap
 * @returns {{ valid: boolean, violations: string[] }}
 */
export function validateVehicleTimeline(vehicleId, timeMap) {
  const t = timeMap[vehicleId]
  if (!t) return { valid: true, violations: [] }

  const violations = []

  // 检查焊装→涂装
  if (t.wbs && t.paint) {
    if (t.paint.enter < t.wbs.leave) {
      violations.push(
        `涂装开始(${fmtDateTime(t.paint.enter)}) 早于 WBS出口(${fmtDateTime(t.wbs.leave)})，违反焊装→涂装时序`
      )
    }
  }

  // 检查涂装→总装
  if (t.pbs && t.assem) {
    if (t.assem.enter < t.pbs.leave) {
      violations.push(
        `总装开始(${fmtDateTime(t.assem.enter)}) 早于 PBS出口(${fmtDateTime(t.pbs.leave)})，违反涂装→总装时序`
      )
    }
  }

  return { valid: violations.length === 0, violations }
}

/**
 * 重新调度单工序序列（在其他两道工序固定的情况下，只重排当前工序）
 *
 * @param {string} workshopKey   - 'welding' | 'painting' | 'assembly'
 * @param {Array}  newSeq        - 该工序新的车辆顺序
 * @param {Object} workshopConfig
 * @param {Object} existingTimeMap - 其他工序的已有时间（用于 scheduleWithPrev）
 * @returns {Object} { times: Array<{enter, leave}>, violations: Array }
 */
export function rescheduleWorkshop(workshopKey, newSeq, workshopConfig, existingTimeMap) {
  const wCfg = workshopConfig?.welding  || {}
  const pCfg = workshopConfig?.painting || {}
  const aCfg = workshopConfig?.assembly || {}
  const factoryShifts = workshopConfig?._shifts || [{ start: '08:00', end: '17:00' }]

  const WBS_BUFFER_MIN = wCfg.bufferDuration || 30
  const PBS_BUFFER_MIN = pCfg.bufferDuration || 30

  let times = []

  if (workshopKey === 'painting') {
    const PAINT_TAKT_SEC = pCfg.taktTime || 72
    times = scheduleWithPrev(
      newSeq, PAINT_TAKT_SEC,
      v => {
        const t = existingTimeMap[v.id]
        return t?.wbs?.leave || t?.weld?.leave || null
      },
      factoryShifts
    )
  } else if (workshopKey === 'assembly') {
    const ASSEM_TAKT_SEC = aCfg.taktTime || 60
    times = scheduleWithPrev(
      newSeq, ASSEM_TAKT_SEC,
      v => {
        const t = existingTimeMap[v.id]
        return t?.pbs?.leave || t?.paint?.leave || null
      },
      factoryShifts
    )
  } else {
    // welding - 从 baseStart 开始排
    const WELD_TAKT_SEC = wCfg.taktTime || 60
    const baseStart = existingTimeMap['__baseStart'] || new Date()
    times = scheduleTakt(newSeq, WELD_TAKT_SEC, baseStart, factoryShifts)
  }

  // 校验每辆车的时序
  const violations = []
  newSeq.forEach((v, i) => {
    const t = { ...existingTimeMap[v.id] }
    if (workshopKey === 'painting') {
      t.paint = times[i]
      // PBS 也需要更新
      t.pbs = {
        enter: new Date(times[i].leave),
        leave: addNaturalMinutes(times[i].leave, PBS_BUFFER_MIN),
      }
    } else if (workshopKey === 'assembly') {
      t.assem = times[i]
    } else {
      t.weld = times[i]
      // WBS 也更新
      t.wbs = {
        enter: new Date(times[i].leave),
        leave: addNaturalMinutes(times[i].leave, WBS_BUFFER_MIN),
      }
    }
    const { violations: vols } = validateVehicleTimeline(v.id, { [v.id]: t })
    if (vols.length > 0) {
      violations.push({ vehicleId: v.id, vehicleName: v.id, messages: vols })
    }
  })

  return { times, violations }
}
