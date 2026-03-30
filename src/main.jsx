import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// 兼容性修复：清除 localStorage 中 aaps-storage 的 version 字段
// 防止 Zustand persist 因版本不匹配而丢弃已保存的车辆数据
try {
  const raw = localStorage.getItem('aaps-storage')
  if (raw) {
    const parsed = JSON.parse(raw)
    if (parsed.version !== undefined) {
      delete parsed.version
      localStorage.setItem('aaps-storage', JSON.stringify(parsed))
    }
  }
} catch (_) { /* 静默失败，不影响正常启动 */ }

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
