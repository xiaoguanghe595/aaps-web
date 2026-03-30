import { useState } from 'react'
import { useStore } from '../store'
import { useT } from '../i18n'
import { Plus, Trash2, Clock, Edit2, Check, X, Share2, ListChecks } from 'lucide-react'

const WEEK_DAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const WEEK_DAYS_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const WORKSHOPS = [
  { key: 'welding',  name: '焊装车间', nameEn: 'Welding', icon: '🔧', penalty: 2 },
  { key: 'painting', name: '涂装车间', nameEn: 'Painting', icon: '🎨', penalty: 3 },
  { key: 'assembly', name: '总装车间', nameEn: 'Assembly', icon: '⚙️', penalty: 2 },
]

export default function FactoryManagement() {
  const { factories, activeFactoryId, setActiveFactoryId, addFactory, removeFactory, updateFactory, updateWorkshop } = useStore()
  const T = useT()
  const lang = useStore(s => s.language)
  const [wsTab, setWsTab] = useState('welding')
  // Workshop display helper
  const wsName = (key) => {
    const ws = WORKSHOPS.find(w => w.key === key)
    return ws ? (lang === 'en' ? ws.nameEn : ws.name) : key
  }
  const [renamingId, setRenamingId] = useState(null)
  const [renameVal, setRenameVal] = useState('')
  const [addingFactory, setAddingFactory] = useState(false)
  const [newFactoryName, setNewFactoryName] = useState('')
  // 新工序添加状态
  const [addingOp, setAddingOp] = useState(false)
  const [newOpName, setNewOpName] = useState('')
  const [newOpDuration, setNewOpDuration] = useState(5)

  const factory = factories.find(f => f.id === activeFactoryId) || factories[0]
  if (!factory) return <div className="p-6 text-gray-400">{T('暂无工厂数据')}</div>

  const workshop = factory.workshops[wsTab]
  const otherFactories = factories.filter(f => f.id !== factory.id)

  // 产能共享
  const shares = factory.capacityShares || []
  const isShared = (targetFactoryId, targetWorkshopKey) =>
    shares.some(s => s.factoryId === targetFactoryId && s.workshopKey === targetWorkshopKey)
  const toggleCapacityShare = (targetFactoryId, workshopKey) => {
    const alreadyShared = isShared(targetFactoryId, workshopKey)
    const next = alreadyShared
      ? shares.filter(s => !(s.factoryId === targetFactoryId && s.workshopKey === workshopKey))
      : [...shares, { factoryId: targetFactoryId, workshopKey }]
    updateFactory(factory.id, { capacityShares: next })
  }

  // 班次修改
  const updateShift = (i, field, val) => {
    const shifts = factory.shifts.map((s, idx) => idx === i ? { ...s, [field]: val } : s)
    updateFactory(factory.id, { shifts })
  }
  const addShift = () => {
    const shiftNum = factory.shifts.length + 1
    const shiftLabel = lang === 'en' ? `Shift ${shiftNum}` : `班次${shiftNum}`
    const shifts = [...factory.shifts, { name: shiftLabel, start: '08:00', end: '17:00' }]
    updateFactory(factory.id, { shifts })
  }
  const removeShift = (i) => {
    if (factory.shifts.length <= 1) return
    const shifts = factory.shifts.filter((_, idx) => idx !== i)
    updateFactory(factory.id, { shifts })
  }

  // 工序操作
  const operations = workshop.operations || []
  const totalOpTime = operations.reduce((sum, op) => sum + (op.duration || 0), 0)
  const addOperation = () => {
    if (!newOpName.trim()) return
    const op = { id: 'op-' + Date.now(), name: newOpName.trim(), duration: newOpDuration }
    updateWorkshop(factory.id, wsTab, { operations: [...operations, op] })
    setNewOpName('')
    setNewOpDuration(5)
    setAddingOp(false)
  }
  const removeOperation = (opId) => {
    updateWorkshop(factory.id, wsTab, { operations: operations.filter(op => op.id !== opId) })
  }
  const updateOpDuration = (opId, val) => {
    updateWorkshop(factory.id, wsTab, {
      operations: operations.map(op => op.id === opId ? { ...op, duration: val } : op)
    })
  }
  const updateOpName = (opId, val) => {
    updateWorkshop(factory.id, wsTab, {
      operations: operations.map(op => op.id === opId ? { ...op, name: val } : op)
    })
  }

  const handleAddFactory = () => {
    if (!newFactoryName.trim()) return
    const id = 'F' + Date.now()
    addFactory({
      id,
      name: newFactoryName.trim(),
      workDays: [1, 2, 3, 4, 5],
      shifts: [{ name: lang === 'en' ? 'Morning' : '早班', start: '08:00', end: '17:00' }],
      workshops: {
        welding:  { name: '焊装车间', capacity: 60, taktTime: 60, bufferCapacity: 20, bufferDuration: 30, operations: [] },
        painting: { name: '涂装车间', capacity: 50, taktTime: 72, bufferCapacity: 15, bufferDuration: 45, operations: [] },
        assembly: { name: '总装车间', capacity: 60, taktTime: 60, bufferCapacity: 10, bufferDuration: 20, operations: [] },
      },
      capacityShares: [],
    })
    setNewFactoryName('')
    setAddingFactory(false)
  }

  const toggleWorkDay = (day) => {
    const days = factory.workDays.includes(day)
      ? factory.workDays.filter(d => d !== day)
      : [...factory.workDays, day].sort()
    updateFactory(factory.id, { workDays: days })
  }

  const sharesForTab = (workshopKey) =>
    shares.filter(s => s.workshopKey === workshopKey).length

  return (
    <div className="p-6 flex gap-5 h-full">
      {/* 左侧：工厂列表 */}
      <div className="w-48 flex-shrink-0">
        <div className="flex items-center justify-between mb-3">
          <span className="text-sm font-semibold text-gray-700 flex items-center gap-1.5">
            🏭 {T('工厂列表')}
          </span>
          <button onClick={() => setAddingFactory(true)}
            className="w-6 h-6 flex items-center justify-center rounded-lg bg-blue-600 text-white hover:bg-blue-700">
            <Plus size={13}/>
          </button>
        </div>

        {addingFactory && (
          <div className="mb-2 p-2 bg-blue-50 border border-blue-200 rounded-lg">
            <input autoFocus className="w-full text-xs border rounded px-2 py-1 mb-1 focus:outline-none focus:ring-1 focus:ring-blue-400"
              placeholder={T('工厂名称')} value={newFactoryName} onChange={e => setNewFactoryName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleAddFactory()}/>
            <div className="flex gap-1">
              <button onClick={handleAddFactory} className="flex-1 text-xs py-1 bg-blue-600 text-white rounded">{T('确定')}</button>
              <button onClick={() => { setAddingFactory(false); setNewFactoryName('') }} className="flex-1 text-xs py-1 border rounded">{T('取消')}</button>
            </div>
          </div>
        )}

        <div className="space-y-1">
          {factories.map(f => (
            <div key={f.id}
              onClick={() => setActiveFactoryId(f.id)}
              className={`group flex items-center justify-between px-3 py-2 rounded-lg cursor-pointer transition-colors text-sm ${
                f.id === factory.id ? 'bg-blue-600 text-white' : 'hover:bg-gray-100 text-gray-700'
              }`}>
              {renamingId === f.id ? (
                <input autoFocus className="flex-1 text-xs bg-transparent border-b border-white/60 outline-none mr-1"
                  value={renameVal}
                  onChange={e => setRenameVal(e.target.value)}
                  onClick={e => e.stopPropagation()}
                  onKeyDown={e => {
                    if (e.key === 'Enter') { updateFactory(f.id, { name: renameVal }); setRenamingId(null) }
                    if (e.key === 'Escape') setRenamingId(null)
                  }}/>
              ) : (
                <span className="flex-1 truncate">{f.name}</span>
              )}
              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
                onClick={e => e.stopPropagation()}>
                {renamingId === f.id ? (
                  <>
                    <button onClick={() => { updateFactory(f.id, { name: renameVal }); setRenamingId(null) }}
                      className="text-green-300 hover:text-green-100"><Check size={11}/></button>
                    <button onClick={() => setRenamingId(null)}
                      className="text-gray-300 hover:text-white"><X size={11}/></button>
                  </>
                ) : (
                  <>
                    <button onClick={() => { setRenamingId(f.id); setRenameVal(f.name) }}
                      className={f.id === factory.id ? 'text-blue-200 hover:text-white' : 'text-gray-400 hover:text-gray-600'}>
                      <Edit2 size={11}/>
                    </button>
                    {factories.length > 1 && (
                      <button onClick={() => removeFactory(f.id)}
                        className={f.id === factory.id ? 'text-blue-200 hover:text-red-300' : 'text-gray-400 hover:text-red-500'}>
                        <Trash2 size={11}/>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 右侧：工厂详情 */}
      <div className="flex-1 min-w-0 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-gray-900">🏭 {factory.name}</h2>
            <p className="text-gray-400 text-xs mt-0.5">{T('管理工厂车间配置、产能共享')}</p>
          </div>
        </div>

        {/* 车间 Tabs */}
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="flex border-b border-gray-200 bg-gray-50">
            {WORKSHOPS.map(ws => (
              <button key={ws.key} onClick={() => { setWsTab(ws.key); setAddingOp(false) }}
                className={`relative flex items-center gap-1.5 px-5 py-3 text-sm font-medium border-b-2 transition-colors ${
                  wsTab === ws.key ? 'border-blue-600 text-blue-600 bg-white' : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}>
                <span>{ws.icon}</span>
                {lang === 'en' ? ws.nameEn : ws.name}
                {sharesForTab(ws.key) > 0 && (
                  <span className="ml-1 min-w-[16px] h-4 px-1 text-[10px] leading-4 bg-green-500 text-white rounded-full text-center">
                    {sharesForTab(ws.key)}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="p-5 space-y-4">

            {/* ── 卡片1：产能设置 ── */}
            <div className="rounded-xl border border-blue-100 bg-blue-50/40 overflow-hidden">
              <div className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 text-white">
                <span className="text-sm">⚙️</span>
                <span className="text-sm font-semibold">⚙️ {T('产能设置')}</span>
              </div>
              <div className="p-4 space-y-4">
                {/* 四项参数 */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <NumInput label={T('日产能（辆/天）')} value={workshop.capacity} min={1} max={1000}
                    onChange={v => updateWorkshop(factory.id, wsTab, { capacity: v })}/>
                  <NumInput label={T('生产节拍（秒/辆）')} value={workshop.taktTime} min={1} max={600}
                    onChange={v => updateWorkshop(factory.id, wsTab, { taktTime: v })}/>
                  <NumInput label={T('缓冲区容量（辆）')} value={workshop.bufferCapacity} min={0} max={200}
                    onChange={v => updateWorkshop(factory.id, wsTab, { bufferCapacity: v })}/>
                  <NumInput label={T('缓冲停留（分钟）')} value={workshop.bufferDuration} min={0} max={600}
                    onChange={v => updateWorkshop(factory.id, wsTab, { bufferDuration: v })}/>
                </div>

                {/* 上下班时间 */}
                <div className="border-t border-blue-100 pt-3">
                  <div className="flex items-center justify-between mb-2">
                    <div className="text-xs font-medium text-gray-500 flex items-center gap-1.5">
                      <Clock size={12}/> {T('上下班时间')}
                    </div>
                    <button onClick={addShift}
                      className="text-xs text-blue-600 hover:text-blue-800 flex items-center gap-1">
                      <Plus size={11}/> {T('添加班次')}
                    </button>
                  </div>
                  <div className="space-y-2">
                    {factory.shifts.map((s, i) => (
                      <div key={i} className="flex items-center gap-2">
                        <input
                          className="w-20 border border-gray-200 rounded-lg px-2 py-1.5 text-xs text-center focus:outline-none focus:ring-1 focus:ring-blue-400 bg-white"
                          value={s.name}
                          onChange={e => updateShift(i, 'name', e.target.value)}
                          placeholder={T('班次名')}
                        />
                        <input
                          type="time"
                          value={s.start}
                          onChange={e => updateShift(i, 'start', e.target.value)}
                          className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                        />
                        <span className="text-gray-400 text-xs">{T('至')}</span>
                        <input
                          type="time"
                          value={s.end}
                          onChange={e => updateShift(i, 'end', e.target.value)}
                          className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                        />
                        {factory.shifts.length > 1 && (
                          <button onClick={() => removeShift(i)} className="text-gray-300 hover:text-red-400 ml-1">
                            <X size={13}/>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* 工作日 */}
                <div className="border-t border-blue-100 pt-3">
                  <div className="text-xs font-medium text-gray-500 mb-2">{T('工作日设置')}</div>
                  <div className="flex gap-2 flex-wrap">
                    {WEEK_DAYS.map((d, i) => {
                      const dayNum = i + 1
                      const active = factory.workDays.includes(dayNum)
                      const label = lang === 'en' ? WEEK_DAYS_EN[i] : d
                      return (
                        <button key={d} onClick={() => toggleWorkDay(dayNum)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${active ? 'bg-blue-600 text-white' : 'bg-white text-gray-500 border border-gray-200 hover:bg-gray-100'}`}>
                          {label}
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* ── 卡片2：工序列表 ── */}
            <div className="rounded-xl border border-emerald-100 bg-emerald-50/40 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 bg-emerald-600 text-white">
                <div className="flex items-center gap-2">
                  <ListChecks size={14}/>
                  <span className="text-sm font-semibold">{T('工序列表')}</span>
                  <span className="text-xs font-normal text-emerald-200">— {T('合计')} {totalOpTime} {T('分钟/辆')}</span>
                </div>
                <button
                  onClick={() => setAddingOp(true)}
                  className="text-xs text-emerald-100 hover:text-white flex items-center gap-1">
                  <Plus size={11}/> {T('添加工序')}
                </button>
              </div>
              <div className="p-4">
                <div className="space-y-1.5">
                  {operations.length === 0 && !addingOp && (
                    <div className="text-xs text-gray-400 text-center py-4 bg-white rounded-lg border border-dashed border-emerald-200">
                      {T('暂无工序，点击「添加工序」新增')}
                    </div>
                  )}
                  {operations.map(op => (
                    <OpRow
                      key={op.id}
                      op={op}
                      T={T}
                      lang={lang}
                      onNameChange={(v) => updateOpName(op.id, v)}
                      onDurationChange={(v) => updateOpDuration(op.id, v)}
                      onRemove={() => removeOperation(op.id)}
                    />
                  ))}
                  {addingOp && (
                    <div className="flex items-center gap-2 p-2 bg-white border border-emerald-200 rounded-lg">
                      <input
                        autoFocus
                        className="flex-1 border border-emerald-300 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-400"
                        placeholder={T('工序名称')}
                        value={newOpName}
                        onChange={e => setNewOpName(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && addOperation()}
                      />
                      <input
                        type="number" min={1} max={600}
                        className="w-20 border border-emerald-300 rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-emerald-400 text-center"
                        value={newOpDuration}
                        onChange={e => setNewOpDuration(parseInt(e.target.value) || 1)}
                      />
                      <span className="text-xs text-gray-400 whitespace-nowrap">{T('分钟')}</span>
                      <button onClick={addOperation} className="text-green-600 hover:text-green-800"><Check size={14}/></button>
                      <button onClick={() => { setAddingOp(false); setNewOpName(''); setNewOpDuration(5) }}
                        className="text-gray-400 hover:text-gray-600"><X size={14}/></button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* ── 卡片3：产能共享 ── */}
            <div className="rounded-xl border border-violet-100 bg-violet-50/40 overflow-hidden">
              <div className="flex items-center gap-2 px-4 py-2.5 bg-violet-600 text-white">
                <Share2 size={14}/>
                <span className="text-sm font-semibold">
                  {T('产能共享')} — {wsName(wsTab)}
                </span>
              </div>
              <div className="p-4">
                <p className="text-xs text-gray-400 mb-3">
                  {lang === 'en'
                    ? `For current workshop (${wsName(wsTab)}) only. Each workshop is configured independently. Cross-workshop sharing is not allowed.`
                    : `仅对当前车间（${wsName(wsTab)}）设置跨工厂产能共享，不同车间独立配置，不可跨车间借用产能。`}
                </p>
                {otherFactories.length === 0 ? (
                  <div className="text-sm text-gray-400 text-center py-3">{T('无其他工厂可共享')}</div>
                ) : (
                  <div className="space-y-2">
                    {otherFactories.map(f => {
                      const shared = isShared(f.id, wsTab)
                      return (
                        <div key={f.id} className="flex items-center justify-between p-3 rounded-lg bg-white border border-violet-100">
                          <div>
                            <span className="text-sm font-medium text-gray-700">{f.name}</span>
                            <span className="ml-2 text-xs text-gray-400">
                              {wsName(wsTab)}
                            </span>
                          </div>
                          <button
                            onClick={() => toggleCapacityShare(f.id, wsTab)}
                            className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                              shared
                                ? 'bg-green-100 text-green-700 hover:bg-red-100 hover:text-red-600'
                                : 'bg-gray-100 text-gray-500 hover:bg-violet-100 hover:text-violet-700'
                            }`}>
                            {shared ? T('✓ 已启用') : T('+ 添加共享')}
                          </button>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>

          </div>
        </div>
      </div>
    </div>
  )
}

function NumInput({ label, value, min, max, onChange }) {
  return (
    <div>
      <label className="block text-xs text-gray-500 mb-1">{label}</label>
      <input type="number" min={min} max={max} value={value}
        className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
        onChange={e => onChange(parseInt(e.target.value) || min)}/>
    </div>
  )
}

function OpRow({ op, onNameChange, onDurationChange, onRemove, T, lang }) {
  const _T = T || ((k) => k)
  const [editing, setEditing] = useState(false)
  const [nameVal, setNameVal] = useState(op.name)

  const commitName = () => {
    if (nameVal.trim()) onNameChange(nameVal.trim())
    else setNameVal(op.name)
    setEditing(false)
  }

  return (
    <div className="flex items-center gap-2 group px-3 py-2 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors">
      {editing ? (
        <input
          autoFocus
          className="flex-1 border border-blue-300 rounded px-2 py-0.5 text-xs focus:outline-none focus:ring-1 focus:ring-blue-400"
          value={nameVal}
          onChange={e => setNameVal(e.target.value)}
          onBlur={commitName}
          onKeyDown={e => { if (e.key === 'Enter') commitName(); if (e.key === 'Escape') { setNameVal(op.name); setEditing(false) } }}
        />
      ) : (
        <span
          className="flex-1 text-sm text-gray-700 cursor-pointer hover:text-blue-600"
          onDoubleClick={() => setEditing(true)}
          title={_T('双击编辑工序名')}
        >
          {op.name}
        </span>
      )}
      <input
        type="number" min={1} max={600}
        value={op.duration}
        onChange={e => onDurationChange(parseInt(e.target.value) || 1)}
        className="w-16 border border-gray-200 rounded px-2 py-0.5 text-xs text-center focus:outline-none focus:ring-1 focus:ring-blue-400 bg-white"
      />
      <span className="text-xs text-gray-400 w-6">{_T('分钟')}</span>
      <button onClick={() => setEditing(true)} className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-blue-500 transition-opacity">
        <Edit2 size={11}/>
      </button>
      <button onClick={onRemove} className="opacity-0 group-hover:opacity-100 text-gray-400 hover:text-red-500 transition-opacity">
        <X size={13}/>
      </button>
    </div>
  )
}

