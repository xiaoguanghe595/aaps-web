import { useState, useEffect } from 'react'
import { useStore } from '../store'
import { useT } from '../i18n'
import { Bot, Save, Zap, CheckCircle, XCircle, Loader, Info } from 'lucide-react'

const PROVIDER_PRESETS = [
  { label: 'OpenAI',      baseUrl: 'https://api.openai.com/v1',           model: 'gpt-4o' },
  { label: 'DeepSeek',    baseUrl: 'https://api.deepseek.com/v1',         model: 'deepseek-chat' },
  { label: 'Azure OpenAI',baseUrl: 'https://YOUR_RESOURCE.openai.azure.com/openai/deployments/YOUR_DEPLOY', model: 'gpt-4o' },
  { label: '通义千问',    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1', model: 'qwen-plus' },
  { label: 'Ollama（本地）', baseUrl: 'http://localhost:11434/v1',        model: 'llama3' },
]

export default function LLMConfig() {
  const { llmConfig, setLlmConfig, _hydrated } = useStore()
  const T = useT()
  const lang = useStore(s => s.language)

  // 表单本地状态，从store同步一次
  const [form, setForm] = useState(null)
  const [saved, setSaved] = useState(false)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState(null) // null | { ok, msg }

  const DEFAULT_CONFIG = {
    baseUrl: '', modelName: '', apiKey: '',
    timeout: 120, maxTokens: 2048, temperature: 0.7,
  }

  // 当store完成恢复（_hydrated = true）后，初始化表单（只初始化一次）
  useEffect(() => {
    if (_hydrated && form === null) {
      console.log('📦 store已恢复(_hydrated=true)，初始化LLM表单:', llmConfig)
      setForm({ ...DEFAULT_CONFIG, ...(llmConfig || {}) })
    }
  }, [_hydrated, llmConfig, form])

  // 超时保底：如果500ms内_hydrated仍为false（localStorage为空），直接显示默认表单
  useEffect(() => {
    const timer = setTimeout(() => {
      if (form === null) {
        console.log('⏰ 超时保底：直接初始化默认表单（_hydrated =', _hydrated, '）')
        setForm({ ...DEFAULT_CONFIG, ...(llmConfig || {}) })
      }
    }, 500)
    return () => clearTimeout(timer)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // 如果store尚未恢复，显示加载状态
  if (form === null) {
    return (
      <div className="p-6 max-w-3xl">
        <h1 className="text-2xl font-bold text-gray-900 mb-4">
          {lang === 'en' ? 'LLM Model Config' : 'LLM 模型配置'}
        </h1>
        <div className="bg-white rounded-xl border border-gray-200 p-8 text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-500">
            {lang === 'en' ? 'Loading configuration...' : '正在加载配置...'}
          </p>
        </div>
      </div>
    )
  }

  const update = (k, v) => {
    setForm(f => ({ ...f, [k]: v }))
    setTestResult(null)
    setSaved(false)
  }

  const handleSave = () => {
    setLlmConfig(form)
    setSaved(true)
    setTimeout(() => setSaved(false), 2500)
  }

  const handleTest = async () => {
    setTesting(true)
    setTestResult(null)
    const cfg = form
    try {
      const url = cfg.baseUrl.replace(/\/$/, '') + '/chat/completions'
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${cfg.apiKey}`,
        },
        signal: AbortSignal.timeout((cfg.timeout || 30) * 1000),
        body: JSON.stringify({
          model: cfg.modelName,
          messages: [{ role: 'user', content: 'hi' }],
          max_tokens: 5,
          temperature: 0.1,
        }),
      })
      if (res.ok) {
        const data = await res.json()
        const reply = data.choices?.[0]?.message?.content || '...'
        setTestResult({ ok: true, msg: lang === 'en' ? `Connected! Reply: "${reply}"` : `连接成功！模型回复："${reply}"` })
      } else {
        const err = await res.json().catch(() => ({}))
        setTestResult({ ok: false, msg: `HTTP ${res.status}: ${err?.error?.message || res.statusText}` })
      }
    } catch (e) {
      const isTimeout = e.name === 'TimeoutError' || e.name === 'AbortError'
      setTestResult({
        ok: false,
        msg: isTimeout
          ? (lang === 'en' ? `Request timed out (${cfg.timeout}s)` : `请求超时（${cfg.timeout}秒）`)
          : (lang === 'en' ? `Connection failed: ${e.message}` : `连接失败：${e.message}`)
      })
    } finally {
      setTesting(false)
    }
  }

  const applyPreset = (preset) => {
    setForm(f => ({ ...f, baseUrl: preset.baseUrl, modelName: preset.model }))
    setTestResult(null)
    setSaved(false)
  }

  return (
    <div className="p-6 space-y-5 max-w-3xl">
      {/* 标题 */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <Bot size={24} className="text-blue-500"/>
          {lang === 'en' ? 'LLM Model Config' : 'LLM 模型配置'}
        </h1>
        <p className="text-gray-500 text-sm mt-1">
          {lang === 'en'
            ? 'Configure external LLM API for AI assistant features'
            : '配置外部大语言模型的连接参数，供AI助手调用'}
        </p>
      </div>

      {/* 快速预设 */}
      <div className="bg-white rounded-xl border border-gray-200 p-5">
        <h3 className="font-semibold text-gray-900 mb-3 text-sm">
          {lang === 'en' ? '⚡ Quick Presets' : '⚡ 快速预设'}
        </h3>
        <div className="flex flex-wrap gap-2">
          {PROVIDER_PRESETS.map(p => (
            <button key={p.label} onClick={() => applyPreset(p)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-gray-200 bg-gray-50 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 transition-colors">
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* 配置表单 */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 space-y-4">
        {/* API 地址 */}
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">
            API {lang === 'en' ? 'Base URL' : '地址 (Base URL)'}
          </label>
          <input
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="https://api.openai.com/v1"
            value={form.baseUrl}
            onChange={e => update('baseUrl', e.target.value)}
          />
        </div>

        {/* 模型名称 */}
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">
            {lang === 'en' ? 'Model Name' : '模型名称 (Model Name)'}
          </label>
          <input
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="gpt-4o / deepseek-chat"
            value={form.modelName}
            onChange={e => update('modelName', e.target.value)}
          />
        </div>

        {/* API Key */}
        <div>
          <label className="block text-xs font-medium text-gray-500 mb-1">API Key</label>
          <input
            type="password"
            className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
            placeholder="sk-..."
            value={form.apiKey}
            onChange={e => update('apiKey', e.target.value)}
          />
        </div>

        {/* 超时 / MaxTokens / Temperature */}
        <div className="grid grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">
              {lang === 'en' ? 'Timeout (s)' : '超时（秒）'}
            </label>
            <input type="number" min={5} max={120}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-center"
              value={form.timeout}
              onChange={e => update('timeout', parseInt(e.target.value) || 30)}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Max Tokens</label>
            <input type="number" min={256} max={8192} step={256}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-center"
              value={form.maxTokens}
              onChange={e => update('maxTokens', parseInt(e.target.value) || 2048)}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1">Temperature</label>
            <input type="number" min={0} max={2} step={0.1}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 text-center"
              value={form.temperature}
              onChange={e => update('temperature', parseFloat(e.target.value) ?? 0.7)}
            />
          </div>
        </div>
      </div>

      {/* 操作按钮 */}
      <div className="flex items-center gap-3">
        <button onClick={handleSave}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            saved ? 'bg-green-600 text-white' : 'bg-blue-600 text-white hover:bg-blue-700'
          }`}>
          {saved ? <CheckCircle size={15}/> : <Save size={15}/>}
          {saved
            ? (lang === 'en' ? 'Saved!' : '已保存！')
            : (lang === 'en' ? 'Save Config' : '保存配置')}
        </button>

        <button onClick={handleTest} disabled={testing || !form.baseUrl || !form.apiKey}
          className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border border-green-500 text-green-600 hover:bg-green-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
          {testing ? <Loader size={15} className="animate-spin"/> : <Zap size={15}/>}
          {testing
            ? (lang === 'en' ? 'Testing...' : '测试中...')
            : (lang === 'en' ? 'Test Connection' : '测试连接')}
        </button>
      </div>

      {/* 测试结果 */}
      {testResult && (
        <div className={`flex items-start gap-2.5 p-4 rounded-xl text-sm border ${
          testResult.ok
            ? 'bg-green-50 border-green-200 text-green-800'
            : 'bg-red-50 border-red-200 text-red-800'
        }`}>
          {testResult.ok
            ? <CheckCircle size={16} className="mt-0.5 flex-shrink-0 text-green-600"/>
            : <XCircle size={16} className="mt-0.5 flex-shrink-0 text-red-500"/>}
          <span>{testResult.msg}</span>
        </div>
      )}

      {/* 支持说明 */}
      <div className="flex items-start gap-2 p-4 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-700">
        <Info size={14} className="mt-0.5 flex-shrink-0"/>
        <span>
          {lang === 'en'
            ? 'Supports all services compatible with OpenAI Chat Completions API (OpenAI / Azure / DeepSeek / Tongyi / Ollama, etc.)'
            : '支持所有兼容 OpenAI Chat Completions API 的服务（OpenAI / Azure / DeepSeek / 通义千问 / 本地Ollama等）'}
        </span>
      </div>
    </div>
  )
}
