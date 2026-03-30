import { useState, useMemo } from 'react'
import { useStore } from '../store'
import { useT } from '../i18n'
import { runGeneticAlgorithm, scoreSequence, getGrade } from '../algorithm'
import { exportProductionResult } from '../exportResult'
import { detectConflicts, SEVERITY } from '../conflictDetector'
import { Play, RotateCcw, Settings2, ChevronDown, ChevronUp, TrendingUp, CheckCircle, Download, Zap, Clock, AlertTriangle, AlertCircle } from 'lucide-react'
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'

const PRESETS = {
  fast:     { populationSize: 80,  generations: 150,  crossoverRate: 0.85, mutationRate: 0.20, eliteSize: 4,  tournamentSize: 3 },
  standard: { populationSize: 150, generations: 300,  crossoverRate: 0.85, mutationRate: 0.15, eliteSize: 8,  tournamentSize: 5 },
  fine:     { populationSize: 250, generations: 500,  crossoverRate: 0.88, mutationRate: 0.12, eliteSize: 12, tournamentSize: 7 },
  extreme:  { populationSize: 400, generations: 1000, crossoverRate: 0.90, mutationRate: 0.10, eliteSize: 20, tournamentSize: 10 },
}

export default function SequenceOptimization() {
  const {
    vehicles, optimizedSequence, gaParams, setGaParams,
    setOptimizedSequence, rules, masterData, factories,
    activeFactoryId, setActiveFactoryId,
    optimizationResult, setOptimizationResult,
    isOptimizing, setIsOptimizing,
    productionStart, setProductionStart,
  } = useStore()
  const T = useT()
  const lang = useStore(s => s.language)
  const colorPriorities = masterData.colors

  // 当前工厂
  const factory = factories?.find(f => f.id === activeFactoryId) || factories?.[0]

  // 合并所有启用规则用于评分
  const allActiveRules = rules.filter(r => r.factoryId === factory?.id && r.enabled)

  // 约束冲突检测（合并所有车间规则统一检测）
  const conflicts = useMemo(
    () => detectConflicts(allActiveRules, vehicles),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(allActiveRules), vehicles.length]
  )
  const conflictErrors   = conflicts.filter(c => c.severity === SEVERITY.ERROR)
  const conflictWarnings = conflicts.filter(c => c.severity === SEVERITY.WARNING)

  const [progress, setProgress] = useState(null)
  const [timedOut, setTimedOut] = useState(false)
  const [historyScores, setHistoryScores] = useState([])
  const [showParams, setShowParams] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [exportMsg, setExportMsg] = useState('')

  const originalScore = scoreSequence(vehicles, allActiveRules, colorPriorities)
  const currentScore = optimizedSequence ? scoreSequence(optimizedSequence, allActiveRules, colorPriorities) : originalScore

  const handleOptimize = async () => {
    if (vehicles.length === 0) return
    setIsOptimizing(true)
    setTimedOut(false)
    setProgress({ gen: 0, generations: gaParams.generations, bestScore: 0 })
    setHistoryScores([])

    try {
      const result = await runGeneticAlgorithm(
        vehicles, allActiveRules, colorPriorities, gaParams,
        (p) => {
          setProgress(p)
          if (p.timedOut) setTimedOut(true)
          setHistoryScores(p.historyScores.map((s, i) => ({ gen: i + 1, score: s })))
        }
      )
      if (result) {
        setOptimizedSequence(result.sequence)
        setOptimizationResult(result)
      }
    } finally {
      setIsOptimizing(false)
    }
  }

  const handleReset = () => {
    setOptimizedSequence(null)
    setOptimizationResult(null)
    setProgress(null)
    setHistoryScores([])
    setExportMsg('')
    setTimedOut(false)
  }

  const handlePreset = (preset) => {
    setGaParams({ ...PRESETS[preset], preset })
  }

  const handleExport = () => {
    const seq = optimizedSequence || vehicles
    if (!seq || seq.length === 0) return
    setExporting(true)
    setExportMsg('')
    try {
      const factoryName = factory?.name || '工厂'
      const workshopConfig = factory?.workshops
        ? { ...factory.workshops, _shifts: factory.shifts || [] }
        : null
      const prodStart = productionStart || undefined
      const fileName = exportProductionResult(seq, colorPriorities, factoryName, workshopConfig, prodStart)
      setExportMsg(`✅ 已导出：${fileName}`)
    } catch (e) {
      setExportMsg(`❌ 导出失败：${e.message}`)
    } finally {
      setExporting(false)
    }
  }

  const gradeColor = { A: 'text-green-600', B: 'text-blue-600', C: 'text-yellow-600', D: 'text-orange-600', F: 'text-red-600' }
  const gradeLabel = { A: '优', B: '良', C: '中', D: '及格', F: '差' }

  const origGrade = getGrade(originalScore.score, originalScore.maxScore)
  const currGrade = getGrade(currentScore.score, currentScore.maxScore)
  const improved = optimizationResult ? currentScore.score - originalScore.score : 0

  return (
    <div className="p-6 space-y-5">
      {/* 页面标题 */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{T('序列优化')}</h1>
          <p className="text-gray-500 text-sm mt-1">
            {T('遗传算法 + 级联优化')} · {vehicles.length} {lang === 'en' ? 'vehicles' : '辆车'}
            {factory && <span className="ml-2 text-blue-500">· {factory.name} · {allActiveRules.length} {lang === 'en' ? 'rules' : '条规则'}</span>}
          </p>
        </div>
        <div className="flex gap-2 flex-wrap justify-end">
          {optimizedSequence && (
            <button onClick={handleReset} className="flex items-center gap-1.5 px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">
              <RotateCcw size={14}/> {T('重置优化')}
            </button>
          )}
          <button
            onClick={handleExport}
            disabled={exporting || vehicles.length === 0}
            className="flex items-center gap-1.5 px-3 py-2 text-sm border border-green-500 text-green-700 rounded-lg hover:bg-green-50 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Download size={14}/> {exporting ? T('导出中...') : T('导出排产结果')}
          </button>
          <button
            onClick={handleOptimize}
            disabled={isOptimizing || vehicles.length === 0}
            className="flex items-center gap-1.5 px-4 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Play size={14} className={isOptimizing ? 'animate-pulse' : ''}/>
            {isOptimizing
              ? `${T('优化中')}... ${lang === 'en' ? 'Gen' : '第'}${progress?.gen || 0}${lang === 'en' ? '' : '代'}`
              : (optimizedSequence ? T('重新优化') : T('遗传算法优化'))}
          </button>
        </div>
      </div>

      {/* 导出提示 */}
      {exportMsg && (
        <div className={`px-4 py-2 rounded-lg text-sm ${exportMsg.startsWith('✅') ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
          {exportMsg}
        </div>
      )}

      {/* 主体：左侧优化配置 + 右侧GA参数 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 左侧：优化配置 */}
        <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-5">
          <h3 className="font-semibold text-gray-900 flex items-center gap-2">
            <Settings2 size={16} className="text-blue-500"/> {T('优化配置')}
          </h3>

          {/* 选择工厂 */}
          <div>
            <div className="text-sm font-medium text-gray-700 mb-2">{T('选择工厂')}</div>
            <div className="space-y-2">
              {factories.map(f => (
                <label key={f.id} className="flex items-center gap-2 cursor-pointer group">
                  <input
                    type="radio"
                    name="activeFactory"
                    checked={activeFactoryId === f.id}
                    onChange={() => setActiveFactoryId(f.id)}
                    className="accent-blue-600"
                  />
                  <span className={`text-sm ${activeFactoryId === f.id ? 'text-blue-700 font-medium' : 'text-gray-600'}`}>
                    {f.name}
                  </span>
                  {activeFactoryId === f.id && (
                    <span className="text-xs bg-blue-100 text-blue-600 px-1.5 py-0.5 rounded">{T('当前')}</span>
                  )}
                </label>
              ))}
            </div>
          </div>

          {/* 排产开始日期时间 */}
          <div>
            <div className="text-sm font-medium text-gray-700 mb-2">{T('排产开始日期')}</div>
            <div className="flex gap-2">
              <input
                type="date"
                value={productionStart ? productionStart.slice(0, 10) : ''}
                onChange={e => {
                  const datePart = e.target.value
                  const timePart = productionStart ? productionStart.slice(11, 16) : '08:00'
                  if (datePart) setProductionStart(`${datePart}T${timePart}`)
                }}
                className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
              <input
                type="time"
                value={productionStart ? productionStart.slice(11, 16) : '08:00'}
                onChange={e => {
                  const timePart = e.target.value
                  const datePart = productionStart ? productionStart.slice(0, 10) : new Date().toISOString().slice(0, 10)
                  setProductionStart(`${datePart}T${timePart}`)
                }}
                className="w-32 border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            {productionStart && (
              <div className="mt-1 text-xs text-gray-400">
                {lang === 'en'
                  ? `Starts: ${new Date(productionStart).toLocaleString('en-US')}`
                  : `排产将从 ${new Date(productionStart).toLocaleString('zh-CN')} 开始`}
              </div>
            )}
          </div>

          {/* 操作按钮 */}
          <div className="flex gap-2 pt-2">
            <button
              onClick={handleOptimize}
              disabled={isOptimizing || vehicles.length === 0}
              className="flex-1 flex items-center justify-center gap-1.5 py-2.5 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed font-medium"
            >
              <Zap size={14} className={isOptimizing ? 'animate-pulse' : ''}/>
              {isOptimizing ? T('优化中') : T('级联优化')}
            </button>
            <button
              onClick={handleOptimize}
              disabled={isOptimizing || vehicles.length === 0}
              className="flex-1 flex items-center justify-center gap-1.5 py-2.5 text-sm bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed font-medium"
            >
              <Play size={14} className={isOptimizing ? 'animate-pulse' : ''}/>
              {isOptimizing ? `${lang === 'en' ? 'Gen' : '第'}${progress?.gen || 0}${lang === 'en' ? '...' : '代...'}` : T('遗传算法')}
            </button>
          </div>
        </div>

        {/* 右侧：遗传算法参数 */}
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <button
            className="w-full flex items-center justify-between text-left mb-1"
            onClick={() => setShowParams(!showParams)}
          >
            <span className="font-semibold text-gray-900 flex items-center gap-2">
              <TrendingUp size={16} className="text-green-500"/> {T('遗传算法参数')}
            </span>
            {showParams ? <ChevronUp size={16} className="text-gray-400"/> : <ChevronDown size={16} className="text-gray-400"/>}
          </button>

          {showParams && (
            <div className="space-y-4 mt-3">
              {/* 快速预设 */}
              <div>
                <div className="text-xs text-gray-500 mb-1.5">{T('快速预设')}</div>
                <div className="flex gap-1.5 flex-wrap">
                  {[['fast',T('快速')],['standard',T('标准')],['fine',T('精细')],['extreme',T('极致')]].map(([k,l]) => (
                    <button key={k} onClick={() => handlePreset(k)}
                      className={`px-3 py-1 text-xs rounded-lg border transition-colors ${gaParams.preset === k ? 'bg-blue-600 text-white border-blue-600' : 'border-gray-300 hover:bg-gray-50'}`}>
                      {l}
                    </button>
                  ))}
                </div>
                {gaParams.preset === 'standard' && (
                  <div className="mt-1 text-xs text-gray-400">
                    {lang === 'en'
                      ? `Pop ${gaParams.populationSize} · ${gaParams.generations} gen · Cross ${Math.round(gaParams.crossoverRate*100)}% · Mut ${Math.round(gaParams.mutationRate*100)}%`
                      : `种群${gaParams.populationSize} · ${gaParams.generations}代 · 交叉${Math.round(gaParams.crossoverRate*100)}% · 变异${Math.round(gaParams.mutationRate*100)}%`}
                  </div>
                )}
              </div>

              {/* 参数表格 */}
              <div className="grid grid-cols-2 gap-3">
                <ParamInput label={T('种群大小')} value={gaParams.populationSize} min={10} max={500}
                  onChange={v => setGaParams({ populationSize: v, preset: 'custom' })}/>
                <ParamInput label={T('迭代代数')} value={gaParams.generations} min={10} max={1000}
                  onChange={v => setGaParams({ generations: v, preset: 'custom' })}/>
                <ParamInput label={T('交叉率')} value={gaParams.crossoverRate} min={0.1} max={1} step={0.05} decimal
                  onChange={v => setGaParams({ crossoverRate: v, preset: 'custom' })}/>
                <ParamInput label={T('变异率')} value={gaParams.mutationRate} min={0.01} max={0.5} step={0.01} decimal
                  onChange={v => setGaParams({ mutationRate: v, preset: 'custom' })}/>
                <ParamInput label={T('精英保留数')} value={gaParams.eliteSize} min={1} max={20}
                  onChange={v => setGaParams({ eliteSize: v, preset: 'custom' })}/>
                <ParamInput label={T('锦标赛大小')} value={gaParams.tournamentSize} min={2} max={10}
                  onChange={v => setGaParams({ tournamentSize: v, preset: 'custom' })}/>
              </div>

              {/* 最大优化时间 */}
              <div className="border-t border-gray-100 pt-3">
                <div className="flex items-center gap-2 mb-2">
                  <Clock size={13} className="text-orange-500"/>
                  <span className="text-xs font-medium text-gray-700">{T('最大优化时间（分钟）')}</span>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min={1} max={60} step={1}
                    value={gaParams.maxTimeMinutes || 5}
                    onChange={e => setGaParams({ maxTimeMinutes: Number(e.target.value), preset: 'custom' })}
                    className="flex-1 accent-orange-500"
                  />
                  <span className="text-sm font-semibold text-orange-600 w-14 text-right">
                    {gaParams.maxTimeMinutes || 5} {T('分钟')}
                  </span>
                </div>
                <div className="text-xs text-gray-400 mt-1">{T('超过时间限制后自动停止并返回当前最优结果')}</div>
              </div>

              <div className="p-2.5 bg-gray-50 rounded-lg text-xs text-gray-500 space-y-0.5">
                {lang === 'en' ? (
                  <>
                    <div>• OX Crossover + 3 mutation operators (swap/reverse/insert)</div>
                    <div>• 30% directed repair mutation (targets violating positions)</div>
                    <div>• Tournament selection + elite preservation</div>
                    <div>• Fitness: color violation -3pts, other constraints -2pts each</div>
                  </>
                ) : (
                  <>
                    <div>• 顺序交叉（OX）+ 三种变异算子（交换/逆序/插入）</div>
                    <div>• 30% 概率定向修复变异（针对违规位置）</div>
                    <div>• 锦标赛选择 + 精英保留策略</div>
                    <div>• 适应度：涂装颜色违反-3分，其他约束-2分/次</div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 约束冲突警告横幅 */}
      {conflicts.length > 0 && (
        <div className={`rounded-xl border p-4 ${
          conflictErrors.length > 0 ? 'bg-red-50 border-red-200' : 'bg-yellow-50 border-yellow-200'
        }`}>
          <div className="flex items-center gap-2 mb-2">
            {conflictErrors.length > 0
              ? <AlertCircle size={16} className="text-red-500 flex-shrink-0"/>
              : <AlertTriangle size={16} className="text-yellow-500 flex-shrink-0"/>
            }
            <span className={`text-sm font-semibold ${conflictErrors.length > 0 ? 'text-red-700' : 'text-yellow-700'}`}>
              {conflictErrors.length > 0
                ? `⚠️ 发现 ${conflictErrors.length} 处约束配置错误，优化结果可能很差——建议先到「排序规则」页面修复`
                : `注意：${conflictWarnings.length} 处约束警告，可能影响优化效果`
              }
            </span>
          </div>
          <ul className="space-y-1 ml-6">
            {[...conflictErrors, ...conflictWarnings].slice(0, 4).map((issue, i) => (
              <li key={i} className={`text-xs ${conflictErrors.length > 0 ? 'text-red-600' : 'text-yellow-700'}`}>
                • {issue.message}
              </li>
            ))}
            {conflicts.length > 4 && (
              <li className="text-xs text-gray-400">...还有 {conflicts.length - 4} 条，前往「排序规则」页面查看全部</li>
            )}
          </ul>
        </div>
      )}

      {/* 对比卡片 */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <ScoreCard title={T('原始序列得分')} score={originalScore.score} maxScore={originalScore.maxScore}
          violations={originalScore.violations.length + (originalScore.colorViolations > 0 ? 1 : 0)}
          grade={origGrade} gradeLabel={gradeLabel[origGrade]} gradeColor={gradeColor[origGrade]} tag={T('原始')} T={T} lang={lang}/>
        <div className="flex items-center justify-center">
          <div className="text-center">
            <div className={`text-3xl font-bold ${improved > 0 ? 'text-green-600' : 'text-gray-400'}`}>
              {improved > 0 ? `+${improved}` : (improved < 0 ? improved : '—')}
            </div>
            <div className="text-sm text-gray-500 mt-1">{T('分值提升')}</div>
            {optimizedSequence && (
              <div className="text-xs text-green-600 mt-1 flex items-center justify-center gap-1">
                <CheckCircle size={12}/> {T('已完成遗传算法优化')}
              </div>
            )}
            {timedOut && (
              <div className="text-xs text-orange-500 mt-1 flex items-center justify-center gap-1">
                <Clock size={11}/> {T('已达最大优化时间')}
              </div>
            )}
          </div>
        </div>
        <ScoreCard title={T('优化后序列得分')} score={currentScore.score} maxScore={currentScore.maxScore}
          violations={currentScore.violations.length + (currentScore.colorViolations > 0 ? 1 : 0)}
          grade={currGrade} gradeLabel={gradeLabel[currGrade]} gradeColor={gradeColor[currGrade]}
          tag={optimizedSequence ? T('已优化') : T('⏳ 待优化')} T={T} lang={lang}/>
      </div>

      {/* 优化进度 */}
      {(isOptimizing || historyScores.length > 0) && (
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-gray-900 flex items-center gap-2">
              <TrendingUp size={16} className="text-blue-500"/> {T('优化进度')}
              {timedOut && <span className="text-xs font-normal text-orange-500 bg-orange-50 px-2 py-0.5 rounded">{T('已超时停止')}</span>}
            </h3>
            {progress && (
              <span className="text-sm text-gray-500">
                {lang === 'en'
                  ? `Gen ${progress.gen} / ${progress.generations} · Best: ${progress.bestScore}`
                  : `第 ${progress.gen} / ${progress.generations} 代 · 最优得分: ${progress.bestScore}`}
              </span>
            )}
          </div>
          {historyScores.length > 1 && (
            <div className="h-40">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={historyScores}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0"/>
                  <XAxis dataKey="gen" tick={{ fontSize: 11 }} label={{ value: T('代数'), position: 'insideBottom', offset: -2, fontSize: 11 }}/>
                  <YAxis tick={{ fontSize: 11 }}/>
                  <Tooltip formatter={(v) => [v, T('最优得分')]}/>
                  <Line type="monotone" dataKey="score" stroke="#2563EB" strokeWidth={2} dot={false}/>
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
          {isOptimizing && progress && (
            <div className="mt-3">
              <div className="w-full bg-gray-100 rounded-full h-2">
                <div className="h-2 bg-blue-500 rounded-full transition-all duration-300"
                  style={{ width: `${(progress.gen / progress.generations) * 100}%` }}/>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 违规详情对比 */}
      {optimizedSequence && (
        <div className="bg-white rounded-xl border border-gray-200 p-5">
          <h3 className="font-semibold text-gray-900 mb-3">{T('优化后序列打分详情')}</h3>
          <div className="space-y-2">
            {currentScore.colorViolations > 0 && (
              <div className="flex items-center justify-between py-2 px-3 bg-purple-50 rounded-lg text-sm">
                <span className="text-purple-700 font-medium">{T('颜色顺序逆序')}</span>
                <span className="text-purple-700 font-medium">
                  {lang === 'en'
                    ? `${currentScore.colorViolations}x · -${currentScore.colorViolations * 3} pts`
                    : `${currentScore.colorViolations} 次 · 扣 ${currentScore.colorViolations * 3} 分`}
                </span>
              </div>
            )}
            {currentScore.violations.map((v, i) => (
              <div key={i} className="flex items-center justify-between py-2 px-3 bg-orange-50 rounded-lg text-sm">
                <span className="text-orange-700 font-medium">{v.rule}</span>
                <span className="text-orange-700 font-medium">
                  {lang === 'en'
                    ? `${v.count} violations · -${v.penalty} pts`
                    : `${v.count} 次违反 · 扣 ${v.penalty} 分`}
                </span>
              </div>
            ))}
            {!currentScore.violations.length && !currentScore.colorViolations && (
              <div className="text-center py-4 text-green-600 font-medium">{T('✅ 完美序列！所有约束均已满足')}</div>
            )}
          </div>

          {/* 调优建议 */}
          {(currentScore.violations.length > 0 || currentScore.colorViolations > 0) && (() => {
            const ratio = currentScore.score / (currentScore.maxScore || 1)
            const tips = []
            if (lang === 'en') {
              if (currentScore.colorViolations > 5) tips.push('Many color violations: Check color priority in Sort Rules, ensure all colors have priorities set')
              if (currentScore.violations.some(v => v.rule.includes('M of N') || v.rule.includes('mOfN'))) tips.push('M of N violations: Check if M/N values are realistic (actual proportion of vehicles must satisfy the requirement)')
              if (currentScore.violations.some(v => v.rule.includes('每天') || v.rule.includes('数量'))) tips.push('Daily limit violations: Daily output / maxCount is too high, increase maxCount or reduce that vehicle type')
              if (ratio < 0.7) tips.push('Score below 70%: Switch to "Fine" or "Extreme" preset, and set max time to 10+ minutes')
              if (ratio >= 0.7 && ratio < 0.9) tips.push('Score 70-90%: Try larger population (300+) and more generations (500+), or run multiple times')
            } else {
              if (currentScore.colorViolations > 5) tips.push('颜色违规较多：在排序规则中检查颜色优先级设置，确保所有颜色都已配置优先级')
              if (currentScore.violations.some(v => v.rule.includes('M of N') || v.rule.includes('mOfN'))) tips.push('M of N 违规：检查配置的 M、N 值是否合理（车辆中该属性的实际比例是否能满足要求）')
              if (currentScore.violations.some(v => v.rule.includes('每天') || v.rule.includes('数量'))) tips.push('每天数量违规：每天产量 / maxCount 的比值过高，可适当调大 maxCount 或减少该类型车辆')
              if (ratio < 0.7) tips.push('得分低于70%：建议切换到「精细」或「极致」预设，并增加最大优化时间到10分钟以上')
              if (ratio >= 0.7 && ratio < 0.9) tips.push('得分70-90%：尝试增大种群大小（300+）和迭代代数（500+），或多次运行取最优')
            }
            return tips.length > 0 ? (
              <div className="mt-4 p-3 bg-blue-50 rounded-lg border border-blue-100">
                <div className="text-xs font-semibold text-blue-700 mb-2">{T('💡 调优建议')}</div>
                <ul className="space-y-1">
                  {tips.map((t, i) => <li key={i} className="text-xs text-blue-600">• {t}</li>)}
                </ul>
              </div>
            ) : null
          })()}
        </div>
      )}
    </div>
  )
}

function ScoreCard({ title, score, maxScore, violations, grade, gradeLabel, gradeColor, tag, T, lang }) {
  if (!T) T = (k) => k
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5">
      <div className="text-sm text-gray-500 mb-1">{title}</div>
      <div className="flex items-end gap-2 mb-2">
        <span className="text-4xl font-bold text-gray-900">{score}</span>
        <span className="text-gray-400 mb-1">/ {maxScore}</span>
        <span className={`text-2xl font-bold ml-auto ${gradeColor}`}>{gradeLabel}</span>
      </div>
      <div className="w-full bg-gray-100 rounded-full h-2 mb-3">
        <div className="h-2 rounded-full bg-blue-500 transition-all"
          style={{ width: `${maxScore > 0 ? (score / maxScore) * 100 : 0}%` }}/>
      </div>
      <div className="flex items-center justify-between text-xs text-gray-500">
        <span>{violations} {T('项违反')}</span>
        <span className={`px-2 py-0.5 rounded-full text-xs ${
          tag === T('已优化') || tag === 'Optimized' ? 'bg-green-100 text-green-700' :
          tag === T('原始') || tag === 'Original' ? 'bg-gray-100 text-gray-600' : 'bg-yellow-100 text-yellow-700'
        }`}>{tag}</span>
      </div>
    </div>
  )
}

function ParamInput({ label, value, min, max, step = 1, decimal, onChange }) {
  return (
    <div>
      <label className="block text-xs text-gray-600 mb-1">{label}: <strong>{value}</strong></label>
      <input type="range" min={min} max={max} step={step} value={value}
        className="w-full accent-blue-600"
        onChange={e => onChange(decimal ? parseFloat(e.target.value) : parseInt(e.target.value))}/>
      <div className="flex justify-between text-xs text-gray-400 mt-0.5">
        <span>{min}</span><span>{max}</span>
      </div>
    </div>
  )
}
