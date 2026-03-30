import { useState } from 'react'
import { useStore } from '../store'
import { useT } from '../i18n'
import { Plus, Trash2, GripVertical, Edit2, Check, X } from 'lucide-react'

export default function MasterData() {
  const {
    masterData, addModel, removeModel, addColor, removeColor, updateColorPriority,
    addConfigLevel, removeConfigLevel,
  } = useStore()
  const T = useT()
  const lang = useStore(s => s.language)
  const [tab, setTab] = useState('models')
  const [newModel, setNewModel] = useState('')
  const [newColor, setNewColor] = useState({ name: '', priority: 5 })
  const [newConfig, setNewConfig] = useState('')

  // 自定义配置项状态
  const [showAddCustom, setShowAddCustom] = useState(false)
  const [newCustomName, setNewCustomName] = useState('')
  const [newCustomOptions, setNewCustomOptions] = useState('')   // 逗号分隔
  const [editingCustomId, setEditingCustomId] = useState(null)
  const [editCustomName, setEditCustomName] = useState('')
  const [editCustomOptions, setEditCustomOptions] = useState('')

  const tabs = [
    { id: 'models',  label: T('车型维护') },
    { id: 'colors',  label: T('颜色优先级') },
    { id: 'configs', label: T('配置等级') },
    { id: 'custom',  label: T('自定义配置项') },
  ]

  const sortedColors = [...masterData.colors].sort((a, b) => a.priority - b.priority)

  // ---- 自定义配置项 CRUD ----
  const { addCustomConfig, updateCustomConfig, removeCustomConfig } = useCustomConfigActions()

  const handleAddCustom = () => {
    const name = newCustomName.trim()
    if (!name) return
    const options = newCustomOptions.split(/[，,]/).map(s => s.trim()).filter(Boolean)
    if (options.length === 0) return
    addCustomConfig({ id: 'c' + Date.now(), name, options, enabled: true })
    setNewCustomName('')
    setNewCustomOptions('')
    setShowAddCustom(false)
  }

  const startEditCustom = (cc) => {
    setEditingCustomId(cc.id)
    setEditCustomName(cc.name)
    setEditCustomOptions(cc.options.join('，'))
  }

  const saveEditCustom = (id) => {
    const name = editCustomName.trim()
    if (!name) return
    const options = editCustomOptions.split(/[，,]/).map(s => s.trim()).filter(Boolean)
    if (options.length === 0) return
    updateCustomConfig(id, { name, options })
    setEditingCustomId(null)
  }

  return (
    <div className="p-6 space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">{T('主数据管理')}</h1>
        <p className="text-gray-500 text-sm mt-1">{T('管理车型、颜色、配置等基础数据')}</p>
      </div>

      <div className="flex gap-1 border-b border-gray-200">
        {tabs.map(t => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${tab === t.id ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {/* 车型维护 */}
      {tab === 'models' && (
        <div className="space-y-3">
          <div className="text-sm text-gray-500">{T('在此维护车型列表，在「整车序列」中添加车辆时将从此列表选择车型。')}</div>
          <div className="flex gap-2">
            <input className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder={T('输入车型名称')} value={newModel} onChange={e => setNewModel(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && newModel.trim()) { addModel(newModel.trim()); setNewModel('') } }}/>
            <button onClick={() => { if (newModel.trim()) { addModel(newModel.trim()); setNewModel('') } }}
              className="flex items-center gap-1.5 px-3 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">
              <Plus size={14}/> {T('添加')}
            </button>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
            {masterData.models.length === 0 ? (
              <div className="p-6 text-center text-gray-400 text-sm">{T('暂无车型，请在上方添加')}</div>
            ) : masterData.models.map(m => (
              <div key={m} className="flex items-center justify-between px-4 py-3">
                <span className="font-medium text-gray-800">{m}</span>
                <button onClick={() => removeModel(m)} className="text-red-400 hover:text-red-600"><Trash2 size={14}/></button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 颜色优先级 */}
      {tab === 'colors' && (
        <div className="space-y-3">
          <div className="text-sm text-gray-500">
            {T('涂装车间颜色排序优先级，每次换色需清洗喷枪（1=最浅，9=最深）。颜色从浅到深排列。')}
          </div>
          <div className="flex gap-2">
            <input className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder={T('输入颜色名称')} value={newColor.name} onChange={e => setNewColor(p => ({ ...p, name: e.target.value }))}/>
            <div className="flex items-center gap-1">
              <span className="text-sm text-gray-600">{T('优先级:')}</span>
              <input type="number" min="1" max="9" className="w-14 border border-gray-200 rounded-lg px-2 py-2 text-sm text-center"
                value={newColor.priority} onChange={e => setNewColor(p => ({ ...p, priority: parseInt(e.target.value) || 5 }))}/>
            </div>
            <button onClick={() => { if (newColor.name.trim()) { addColor({ ...newColor, name: newColor.name.trim() }); setNewColor({ name: '', priority: 5 }) } }}
              className="flex items-center gap-1.5 px-3 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">
              <Plus size={14}/> {T('添加')}
            </button>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
            {sortedColors.length === 0 ? (
              <div className="p-6 text-center text-gray-400 text-sm">{T('暂无颜色优先级设置')}</div>
            ) : (
              <>
                <div className="px-4 py-2 bg-gray-50 text-xs text-gray-500 flex items-center gap-2">
                  {T('颜色列表（默认按优先级从浅到深）')}
                </div>
                {sortedColors.map(c => (
                  <div key={c.name} className="flex items-center gap-3 px-4 py-3">
                    <GripVertical size={14} className="text-gray-300 cursor-grab"/>
                    <ColorBadge name={c.name}/>
                    <span className="flex-1 font-medium text-gray-800">{c.name}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-gray-500">{T('优先级:')}</span>
                      <input type="number" min="1" max="9"
                        className="w-12 border border-gray-200 rounded px-1 py-0.5 text-sm text-center"
                        value={c.priority}
                        onChange={e => updateColorPriority(c.name, parseInt(e.target.value) || c.priority)}/>
                      <span className="text-xs text-gray-400">{T('（1最浅 - 9最深）')}</span>
                    </div>
                    <button onClick={() => removeColor(c.name)} className="text-red-400 hover:text-red-600"><Trash2 size={14}/></button>
                  </div>
                ))}
              </>
            )}
          </div>
          <div className="p-3 bg-blue-50 rounded-lg text-xs text-blue-600">
            {T('涂装车间缓冲区会预排颜色顺序（浅→深），减少换色次数。颜色顺序违反每次扣 3 分。')}
          </div>
        </div>
      )}

      {/* 配置等级 */}
      {tab === 'configs' && (
        <div className="space-y-3">
          <div className="text-sm text-gray-500">{T('维护车辆配置等级（如标准版、运动版、豪华版）。')}</div>
          <div className="flex gap-2">
            <input className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder={T('输入配置等级名称')} value={newConfig} onChange={e => setNewConfig(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && newConfig.trim()) { addConfigLevel(newConfig.trim()); setNewConfig('') } }}/>
            <button onClick={() => { if (newConfig.trim()) { addConfigLevel(newConfig.trim()); setNewConfig('') } }}
              className="flex items-center gap-1.5 px-3 py-2 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">
              <Plus size={14}/> {T('添加')}
            </button>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 divide-y divide-gray-100">
            {masterData.configLevels.length === 0 ? (
              <div className="p-6 text-center text-gray-400 text-sm">{T('暂无配置等级，请在上方添加')}</div>
            ) : masterData.configLevels.map(c => (
              <div key={c} className="flex items-center justify-between px-4 py-3">
                <span className="px-2 py-0.5 bg-gray-100 rounded text-sm font-medium">{c}</span>
                <button onClick={() => removeConfigLevel(c)} className="text-red-400 hover:text-red-600"><Trash2 size={14}/></button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 自定义配置项 */}
      {tab === 'custom' && (
        <div className="space-y-3">
          <div className="text-sm text-gray-500 space-y-1">
            <div>• {T('可定义最多 6 个自定义配置项，用于整车的额外属性配置（如发动机类型、驱动方式等）')}</div>
            <div>• {T('每个配置项可以设置名称和可选值列表（多个值用逗号分隔）')}</div>
            <div>• {T('配置项可以在排序规则中使用，支持所有 5 种规则类型')}</div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {masterData.customConfigs.map((cc, idx) => {
              const enabled = cc.enabled !== false  // 默认为 true（兼容旧数据）
              return (
                <div key={cc.id}
                  className={`rounded-xl border p-4 transition-all ${
                    editingCustomId === cc.id
                      ? 'bg-white border-blue-400 shadow-sm'
                      : enabled
                        ? 'bg-white border-gray-200'
                        : 'bg-gray-50 border-gray-200 opacity-60'
                  }`}>
                  {editingCustomId === cc.id ? (
                    /* 编辑状态 */
                    <div className="space-y-3">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs text-blue-600 font-semibold">{T('✏️ 编辑配置项')} {idx + 1}</span>
                      </div>
                      <div>
                        <label className="block text-xs text-gray-500 mb-1">{T('名称')}</label>
                        <input autoFocus
                          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                          value={editCustomName}
                          onChange={e => setEditCustomName(e.target.value)}
                          placeholder={T('如：发动机')}
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-gray-500 mb-1">{T('可选值（逗号分隔）')}</label>
                        <input
                          className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                          value={editCustomOptions}
                          onChange={e => setEditCustomOptions(e.target.value)}
                          placeholder={T('如：L4，V6，V8')}
                        />
                      </div>
                      <div className="flex gap-2 pt-1">
                        <button
                          onClick={() => saveEditCustom(cc.id)}
                          className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700">
                          <Check size={13}/> {T('保存')}
                        </button>
                        <button
                          onClick={() => setEditingCustomId(null)}
                          className="flex items-center gap-1 px-3 py-1.5 border border-gray-200 text-sm rounded-lg hover:bg-gray-50 text-gray-600">
                          <X size={13}/> {T('取消')}
                        </button>
                      </div>
                    </div>
                  ) : (
                    /* 展示状态 */
                    <>
                      <div className="flex items-center justify-between mb-3">
                        <span className={`font-medium ${enabled ? 'text-gray-800' : 'text-gray-400'}`}>
                          {lang === 'en' ? `Custom Field ${idx + 1}: ${cc.name}` : `自定义配置项 ${idx + 1}: ${cc.name}`}
                        </span>
                        <div className="flex items-center gap-2">
                          {/* 启用/停用切换按钮 */}
                          <button
                            onClick={() => updateCustomConfig(cc.id, { enabled: !enabled })}
                            title={enabled ? T('点击停用') : T('点击启用')}
                            className={`px-2 py-0.5 rounded text-xs font-medium transition-colors cursor-pointer select-none ${
                              enabled
                                ? 'bg-blue-100 text-blue-700 hover:bg-orange-100 hover:text-orange-600'
                                : 'bg-gray-100 text-gray-400 hover:bg-blue-100 hover:text-blue-700'
                            }`}>
                            {enabled ? T('已启用') : T('已停用')}
                          </button>
                          <button onClick={() => startEditCustom(cc)}
                            className="text-gray-400 hover:text-blue-600 transition-colors" title={T('编辑')}>
                            <Edit2 size={14}/>
                          </button>
                          <button onClick={() => removeCustomConfig(cc.id)}
                            className="text-gray-400 hover:text-red-500 transition-colors" title={T('删除')}>
                            <Trash2 size={14}/>
                          </button>
                        </div>
                      </div>
                      <div className="text-sm text-gray-500 mb-2">{T('可选值:')}</div>
                      <div className="flex flex-wrap gap-1.5">
                        {cc.options.map(o => (
                          <span key={o} className={`px-2 py-1 rounded text-sm ${enabled ? 'bg-gray-100' : 'bg-gray-100 text-gray-400'}`}>{o}</span>
                        ))}
                      </div>
                      {!enabled && (
                        <div className="text-xs text-orange-500 mt-2">{T('⚠️ 已停用 — 不会出现在车辆编辑和排序规则中')}</div>
                      )}
                      {enabled && (
                        <div className="text-xs text-gray-400 mt-2">
                          {lang === 'en' ? `e.g. ${cc.name} types etc.` : `例如：${cc.name}类型等`}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )
            })}

            {/* 添加按钮 / 添加表单 */}
            {masterData.customConfigs.length < 6 && (
              showAddCustom ? (
                /* 添加表单 */
                <div className="bg-blue-50 rounded-xl border-2 border-blue-200 p-4 space-y-3">
                  <div className="text-sm font-semibold text-blue-700">{T('新建自定义配置项')}</div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">{T('名称')}</label>
                    <input autoFocus
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 bg-white"
                      value={newCustomName}
                      onChange={e => setNewCustomName(e.target.value)}
                      placeholder={T('如：发动机')}
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">{T('可选值（逗号分隔）')}</label>
                    <input
                      className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 bg-white"
                      value={newCustomOptions}
                      onChange={e => setNewCustomOptions(e.target.value)}
                      placeholder={T('如：L4，V6，V8')}
                      onKeyDown={e => e.key === 'Enter' && handleAddCustom()}
                    />
                  </div>
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={handleAddCustom}
                      disabled={!newCustomName.trim() || !newCustomOptions.trim()}
                      className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed">
                      <Check size={13}/> {T('确认添加')}
                    </button>
                    <button
                      onClick={() => { setShowAddCustom(false); setNewCustomName(''); setNewCustomOptions('') }}
                      className="flex items-center gap-1 px-3 py-1.5 border border-gray-200 text-sm rounded-lg hover:bg-white text-gray-600">
                      <X size={13}/> {T('取消')}
                    </button>
                  </div>
                </div>
              ) : (
                /* 添加触发按钮 */
                <button
                  onClick={() => setShowAddCustom(true)}
                  className="bg-gray-50 rounded-xl border-2 border-dashed border-gray-200 p-6 flex items-center justify-center text-gray-400 cursor-pointer hover:bg-blue-50 hover:border-blue-300 hover:text-blue-500 transition-colors">
                  <Plus size={20} className="mr-2"/> {T('添加自定义配置项')}
                </button>
              )
            )}
          </div>

          {masterData.customConfigs.length >= 6 && (
            <div className="text-xs text-orange-500 bg-orange-50 rounded-lg px-4 py-2">
              {T('已达到最多 6 个自定义配置项的上限')}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// 自定义配置项 store actions（直接操作 masterData.customConfigs）
function useCustomConfigActions() {
  const { masterData, setMasterData } = useStore()

  const addCustomConfig = (cc) => {
    setMasterData({ ...masterData, customConfigs: [...masterData.customConfigs, cc] })
  }

  const updateCustomConfig = (id, data) => {
    setMasterData({
      ...masterData,
      customConfigs: masterData.customConfigs.map(c => c.id === id ? { ...c, ...data } : c),
    })
  }

  const removeCustomConfig = (id) => {
    setMasterData({
      ...masterData,
      customConfigs: masterData.customConfigs.filter(c => c.id !== id),
    })
  }

  return { addCustomConfig, updateCustomConfig, removeCustomConfig }
}

function ColorBadge({ name }) {
  const colorMap = {
    '珍珠白': '#F5F5F0', '月光银': '#C0C0C0', '星空黑': '#1a1a1a',
    '极光红': '#DC2626', '宝石蓝': '#2563EB', '深空灰': '#4B5563', '翠绿色': '#16A34A'
  }
  const bg = colorMap[name] || '#9CA3AF'
  return (
    <span className="inline-block w-5 h-5 rounded-full border border-gray-300 flex-shrink-0"
      style={{ backgroundColor: bg }}/>
  )
}
