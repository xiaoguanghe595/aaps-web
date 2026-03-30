import { useStore } from '../store'
import { useT } from '../i18n'
import { scoreSequence, getGrade } from '../algorithm'
import { Factory, Car, TrendingUp, Settings, ChevronRight, Activity, Award, AlertTriangle } from 'lucide-react'

export default function Dashboard() {
  const { vehicles, optimizedSequence, optimizationResult, factory, rules } = useStore()
  const T = useT()
  const lang = useStore(s => s.language)
  const sequence = optimizedSequence || vehicles
  const colorPriorities = useStore(s => s.masterData.colors)

  const { score, maxScore, violations, colorViolations } = scoreSequence(sequence, rules, colorPriorities)
  const grade = getGrade(score, maxScore)

  const gradeColor = {
    A: 'text-green-600 bg-green-50',
    B: 'text-blue-600 bg-blue-50',
    C: 'text-yellow-600 bg-yellow-50',
    D: 'text-orange-600 bg-orange-50',
    F: 'text-red-600 bg-red-50',
  }

  const gradeLabel = lang === 'en'
    ? { A: 'A', B: 'B', C: 'C', D: 'D', F: 'F' }
    : { A: '优', B: '良', C: '中', D: '及格', F: '差' }

  const enabledRules = rules.filter(r => r.enabled).length
  const totalViolations = violations.reduce((s, v) => s + v.count, 0) + colorViolations

  const workshops = [
    { key: 'welding',  icon: '🔧', labelKey: '焊装车间', color: 'blue' },
    { key: 'painting', icon: '🎨', labelKey: '涂装车间', color: 'purple' },
    { key: 'assembly', icon: '⚙️', labelKey: '总装车间', color: 'green' },
  ]

  const flowNodes = [
    { labelKey: '整车序列', sub: `${vehicles.length}${lang === 'en' ? ' veh' : '辆'}`, color: 'bg-blue-500' },
    null,
    { labelKey: '焊装车间', subKey: '白车身生产', color: 'bg-blue-400' },
    null,
    { labelKey: 'WBS缓冲区', sub: `${factory.workshops.welding.bufferCapacity}${lang === 'en' ? ' veh' : '辆'}`, color: 'bg-gray-300', light: true },
    null,
    { labelKey: '涂装车间', subKey: '喷涂油漆', color: 'bg-purple-400' },
    null,
    { labelKey: 'PBS缓冲区', sub: `${factory.workshops.painting.bufferCapacity}${lang === 'en' ? ' veh' : '辆'}`, color: 'bg-gray-300', light: true },
    null,
    { labelKey: '总装车间', subKey: '组件组装', color: 'bg-green-400' },
    null,
    { labelKey: '完成下线', sub: '✅', color: 'bg-green-500' },
  ]

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{T('仪表盘')}</h1>
          <p className="text-gray-500 text-sm mt-1">{factory.name} · {T('整车生产排序优化系统')}</p>
        </div>
        <div className={`flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-2xl ${gradeColor[grade]}`}>
          <Award size={24} />
          <span>{gradeLabel[grade]}</span>
          <span className="text-sm font-normal">({score}/{maxScore}{lang === 'en' ? 'pts' : '分'})</span>
        </div>
      </div>

      {/* 核心指标卡片 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={<Car size={20} className="text-blue-500"/>}   label={T('待排序车辆')} value={vehicles.length} unit={lang === 'en' ? 'veh' : '辆'} color="blue"/>
        <StatCard icon={<Activity size={20} className="text-green-500"/>} label={T('序列得分')} value={score} unit={`/ ${maxScore}`} color="green"/>
        <StatCard icon={<AlertTriangle size={20} className="text-orange-500"/>} label={T('总违反次数')} value={totalViolations} unit={lang === 'en' ? 'times' : '次'} color="orange"/>
        <StatCard icon={<Settings size={20} className="text-purple-500"/>} label={T('启用规则')} value={enabledRules} unit={lang === 'en' ? 'rules' : '条'} color="purple"/>
      </div>

      {/* 车间状态 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {workshops.map(ws => {
          const w = factory.workshops[ws.key]
          const util = Math.round((vehicles.length / (w.capacity * 5)) * 100)
          return (
            <div key={ws.key} className="bg-white rounded-xl border border-gray-200 p-5">
              <div className="flex items-center gap-3 mb-4">
                <span className="text-2xl">{ws.icon}</span>
                <div>
                  <div className="font-semibold text-gray-900">{T(ws.labelKey)}</div>
                  <div className="text-xs text-gray-500">
                    {lang === 'en' ? `Daily cap: ${w.capacity} veh/day` : `日产能 ${w.capacity} 辆/天`}
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">{T('利用率')}</span>
                  <span className="font-medium">{Math.min(util, 100)}%</span>
                </div>
                <div className="w-full bg-gray-100 rounded-full h-2">
                  <div
                    className={`h-2 rounded-full ${util > 90 ? 'bg-red-400' : util > 70 ? 'bg-yellow-400' : 'bg-green-400'}`}
                    style={{ width: `${Math.min(util, 100)}%` }}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2 mt-3 text-xs text-gray-500">
                  <div>{lang === 'en' ? `Takt: ${w.taktTime}s/veh` : `节拍: ${w.taktTime}秒/辆`}</div>
                  <div>{lang === 'en' ? `Buffer: ${w.bufferCapacity}veh` : `缓冲: ${w.bufferCapacity}辆`}</div>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* 生产流程示意 */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <h3 className="font-semibold text-gray-900 mb-4">{T('生产流程')}</h3>
        <div className="flex items-center gap-3 flex-wrap">
          {flowNodes.map((item, i) =>
            item === null ? (
              <ChevronRight key={i} size={20} className="text-gray-400 flex-shrink-0" />
            ) : (
              <div key={i} className="flex flex-col items-center">
                <div className={`${item.color} ${item.light ? 'text-gray-600' : 'text-white'} px-3 py-2 rounded-lg text-sm font-medium text-center min-w-[80px]`}>
                  {T(item.labelKey)}
                </div>
                <div className="text-xs text-gray-500 mt-1">{item.subKey ? T(item.subKey) : item.sub}</div>
              </div>
            )
          )}
        </div>
      </div>

      {/* 违规详情 */}
      {(violations.length > 0 || colorViolations > 0) && (
        <div className="bg-white rounded-xl border border-orange-200 p-5">
          <h3 className="font-semibold text-gray-900 mb-3 flex items-center gap-2">
            <AlertTriangle size={16} className="text-orange-500" />
            {T('排序规则违反详情')}
          </h3>
          <div className="space-y-2">
            {colorViolations > 0 && (
              <div className="flex items-center justify-between py-2 px-3 bg-purple-50 rounded-lg">
                <span className="text-sm text-purple-700">{T('颜色顺序违反（浅→深排列）')}</span>
                <span className="text-sm font-medium text-purple-700">
                  {lang === 'en'
                    ? `${colorViolations}x · -${colorViolations * 3}pts`
                    : `违反 ${colorViolations} 次，扣 ${colorViolations * 3} 分`}
                </span>
              </div>
            )}
            {violations.map((v, i) => (
              <div key={i} className="flex items-center justify-between py-2 px-3 bg-orange-50 rounded-lg">
                <span className="text-sm text-orange-700">{v.rule}</span>
                <span className="text-sm font-medium text-orange-700">
                  {lang === 'en'
                    ? `${v.count}x · -${v.penalty}pts`
                    : `违反 ${v.count} 次，扣 ${v.penalty} 分`}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {!violations.length && !colorViolations && (
        <div className="bg-green-50 border border-green-200 rounded-xl p-4 text-center text-green-700 font-medium">
          {T('完美序列！当前排序满足所有约束规则')}
        </div>
      )}
    </div>
  )
}

function StatCard({ icon, label, value, unit, color }) {
  const colors = {
    blue: 'bg-blue-50 border-blue-100',
    green: 'bg-green-50 border-green-100',
    orange: 'bg-orange-50 border-orange-100',
    purple: 'bg-purple-50 border-purple-100',
  }
  return (
    <div className={`${colors[color]} border rounded-xl p-4`}>
      <div className="flex items-center gap-2 mb-2">{icon}<span className="text-sm text-gray-600">{label}</span></div>
      <div className="text-3xl font-bold text-gray-900">{value}<span className="text-sm font-normal text-gray-500 ml-1">{unit}</span></div>
    </div>
  )
}
