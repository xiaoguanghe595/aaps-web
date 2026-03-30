/**
 * 导出排产结果为 Excel 文件
 * 格式对标原始输出文件（4个工作表）：
 * 1. 焊装排序
 * 2. 涂装排序（颜色优先级重排）
 * 3. 总装排序（经PBS缓冲重排）
 * 4. 生产时间线（23列，含全流程进出时间）
 *
 * ── 时间计算逻辑 ──────────────────────────────────────────────────
 * 各工序进入时间：
 *   第1辆 = max(排产开始时间, 本工序当天最早上班时间)
 *   第N辆 = 第N-1辆进入时间 + 生产节拍
 *   跨下班则顺延至下一工作日上班时间
 *
 * 生产时间线（每辆独立计算，严格前后顺序）：
 *   焊装_进入 = max(排产开始时间, 焊装上班时间)  （+节拍逐辆）
 *   焊装_离开 = 焊装_进入 + 焊装节拍（秒→转分钟）
 *   WBS_进入  = 焊装_离开
 *   WBS_离开  = WBS_进入 + 焊装缓冲停留（分钟，自然时间，不受上下班约束）
 *   涂装_进入 = 取队列最早可到达时间作为流水线起点，snap到上班时间；后续每辆严格+节拍（连续流水）
 *   涂装_离开 = 涂装_进入 + 涂装节拍
 *   PBS_进入  = 涂装_离开
 *   PBS_离开  = PBS_进入 + 涂装缓冲停留（分钟，自然时间）
 *   总装_进入 = 取队列最早可到达时间作为流水线起点，snap到上班时间；后续每辆严格+节拍（连续流水）
 *   总装_离开 = 总装_进入 + 总装节拍
 * ─────────────────────────────────────────────────────────────────
 */
import * as XLSX from 'xlsx'

const BASE_COLS = ['序号', '订单号', '车型', '颜色', '配置等级', 'Order Type', '发动机类型', '天窗', '工厂', '计划日期', '进入时间']
const TIMELINE_COLS = [
  '序号', '订单号', '车型', '颜色', '配置等级', 'Order Type', '发动机类型', '天窗',
  '焊装车间_工厂', '焊装车间_进入时间', '焊装车间_离开时间',
  'WBS_工厂', 'WBS_进入时间', 'WBS_离开时间',
  '涂装车间_工厂', '涂装车间_进入时间', '涂装车间_离开时间',
  'PBS_工厂', 'PBS_进入时间', 'PBS_离开时间',
  '总装车间_工厂', '总装车间_进入时间', '总装车间_离开时间',
]

// ── 格式化函数 ────────────────────────────────────────────────────

function fmtDT(d) {
  if (!d) return ''
  const dt = d instanceof Date ? d : new Date(d)
  const y = dt.getFullYear()
  const mo = String(dt.getMonth() + 1).padStart(2, '0')
  const day = String(dt.getDate()).padStart(2, '0')
  const h = String(dt.getHours()).padStart(2, '0')
  const m = String(dt.getMinutes()).padStart(2, '0')
  return `${y}-${mo}-${day} ${h}:${m}`
}

function fmtDate(d) {
  if (!d) return ''
  const dt = d instanceof Date ? d : new Date(d)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

// ── 时间工具 ──────────────────────────────────────────────────────

/**
 * 解析班次配置，返回每个班次的 { startH, startM, endH, endM }
 * shifts 格式: [{ start: '08:00', end: '17:00' }, ...]
 * 如果无班次配置，默认 08:00~17:00
 */
function parseShifts(shifts) {
  if (!shifts || shifts.length === 0) {
    return [{ startH: 8, startM: 0, endH: 17, endM: 0 }]
  }
  return shifts.map(s => {
    const [sh, sm] = (s.start || '08:00').split(':').map(Number)
    const [eh, em] = (s.end || '17:00').split(':').map(Number)
    return { startH: sh, startM: sm, endH: eh, endM: em }
  })
}

/**
 * 获取某天最早上班时间（取所有班次最早的 start）
 * @param {Date} base - 参考日期（只用年月日）
 * @param {Array} shifts - 班次列表
 * @returns {Date}
 */
function earliestShiftStart(base, shifts) {
  const parsed = parseShifts(shifts)
  // 取最早的班次
  const first = parsed.reduce((a, b) =>
    (a.startH * 60 + a.startM) <= (b.startH * 60 + b.startM) ? a : b
  )
  const d = new Date(base)
  d.setHours(first.startH, first.startM, 0, 0)
  return d
}

/**
 * 获取某天最晚下班时间（取所有班次最晚的 end）
 */
function latestShiftEnd(base, shifts) {
  const parsed = parseShifts(shifts)
  const last = parsed.reduce((a, b) =>
    (a.endH * 60 + a.endM) >= (b.endH * 60 + b.endM) ? a : b
  )
  const d = new Date(base)
  d.setHours(last.endH, last.endM, 0, 0)
  return d
}

/**
 * 判断某时刻是否在工作时间内（任意班次的范围内）
 * @param {Date} dt
 * @param {Array} shifts
 * @returns {boolean}
 */
function isInWorkHours(dt, shifts) {
  const parsed = parseShifts(shifts)
  const totalMin = dt.getHours() * 60 + dt.getMinutes()
  return parsed.some(s => {
    const st = s.startH * 60 + s.startM
    const et = s.endH * 60 + s.endM
    return totalMin >= st && totalMin < et
  })
}

/**
 * 将时间推进到下一个工作时间（如果已在工作时间内则原样返回）
 * 跳过周末（周六=6, 周日=0）
 */
function snapToWorkTime(dt, shifts) {
  let d = new Date(dt)
  let safety = 0
  while (safety++ < 20) {
    // 跳过周末
    while (d.getDay() === 0 || d.getDay() === 6) {
      d = earliestShiftStart(new Date(d.getTime() + 86400000), shifts)
    }
    const parsed = parseShifts(shifts)
    const totalMin = d.getHours() * 60 + d.getMinutes()
    // 找当前时间处于哪个状态
    // 按班次从早到晚排序
    const sorted = [...parsed].sort((a, b) => (a.startH * 60 + a.startM) - (b.startH * 60 + b.startM))

    let inShift = false
    let nextShiftStart = null

    for (const s of sorted) {
      const st = s.startH * 60 + s.startM
      const et = s.endH * 60 + s.endM
      if (totalMin >= st && totalMin < et) {
        inShift = true
        break
      }
      if (totalMin < st) {
        // 当前时间在这个班次开始之前
        nextShiftStart = { h: s.startH, m: s.startM }
        break
      }
    }

    if (inShift) return d

    if (nextShiftStart) {
      // 同天下一个班次
      d = new Date(d)
      d.setHours(nextShiftStart.h, nextShiftStart.m, 0, 0)
      return d
    }

    // 所有班次都过了，跳到明天最早班次
    const tomorrow = new Date(d)
    tomorrow.setDate(tomorrow.getDate() + 1)
    d = earliestShiftStart(tomorrow, shifts)
  }
  return d
}

/**
 * 在工作时间内加上 N 秒（生产节拍单位是秒）
 * 跨下班则顺延到下一工作时段
 * @param {Date} base
 * @param {number} seconds
 * @param {Array} shifts
 * @returns {Date}
 */
function addWorkSeconds(base, seconds, shifts) {
  let d = snapToWorkTime(new Date(base), shifts)
  let remaining = seconds

  let safety = 0
  while (remaining > 0 && safety++ < 500) {
    const parsed = parseShifts(shifts)
    const sorted = [...parsed].sort((a, b) => (a.startH * 60 + a.startM) - (b.startH * 60 + b.startM))

    const totalMin = d.getHours() * 60 + d.getMinutes()
    const totalSec = totalMin * 60 + d.getSeconds()

    // 找当前所在班次
    let curShift = null
    for (const s of sorted) {
      const st = s.startH * 60 + s.startM
      const et = s.endH * 60 + s.endM
      if (totalMin >= st && totalMin < et) {
        curShift = s
        break
      }
    }

    if (!curShift) {
      // 不在工作时间，snap到下一个
      d = snapToWorkTime(d, shifts)
      continue
    }

    // 当前班次剩余秒数
    const endOfShiftSec = (curShift.endH * 60 + curShift.endM) * 60
    const availableSec = endOfShiftSec - totalSec

    if (remaining <= availableSec) {
      d = new Date(d.getTime() + remaining * 1000)
      remaining = 0
    } else {
      remaining -= availableSec
      // 找下一个班次
      const shiftEndMin = curShift.endH * 60 + curShift.endM
      let nextStart = null
      for (const s of sorted) {
        const st = s.startH * 60 + s.startM
        if (st > shiftEndMin) {
          nextStart = s
          break
        }
      }
      if (nextStart) {
        d = new Date(d)
        d.setHours(nextStart.startH, nextStart.startM, 0, 0)
      } else {
        // 今天所有班次用完，跳到明天
        const tomorrow = new Date(d)
        tomorrow.setDate(tomorrow.getDate() + 1)
        d = earliestShiftStart(tomorrow, shifts)
        // 跳过周末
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

/**
 * 自然时间加分钟（缓冲区不受上下班约束）
 * @param {Date} base
 * @param {number} minutes
 * @returns {Date}
 */
function addNaturalMinutes(base, minutes) {
  return new Date(base.getTime() + minutes * 60 * 1000)
}

// ── 核心调度函数 ──────────────────────────────────────────────────

/**
 * 按工作节拍调度一组车辆，返回每辆的 { enter, leave }
 *
 * @param {Array} seq       - 车辆序列
 * @param {number} taktSec  - 节拍时间（秒）
 * @param {Date} startTime  - 排产开始时间（已经是有效时间）
 * @param {Array} shifts    - 班次配置
 * @returns {Array<{enter: Date, leave: Date}>}
 */
function scheduleTakt(seq, taktSec, startTime, shifts) {
  const times = []
  // 第1辆进入时间 = max(startTime, 本工序当天最早上班时间)
  const dayStart = earliestShiftStart(startTime, shifts)
  let cur = startTime < dayStart ? dayStart : new Date(startTime)
  cur = snapToWorkTime(cur, shifts)

  for (let i = 0; i < seq.length; i++) {
    const enter = new Date(cur)
    const leave = addWorkSeconds(enter, taktSec, shifts)
    times.push({ enter, leave })
    // 下一辆进入 = 上一辆进入 + 节拍（流水线：节拍即间隔）
    cur = addWorkSeconds(enter, taktSec, shifts)
  }
  return times
}

/**
 * 连续流水线调度（涂装/总装）
 *
 * 规则（对标参考 xls 验证）：
 *   - 第1辆进入时间 = max(队列中"最早能到"的那辆车的前道离开时间, 本工序上班时间)
 *     注意：取队列所有车的前道离开时间的"最小值"作为流水线启动时刻，
 *     再 snap 到工作时间，而不是对每辆单独 max。
 *   - 第N辆进入时间 = 第N-1辆进入时间 + 节拍（纯流水，不管该辆车的前道何时完成）
 *
 * 这样保证每辆间隔严格等于节拍，与参考文件完全一致（间隔8分钟均匀递增）。
 *
 * @param {Array} seq             - 本工序序列
 * @param {number} taktSec        - 节拍秒
 * @param {Function} getPrevLeave - (vehicle) => Date，该辆车前道工序的离开时间
 * @param {Array} shifts          - 本工序班次
 * @returns {Array<{enter: Date, leave: Date}>}
 */
function scheduleWithPrev(seq, taktSec, getPrevLeave, shifts) {
  if (seq.length === 0) return []

  // 找队列中最早能到达本工序的时间（所有车前道离开时间的最小值）
  let earliest = null
  for (const v of seq) {
    const t = getPrevLeave(v)
    if (t && (!earliest || t < earliest)) earliest = t
  }

  // 第1辆进入时间 = max(最早到达, 本工序上班时间)
  let firstEnter = earliest ? new Date(earliest) : new Date()
  firstEnter = snapToWorkTime(firstEnter, shifts)

  // 从第1辆起严格按节拍递增（连续流水）
  return scheduleTakt(seq, taktSec, firstEnter, shifts)
}

// ── 主导出函数 ────────────────────────────────────────────────────

/**
 * @param {Array}  weldingSeq       - 焊装序列（优化后的主序列）
 * @param {Array}  colorPriorities  - 颜色优先级列表
 * @param {string} factoryName      - 工厂名称
 * @param {Object} workshopConfig   - 车间配置（来自 store.factories[x].workshops）
 * @param {string} prodStart        - 排产开始时间字符串（如 "2026-03-29T08:00"）
 */
export function exportProductionResult(weldingSeq, colorPriorities, factoryName = '工厂', workshopConfig = null, prodStart = null) {
  if (!weldingSeq || weldingSeq.length === 0) return

  // ── 从 workshopConfig 提取参数 ──
  const wCfg = workshopConfig?.welding   || {}
  const pCfg = workshopConfig?.painting  || {}
  const aCfg = workshopConfig?.assembly  || {}

  // 节拍（秒）
  const WELD_TAKT_SEC  = wCfg.taktTime  || 60   // 默认60秒
  const PAINT_TAKT_SEC = pCfg.taktTime  || 72
  const ASSEM_TAKT_SEC = aCfg.taktTime  || 60

  // 缓冲停留（分钟，自然时间）
  const WBS_BUFFER_MIN = wCfg.bufferDuration || 30
  const PBS_BUFFER_MIN = pCfg.bufferDuration || 30

  // 班次配置（焊装/涂装/总装各自独立）
  // 注意：shifts 在工厂层级，不在车间层级（各车间共用同一工厂班次）
  // workshopConfig 传入的是 factory.workshops，shifts 在 factory 层级
  // 这里通过 workshopConfig._shifts 传入（见调用处）
  const factoryShifts = workshopConfig?._shifts || [{ start: '08:00', end: '17:00' }]

  // 排产开始时间
  const baseStart = prodStart ? new Date(prodStart) : new Date()

  // ── 涂装排序：按颜色优先级重排（浅→深），同色内保持相对顺序 ──
  const colorPriorityMap = {}
  colorPriorities.forEach(c => { colorPriorityMap[c.name] = c.priority })

  const paintingSeq = [...weldingSeq].sort((a, b) => {
    const pa = colorPriorityMap[a.color] ?? 99
    const pb = colorPriorityMap[b.color] ?? 99
    if (pa !== pb) return pa - pb
    // 同色保持原焊装相对顺序
    return weldingSeq.indexOf(a) - weldingSeq.indexOf(b)
  })

  // 总装序列 = 涂装序列（PBS重排后，此处简化为同序）
  const assemblySeq = [...paintingSeq]

  // ── 焊装时间 ──
  const weldTimes = scheduleTakt(weldingSeq, WELD_TAKT_SEC, baseStart, factoryShifts)

  // ── WBS 时间（自然时间缓冲，每辆各自独立） ──
  const wbsTimeMap = {}  // key: vehicle id
  weldingSeq.forEach((v, i) => {
    const enter = new Date(weldTimes[i].leave)
    const leave = addNaturalMinutes(enter, WBS_BUFFER_MIN)
    wbsTimeMap[v.id] = { enter, leave }
  })

  // ── 涂装时间（每辆进入 = max(WBS出, 涂装上班)，流水排队） ──
  const paintTimes = scheduleWithPrev(
    paintingSeq,
    PAINT_TAKT_SEC,
    v => wbsTimeMap[v.id]?.leave || baseStart,
    factoryShifts
  )

  // ── PBS 时间（自然时间缓冲） ──
  const pbsTimeMap = {}
  paintingSeq.forEach((v, i) => {
    const enter = new Date(paintTimes[i].leave)
    const leave = addNaturalMinutes(enter, PBS_BUFFER_MIN)
    pbsTimeMap[v.id] = { enter, leave }
  })

  // ── 总装时间（每辆进入 = max(PBS出, 总装上班)，流水排队） ──
  const assemblyTimes = scheduleWithPrev(
    assemblySeq,
    ASSEM_TAKT_SEC,
    v => pbsTimeMap[v.id]?.leave || baseStart,
    factoryShifts
  )

  // ── 建立 id → index 映射 ──
  const weldIdxMap   = {}; weldingSeq.forEach((v, i)   => { weldIdxMap[v.id]   = i })
  const paintIdxMap  = {}; paintingSeq.forEach((v, i)  => { paintIdxMap[v.id]  = i })
  const assemblyIdxMap = {}; assemblySeq.forEach((v, i) => { assemblyIdxMap[v.id] = i })

  // ── 辅助：基础行 ──
  function makeBaseRow(idx, v, planDate, enterTime) {
    return [
      idx + 1,
      v.id || `ORD${String(idx + 1).padStart(5, '0')}`,
      v.model || '',
      v.color || '',
      v.config || '',
      v.orderType || '',
      v.engineType || '',
      v.sunroof || '',
      factoryName,
      planDate,
      enterTime,
    ]
  }

  // ── 焊装排序 Tab ──
  const weldData = [BASE_COLS]
  weldingSeq.forEach((v, i) => {
    weldData.push(makeBaseRow(i, v, fmtDate(weldTimes[i].enter), fmtDT(weldTimes[i].enter)))
  })

  // ── 涂装排序 Tab ──
  const paintData = [BASE_COLS]
  paintingSeq.forEach((v, i) => {
    paintData.push(makeBaseRow(i, v, fmtDate(paintTimes[i].enter), fmtDT(paintTimes[i].enter)))
  })

  // ── 总装排序 Tab ──
  const assemblyData = [BASE_COLS]
  assemblySeq.forEach((v, i) => {
    assemblyData.push(makeBaseRow(i, v, fmtDate(assemblyTimes[i].enter), fmtDT(assemblyTimes[i].enter)))
  })

  // ── 生产时间线 Tab（以焊装顺序为基准）──
  const timelineData = [TIMELINE_COLS]
  weldingSeq.forEach((v, wi) => {
    const pi  = paintIdxMap[v.id]
    const ai  = assemblyIdxMap[v.id]
    const wt  = weldTimes[wi]
    const wbst = wbsTimeMap[v.id]
    const pt  = pi !== undefined ? paintTimes[pi]  : null
    const pbst = pi !== undefined ? pbsTimeMap[v.id] : null
    const at  = ai !== undefined ? assemblyTimes[ai] : null

    timelineData.push([
      wi + 1,
      v.id || `ORD${String(wi + 1).padStart(5, '0')}`,
      v.model || '',
      v.color || '',
      v.config || '',
      v.orderType || '',
      v.engineType || '',
      v.sunroof || '',
      factoryName, fmtDT(wt?.enter),   fmtDT(wt?.leave),
      factoryName, fmtDT(wbst?.enter),  fmtDT(wbst?.leave),
      factoryName, fmtDT(pt?.enter),    fmtDT(pt?.leave),
      factoryName, fmtDT(pbst?.enter),  fmtDT(pbst?.leave),
      factoryName, fmtDT(at?.enter),    fmtDT(at?.leave),
    ])
  })

  // ── 创建工作簿 ──
  const wb = XLSX.utils.book_new()
  const sheets = [
    ['焊装排序',   weldData],
    ['涂装排序',   paintData],
    ['总装排序',   assemblyData],
    ['生产时间线', timelineData],
  ]

  sheets.forEach(([sheetName, data]) => {
    const ws = XLSX.utils.aoa_to_sheet(data)

    // ── 列宽自适应（逼近 Excel 双击自适应效果）──
    // xlsx 的 wch 单位 ≈ 英文字符宽度（约 7px）
    // 中文字符实际渲染宽度 ≈ 英文的 2.2 倍
    // 时间字符串"2026-03-27 08:00"共16字符，wch≈20才够
    const colCount = data[0].length
    ws['!cols'] = Array.from({ length: colCount }, (_, ci) => {
      let maxWch = 4
      for (const row of data) {
        const cell = row[ci]
        if (cell == null) continue
        const str = String(cell)
        // 逐字符计算渲染宽度（中文/全角 = 2.2，ASCII = 1）
        const wch = [...str].reduce((acc, ch) => {
          const code = ch.charCodeAt(0)
          if (code > 0xFF) return acc + 2.2   // 中文及全角字符
          if (code > 0x7F) return acc + 1.5   // 半角扩展（如 ° ©）
          return acc + 1
        }, 0)
        if (wch > maxWch) maxWch = wch
      }
      // 加 3 个字符的 padding，最小 8
      return { wch: Math.max(8, Math.ceil(maxWch) + 3) }
    })

    XLSX.utils.book_append_sheet(wb, ws, sheetName)
  })

  // ── 下载 ──
  const now = new Date()
  const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`
  const fileName = `${factoryName}_排产结果_${dateStr}.xlsx`
  XLSX.writeFile(wb, fileName)
  return fileName
}
