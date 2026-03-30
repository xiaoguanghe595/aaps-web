import { useState, useRef, useEffect } from 'react'
import { useStore } from '../store'
import { useT } from '../i18n'
import { Plus, Trash2, Search, ArrowUpDown, Upload, Download, GripVertical, FileSpreadsheet } from 'lucide-react'
import * as XLSX from 'xlsx'

export default function VehicleSequence() {
  const {
    vehicles, optimizedSequence, addVehicle, removeVehicle, swapVehicles, setVehicles,
    masterData, factories, activeFactoryId, setActiveFactoryId,
  } = useStore()
  const T = useT()
  const lang = useStore(s => s.language)
  const displaySeq = optimizedSequence || vehicles
  const activeFactory = factories.find(f => f.id === activeFactoryId) || factories[0]

  const [search, setSearch] = useState('')
  const [filterModel, setFilterModel] = useState('')
  const [filterColor, setFilterColor] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [dragIdx, setDragIdx] = useState(null)
  const [showSamplePicker, setShowSamplePicker] = useState(false)
  const [sampleCount, setSampleCount] = useState(100)
  const [toast, setToast] = useState(null)
  const pickerRef = useRef(null)
  const importRef = useRef(null)

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3000)
  }

  // 点击外部关闭 picker
  useEffect(() => {
    if (!showSamplePicker) return
    const handler = (e) => {
      if (pickerRef.current && !pickerRef.current.contains(e.target)) {
        setShowSamplePicker(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [showSamplePicker])

  const [newVehicle, setNewVehicle] = useState({
    orderNo: '', model: masterData.models[0] || '', color: masterData.colors[0]?.name || '',
    config: masterData.configLevels[0] || '', customConfig: {}
  })

  // 过滤
  const filtered = displaySeq.filter(v => {
    if (filterModel && v.model !== filterModel) return false
    if (filterColor && v.color !== filterColor) return false
    if (!search) return true
    const q = search.toLowerCase()
    if (v.orderNo?.toLowerCase().includes(q)) return true
    if (v.model?.toLowerCase().includes(q)) return true
    if (v.color?.toLowerCase().includes(q)) return true
    if (v.config?.toLowerCase().includes(q)) return true
    if (v.customConfig && Object.values(v.customConfig).some(val => String(val).toLowerCase().includes(q))) return true
    return false
  })

  // 车型统计
  const modelStats = masterData.models.map(m => ({
    name: m,
    count: vehicles.filter(v => v.model === m).length,
  })).filter(s => s.count > 0)

  const handleAdd = () => {
    const id = 'V' + String(Date.now()).slice(-6)
    addVehicle({ id, ...newVehicle, status: 'pending' })
    setShowAdd(false)
    setNewVehicle({ orderNo: '', model: masterData.models[0] || '', color: masterData.colors[0]?.name || '', config: masterData.configLevels[0] || '', customConfig: {} })
  }

  const handleGenerateSample = (count) => {
    const n = Number(count) || 100
    const models = masterData.models
    const colors = masterData.colors.map(c => c.name)
    const configs = masterData.configLevels
    const customs = masterData.customConfigs.filter(c => c.enabled !== false)
    const samples = Array.from({ length: n }, (_, i) => {
      const customConfig = {}
      customs.forEach(c => {
        customConfig[c.name] = c.options[Math.floor(Math.random() * c.options.length)]
      })
      return {
        id: 'V' + String(i + 1).padStart(4, '0'),
        orderNo: `F${activeFactoryId.slice(-3)}ORD${String(i + 1).padStart(5, '0')}`,
        model: models[Math.floor(Math.random() * models.length)],
        color: colors[Math.floor(Math.random() * colors.length)],
        config: configs[Math.floor(Math.random() * configs.length)],
        factory: activeFactory?.name || '',
        customConfig,
        status: 'pending',
      }
    })
    setVehicles(samples)
    setShowSamplePicker(false)
    showToast(`${lang === 'en' ? `Generated ${n} vehicles. Auto-saved.` : `已生成 ${n} 辆车辆数据，自动保存到本地，刷新页面不会丢失`}`)
  }

  // ---- Excel 导出 ----
  const handleExportExcel = () => {
    if (vehicles.length === 0) return
    const customs = masterData.customConfigs.filter(c => c.enabled !== false)
    const headers = [
      lang === 'en' ? 'No.' : '序号',
      lang === 'en' ? 'Order No.' : '订单号',
      lang === 'en' ? 'Model' : '车型',
      lang === 'en' ? 'Color' : '颜色',
      lang === 'en' ? 'Config' : '配置等级',
      ...customs.map(c => c.name),
    ]
    const rows = vehicles.map((v, i) => [
      i + 1, v.orderNo, v.model, v.color, v.config,
      ...customs.map(c => v.customConfig?.[c.name] || ''),
    ])
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows])
    // 自适应列宽
    const data = [headers, ...rows]
    ws['!cols'] = headers.map((_, ci) => {
      let max = 6
      data.forEach(row => {
        const s = String(row[ci] ?? '')
        const len = [...s].reduce((a, ch) => a + (ch.charCodeAt(0) > 127 ? 2 : 1), 0)
        if (len > max) max = len
      })
      return { wch: max + 2 }
    })
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, lang === 'en' ? 'Vehicles' : '整车序列')
    const fname = `${activeFactory?.name || '工厂'}_整车序列_${new Date().toLocaleDateString('zh-CN').replace(/\//g, '')}.xlsx`
    XLSX.writeFile(wb, fname)
  }

  // ---- 下载模板（当前数据） ----
  const handleDownloadTemplate = () => {
    const customs = masterData.customConfigs.filter(c => c.enabled !== false)
    const headers = [
      lang === 'en' ? 'No.' : '序号',
      lang === 'en' ? 'Order No.' : '订单号',
      lang === 'en' ? 'Model' : '车型',
      lang === 'en' ? 'Color' : '颜色',
      lang === 'en' ? 'Config' : '配置等级',
      ...customs.map(c => c.name),
    ]
    // 如果有数据就用当前数据，否则给一行空白示例
    const sourceRows = vehicles.length > 0
      ? vehicles.map((v, i) => [i + 1, v.orderNo, v.model, v.color, v.config, ...customs.map(c => v.customConfig?.[c.name] || '')])
      : [[1, 'ORD-001', masterData.models[0] || '', masterData.colors[0]?.name || '', masterData.configLevels[0] || '', ...customs.map(c => c.options[0] || '')]]
    const ws = XLSX.utils.aoa_to_sheet([headers, ...sourceRows])
    ws['!cols'] = headers.map((_, ci) => {
      let max = 6
      ;[headers, ...sourceRows].forEach(row => {
        const s = String(row[ci] ?? '')
        const len = [...s].reduce((a, ch) => a + (ch.charCodeAt(0) > 127 ? 2 : 1), 0)
        if (len > max) max = len
      })
      return { wch: max + 2 }
    })
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, lang === 'en' ? 'Vehicle Template' : '整车序列模板')
    XLSX.writeFile(wb, `${lang === 'en' ? 'vehicle_template' : '整车序列导入模板'}_${activeFactory?.name || '工厂'}.xlsx`)
  }

  // ---- Excel 导入 ----
  const handleImportExcel = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (evt) => {
      try {
        const wb = XLSX.read(evt.target.result, { type: 'binary' })
        const ws = wb.Sheets[wb.SheetNames[0]]
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' })
        if (rows.length < 2) return
        const headers = rows[0].map(h => String(h).trim())
        const customs = masterData.customConfigs.filter(c => c.enabled !== false)
        const imported = rows.slice(1).filter(r => r.some(c => c !== '')).map((row, i) => {
          const get = (col) => {
            const idx = headers.indexOf(col)
            return idx >= 0 ? String(row[idx] || '') : ''
          }
          const customConfig = {}
          customs.forEach(c => { customConfig[c.name] = get(c.name) || c.options[0] || '' })
          return {
            id: 'V' + String(Date.now() + i).slice(-7),
            orderNo: get('订单号') || `ORD-${String(i + 1).padStart(4, '0')}`,
            model: get('车型') || masterData.models[0] || '',
            color: get('颜色') || masterData.colors[0]?.name || '',
            config: get('配置等级') || masterData.configLevels[0] || '',
            factory: activeFactory?.name || '',
            customConfig,
            status: 'pending',
          }
        })
        if (imported.length > 0) {
          setVehicles(imported)
          showToast(lang === 'en' ? `Imported ${imported.length} vehicles. Auto-saved.` : `成功导入 ${imported.length} 辆车辆数据，已自动保存到本地`)
        }
      } catch (err) {
        console.error('导入失败', err)
        showToast(lang === 'en' ? 'Import failed. Check file format.' : '导入失败，请检查文件格式', 'error')
      }
    }
    reader.readAsBinaryString(file)
    e.target.value = ''
  }

  return (
    <div className="p-6 space-y-4">
      {/* Toast 通知 */}
      {toast && (
        <div className={`fixed top-5 right-5 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg text-sm font-medium transition-all
          ${toast.type === 'error' ? 'bg-red-500 text-white' : 'bg-green-500 text-white'}`}>
          <span>{toast.type === 'error' ? '❌' : '✅'}</span>
          {toast.msg}
        </div>
      )}
      {/* 顶部标题 + 工厂切换 */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{T('整车序列')}</h1>
            <p className="text-gray-500 text-sm mt-1">{T('管理和查看车辆排序数据')}</p>
          </div>
          {/* 工厂切换下拉 */}
          <select
            value={activeFactoryId}
            onChange={e => setActiveFactoryId(e.target.value)}
            className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-400 min-w-28"
          >
            {factories.map(f => (
              <option key={f.id} value={f.id}>{f.name}</option>
            ))}
          </select>
        </div>

        {/* 操作按钮组 */}
        <div className="flex gap-2 flex-wrap justify-end">
          {/* 添加车辆 */}
          <button onClick={() => setShowAdd(true)}
            className="flex items-center gap-1.5 px-3 py-2 text-sm bg-blue-600 text-white rounded-lg hover:bg-blue-700">
            <Plus size={14} /> {T('添加车辆')}
          </button>

          {/* 批量生成 */}
          <div className="relative" ref={pickerRef}>
            <button
              onClick={() => setShowSamplePicker(v => !v)}
              className="flex items-center gap-1.5 px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 text-green-700 border-green-400 bg-green-50"
            >
              <ArrowUpDown size={14} /> {T('批量生成')}
            </button>
            {showSamplePicker && (
              <div className="absolute right-0 top-full mt-1 z-20 bg-white border border-gray-200 rounded-xl shadow-lg p-4 w-64">
                <p className="text-xs text-gray-500 mb-2">{T('选择生成数量')}</p>
                <div className="grid grid-cols-4 gap-1.5 mb-3">
                  {[30, 50, 100, 200].map(n => (
                    <button key={n} onClick={() => handleGenerateSample(n)}
                      className="py-1.5 text-xs rounded-lg border border-gray-200 hover:bg-blue-50 hover:border-blue-400 hover:text-blue-700 transition-colors">
                      {n}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2 items-center">
                  <input
                    type="number" min="1" max="9999"
                    value={sampleCount}
                    onChange={e => setSampleCount(e.target.value)}
                    className="flex-1 border border-gray-300 rounded-lg px-2 py-1.5 text-sm text-center focus:outline-none focus:ring-2 focus:ring-blue-400"
                    placeholder={T('自定义')}
                  />
                  <button onClick={() => handleGenerateSample(sampleCount)}
                    className="px-3 py-1.5 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700">
                    {T('生成')}
                  </button>
                </div>
                <button onClick={() => setShowSamplePicker(false)}
                  className="mt-2 w-full text-xs text-gray-400 hover:text-gray-600">
                  {T('取消')}
                </button>
              </div>
            )}
          </div>

          {/* 导入Excel */}
          <button
            onClick={() => importRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">
            <Upload size={14} /> {T('导入Excel')}
          </button>
          <input ref={importRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={handleImportExcel} />

          {/* 下载模板 */}
          <button
            onClick={handleDownloadTemplate}
            className="flex items-center gap-1.5 px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">
            <Download size={14} /> {T('下载模板')}
          </button>

          {/* 导出Excel */}
          <button
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 px-3 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50">
            <FileSpreadsheet size={14} /> {T('导出Excel')}
          </button>

          {/* 清除 */}
          <button
            onClick={() => { if (window.confirm(`${T('确认清除')} ${activeFactory?.name} ${T('的所有车辆数据')}`)) setVehicles([]) }}
            className="flex items-center gap-1.5 px-3 py-2 text-sm border border-red-200 text-red-500 rounded-lg hover:bg-red-50">
            <Trash2 size={14} /> {T('清除')}
          </button>
        </div>
      </div>

      {/* 统计卡片 */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        {/* 总数 */}
        <div className="bg-white border border-gray-200 rounded-xl p-4 flex items-center gap-3">
          <span className="text-2xl">🚗</span>
          <div>
            <div className="text-2xl font-bold text-gray-900">{vehicles.length}</div>
            <div className="text-xs text-gray-500">{T('总车辆数')}</div>
          </div>
        </div>
        {/* 各车型统计 */}
        {modelStats.map((s, idx) => {
          const icons = ['🚙', '🚐', '🚌', '🛻', '🚕']
          const colors = ['text-blue-600', 'text-green-600', 'text-purple-600', 'text-orange-600', 'text-red-600']
          const bgColors = ['bg-blue-50', 'bg-green-50', 'bg-purple-50', 'bg-orange-50', 'bg-red-50']
          return (
            <div key={s.name} className={`border border-gray-200 rounded-xl p-4 flex items-center gap-3 ${bgColors[idx % bgColors.length]}`}>
              <span className="text-2xl">{icons[idx % icons.length]}</span>
              <div>
                <div className={`text-2xl font-bold ${colors[idx % colors.length]}`}>{s.count}</div>
                <div className="text-xs text-gray-500">{s.name}</div>
              </div>
            </div>
          )
        })}
      </div>

      {/* 搜索 + 筛选 */}
      <div className="flex gap-2 flex-wrap">
        <div className="relative flex-1 min-w-48">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"/>
          <input
            className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder={T('搜索订单号、车型、颜色...')}
            value={search} onChange={e => setSearch(e.target.value)}
          />
        </div>
        <select value={filterModel} onChange={e => setFilterModel(e.target.value)}
          className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white">
          <option value="">{T('全部车型')}</option>
          {masterData.models.map(m => <option key={m} value={m}>{m}</option>)}
        </select>
        <select value={filterColor} onChange={e => setFilterColor(e.target.value)}
          className="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white">
          <option value="">{T('全部颜色')}</option>
          {masterData.colors.map(c => <option key={c.name} value={c.name}>{c.name}</option>)}
        </select>
      </div>

      {/* 添加车辆表单 */}
      {showAdd && (
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
          <h3 className="font-medium text-blue-900 mb-3">{T('添加车辆')} — {activeFactory?.name}</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-gray-600 mb-1">{T('订单号')}</label>
              <input className="w-full border rounded-lg px-3 py-1.5 text-sm" value={newVehicle.orderNo}
                onChange={e => setNewVehicle(p => ({ ...p, orderNo: e.target.value }))} placeholder="ORD-001"/>
            </div>
            <div>
              <label className="block text-xs text-gray-600 mb-1">{T('车型')}</label>
              <select className="w-full border rounded-lg px-3 py-1.5 text-sm bg-white" value={newVehicle.model}
                onChange={e => setNewVehicle(p => ({ ...p, model: e.target.value }))}>
                {masterData.models.map(m => <option key={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-gray-600 mb-1">{T('颜色')}</label>
              <select className="w-full border rounded-lg px-3 py-1.5 text-sm bg-white" value={newVehicle.color}
                onChange={e => setNewVehicle(p => ({ ...p, color: e.target.value }))}>
                {masterData.colors.map(c => <option key={c.name}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-gray-600 mb-1">{T('配置等级')}</label>
              <select className="w-full border rounded-lg px-3 py-1.5 text-sm bg-white" value={newVehicle.config}
                onChange={e => setNewVehicle(p => ({ ...p, config: e.target.value }))}>
                {masterData.configLevels.map(c => <option key={c}>{c}</option>)}
              </select>
            </div>
            {masterData.customConfigs.filter(cc => cc.enabled !== false).map(cc => (
              <div key={cc.id}>
                <label className="block text-xs text-gray-600 mb-1">{cc.name}</label>
                <select className="w-full border rounded-lg px-3 py-1.5 text-sm bg-white"
                  value={newVehicle.customConfig?.[cc.name] || cc.options[0]}
                  onChange={e => setNewVehicle(p => ({ ...p, customConfig: { ...p.customConfig, [cc.name]: e.target.value } }))}>
                  {cc.options.map(o => <option key={o}>{o}</option>)}
                </select>
              </div>
            ))}
          </div>
          <div className="flex gap-2 mt-3">
            <button onClick={handleAdd} className="px-4 py-1.5 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700">{T('保存')}</button>
            <button onClick={() => setShowAdd(false)} className="px-4 py-1.5 border border-gray-300 rounded-lg text-sm hover:bg-gray-50">{T('取消')}</button>
          </div>
        </div>
      )}

      {/* 车辆列表 */}
      {filtered.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <div className="text-5xl mb-3 opacity-30">🚗</div>
          <p>{T('暂无整车数据')}</p>
          <p className="text-xs mt-1 text-gray-300">{activeFactory?.name} {lang === 'en' ? 'has no vehicles' : '当前无车辆'}</p>
          <button onClick={() => setShowAdd(true)} className="mt-3 text-blue-500 text-sm underline">{T('点击添加车辆')}</button>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="px-4 py-2 bg-gray-50 border-b border-gray-200 text-xs text-gray-500">
            {lang === 'en'
              ? `${filtered.length} records${filtered.length !== vehicles.length ? ` (filtered from ${vehicles.length})` : ''}`
              : `共 ${filtered.length} 条${filtered.length !== vehicles.length ? `（筛选自 ${vehicles.length} 条）` : ''}`}
            {optimizedSequence ? ` · ${T('已优化排序')}` : ''}
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="px-4 py-3 text-left text-gray-600 font-medium w-10">#</th>
                <th className="px-4 py-3 text-left text-gray-600 font-medium">{T('序号')}</th>
                <th className="px-4 py-3 text-left text-gray-600 font-medium">{T('订单号')}</th>
                <th className="px-4 py-3 text-left text-gray-600 font-medium">{T('车型')}</th>
                <th className="px-4 py-3 text-left text-gray-600 font-medium">{T('颜色')}</th>
                <th className="px-4 py-3 text-left text-gray-600 font-medium">{T('配置等级')}</th>
                {masterData.customConfigs.filter(cc => cc.enabled !== false).map(cc => (
                  <th key={cc.id} className="px-4 py-3 text-left text-gray-600 font-medium">{cc.name}</th>
                ))}
                <th className="px-4 py-3 text-left text-gray-600 font-medium">{T('操作')}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((v, i) => (
                <tr key={v.id} className="border-b border-gray-100 hover:bg-gray-50 transition-colors">
                  <td className="px-4 py-3 text-gray-400">
                    <GripVertical size={14} className="cursor-grab"/>
                  </td>
                  <td className="px-4 py-3 text-gray-500">{i + 1}</td>
                  <td className="px-4 py-3 font-mono text-blue-600">{v.orderNo}</td>
                  <td className="px-4 py-3">{v.model}</td>
                  <td className="px-4 py-3">
                    <span className="flex items-center gap-1.5">
                      <ColorDot name={v.color}/>
                      {v.color}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className="px-2 py-0.5 bg-gray-100 rounded text-xs">{v.config}</span>
                  </td>
                  {masterData.customConfigs.filter(cc => cc.enabled !== false).map(cc => (
                    <td key={cc.id} className="px-4 py-3 text-gray-600">{v.customConfig?.[cc.name] || '-'}</td>
                  ))}
                  <td className="px-4 py-3">
                    <button onClick={() => removeVehicle(v.id)} className="text-red-400 hover:text-red-600 transition-colors">
                      <Trash2 size={14}/>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function ColorDot({ name }) {
  const colorMap = {
    '珍珠白': '#F5F5F0', '月光银': '#C0C0C0', '星空黑': '#1a1a1a',
    '极光红': '#DC2626', '宝石蓝': '#2563EB', '深空灰': '#4B5563', '翠绿色': '#16A34A'
  }
  const bg = colorMap[name] || '#9CA3AF'
  return (
    <span className="inline-block w-3 h-3 rounded-full border border-gray-300 flex-shrink-0"
      style={{ backgroundColor: bg }}/>
  )
}
