import { useState } from 'react'
import { useStore } from './store'
import { useT } from './i18n'
import Dashboard from './pages/Dashboard'
import VehicleSequence from './pages/VehicleSequence'
import SequenceOptimization from './pages/SequenceOptimization'
import MasterData from './pages/MasterData'
import FactoryManagement from './pages/FactoryManagement'
import SortingRules from './pages/SortingRules'
import SystemSettings from './pages/SystemSettings'
import LLMConfig from './pages/LLMConfig'
import AIAssistant from './pages/AIAssistant'
import OrderAdjustment from './pages/OrderAdjustment'
import {
  LayoutDashboard, Car, TrendingUp, Database, Factory,
  ListChecks, Settings, ChevronLeft, ChevronRight, Zap, Bot, MessageSquareDot,
  SlidersHorizontal
} from 'lucide-react'

const NAV_KEYS = [
  { id: 'dashboard',       labelKey: '仪表盘',    icon: LayoutDashboard },
  { id: 'vehicles',        labelKey: '整车序列',  icon: Car },
  { id: 'rules',           labelKey: '排序规则',  icon: ListChecks },
  { id: 'optimization',    labelKey: '序列优化',  icon: TrendingUp },
  { id: 'orderadjustment', labelKey: '订单调整',  icon: SlidersHorizontal },
  { id: 'masterdata',      labelKey: '主数据管理', icon: Database },
  { id: 'factory',         labelKey: '工厂管理',  icon: Factory },
  { id: 'settings',        labelKey: '系统设置',  icon: Settings },
  { id: 'llmconfig',       labelKey: 'LLM配置',   icon: Bot },
  { id: 'aiassistant',     labelKey: 'AI助手',    icon: MessageSquareDot },
]

const PAGE_MAP = {
  dashboard: Dashboard,
  vehicles: VehicleSequence,
  optimization: SequenceOptimization,
  orderadjustment: OrderAdjustment,
  masterdata: MasterData,
  factory: FactoryManagement,
  rules: SortingRules,
  settings: SystemSettings,
  llmconfig: LLMConfig,
  aiassistant: AIAssistant,
}

export default function App() {
  const [page, setPage] = useState('dashboard')
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const { isOptimizing, optimizedSequence } = useStore()
  const T = useT()

  const PageComponent = PAGE_MAP[page] || Dashboard

  return (
    <div className="flex h-screen bg-gray-50 overflow-hidden">
      {/* 侧边栏 */}
      <aside className={`flex flex-col bg-gray-900 text-white transition-all duration-300 flex-shrink-0 ${sidebarCollapsed ? 'w-16' : 'w-56'}`}>
        {/* Logo */}
        <div className="flex items-center gap-3 px-4 py-5 border-b border-gray-700">
          <div className="w-8 h-8 bg-blue-500 rounded-lg flex items-center justify-center flex-shrink-0">
            <Zap size={16} className="text-white"/>
          </div>
          {!sidebarCollapsed && (
            <div className="min-w-0">
              <div className="font-bold text-sm leading-tight">AAPS</div>
              <div className="text-xs text-gray-400 truncate">{T('整车排序优化系统')}</div>
            </div>
          )}
        </div>

        {/* 导航 */}
        <nav className="flex-1 py-4 space-y-1 overflow-y-auto">
          {NAV_KEYS.map(item => {
            const Icon = item.icon
            const active = page === item.id
            const hasIndicator = item.id === 'optimization' && isOptimizing
            const hasBadge = item.id === 'optimization' && optimizedSequence
            return (
              <button key={item.id} onClick={() => setPage(item.id)}
                className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm transition-colors relative ${active ? 'bg-blue-600 text-white' : 'text-gray-400 hover:bg-gray-800 hover:text-white'}`}>
                <div className="relative flex-shrink-0">
                  <Icon size={18}/>
                  {hasIndicator && <span className="absolute -top-1 -right-1 w-2 h-2 bg-green-400 rounded-full animate-pulse"/>}
                  {hasBadge && !hasIndicator && <span className="absolute -top-1 -right-1 w-2 h-2 bg-blue-400 rounded-full"/>}
                </div>
                {!sidebarCollapsed && (
                  <span className="truncate">{T(item.labelKey)}</span>
                )}
                {!sidebarCollapsed && hasIndicator && (
                  <span className="ml-auto text-xs text-green-400 animate-pulse">{T('优化中')}</span>
                )}
              </button>
            )
          })}
        </nav>

        {/* 折叠按钮 */}
        <button onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
          className="flex items-center justify-center py-3 border-t border-gray-700 text-gray-500 hover:text-white hover:bg-gray-800 transition-colors">
          {sidebarCollapsed ? <ChevronRight size={16}/> : <ChevronLeft size={16}/>}
        </button>
      </aside>

      {/* 主内容区 */}
      <main className="flex-1 overflow-y-auto">
        <PageComponent />
      </main>
    </div>
  )
}
