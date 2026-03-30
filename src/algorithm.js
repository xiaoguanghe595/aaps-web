// 遗传算法核心实现
// 评分系统：违反约束规则扣分

/**
 * 计算序列的得分
 * @param {Array} sequence - 车辆序列
 * @param {Array} rules - 约束规则
 * @param {Array} colorPriorities - 颜色优先级列表（按优先级从小到大）
 * @returns {{ score: number, violations: Array, colorViolations: number }}
 */
export function scoreSequence(sequence, rules, colorPriorities) {
  let violations = []
  let colorViolations = 0

  // 检查颜色顺序（浅→深，优先级数字越小越浅）
  const colorPriorityMap = {}
  colorPriorities.forEach(c => { colorPriorityMap[c.name] = c.priority })
  
  for (let i = 1; i < sequence.length; i++) {
    const prevColor = sequence[i - 1].color
    const curColor = sequence[i].color
    if (prevColor !== curColor) {
      const prevP = colorPriorityMap[prevColor] || 5
      const curP = colorPriorityMap[curColor] || 5
      if (prevP > curP) {
        colorViolations++
      }
    }
  }

  // 检查约束规则
  const enabledRules = rules.filter(r => r.enabled)
  
  for (const rule of enabledRules) {
    const getVal = (v) => {
      if (rule.configKey === 'color') return v.color
      if (rule.configKey === 'model') return v.model
      if (rule.configKey === 'config') return v.config
      return v.customConfig?.[rule.configKey] || ''
    }

    if (rule.type === 'dailyLimit') {
      // 每天最多N辆：按 daySize（每天生产辆数，默认60辆/天）滑动窗口，不重叠
      // daySize 用 rule.daySize 字段，没有则默认60
      const daySize = rule.daySize || 60
      let vioCount = 0
      for (let i = 0; i < sequence.length; i += daySize) {
        const daySlice = sequence.slice(i, i + daySize)
        const cnt = daySlice.filter(v => getVal(v) === rule.configValue).length
        if (cnt > rule.maxCount) vioCount += (cnt - rule.maxCount)
      }
      if (vioCount > 0) {
        violations.push({ rule: rule.name, count: vioCount, penalty: vioCount * (rule.penalty || 2) })
      }
    } else if (rule.type === 'consecutiveBlock') {
      // 连续块限制
      let block = 0, vioCount = 0
      for (const v of sequence) {
        if (getVal(v) === rule.configValue) {
          block++
          if (block > rule.maxBlock) vioCount++
        } else {
          block = 0
        }
      }
      if (vioCount > 0) {
        violations.push({ rule: rule.name, count: vioCount, penalty: vioCount * (rule.penalty || 2) })
      }
    } else if (rule.type === 'mOfN') {
      // M of N：每N辆（不重叠窗口）中至少M辆指定配置
      // 使用不重叠窗口（stride = N），而非滑动窗口，避免单次违规被计入N次
      let vioWindows = 0
      for (let i = 0; i + rule.n <= sequence.length; i += rule.n) {
        const window = sequence.slice(i, i + rule.n)
        const count = window.filter(v => getVal(v) === rule.configValue).length
        if (count < rule.m) vioWindows += (rule.m - count)  // 缺多少辆扣多少
      }
      if (vioWindows > 0) {
        violations.push({ rule: rule.name, count: vioWindows, penalty: vioWindows * (rule.penalty || 2) })
      }
    } else if (rule.type === 'evenDistribution') {
      // 均匀分布：每windowSize辆中有count辆
      let vioWindows = 0
      for (let i = 0; i <= sequence.length - rule.windowSize; i += rule.windowSize) {
        const window = sequence.slice(i, i + rule.windowSize)
        const count = window.filter(v => getVal(v) === rule.configValue).length
        const expected = rule.count
        if (Math.abs(count - expected) > 1) vioWindows++
      }
      if (vioWindows > 0) {
        violations.push({ rule: rule.name, count: vioWindows, penalty: vioWindows * (rule.penalty || 2) })
      }
    } else if (rule.type === 'fixedPosition') {
      // 指定首尾位置
      const matching = sequence.filter(v => getVal(v) === rule.configValue)
      if (matching.length > 0) {
        if (rule.position === 'first' && getVal(sequence[0]) !== rule.configValue) {
          violations.push({ rule: rule.name, count: 1, penalty: rule.penalty || 2 })
        }
        if (rule.position === 'last' && getVal(sequence[sequence.length - 1]) !== rule.configValue) {
          violations.push({ rule: rule.name, count: 1, penalty: rule.penalty || 2 })
        }
      }
    }
  }

  const totalPenalty = violations.reduce((sum, v) => sum + v.penalty, 0) + colorViolations * 3
  const maxScore = sequence.length * 2
  const score = Math.max(0, maxScore - totalPenalty)

  return { score, maxScore, violations, colorViolations, totalPenalty }
}

/**
 * 获取等级
 */
export function getGrade(score, maxScore) {
  if (maxScore === 0) return 'F'
  const ratio = score / maxScore
  if (ratio >= 0.95) return 'A'
  if (ratio >= 0.85) return 'B'
  if (ratio >= 0.70) return 'C'
  if (ratio >= 0.55) return 'D'
  return 'F'
}

/**
 * 遗传算法优化
 * @param {Array} vehicles - 车辆列表
 * @param {Array} rules - 约束规则
 * @param {Array} colorPriorities - 颜色优先级
 * @param {Object} params - GA参数
 * @param {Function} onProgress - 进度回调
 * @returns {Promise<{sequence, score, violations}>}
 */
export async function runGeneticAlgorithm(vehicles, rules, colorPriorities, params, onProgress) {
  const { populationSize, generations, crossoverRate, mutationRate, eliteSize, tournamentSize, maxTimeMinutes } = params
  const n = vehicles.length

  if (n === 0) return null

  // 时间限制（若设置了 maxTimeMinutes）
  const maxTimeMs = maxTimeMinutes > 0 ? maxTimeMinutes * 60 * 1000 : Infinity
  const startTime = Date.now()

  // 初始种群
  let population = Array.from({ length: populationSize }, () => {
    const seq = [...vehicles]
    for (let i = seq.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [seq[i], seq[j]] = [seq[j], seq[i]]
    }
    return seq
  })

  // 加入原始序列
  population[0] = [...vehicles]

  let bestSeq = population[0]
  let bestScore = scoreSequence(bestSeq, rules, colorPriorities).score
  const historyScores = []

  for (let gen = 0; gen < generations; gen++) {
    // 检查是否超时
    if (Date.now() - startTime > maxTimeMs) {
      onProgress?.({ gen, generations, bestScore, historyScores: [...historyScores], timedOut: true })
      break
    }
    // 计算适应度
    const scored = population.map(seq => {
      const { score } = scoreSequence(seq, rules, colorPriorities)
      return { seq, score }
    })
    scored.sort((a, b) => b.score - a.score)

    if (scored[0].score > bestScore) {
      bestScore = scored[0].score
      bestSeq = scored[0].seq
    }

    historyScores.push(bestScore)

    // 进度回调（每10代）
    if (gen % 10 === 0 || gen === generations - 1) {
      onProgress?.({ gen, generations, bestScore, historyScores: [...historyScores] })
      // 让出控制权给UI
      await new Promise(resolve => setTimeout(resolve, 0))
    }

    // 精英保留
    const newPop = scored.slice(0, eliteSize).map(s => [...s.seq])

    // 填充新种群
    while (newPop.length < populationSize) {
      // 锦标赛选择
      const select = () => {
        let best = scored[Math.floor(Math.random() * scored.length)]
        for (let k = 1; k < tournamentSize; k++) {
          const candidate = scored[Math.floor(Math.random() * scored.length)]
          if (candidate.score > best.score) best = candidate
        }
        return best.seq
      }

      const parent1 = select()
      const parent2 = select()

      let child
      if (Math.random() < crossoverRate) {
        // 顺序交叉（OX）
        child = orderCrossover(parent1, parent2)
      } else {
        child = [...parent1]
      }

      // 变异：30% 概率做定向修复变异，70% 随机变异
      if (Math.random() < mutationRate) {
        if (Math.random() < 0.3) {
          child = mutateRepair(child, rules, colorPriorities)
        } else {
          child = mutate(child)
        }
      }

      newPop.push(child)
    }

    population = newPop
  }

  return {
    sequence: bestSeq,
    ...scoreSequence(bestSeq, rules, colorPriorities),
    historyScores,
  }
}

// 顺序交叉（OX）
function orderCrossover(p1, p2) {
  const n = p1.length
  const start = Math.floor(Math.random() * n)
  const end = Math.floor(Math.random() * n)
  const [lo, hi] = start < end ? [start, end] : [end, start]

  const child = new Array(n).fill(null)
  const segment = p1.slice(lo, hi + 1)
  for (let i = lo; i <= hi; i++) child[i] = p1[i]

  const segIds = new Set(segment.map(v => v.id))
  const remaining = p2.filter(v => !segIds.has(v.id))
  let ri = 0
  for (let i = 0; i < n; i++) {
    if (child[i] === null) child[i] = remaining[ri++]
  }
  return child
}

// 变异（随机选一种算子）
function mutate(seq) {
  const type = Math.floor(Math.random() * 3)
  const s = [...seq]
  const n = s.length
  const i = Math.floor(Math.random() * n)
  const j = Math.floor(Math.random() * n)

  if (type === 0) {
    // 交换
    [s[i], s[j]] = [s[j], s[i]]
  } else if (type === 1) {
    // 逆序
    const [lo, hi] = i < j ? [i, j] : [j, i]
    let l = lo, r = hi
    while (l < r) { [s[l], s[r]] = [s[r], s[l]]; l++; r-- }
  } else {
    // 插入：把i位置的元素插入j位置
    const [el] = s.splice(i, 1)
    s.splice(j, 0, el)
  }
  return s
}

/**
 * 定向修复变异：检测当前序列中违反约束最严重的位置，尝试交换修复
 * 相比随机变异，更有针对性，有助于跳出局部最优
 */
function mutateRepair(seq, rules, colorPriorities) {
  const s = [...seq]
  const n = s.length
  if (n < 2) return s

  const colorPriorityMap = {}
  colorPriorities.forEach(c => { colorPriorityMap[c.name] = c.priority })

  // 收集违规位置（颜色顺序逆序）
  const badPositions = []
  for (let i = 1; i < n; i++) {
    const pP = colorPriorityMap[s[i-1].color] || 5
    const cP = colorPriorityMap[s[i].color] || 5
    if (pP > cP) badPositions.push(i)
  }

  // 收集 mOfN / dailyLimit 违规窗口中的"缺少"位置
  for (const rule of rules.filter(r => r.enabled)) {
    const getVal = (v) => {
      if (rule.configKey === 'color') return v.color
      if (rule.configKey === 'model') return v.model
      if (rule.configKey === 'config') return v.config
      return v.customConfig?.[rule.configKey] || ''
    }
    if (rule.type === 'mOfN') {
      for (let i = 0; i + rule.n <= n; i += rule.n) {
        const window = s.slice(i, i + rule.n)
        const cnt = window.filter(v => getVal(v) === rule.configValue).length
        if (cnt < rule.m) {
          // 窗口内不符合条件的随机一个位置加入 badPositions
          const deficient = window.map((v, idx) => getVal(v) !== rule.configValue ? i + idx : -1).filter(x => x >= 0)
          if (deficient.length > 0) badPositions.push(deficient[Math.floor(Math.random() * deficient.length)])
        }
      }
    }
  }

  if (badPositions.length === 0) {
    // 没有检测到违规，退回随机变异
    return mutate(seq)
  }

  // 随机选一个违规位置，与序列中其他位置交换
  const targetIdx = badPositions[Math.floor(Math.random() * badPositions.length)]
  const swapIdx = Math.floor(Math.random() * n)
  ;[s[targetIdx], s[swapIdx]] = [s[swapIdx], s[targetIdx]]
  return s
}
