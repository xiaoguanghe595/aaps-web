/**
 * 约束冲突检测器
 *
 * 检测类型：
 * 1. 数学不可行：参数本身就无解（如 mOfN m > n，dailyLimit maxCount=0）
 * 2. 数据不可行：根据实际车辆数据，约束无论如何也满足不了（如要求每5辆有3辆SUV-X，但SUV-X总占比不足）
 * 3. 约束互冲突：两条规则作用在同一字段上但要求矛盾
 * 4. 严苛警告：约束可能满足，但非常难（给 GA 带来很大压力）
 */

export const SEVERITY = {
  ERROR:   'error',   // 数学上不可能满足，必须修改
  WARNING: 'warning', // 可能满足但概率很低 / 或与其他约束存在潜在冲突
  INFO:    'info',    // 参数偏严苛，建议关注
}

/**
 * 主入口：对一批规则 + 车辆数据做冲突检测
 * @param {Array} rules    - 当前工厂+车间的所有启用规则
 * @param {Array} vehicles - 当前工厂的车辆列表
 * @returns {Array<{ severity, ruleIds, message, suggestion }>}
 */
export function detectConflicts(rules, vehicles) {
  const issues = []
  const enabled = rules.filter(r => r.enabled)
  const n = vehicles.length

  if (n === 0) return issues

  // 辅助：计算某个 configKey=configValue 的车辆数量和比例
  const getCount = (configKey, configValue) => {
    return vehicles.filter(v => {
      if (configKey === 'color')  return v.color  === configValue
      if (configKey === 'model')  return v.model  === configValue
      if (configKey === 'config') return v.config === configValue
      return (v.customConfig?.[configKey] || '') === configValue
    }).length
  }

  for (const rule of enabled) {
    const count = getCount(rule.configKey, rule.configValue)
    const ratio = count / n  // 该属性在所有车辆中的占比

    // ── 1. 数学不可行检测 ──────────────────────────────────────
    if (rule.type === 'mOfN') {
      if (rule.m > rule.n) {
        issues.push({
          severity: SEVERITY.ERROR,
          ruleIds: [rule.id],
          message: `【${rule.name}】参数错误：M(${rule.m}) > N(${rule.n})，数学上不可能满足`,
          suggestion: `将 M 减小到不超过 N（当前 N=${rule.n}）`,
        })
      } else {
        // 检查实际车辆比例是否能满足：每N辆需要M辆，即需要比例 ≥ M/N
        const required = rule.m / rule.n
        if (count === 0) {
          issues.push({
            severity: SEVERITY.ERROR,
            ruleIds: [rule.id],
            message: `【${rule.name}】车辆数据中没有 ${rule.configKey}="${rule.configValue}" 的车辆，约束永远无法满足`,
            suggestion: `在整车序列中添加 ${rule.configValue} 车辆，或删除/禁用该规则`,
          })
        } else if (ratio < required * 0.8) {
          // 实际比例 < 需求比例的80%，GA 几乎不可能满足
          issues.push({
            severity: SEVERITY.ERROR,
            ruleIds: [rule.id],
            message: `【${rule.name}】数据不足：要求每 ${rule.n} 辆中有 ${rule.m} 辆（需占比≥${Math.round(required*100)}%），但 ${rule.configValue} 实际只占 ${Math.round(ratio*100)}%（共 ${count}/${n} 辆）`,
            suggestion: `减小 M 值（建议 M ≤ ${Math.floor(ratio * rule.n)}），或增加 ${rule.configValue} 车辆数量`,
          })
        } else if (ratio < required) {
          issues.push({
            severity: SEVERITY.WARNING,
            ruleIds: [rule.id],
            message: `【${rule.name}】数据偏少：要求每 ${rule.n} 辆中有 ${rule.m} 辆（需≥${Math.round(required*100)}%），${rule.configValue} 仅占 ${Math.round(ratio*100)}%，GA 优化难度较大`,
            suggestion: `建议 M 减为 ${Math.max(1, Math.floor(ratio * rule.n))} 或增加 ${rule.configValue} 车辆`,
          })
        }
      }
    }

    if (rule.type === 'dailyLimit') {
      const daySize = rule.daySize || 60
      const daysTotal = Math.ceil(n / daySize)
      const maxAllowed = rule.maxCount * daysTotal
      if (rule.maxCount <= 0) {
        issues.push({
          severity: SEVERITY.ERROR,
          ruleIds: [rule.id],
          message: `【${rule.name}】maxCount 为 0，${rule.configValue} 无法被排入生产`,
          suggestion: `将 maxCount 设为合理正整数，或禁用该规则`,
        })
      } else if (count > maxAllowed) {
        issues.push({
          severity: SEVERITY.ERROR,
          ruleIds: [rule.id],
          message: `【${rule.name}】不可行：${rule.configValue} 共 ${count} 辆，按每天最多 ${rule.maxCount} 辆 / 约 ${daysTotal} 天，最多安排 ${maxAllowed} 辆，超出 ${count - maxAllowed} 辆`,
          suggestion: `将 maxCount 提高到 ≥ ${Math.ceil(count / daysTotal)}，或减少 ${rule.configValue} 车辆数量`,
        })
      } else if (count > maxAllowed * 0.85) {
        issues.push({
          severity: SEVERITY.WARNING,
          ruleIds: [rule.id],
          message: `【${rule.name}】接近上限：${rule.configValue} 共 ${count} 辆，每天限 ${rule.maxCount} 辆约 ${daysTotal} 天，利用率 ${Math.round(count/maxAllowed*100)}%，排列灵活性不足`,
          suggestion: `建议 maxCount 提高约 20%（至 ${Math.ceil(rule.maxCount * 1.2)}）以给 GA 留出搜索空间`,
        })
      }
    }

    if (rule.type === 'evenDistribution') {
      if (rule.count <= 0) {
        issues.push({
          severity: SEVERITY.ERROR,
          ruleIds: [rule.id],
          message: `【${rule.name}】count 为 0，无实际意义`,
          suggestion: `将 count 设为 1 及以上，或禁用该规则`,
        })
      } else {
        const required = rule.count / rule.windowSize
        if (count === 0) {
          issues.push({
            severity: SEVERITY.ERROR,
            ruleIds: [rule.id],
            message: `【${rule.name}】没有 ${rule.configValue} 车辆，均匀分布无法满足`,
            suggestion: `添加 ${rule.configValue} 车辆或禁用该规则`,
          })
        } else if (Math.abs(ratio - required) > 0.25) {
          // 实际比例与要求比例偏差超过25%
          const dir = ratio < required ? '不足' : '过多'
          issues.push({
            severity: ratio < required ? SEVERITY.ERROR : SEVERITY.WARNING,
            ruleIds: [rule.id],
            message: `【${rule.name}】均匀分布 ${dir}：每 ${rule.windowSize} 辆要有 ${rule.count} 辆 ${rule.configValue}（需占 ${Math.round(required*100)}%），实际占 ${Math.round(ratio*100)}%`,
            suggestion: ratio < required
              ? `将 count 减为 ${Math.round(ratio * rule.windowSize)}，或增加 ${rule.configValue} 车辆`
              : `将 count 增为 ${Math.round(ratio * rule.windowSize)}，或减少 ${rule.configValue} 车辆`,
          })
        }
      }
    }

    if (rule.type === 'consecutiveBlock') {
      if (count > 0 && rule.maxBlock < 1) {
        issues.push({
          severity: SEVERITY.ERROR,
          ruleIds: [rule.id],
          message: `【${rule.name}】maxBlock < 1，不允许任何 ${rule.configValue} 连续出现，等同于禁止生产`,
          suggestion: `将 maxBlock 设为 ≥ 1，或禁用该规则`,
        })
      }
    }

    if (rule.type === 'fixedPosition') {
      if (count === 0) {
        issues.push({
          severity: SEVERITY.WARNING,
          ruleIds: [rule.id],
          message: `【${rule.name}】没有 ${rule.configValue} 车辆，固定位置规则无效`,
          suggestion: `添加 ${rule.configValue} 车辆或禁用该规则`,
        })
      }
    }
  }

  // ── 2. 规则间冲突检测 ──────────────────────────────────────
  for (let i = 0; i < enabled.length; i++) {
    for (let j = i + 1; j < enabled.length; j++) {
      const a = enabled[i]
      const b = enabled[j]

      // 同字段同值：mOfN 要求密集 vs dailyLimit 要求稀疏
      if (a.configKey === b.configKey && a.configValue === b.configValue) {
        if (a.type === 'mOfN' && b.type === 'dailyLimit') {
          _checkMofNvsDailyLimit(a, b, vehicles, issues)
        } else if (b.type === 'mOfN' && a.type === 'dailyLimit') {
          _checkMofNvsDailyLimit(b, a, vehicles, issues)
        }
        // mOfN vs evenDistribution：两个窗口密度要求是否一致
        if (a.type === 'mOfN' && b.type === 'evenDistribution') {
          _checkMofNvsEvenDist(a, b, issues)
        } else if (b.type === 'mOfN' && a.type === 'evenDistribution') {
          _checkMofNvsEvenDist(b, a, issues)
        }
        // consecutiveBlock vs mOfN：连续块太小可能导致 mOfN 无法满足
        if (a.type === 'consecutiveBlock' && b.type === 'mOfN') {
          _checkConsecVsMofN(a, b, issues)
        } else if (b.type === 'consecutiveBlock' && a.type === 'mOfN') {
          _checkConsecVsMofN(b, a, issues)
        }
      }
    }
  }

  // ── 3. 整体约束强度评估 ────────────────────────────────────
  // 计算总惩罚上限（理论最差序列的惩罚），若 > maxScore 的 50% 则说明约束组合很严苛
  if (enabled.length >= 3) {
    const strictCount = enabled.filter(r => {
      if (r.type === 'mOfN') return r.m / r.n > 0.4
      if (r.type === 'evenDistribution') return true
      if (r.type === 'dailyLimit') return true
      return false
    }).length
    if (strictCount >= 3) {
      issues.push({
        severity: SEVERITY.INFO,
        ruleIds: enabled.map(r => r.id),
        message: `当前启用了 ${enabled.length} 条规则，其中 ${strictCount} 条属于密度类约束，整体约束强度较高`,
        suggestion: `建议优先满足最重要的 1-2 条规则，其余规则可暂时禁用后单独验证效果`,
      })
    }
  }

  return issues
}

function _checkMofNvsDailyLimit(mofnRule, dailyRule, vehicles, issues) {
  // mOfN 要求每N辆中有M辆（密度 = M/N）
  // dailyLimit 要求每天（daySize辆）不超过 maxCount 辆（密度 = maxCount/daySize）
  const mofnDensity = mofnRule.m / mofnRule.n
  const daySize = dailyRule.daySize || 60
  const dailyDensity = dailyRule.maxCount / daySize
  if (mofnDensity > dailyDensity * 1.1) {
    issues.push({
      severity: SEVERITY.WARNING,
      ruleIds: [mofnRule.id, dailyRule.id],
      message: `【${mofnRule.name}】要求密度 ${Math.round(mofnDensity*100)}%，但【${dailyRule.name}】每天最多 ${dailyRule.maxCount}/${daySize} 辆（${Math.round(dailyDensity*100)}%），两者要求互相矛盾`,
      suggestion: `提高 dailyLimit 的 maxCount，或降低 mOfN 的 M 值，使两者要求的密度一致`,
    })
  }
}

function _checkMofNvsEvenDist(mofnRule, evenRule, issues) {
  const mofnDensity = mofnRule.m / mofnRule.n
  const evenDensity = evenRule.count / evenRule.windowSize
  const diff = Math.abs(mofnDensity - evenDensity)
  if (diff > 0.2) {
    issues.push({
      severity: SEVERITY.WARNING,
      ruleIds: [mofnRule.id, evenRule.id],
      message: `【${mofnRule.name}】要求密度 ${Math.round(mofnDensity*100)}%，【${evenRule.name}】要求密度 ${Math.round(evenDensity*100)}%，两条规则对同一属性的要求差异超过 20%`,
      suggestion: `统一两条规则的目标密度，例如都设为 ${Math.round(((mofnDensity+evenDensity)/2)*100)}%`,
    })
  }
}

function _checkConsecVsMofN(consecRule, mofnRule, issues) {
  // 如果连续块上限 < M，那么在N辆窗口里要放M辆但每次最多连续 maxBlock 辆
  // 只要 maxBlock >= 1 且 m <= n 一般可满足，但如果 n 很小且 maxBlock=1 可能很难
  if (mofnRule.n <= consecRule.maxBlock * 2 && mofnRule.m > consecRule.maxBlock) {
    issues.push({
      severity: SEVERITY.WARNING,
      ruleIds: [consecRule.id, mofnRule.id],
      message: `【${consecRule.name}】限制最多连续 ${consecRule.maxBlock} 辆，但【${mofnRule.name}】要求每 ${mofnRule.n} 辆中有 ${mofnRule.m} 辆，在较短窗口内可能难以同时满足`,
      suggestion: `增大 mOfN 的 N 值（建议 N ≥ ${mofnRule.m + consecRule.maxBlock}），或增大连续块 maxBlock`,
    })
  }
}
