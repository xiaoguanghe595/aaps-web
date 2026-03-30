import { useState, useRef, useEffect } from 'react'
import { useStore } from '../store'
import { useT } from '../i18n'
import { MessageSquare, Plus, Trash2, Edit2, Send, Bot, User, Loader, Info, ChevronRight } from 'lucide-react'

// ===================== RAG 数据构建 =====================
function buildRagContext(store) {
  const { factories, activeFactoryId, vehicles, rules, optimizationResult, optimizedSequence } = store

  const lines = []

  // 1. 工厂信息（workshops 是对象 {welding: {...}, painting: {...}, assembly: {...}}）
  lines.push('=== 工厂配置 ===')
  factories.forEach(f => {
    lines.push(`工厂: ${f.name} (ID: ${f.id})`)
    const wsObj = f.workshops || {}
    Object.entries(wsObj).forEach(([wsKey, ws]) => {
      lines.push(`  车间: ${ws.name || wsKey}, 日产能: ${ws.capacity}辆/天, 节拍: ${ws.taktTime}秒/辆`)
      if (ws.operations?.length) {
        lines.push(`  工序: ${ws.operations.map(o => `${o.name}(${o.duration}分钟)`).join(' → ')}`)
      }
    })
    lines.push(`  工作日: ${(f.workDays || []).map(d => ['', '周一','周二','周三','周四','周五','周六','周日'][d]).join(',')}`)
    ;(f.shifts || []).forEach(s => lines.push(`  班次: ${s.name} ${s.start}~${s.end}`))
  })

  // 2. 车辆序列
  lines.push('\n=== 车辆序列 ===')
  const factoryVehicles = vehicles || []
  lines.push(`当前工厂车辆数量: ${factoryVehicles.length}辆`)
  if (factoryVehicles.length > 0) {
    // 按颜色统计
    const colorCount = {}
    factoryVehicles.forEach(v => { colorCount[v.color] = (colorCount[v.color] || 0) + 1 })
    lines.push('颜色分布: ' + Object.entries(colorCount).map(([c, n]) => `${c}:${n}辆`).join(', '))
    // 按车型统计
    const modelCount = {}
    factoryVehicles.forEach(v => { modelCount[v.model] = (modelCount[v.model] || 0) + 1 })
    lines.push('车型分布: ' + Object.entries(modelCount).map(([m, n]) => `${m}:${n}辆`).join(', '))
    // 前10辆
    lines.push('前10辆车辆:')
    factoryVehicles.slice(0, 10).forEach((v, i) => {
      lines.push(`  #${i + 1}: ID=${v.id}, 车型=${v.model}, 颜色=${v.color}, 配置=${v.config}`)
    })
    if (factoryVehicles.length > 10) lines.push(`  ...共 ${factoryVehicles.length} 辆`)
  }

  // 3. 排序规则
  lines.push('\n=== 排序规则 ===')
  const activeFactory = factories.find(f => f.id === activeFactoryId)
  const factoryRules = rules?.filter(r => r.factoryId === activeFactoryId) || []
  lines.push(`当前工厂 ${activeFactory?.name || ''} 共 ${factoryRules.length} 条规则`)
  factoryRules.forEach(r => {
    const status = r.enabled ? '启用' : '停用'
    lines.push(`  [${status}] ${r.name}: 类型=${r.type}, 属性=${r.configKey}, 值=${r.configValue}`)
  })

  // 4. 优化结果
  if (optimizationResult) {
    lines.push('\n=== 最新优化结果 ===')
    lines.push(`最优得分: ${optimizationResult.bestScore?.toFixed(2)}`)
    lines.push(`运行代数: ${optimizationResult.generation}`)
    lines.push(`总违规次数: ${optimizationResult.violations || 0}`)
    if (optimizedSequence?.length) {
      lines.push(`优化后序列长度: ${optimizedSequence.length} 辆`)
      // 优化后颜色分布
      const optColorCount = {}
      optimizedSequence.forEach(v => { optColorCount[v.color] = (optColorCount[v.color] || 0) + 1 })
      lines.push('优化后颜色分布: ' + Object.entries(optColorCount).map(([c, n]) => `${c}:${n}辆`).join(', '))
    }
  } else {
    lines.push('\n=== 优化结果 ===\n暂未执行优化')
  }

  return lines.join('\n')
}

// ===================== 调用 LLM =====================
async function callLLM(messages, llmConfig) {
  const { baseUrl, modelName, apiKey, timeout, maxTokens, temperature } = llmConfig
  const controller = new AbortController()
  // Ollama 本地模型首次加载或回答复杂问题时需要较长时间，默认120秒
  const effectiveTimeout = (timeout && timeout > 0) ? timeout : 120
  const timer = setTimeout(() => controller.abort(), effectiveTimeout * 1000)
  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: modelName || 'gpt-4o',
        messages,
        max_tokens: maxTokens || 2048,
        temperature: temperature ?? 0.7,
        stream: false,
      }),
      signal: controller.signal,
    })
    clearTimeout(timer)
    if (!res.ok) {
      const err = await res.text()
      throw new Error(`HTTP ${res.status}: ${err.slice(0, 200)}`)
    }
    const data = await res.json()
    return data.choices?.[0]?.message?.content || '（无响应）'
  } catch (e) {
    clearTimeout(timer)
    throw e
  }
}

// ===================== 消息气泡 =====================
function MessageBubble({ msg }) {
  const isUser = msg.role === 'user'
  return (
    <div className={`flex gap-3 ${isUser ? 'flex-row-reverse' : ''}`}>
      {/* 头像 */}
      <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${isUser ? 'bg-blue-600' : 'bg-indigo-600'}`}>
        {isUser ? <User size={15} className="text-white" /> : <Bot size={15} className="text-white" />}
      </div>
      {/* 内容 */}
      <div className={`max-w-[75%] ${isUser ? 'items-end' : 'items-start'} flex flex-col gap-1`}>
        <div className={`text-xs text-gray-400 ${isUser ? 'text-right' : ''}`}>
          {isUser ? '我' : 'AI 助手'} · {msg.time}
        </div>
        <div className={`rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
          isUser
            ? 'bg-blue-600 text-white rounded-tr-sm'
            : 'bg-white border border-gray-100 text-gray-800 rounded-tl-sm shadow-sm'
        }`}>
          {msg.content}
        </div>
        {/* RAG 标签 */}
        {msg.ragUsed && (
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs text-indigo-500 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-full">
              RAG 问答
            </span>
            <span className="text-xs text-gray-400">基于内存数据分析</span>
          </div>
        )}
      </div>
    </div>
  )
}

// ===================== 问题示例 =====================
const SAMPLE_QUESTIONS_ZH = [
  '系统现在有多少辆车？',
  '各工厂有多少辆待排产车辆？',
  '白色车辆有多少辆？',
  '各工厂的优化评分是多少？',
  '优化后哪种车型数量最多？',
  '哪些工厂还没有完成优化？',
  '总装序列有多少辆车？',
  '各工厂日产能是多少？',
  '工厂有哪些颜色约束规则？',
  '列出所有工厂',
]
const SAMPLE_QUESTIONS_EN = [
  'How many vehicles are in the system?',
  'How many vehicles per factory?',
  'How many white vehicles?',
  'What is the optimization score for each factory?',
  'Which model has the most vehicles after optimization?',
  'Which factories have not been optimized?',
  'How many vehicles in final assembly sequence?',
  "What is each factory's daily capacity?",
  'What color constraint rules exist?',
  'List all factories',
]

// ===================== 主组件 =====================
export default function AIAssistant() {
  const store = useStore()
  const { llmConfig } = store
  const T = useT()
  const lang = useStore(s => s.language)

  // 对话列表：[{ id, title, messages: [] }]
  const [conversations, setConversations] = useState([
    { id: 'default', title: lang === 'en' ? 'New Conversation' : '新对话', messages: [] }
  ])
  const [activeConvId, setActiveConvId] = useState('default')
  const [editingTitle, setEditingTitle] = useState(null) // conv id
  const [titleInput, setTitleInput] = useState('')
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const messagesEndRef = useRef(null)
  const inputRef = useRef(null)

  const activeConv = conversations.find(c => c.id === activeConvId) || conversations[0]
  const SAMPLE_Q = lang === 'en' ? SAMPLE_QUESTIONS_EN : SAMPLE_QUESTIONS_ZH

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [activeConv?.messages?.length, loading])

  // 新建对话
  const handleNewConv = () => {
    const id = `conv_${Date.now()}`
    const title = lang === 'en' ? 'New Conversation' : '新对话'
    setConversations(prev => [{ id, title, messages: [] }, ...prev])
    setActiveConvId(id)
  }

  // 删除对话
  const handleDeleteConv = (id) => {
    setConversations(prev => {
      const next = prev.filter(c => c.id !== id)
      if (next.length === 0) {
        const newId = 'default'
        return [{ id: newId, title: lang === 'en' ? 'New Conversation' : '新对话', messages: [] }]
      }
      return next
    })
    if (activeConvId === id) {
      setActiveConvId(conversations.find(c => c.id !== id)?.id || 'default')
    }
  }

  // 重命名对话
  const startRename = (conv) => {
    setEditingTitle(conv.id)
    setTitleInput(conv.title)
  }
  const commitRename = () => {
    if (titleInput.trim()) {
      setConversations(prev => prev.map(c => c.id === editingTitle ? { ...c, title: titleInput.trim() } : c))
    }
    setEditingTitle(null)
  }

  // 追加消息
  const appendMessage = (convId, msg) => {
    setConversations(prev => prev.map(c =>
      c.id === convId
        ? {
            ...c,
            messages: [...c.messages, msg],
            // 自动用第一条用户消息作为标题
            title: (c.messages.length === 0 && msg.role === 'user')
              ? msg.content.slice(0, 20) + (msg.content.length > 20 ? '...' : '')
              : c.title
          }
        : c
    ))
  }

  // 发送消息
  const handleSend = async (text) => {
    const q = (text || input).trim()
    if (!q || loading) return
    setInput('')

    const now = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
    const userMsg = { id: Date.now(), role: 'user', content: q, time: now }
    appendMessage(activeConvId, userMsg)
    setLoading(true)

    try {
      // 检查 LLM 配置
      if (!llmConfig?.baseUrl) throw new Error('请先在「LLM配置」页面配置 API 地址')

      // 构建 RAG 上下文
      const ragContext = buildRagContext(store)
      const systemPrompt = lang === 'en'
        ? `You are an AI assistant for AAPS (AI-Assisted Vehicle Production Sequencing). You have access to the following real-time production data:\n\n${ragContext}\n\nAnswer questions about vehicles, factories, sorting rules, and optimization results based on this data. Be concise and professional.`
        : `你是 AAPS（AI辅助整车排产软件）的 AI 助手。你可以访问以下实时生产数据：\n\n${ragContext}\n\n请基于上述数据回答关于车辆序列、工厂配置、排序规则和优化结果的问题。回答简洁专业。`

      // 构建历史消息（最近10轮）
      const historyMessages = (activeConv?.messages || [])
        .filter(m => m.role === 'user' || m.role === 'assistant')
        .slice(-20)
        .map(m => ({ role: m.role, content: m.content }))

      const messages = [
        { role: 'system', content: systemPrompt },
        ...historyMessages,
        { role: 'user', content: q },
      ]

      const reply = await callLLM(messages, llmConfig)
      const replyTime = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
      const aiMsg = { id: Date.now() + 1, role: 'assistant', content: reply, time: replyTime, ragUsed: true }
      appendMessage(activeConvId, aiMsg)
    } catch (err) {
      const replyTime = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
      // AbortError = 超时；给出更友好的提示
      const isTimeout = err.name === 'AbortError' || err.message?.includes('aborted')
      const errContent = isTimeout
        ? `⏱ 请求超时（>${llmConfig?.timeout || 120}秒）。\n\n可能原因：\n• Ollama 正在加载模型（首次调用较慢，稍后重试）\n• 问题过于复杂，回答时间过长\n\n建议：在 LLM配置 页面将"超时时间"调大（如 180 秒），或等待模型加载完毕后重试。`
        : `❌ ${err.message || '调用失败，请检查 LLM 配置'}`
      const errMsg = {
        id: Date.now() + 1,
        role: 'assistant',
        content: errContent,
        time: replyTime,
        ragUsed: false,
      }
      appendMessage(activeConvId, errMsg)
    } finally {
      setLoading(false)
      setTimeout(() => inputRef.current?.focus(), 100)
    }
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      handleSend()
    }
  }

  return (
    <div className="flex h-full bg-gray-50">
      {/* ---- 左侧对话列表 ---- */}
      <div className="w-64 flex-shrink-0 bg-white border-r border-gray-100 flex flex-col">
        {/* 标题 + 新建 */}
        <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
            {lang === 'en' ? 'Conversations' : '最近10个对话'}
          </span>
          <button
            onClick={handleNewConv}
            className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 bg-blue-50 hover:bg-blue-100 px-2.5 py-1 rounded-lg transition-colors"
          >
            <Plus size={13}/> {lang === 'en' ? 'New' : '新对话'}
          </button>
        </div>

        {/* 对话列表 */}
        <div className="flex-1 overflow-y-auto py-2">
          {conversations.slice(0, 10).map(conv => (
            <div
              key={conv.id}
              onClick={() => setActiveConvId(conv.id)}
              className={`group flex items-center gap-2 px-3 py-2.5 cursor-pointer rounded-lg mx-2 mb-1 transition-colors ${
                activeConvId === conv.id ? 'bg-blue-50 text-blue-700' : 'hover:bg-gray-50 text-gray-700'
              }`}
            >
              <MessageSquare size={14} className="flex-shrink-0 text-gray-400"/>
              <div className="flex-1 min-w-0">
                {editingTitle === conv.id ? (
                  <input
                    autoFocus
                    className="w-full text-xs border border-blue-300 rounded px-1 py-0.5 focus:outline-none"
                    value={titleInput}
                    onChange={e => setTitleInput(e.target.value)}
                    onBlur={commitRename}
                    onKeyDown={e => { if (e.key === 'Enter') commitRename(); if (e.key === 'Escape') setEditingTitle(null) }}
                    onClick={e => e.stopPropagation()}
                  />
                ) : (
                  <span className="text-xs truncate block">{conv.title}</span>
                )}
                <span className="text-xs text-gray-400">{conv.messages.length} {lang === 'en' ? 'msgs' : '条消息'}</span>
              </div>
              {/* 操作按钮 */}
              <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0"
                onClick={e => e.stopPropagation()}>
                <button onClick={() => startRename(conv)} className="text-gray-400 hover:text-blue-500">
                  <Edit2 size={12}/>
                </button>
                <button onClick={() => handleDeleteConv(conv.id)} className="text-gray-400 hover:text-red-500">
                  <Trash2 size={12}/>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ---- 主聊天区 ---- */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* 标题栏 */}
        <div className="bg-white border-b border-gray-100 px-6 py-4 flex-shrink-0">
          <div className="flex items-center gap-2">
            <Bot size={20} className="text-indigo-600"/>
            <h1 className="text-lg font-bold text-gray-900">{lang === 'en' ? 'AI Assistant' : 'AI 助手'}</h1>
          </div>
          <p className="text-xs text-gray-400 mt-1">
            {lang === 'en'
              ? 'Ask about vehicle sequences, factory configs, and optimization results based on in-memory RAG data'
              : '基于内存数据 RAG，向 AI 助手提问关于车辆序列、工厂配置和优化结果的问题'}
          </p>
          <div className="flex items-center gap-1.5 mt-1">
            <Info size={11} className="text-blue-400"/>
            <span className="text-xs text-blue-500">
              {lang === 'en'
                ? 'Keeps last 10 rounds of context. Supports data-aware Agent queries.'
                : '当前保留最近 10 轮对话上下文，支持基于数据的 Agent 分析'}
            </span>
          </div>
        </div>

        {/* 消息列表 */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5">
          {activeConv?.messages?.length === 0 && !loading && (
            <div className="flex flex-col items-center justify-center h-full text-center py-16">
              <div className="w-16 h-16 bg-indigo-50 rounded-2xl flex items-center justify-center mb-4">
                <Bot size={32} className="text-indigo-400"/>
              </div>
              <p className="text-gray-500 text-sm font-medium mb-1">
                {lang === 'en' ? 'Start a conversation' : '开始对话'}
              </p>
              <p className="text-gray-400 text-xs max-w-xs">
                {lang === 'en'
                  ? 'Ask about your production data, optimization results, or factory configs'
                  : '询问排产数据、优化结果或工厂配置，AI 会基于实时数据给出分析'}
              </p>
            </div>
          )}

          {activeConv?.messages?.map(msg => (
            <MessageBubble key={msg.id} msg={msg}/>
          ))}

          {loading && (
            <div className="flex gap-3">
              <div className="w-8 h-8 rounded-full bg-indigo-600 flex items-center justify-center flex-shrink-0">
                <Bot size={15} className="text-white"/>
              </div>
              <div className="bg-white border border-gray-100 rounded-2xl rounded-tl-sm shadow-sm px-4 py-3">
                <div className="flex items-center gap-2 text-indigo-500">
                  <Loader size={14} className="animate-spin"/>
                  <span className="text-sm">{lang === 'en' ? 'Thinking...' : '正在分析...'}</span>
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef}/>
        </div>

        {/* 输入区 */}
        <div className="bg-white border-t border-gray-100 px-6 py-4 flex-shrink-0">
          <div className="flex gap-3 items-end">
            <textarea
              ref={inputRef}
              rows={2}
              className="flex-1 resize-none border border-gray-200 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:border-indigo-300 placeholder-gray-400"
              placeholder={lang === 'en'
                ? 'Ask a question, e.g. How many vehicles are pending? What is factory 1\'s optimization score?'
                : '输入您的问题，如：目前有多少辆待排产车辆？工厂1的优化评分是多少？'}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={loading}
            />
            <button
              onClick={() => handleSend()}
              disabled={!input.trim() || loading}
              className="w-10 h-10 bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-200 text-white rounded-xl flex items-center justify-center transition-colors flex-shrink-0"
            >
              {loading ? <Loader size={16} className="animate-spin"/> : <Send size={16}/>}
            </button>
          </div>
          <div className="text-xs text-gray-400 mt-2">
            ⌨ {lang === 'en' ? 'Ctrl+Enter to send' : '按 Ctrl+Enter 发送'} | RAG {lang === 'en' ? 'data rebuilt on every request' : '数据随每次提问实时构建'}
          </div>
        </div>
      </div>

      {/* ---- 右侧问题示例 ---- */}
      <div className="w-52 flex-shrink-0 bg-white border-l border-gray-100 flex flex-col">
        <div className="px-4 py-3 border-b border-gray-100">
          <span className="text-xs font-semibold text-gray-500 flex items-center gap-1.5">
            💡 {lang === 'en' ? 'Sample Questions' : '问题示例'}
          </span>
        </div>
        <div className="flex-1 overflow-y-auto py-2 px-2 space-y-1">
          {SAMPLE_Q.map((q, i) => (
            <button
              key={i}
              onClick={() => handleSend(q)}
              disabled={loading}
              className="w-full text-left text-xs text-gray-600 hover:text-indigo-600 hover:bg-indigo-50 px-3 py-2 rounded-lg transition-colors flex items-start gap-1.5 disabled:opacity-50"
            >
              <ChevronRight size={12} className="mt-0.5 flex-shrink-0 text-gray-300"/>
              <span>{q}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
