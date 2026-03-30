import { useState, useMemo } from 'react'
import { useStore } from '../store'
import { useT } from '../i18n'
import { Plus, Trash2, ToggleLeft, ToggleRight, Edit3, Check, X, AlertTriangle, AlertCircle, Info, ChevronDown, ChevronUp } from 'lucide-react'
import { detectConflicts, SEVERITY } from '../conflictDetector'

const RULE_TYPES = [
  { id: 'dailyLimit',        label: '每天数量限制',  desc: '每个配置的整车每天不超过指定数量' },
  { id: 'consecutiveBlock',  label: '连续块限制',    desc: '限制同种配置车辆的连续生产数量' },
  { id: 'mOfN',              label: 'M of N',        desc: '在连续N辆整车中安排M辆指定配置车辆' },
  { id: 'evenDistribution',  label: '均匀分布',      desc: '在连续序列中均匀分布指定配置车辆' },
  { id: 'fixedPosition',     label: '指定首尾位置',  desc: '指定配置车辆在当天序列的最前面或最后面' },
]

const WORKSHOPS = [
  { key: 'welding',  name: '焊装', icon: '🔧', penalty: 2 },
  { key: 'painting', name: '涂装', icon: '🎨', penalty: 3 },
  { key: 'assembly', name: '总装', icon: '⚙️', penalty: 2 },
]

function RuleTypeBadge({ type }) {
  const colors = {
    dailyLimit: 'bg-blue-100 text-blue-700',
    consecutiveBlock: 'bg-orange-100 text-orange-700',
    mOfN: 'bg-purple-100 text-purple-700',
    evenDistribution: 'bg-green-100 text-green-700',
    fixedPosition: 'bg-pink-100 text-pink-700',
  }
  const label = RULE_TYPES.find(r => r.id === type)?.label || type
  return <span className={`px-2 py-0.5 rounded text-xs font-medium ${colors[type] || 'bg-gray-100 text-gray-600'}`}>{label}</span>
}

function RuleDetail({ rule, T, lang }) {
  if (!T) T = (k) => k  // fallback
  if (rule.type === 'dailyLimit')       return <span className="text-sm text-gray-500">{rule.configKey}={rule.configValue}，{lang === 'en' ? `max ` : '每天最多 '}<strong>{rule.maxCount}</strong>{lang === 'en' ? ` veh` : ' 辆'}</span>
  if (rule.type === 'consecutiveBlock') return <span className="text-sm text-gray-500">{rule.configKey}={rule.configValue}，{lang === 'en' ? `consecutive ≤` : '连续生产块≤'}<strong>{rule.maxBlock}</strong></span>
  if (rule.type === 'mOfN')             return <span className="text-sm text-gray-500">{rule.configKey}={rule.configValue}，{lang === 'en' ? `every ` : '每 '}<strong>{rule.n}</strong>{lang === 'en' ? ` of ` : ' 辆中 '}<strong>{rule.m}</strong>{lang === 'en' ? `` : ' 辆'}</span>
  if (rule.type === 'evenDistribution') return <span className="text-sm text-gray-500">{rule.configKey}={rule.configValue}，{lang === 'en' ? `every ` : '每 '}<strong>{rule.windowSize}</strong>{lang === 'en' ? ` spread ` : ' 辆中均分 '}<strong>{rule.count}</strong>{lang === 'en' ? `` : ' 辆'}</span>
  if (rule.type === 'fixedPosition')    return <span className="text-sm text-gray-500">{rule.configKey}={rule.configValue}，{rule.position === 'first' ? T('放在当天最前面') : T('放在当天最后面')}</span>
  return null
}

function RuleForm({ value, onChange, masterData, T }) {
  if (!T) T = (k) => k  // fallback
  const set = (k, v) => onChange(prev => ({ ...prev, [k]: v }))
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
      <div className="col-span-2 md:col-span-1">
        <label className="block text-xs text-gray-600 mb-1">{T('规则名称')}</label>
        <input className="w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          placeholder={T('输入规则名称')} value={value.name} onChange={e => set('name', e.target.value)}/>
      </div>
      <div>
        <label className="block text-xs text-gray-600 mb-1">{T('规则类型')}</label>
        <select className="w-full border rounded-lg px-3 py-2 text-sm bg-white" value={value.type}
          onChange={e => set('type', e.target.value)}>
          {RULE_TYPES.map(t => <option key={t.id} value={t.id}>{T(t.label)}</option>)}
        </select>
      </div>
      <div>
        <label className="block text-xs text-gray-600 mb-1">{T('配置键')}</label>
        <select className="w-full border rounded-lg px-3 py-2 text-sm bg-white" value={value.configKey}
          onChange={e => set('configKey', e.target.value)}>
          <option value="color">{T('颜色')}</option>
          <option value="model">{T('车型')}</option>
          <option value="config">{T('配置等级')}</option>
          {masterData.customConfigs.filter(c => c.enabled !== false).map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
        </select>
      </div>
      <div>
        <label className="block text-xs text-gray-600 mb-1">{T('配置值')}</label>
        <input className="w-full border rounded-lg px-3 py-2 text-sm" placeholder={T('如：极光红、V8...')}
          value={value.configValue} onChange={e => set('configValue', e.target.value)}/>
      </div>
      <div>
        <label className="block text-xs text-gray-600 mb-1">{T('扣分')}</label>
        <select className="w-full border rounded-lg px-3 py-2 text-sm bg-white" value={value.penalty}
          onChange={e => set('penalty', parseInt(e.target.value))}>
          <option value={2}>2{T('分')}（{T('焊装')}/{T('总装')}）</option>
          <option value={3}>3{T('分')}（{T('涂装')}）</option>
        </select>
      </div>
      {value.type === 'dailyLimit' && (
        <div>
          <label className="block text-xs text-gray-600 mb-1">{T('每日最大数量')}</label>
          <input type="number" className="w-full border rounded-lg px-3 py-2 text-sm" value={value.maxCount}
            onChange={e => set('maxCount', parseInt(e.target.value) || 1)}/>
        </div>
      )}
      {value.type === 'consecutiveBlock' && (
        <div>
          <label className="block text-xs text-gray-600 mb-1">{T('连续块大小上限')}</label>
          <input type="number" className="w-full border rounded-lg px-3 py-2 text-sm" value={value.maxBlock}
            onChange={e => set('maxBlock', parseInt(e.target.value) || 1)}/>
        </div>
      )}
      {value.type === 'mOfN' && (<>
        <div>
          <label className="block text-xs text-gray-600 mb-1">{T('N值（窗口大小）')}</label>
          <input type="number" className="w-full border rounded-lg px-3 py-2 text-sm" value={value.n}
            onChange={e => set('n', parseInt(e.target.value) || 1)}/>
        </div>
        <div>
          <label className="block text-xs text-gray-600 mb-1">{T('M值（最少数量）')}</label>
          <input type="number" className="w-full border rounded-lg px-3 py-2 text-sm" value={value.m}
            onChange={e => set('m', parseInt(e.target.value) || 1)}/>
        </div>
      </>)}
      {value.type === 'evenDistribution' && (<>
        <div>
          <label className="block text-xs text-gray-600 mb-1">{T('窗口大小')}</label>
          <input type="number" className="w-full border rounded-lg px-3 py-2 text-sm" value={value.windowSize}
            onChange={e => set('windowSize', parseInt(e.target.value) || 1)}/>
        </div>
        <div>
          <label className="block text-xs text-gray-600 mb-1">{T('分布数量')}</label>
          <input type="number" className="w-full border rounded-lg px-3 py-2 text-sm" value={value.count}
            onChange={e => set('count', parseInt(e.target.value) || 1)}/>
        </div>
      </>)}
      {value.type === 'fixedPosition' && (
        <div>
          <label className="block text-xs text-gray-600 mb-1">{T('目标位置')}</label>
          <select className="w-full border rounded-lg px-3 py-2 text-sm bg-white" value={value.position}
            onChange={e => set('position', e.target.value)}>
            <option value="first">{T('当天序列最前面')}</option>
            <option value="last">{T('当天序列最后面')}</option>
          </select>
        </div>
      )}
    </div>
  )
}

const EMPTY_RULE_EXTRA = {
  name: '', type: 'dailyLimit', enabled: true,
  configKey: 'color', configValue: '',
  maxCount: 10, maxBlock: 5, n: 5, m: 2, windowSize: 10, count: 3,
  position: 'first', penalty: 2
}

export default function SortingRules() {
  const { rules, addRule, removeRule, toggleRule, updateRule, masterData, factories, activeFactoryId, setActiveFactoryId } = useStore()
  const T = useT()
  const lang = useStore(s => s.language)
  const [wsTab, setWsTab]       = useState('welding')
  const [showAdd, setShowAdd]   = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [editDraft, setEditDraft] = useState(null)
  const [newRule, setNewRule]   = useState({ ...EMPTY_RULE_EXTRA })

  const factory = factories.find(f => f.id === activeFactoryId) || factories[0]
  const wsInfo  = WORKSHOPS.find(w => w.key === wsTab)

  // 当前工厂+车间的规则
  const wsRules = rules.filter(r => r.factoryId === factory?.id && r.workshopKey === wsTab)

  // 约束冲突检测：对当前车间规则 + 车辆数据做检测
  const vehicles = useStore(s => s.vehicles)
  const [showConflicts, setShowConflicts] = useState(true)
  const conflicts = useMemo(
    () => detectConflicts(wsRules, vehicles),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(wsRules), vehicles.length, wsTab, activeFactoryId]
  )
  const errorCount   = conflicts.filter(c => c.severity === SEVERITY.ERROR).length
  const warningCount = conflicts.filter(c => c.severity === SEVERITY.WARNING).length

  const handleAdd = () => {
    if (!newRule.name.trim() || !newRule.configValue.trim()) return
    addRule({ id: 'r' + Date.now(), factoryId: factory.id, workshopKey: wsTab, ...newRule })
    setShowAdd(false)
    setNewRule({ ...EMPTY_RULE_EXTRA })
  }

  const handleEditStart = (rule) => {
    setEditingId(rule.id)
    setEditDraft({ ...rule })
  }

  const handleEditSave = () => {
    if (!editDraft.name.trim() || !editDraft.configValue.trim()) return
    updateRule(editDraft.id, editDraft)
    setEditingId(null)
    setEditDraft(null)
  }

  const handleEditCancel = () => {
    setEditingId(null)
    setEditDraft(null)
  }

  if (!factory) return <div className="p-6 text-gray-400">{T('请先在工厂管理中添加工厂')}</div>

  return (
    <div className="p-6 space-y-4">
      {/* 标题 + 工厂选择 */}
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{T('排序规则')}</h1>
          <p className="text-gray-500 text-sm mt-1">{T('为各工厂各车间配置排序约束规则')}</p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm text-gray-500">{T('工厂：')}</label>
          <select
            value={factory.id}
            onChange={e => { setActiveFactoryId(e.target.value); setShowAdd(false); setEditingId(null) }}
            className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500">
            {factories.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
          <button onClick={() => { setShowAdd(!showAdd); setEditingId(null) }}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">
            <Plus size={13}/> {T('添加规则')}
          </button>
        </div>
      </div>

      {/* 提示条 */}
      <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-xs text-blue-700">
        {lang === 'en'
          ? <><strong>{factory.name}</strong>. Rules are maintained per factory & workshop, applied independently during optimization.<span className="ml-2">{T('焊装/总装违反: 每次 -2 分 · 涂装违反: 每次 -3 分')}</span></>
          : <>当前工厂：<strong>{factory.name}</strong>。规则按工厂 + 车间分别维护，优化时各车间独立应用对应规则。<span className="ml-2">{T('焊装/总装违反: 每次 -2 分 · 涂装违反: 每次 -3 分')}</span></>
        }
      </div>

      {/* 车间 Tabs */}
      <div className="flex gap-0 border-b border-gray-200">
        {WORKSHOPS.map(ws => {
          const count = rules.filter(r => r.factoryId === factory.id && r.workshopKey === ws.key).length
          const wsName = ws.key === 'welding' ? T('焊装') : ws.key === 'painting' ? T('涂装') : T('总装')
          return (
            <button key={ws.key} onClick={() => { setWsTab(ws.key); setShowAdd(false); setEditingId(null) }}
              className={`flex items-center gap-1.5 px-5 py-2.5 text-sm font-medium border-b-2 transition-colors relative ${
                wsTab === ws.key ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}>
              <span>{ws.icon}</span>
              {wsName}
              {count > 0 && (
                <span className={`ml-1 px-1.5 py-0.5 rounded-full text-xs font-medium ${
                  wsTab === ws.key ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-500'
                }`}>{count}</span>
              )}
            </button>
          )
        })}
      </div>

      {/* 约束冲突检测面板 */}
      {conflicts.length > 0 && (
        <div className={`rounded-xl border overflow-hidden ${
          errorCount > 0 ? 'border-red-200' : warningCount > 0 ? 'border-yellow-200' : 'border-blue-200'
        }`}>
          {/* 面板头部：可折叠 */}
          <button
            onClick={() => setShowConflicts(v => !v)}
            className={`w-full flex items-center justify-between px-4 py-3 text-sm font-medium ${
              errorCount > 0 ? 'bg-red-50 text-red-700' : warningCount > 0 ? 'bg-yellow-50 text-yellow-700' : 'bg-blue-50 text-blue-700'
            }`}>
            <div className="flex items-center gap-2">
              {errorCount > 0
                ? <AlertCircle size={16} className="text-red-500"/>
                : warningCount > 0
                ? <AlertTriangle size={16} className="text-yellow-500"/>
                : <Info size={16} className="text-blue-500"/>
              }
              <span>
                {T('约束冲突检测')}
                {errorCount > 0 && <span className="ml-2 px-1.5 py-0.5 bg-red-100 text-red-700 rounded text-xs">{errorCount}{T('项错误')}</span>}
                {warningCount > 0 && <span className="ml-2 px-1.5 py-0.5 bg-yellow-100 text-yellow-700 rounded text-xs">{warningCount}{T('项警告')}</span>}
                {!errorCount && !warningCount && <span className="ml-2 text-xs text-blue-500">{T('仅建议')}</span>}
              </span>
            </div>
            {showConflicts ? <ChevronUp size={14}/> : <ChevronDown size={14}/>}
          </button>

          {/* 冲突列表 */}
          {showConflicts && (
            <div className="divide-y divide-gray-100">
              {conflicts.map((issue, idx) => (
                <div key={idx} className={`px-4 py-3 ${
                  issue.severity === SEVERITY.ERROR   ? 'bg-red-50/60' :
                  issue.severity === SEVERITY.WARNING ? 'bg-yellow-50/60' : 'bg-blue-50/40'
                }`}>
                  <div className="flex items-start gap-2">
                    {issue.severity === SEVERITY.ERROR
                      ? <AlertCircle size={14} className="text-red-500 mt-0.5 flex-shrink-0"/>
                      : issue.severity === SEVERITY.WARNING
                      ? <AlertTriangle size={14} className="text-yellow-500 mt-0.5 flex-shrink-0"/>
                      : <Info size={14} className="text-blue-500 mt-0.5 flex-shrink-0"/>
                    }
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-medium ${
                        issue.severity === SEVERITY.ERROR   ? 'text-red-700' :
                        issue.severity === SEVERITY.WARNING ? 'text-yellow-700' : 'text-blue-700'
                      }`}>{issue.message}</p>
                      {issue.suggestion && (
                        <p className="text-xs text-gray-500 mt-1">💡 {issue.suggestion}</p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 无冲突提示（有规则且无问题时） */}
      {wsRules.filter(r => r.enabled).length > 0 && conflicts.length === 0 && (
        <div className="flex items-center gap-2 px-4 py-2.5 bg-green-50 border border-green-200 rounded-xl text-sm text-green-700">
          <span>✅</span>
          <span>{lang === 'en'
            ? `${wsRules.filter(r => r.enabled).length} rules checked — no conflicts found`
            : `当前 ${wsRules.filter(r => r.enabled).length} 条规则经检测无明显冲突，可以正常优化`}
          </span>
        </div>
      )}

      {/* 添加规则面板 */}
      {showAdd && (
        <div className="bg-gray-50 border border-gray-200 rounded-xl p-5">
          <h3 className="font-medium text-gray-900 mb-1">{T('添加规则')}
            <span className="ml-2 text-sm font-normal text-gray-500">
              — {factory.name} · {wsInfo?.icon} {wsInfo?.key === 'welding' ? T('焊装') : wsInfo?.key === 'painting' ? T('涂装') : T('总装')}
            </span>
          </h3>
          <p className="text-xs text-gray-400 mb-4">
            {lang === 'en'
              ? `Rules will be applied to ${wsInfo?.key === 'welding' ? 'welding' : wsInfo?.key === 'painting' ? 'painting' : 'assembly'} optimization in ${factory.name}`
              : `规则将应用于该工厂的 ${wsInfo?.name} 排序优化`}
          </p>
          <RuleForm value={newRule} onChange={setNewRule} masterData={masterData} T={T}/>
          <div className="flex gap-2 mt-4">
            <button onClick={handleAdd} className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">{T('保存规则')}</button>
            <button onClick={() => setShowAdd(false)} className="px-4 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50">{T('取消')}</button>
          </div>
          <div className="mt-3 p-3 bg-white rounded-lg border border-gray-100 text-xs text-gray-500">
            <strong>{T('当前选择：')}</strong>{RULE_TYPES.find(t => t.id === newRule.type)?.desc}
          </div>
        </div>
      )}

      {/* 规则列表 */}
      {wsRules.length === 0 ? (
        <div className="text-center py-12 text-gray-400 bg-white rounded-xl border border-dashed border-gray-200">
          <div className="text-4xl mb-3">{wsInfo?.icon}</div>
          <p className="text-sm">{factory.name} · {wsInfo?.key === 'welding' ? T('焊装') : wsInfo?.key === 'painting' ? T('涂装') : T('总装')} {T('暂无排序规则')}</p>
          <button onClick={() => setShowAdd(true)} className="mt-2 text-blue-500 text-sm underline">{T('点击添加规则')}</button>
        </div>
      ) : (
        <div className="space-y-2">
          {wsRules.map((rule, i) => (
            <div key={rule.id} className={`bg-white rounded-xl border transition-all ${
              editingId === rule.id ? 'border-blue-300 shadow-sm' : rule.enabled ? 'border-gray-200' : 'border-gray-100 opacity-60'
            }`}>
              <div className="flex items-center gap-3 p-4">
                <span className="text-gray-400 text-sm w-5 text-center flex-shrink-0">{i + 1}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-gray-900">{rule.name}</span>
                    <RuleTypeBadge type={rule.type}/>
                    <span className="text-xs text-gray-400">{lang === 'en' ? `-${rule.penalty || 2}pts` : `扣${rule.penalty || 2}分`}</span>
                  </div>
                  <div className="mt-1"><RuleDetail rule={rule} T={T} lang={lang}/></div>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  {editingId === rule.id ? (
                    <>
                      <button onClick={handleEditSave}
                        className="flex items-center gap-1 px-2.5 py-1 bg-blue-600 text-white rounded-lg text-xs hover:bg-blue-700">
                        <Check size={12}/> {T('保存')}
                      </button>
                      <button onClick={handleEditCancel}
                        className="flex items-center gap-1 px-2.5 py-1 border border-gray-300 text-gray-600 rounded-lg text-xs hover:bg-gray-50">
                        <X size={12}/> {T('取消')}
                      </button>
                    </>
                  ) : (
                    <button onClick={() => handleEditStart(rule)}
                      className="flex items-center gap-1 px-2.5 py-1 border border-gray-300 text-gray-600 rounded-lg text-xs hover:bg-gray-50 hover:border-blue-400 hover:text-blue-600 transition-colors">
                      <Edit3 size={12}/> {T('编辑')}
                    </button>
                  )}
                  <button onClick={() => toggleRule(rule.id)} className="flex items-center gap-1 text-sm">
                    {rule.enabled
                      ? <><ToggleRight size={20} className="text-blue-500"/><span className="text-blue-600 text-xs">{T('启用')}</span></>
                      : <><ToggleLeft size={20} className="text-gray-400"/><span className="text-gray-400 text-xs">{T('停用')}</span></>
                    }
                  </button>
                  <button onClick={() => removeRule(rule.id)} className="text-red-400 hover:text-red-600 ml-1">
                    <Trash2 size={14}/>
                  </button>
                </div>
              </div>

              {/* 内联编辑面板 */}
              {editingId === rule.id && editDraft && (
                <div className="border-t border-blue-100 bg-blue-50 rounded-b-xl p-4">
                  <p className="text-xs text-blue-600 font-medium mb-3">{T('编辑规则参数')}</p>
                  <RuleForm value={editDraft} onChange={setEditDraft} masterData={masterData} T={T}/>
                  <div className="flex gap-2 mt-4">
                    <button onClick={handleEditSave}
                      className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">
                      <Check size={14}/> {T('保存修改')}
                    </button>
                    <button onClick={handleEditCancel}
                      className="px-4 py-2 border border-gray-300 rounded-lg text-sm hover:bg-gray-50">{T('取消')}</button>
                  </div>
                  <div className="mt-3 p-3 bg-white rounded-lg border border-blue-100 text-xs text-gray-500">
                    <strong>{T('规则说明：')}</strong>{RULE_TYPES.find(t => t.id === editDraft.type)?.desc}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* 规则类型说明 */}
      <div className="bg-white rounded-xl border border-gray-200 p-4">
        <h3 className="font-medium text-gray-900 mb-3">{T('规则类型说明')}</h3>
        <div className="space-y-2">
          {RULE_TYPES.map(t => (
            <div key={t.id} className="flex items-start gap-3">
              <RuleTypeBadge type={t.id}/>
              <span className="text-sm text-gray-600">{t.desc}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
