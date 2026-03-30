import { useState } from 'react'
import { useStore } from '../store'
import { useT } from '../i18n'
import { Globe, Database, Info, RefreshCw, Save, CheckCircle, AlertTriangle } from 'lucide-react'

// 计算 localStorage 占用大小（字节数 → KB）
function getStorageSize() {
  try {
    let total = 0
    for (const key of Object.keys(localStorage)) {
      total += (localStorage.getItem(key) || '').length * 2 // UTF-16
    }
    return (total / 1024).toFixed(1)
  } catch {
    return '?'
  }
}

// 格式化每个 key 的大小
function getKeySize(key) {
  try {
    const val = localStorage.getItem(key) || ''
    return (val.length * 2 / 1024).toFixed(1)
  } catch {
    return '?'
  }
}

export default function SystemSettings() {
  const { language, setLanguage } = useStore()
  const T = useT()

  const [saveToast, setSaveToast] = useState(null)       // { msg, type }
  const [showResetConfirm, setShowResetConfirm] = useState(false)

  // 一键保存：Zustand persist 已自动持久化，这里只做"确认提示"
  const handleSave = () => {
    try {
      // 手动触发一次 useStore.persist.rehydrate() 保证数据已写入
      // 实际上 Zustand 每次 set 后都自动写 localStorage，这里是给用户反馈
      const size = getStorageSize()
      setSaveToast({ msg: `✅ 数据已保存到本地存储（共 ${size} KB）`, type: 'success' })
      setTimeout(() => setSaveToast(null), 3000)
    } catch (e) {
      setSaveToast({ msg: `❌ 保存失败：${e.message}`, type: 'error' })
      setTimeout(() => setSaveToast(null), 4000)
    }
  }

  // 重置：清空 localStorage 并刷新
  const handleReset = () => {
    localStorage.clear()
    window.location.reload()
  }

  const aapsSize = getKeySize('aaps-storage')

  return (
    <div className="p-6 space-y-5">
      {/* Toast 通知 */}
      {saveToast && (
        <div className={`fixed top-5 right-5 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-lg text-sm font-medium transition-all
          ${saveToast.type === 'error' ? 'bg-red-500 text-white' : 'bg-green-500 text-white'}`}>
          {saveToast.msg}
        </div>
      )}

      <div>
        <h1 className="text-2xl font-bold text-gray-900">{T('系统设置')}</h1>
        <p className="text-gray-500 text-sm mt-1">{T('通用设置与数据管理')}</p>
      </div>

      {/* 语言设置 */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <div className="flex items-center gap-2 mb-4">
          <Globe size={16} className="text-blue-500"/>
          <h3 className="font-semibold text-gray-900">{T('语言设置')}</h3>
        </div>
        <div className="flex gap-2 items-center">
          {[['zh', '简体中文'], ['en', 'English']].map(([code, label]) => (
            <button key={code} onClick={() => setLanguage(code)}
              className={`px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
                language === code
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'border-gray-300 text-gray-600 hover:bg-gray-50'
              }`}>
              {language === code && <span className="mr-1.5">✓</span>}
              {label}
            </button>
          ))}
          {language === 'en' && (
            <span className="ml-2 text-xs text-green-600 bg-green-50 border border-green-200 px-2 py-1 rounded-lg">
              ✓ All pages translated
            </span>
          )}
        </div>
      </div>

      {/* 数据存储 */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <div className="flex items-center gap-2 mb-4">
          <Database size={16} className="text-blue-500"/>
          <h3 className="font-semibold text-gray-900">{T('数据存储')}</h3>
        </div>

        {/* 存储 key 详情 */}
        <div className="space-y-2 text-sm text-gray-600 mb-4">
          <div className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs bg-gray-200 px-2 py-0.5 rounded">aaps-storage</span>
              <span className="text-gray-500">
                {language === 'en'
                  ? 'Vehicles, factories, rules, optimization results'
                  : '工厂、车间、规则、整车序列、优化结果、参数'}
              </span>
            </div>
            <span className="text-xs text-gray-400 ml-4 flex-shrink-0">{aapsSize} KB</span>
          </div>
          <div className="text-xs text-gray-400 px-1">
            {language === 'en'
              ? '💾 Data is auto-saved on every change. No manual save needed.'
              : '💾 数据在每次修改后自动保存，无需手动保存。'}
          </div>
        </div>

        {/* 操作按钮 */}
        <div className="flex gap-2 mt-4">
          <button
            onClick={handleSave}
            className="flex items-center gap-1.5 px-3 py-2 bg-green-600 text-white rounded-lg text-sm hover:bg-green-700 transition-colors">
            <Save size={14}/>
            {language === 'en' ? 'Confirm Save' : '确认已保存'}
          </button>
          <button
            onClick={() => setShowResetConfirm(true)}
            className="flex items-center gap-1.5 px-3 py-2 border border-red-300 text-red-600 rounded-lg text-sm hover:bg-red-50 transition-colors">
            <RefreshCw size={14}/>
            {language === 'en' ? 'Reset to Default' : '重置恢复默认数据'}
          </button>
        </div>

        {/* 重置确认对话框 */}
        {showResetConfirm && (
          <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center">
            <div className="bg-white rounded-2xl shadow-2xl p-6 w-96 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center flex-shrink-0">
                  <AlertTriangle size={20} className="text-red-500"/>
                </div>
                <div>
                  <h3 className="font-semibold text-gray-900 text-base">
                    {language === 'en' ? 'Reset All Data?' : '确认重置所有数据？'}
                  </h3>
                  <p className="text-sm text-gray-500 mt-0.5">
                    {language === 'en'
                      ? 'This will delete ALL local data and reload. This cannot be undone.'
                      : '将清除所有本地数据（车辆、规则、工厂配置、优化结果），恢复出厂默认值。此操作不可撤销。'}
                  </p>
                </div>
              </div>
              <div className="flex gap-2 justify-end pt-2">
                <button
                  onClick={() => setShowResetConfirm(false)}
                  className="px-4 py-2 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors">
                  {language === 'en' ? 'Cancel' : '取消'}
                </button>
                <button
                  onClick={handleReset}
                  className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors">
                  {language === 'en' ? 'Yes, Reset' : '确认重置'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 关于 */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <div className="flex items-center gap-2 mb-4">
          <Info size={16} className="text-blue-500"/>
          <h3 className="font-semibold text-gray-900">{T('关于')}</h3>
        </div>
        <div className="space-y-2 text-sm text-gray-600">
          <div className="flex justify-between py-1 border-b border-gray-100">
            <span className="text-gray-500">{T('系统名称')}</span>
            <span className="font-medium">
              {language === 'en'
                ? 'Vehicle Production Sequencing & Optimization (AAPS)'
                : '整车生产排序优化系统 (AAPS)'}
            </span>
          </div>
          <div className="flex justify-between py-1 border-b border-gray-100">
            <span className="text-gray-500">{T('版本')}</span>
            <span>v1.1 Web（{language === 'en' ? 'Reproduced' : '复现版'}）</span>
          </div>
          <div className="flex justify-between py-1 border-b border-gray-100">
            <span className="text-gray-500">{T('作者')}</span>
            <span>Buddy（光哥的工作伙伴）</span>
          </div>
          <div className="flex justify-between py-1 border-b border-gray-100">
            <span className="text-gray-500">{T('邮箱')}</span>
            <span className="text-gray-400">—</span>
          </div>
          <div className="flex justify-between py-1">
            <span className="text-gray-500">{T('技术栈')}</span>
            <span>React + Vite + TailwindCSS + Zustand</span>
          </div>
        </div>
      </div>

      {/* 扣分规则说明 */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <h3 className="font-semibold text-gray-900 mb-3">
          {language === 'en' ? 'Scoring Rules' : '扣分规则'}
        </h3>
        <div className="space-y-2 text-sm">
          <div className="flex items-center justify-between p-3 bg-blue-50 rounded-lg">
            <span className="text-blue-700">
              {language === 'en' ? 'Welding / Assembly violation' : '焊装/总装车间规则违反'}
            </span>
            <span className="font-bold text-blue-700">
              {language === 'en' ? '-2 pts each' : '每次 -2 分'}
            </span>
          </div>
          <div className="flex items-center justify-between p-3 bg-purple-50 rounded-lg">
            <span className="text-purple-700">
              {language === 'en' ? 'Painting violation (incl. color order)' : '涂装车间规则违反（含颜色顺序）'}
            </span>
            <span className="font-bold text-purple-700">
              {language === 'en' ? '-3 pts each' : '每次 -3 分'}
            </span>
          </div>
        </div>
        <div className="mt-3 text-xs text-gray-500">
          {language === 'en'
            ? 'Grade: A (Excellent) ≥95% · B (Good) ≥85% · C (Fair) ≥70% · D (Pass) ≥55% · F (Poor)'
            : '评分等级：A（优）≥95% · B（良）≥85% · C（中）≥70% · D（及格）≥55% · F（差）'}
        </div>
      </div>
    </div>
  )
}
