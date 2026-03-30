// 全局状态管理 - zustand store
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

// 初始示例数据 —— 按工厂维度存储（空数组，数据从 localStorage 恢复）
const initialVehiclesByFactory = {
  F001: [],
  F002: [],
  F003: [],
}

// 工厂/车间的默认模板
const makeWorkshops = () => ({
  welding:  { name: '焊装车间', capacity: 60, taktTime: 60, bufferCapacity: 20, bufferDuration: 30,
    operations: [
      { id: 'op-w1', name: '车身焊接', duration: 6 },
      { id: 'op-w2', name: '质量检测', duration: 2 },
    ]
  },
  painting: { name: '涂装车间', capacity: 50, taktTime: 72, bufferCapacity: 15, bufferDuration: 45,
    operations: [
      { id: 'op-p1', name: '前处理', duration: 8 },
      { id: 'op-p2', name: '电泳涂装', duration: 12 },
      { id: 'op-p3', name: '面漆喷涂', duration: 15 },
    ]
  },
  assembly: { name: '总装车间', capacity: 60, taktTime: 60, bufferCapacity: 10, bufferDuration: 20,
    operations: [
      { id: 'op-a1', name: '内饰安装', duration: 8 },
      { id: 'op-a2', name: '底盘安装', duration: 10 },
      { id: 'op-a3', name: '整车调试', duration: 5 },
    ]
  },
})

// 多工厂初始数据
const initialFactories = [
  {
    id: 'F001',
    name: 'CQ 2厂',
    workDays: [1, 2, 3, 4, 5],
    shifts: [{ name: '早班', start: '08:00', end: '17:00' }],
    workshops: makeWorkshops(),
    // capacityShares: [{factoryId, workshopKey}] - 与哪些工厂的哪个车间共享产能
    capacityShares: [{ factoryId: 'F002', workshopKey: 'painting' }],
  },
  {
    id: 'F002',
    name: 'CQ 3厂',
    workDays: [1, 2, 3, 4, 5],
    shifts: [{ name: '早班', start: '08:00', end: '17:00' }],
    workshops: makeWorkshops(),
    capacityShares: [],
  },
  {
    id: 'F003',
    name: 'HZ 4厂',
    workDays: [1, 2, 3, 4, 5, 6],
    shifts: [{ name: '早班', start: '08:00', end: '17:00' }],
    workshops: makeWorkshops(),
    capacityShares: [],
  },
]

const initialMasterData = {
  models: ['SUV-X', 'SUV-L', 'MPV-A'],
  colors: [
    { name: '珍珠白', priority: 1 },
    { name: '月光银', priority: 2 },
    { name: '星空黑', priority: 5 },
    { name: '极光红', priority: 8 },
    { name: '宝石蓝', priority: 6 },
  ],
  configLevels: ['标准版', '运动版', '豪华版'],
  customConfigs: [
    { id: 'c1', name: '发动机', options: ['L4', 'V6', 'V8'], enabled: true },
    { id: 'c2', name: '驱动方式', options: ['两驱', '四驱'], enabled: true },
  ],
}

// 规则按 factoryId + workshopKey 归类
// workshopKey: 'welding' | 'painting' | 'assembly'
const initialRules = [
  { id: 'r1', factoryId: 'F001', workshopKey: 'welding',  name: 'V8每天数量限制', type: 'dailyLimit',        enabled: true,  configKey: '发动机', configValue: 'V8',   maxCount: 10, penalty: 2 },
  { id: 'r2', factoryId: 'F001', workshopKey: 'painting', name: '红色连续块限制', type: 'consecutiveBlock', enabled: true,  configKey: 'color',  configValue: '极光红', maxBlock: 5, penalty: 3 },
  { id: 'r3', factoryId: 'F001', workshopKey: 'assembly', name: '四驱均匀分布',   type: 'evenDistribution', enabled: true,  configKey: '驱动方式', configValue: '四驱', windowSize: 10, count: 3, penalty: 2 },
  { id: 'r4', factoryId: 'F001', workshopKey: 'welding',  name: 'SUV-X M of N',  type: 'mOfN',             enabled: true,  configKey: 'model',  configValue: 'SUV-X', n: 5, m: 2, penalty: 2 },
  { id: 'r5', factoryId: 'F001', workshopKey: 'assembly', name: '豪华版首位',     type: 'fixedPosition',    enabled: false, configKey: 'config', configValue: '豪华版', position: 'first', penalty: 2 },
]

export const useStore = create(
  persist(
    (set, get) => ({
      // 语言
      language: 'zh',
      setLanguage: (lang) => set({ language: lang }),

      // 车辆序列 —— 按工厂维度存储
      vehiclesByFactory: initialVehiclesByFactory,
      // vehicles：当前工厂的车辆（始终与 vehiclesByFactory[activeFactoryId] 同步）
      vehicles: initialVehiclesByFactory['F001'],
      optimizedSequence: null,
      setVehicles: (vehicles) => set((s) => ({
        vehiclesByFactory: { ...s.vehiclesByFactory, [s.activeFactoryId]: vehicles },
        vehicles,
        optimizedSequence: null,
      })),
      addVehicle: (v) => set((s) => {
        const fid = s.activeFactoryId
        const cur = s.vehiclesByFactory[fid] || []
        const next = [...cur, v]
        return { vehiclesByFactory: { ...s.vehiclesByFactory, [fid]: next }, vehicles: next }
      }),
      removeVehicle: (id) => set((s) => {
        const fid = s.activeFactoryId
        const next = (s.vehiclesByFactory[fid] || []).filter(v => v.id !== id)
        return { vehiclesByFactory: { ...s.vehiclesByFactory, [fid]: next }, vehicles: next }
      }),
      updateVehicle: (id, data) => set((s) => {
        const fid = s.activeFactoryId
        const next = (s.vehiclesByFactory[fid] || []).map(v => v.id === id ? { ...v, ...data } : v)
        return { vehiclesByFactory: { ...s.vehiclesByFactory, [fid]: next }, vehicles: next }
      }),
      setOptimizedSequence: (seq) => set({ optimizedSequence: seq }),
      swapVehicles: (i, j) => set((s) => {
        const seq = s.optimizedSequence ? [...s.optimizedSequence] : [...s.vehicles]
        const tmp = seq[i]; seq[i] = seq[j]; seq[j] = tmp
        return { optimizedSequence: seq }
      }),

      // 主数据
      masterData: initialMasterData,
      setMasterData: (data) => set({ masterData: data }),
      addModel: (m) => set((s) => ({ masterData: { ...s.masterData, models: [...s.masterData.models, m] } })),
      removeModel: (m) => set((s) => ({ masterData: { ...s.masterData, models: s.masterData.models.filter(x => x !== m) } })),
      addColor: (c) => set((s) => ({ masterData: { ...s.masterData, colors: [...s.masterData.colors, c] } })),
      removeColor: (name) => set((s) => ({ masterData: { ...s.masterData, colors: s.masterData.colors.filter(c => c.name !== name) } })),
      updateColorPriority: (name, priority) => set((s) => ({
        masterData: { ...s.masterData, colors: s.masterData.colors.map(c => c.name === name ? { ...c, priority } : c) }
      })),
      addConfigLevel: (l) => set((s) => ({ masterData: { ...s.masterData, configLevels: [...s.masterData.configLevels, l] } })),
      removeConfigLevel: (l) => set((s) => ({ masterData: { ...s.masterData, configLevels: s.masterData.configLevels.filter(x => x !== l) } })),

      // 多工厂管理
      factories: initialFactories,
      activeFactoryId: 'F001',
      setActiveFactoryId: (id) => set((s) => ({
        activeFactoryId: id,
        vehicles: s.vehiclesByFactory[id] || [],
        gaParams: s.gaParamsByFactory?.[id] || s.gaParams,
        productionStart: s.productionStartByFactory?.[id] || '',
        optimizedSequence: null,
      })),
      addFactory: (f) => set((s) => ({ factories: [...s.factories, f] })),
      removeFactory: (id) => set((s) => ({
        factories: s.factories.filter(f => f.id !== id),
        activeFactoryId: s.activeFactoryId === id ? (s.factories[0]?.id || null) : s.activeFactoryId,
      })),
      updateFactory: (id, data) => set((s) => ({
        factories: s.factories.map(f => f.id === id ? { ...f, ...data } : f)
      })),
      updateWorkshop: (factoryId, workshopKey, data) => set((s) => ({
        factories: s.factories.map(f =>
          f.id === factoryId
            ? { ...f, workshops: { ...f.workshops, [workshopKey]: { ...f.workshops[workshopKey], ...data } } }
            : f
        )
      })),

      // 兼容旧 factory 字段（供导出功能使用）
      get factory() { return get().factories.find(f => f.id === get().activeFactoryId) || get().factories[0] },

      // 排序规则（带 factoryId + workshopKey）
      rules: initialRules,
      setRules: (rules) => set({ rules }),
      addRule: (r) => set((s) => ({ rules: [...s.rules, r] })),
      updateRule: (id, data) => set((s) => ({ rules: s.rules.map(r => r.id === id ? { ...r, ...data } : r) })),
      removeRule: (id) => set((s) => ({ rules: s.rules.filter(r => r.id !== id) })),
      toggleRule: (id) => set((s) => ({ rules: s.rules.map(r => r.id === id ? { ...r, enabled: !r.enabled } : r) })),
      // 按工厂+车间筛选规则
      getRulesFor: (factoryId, workshopKey) => get().rules.filter(r => r.factoryId === factoryId && r.workshopKey === workshopKey),

      // 优化配置 —— 按工厂存储
      // 默认GA参数模板
      _defaultGaParams: {
        populationSize: 100,
        generations: 200,
        crossoverRate: 0.8,
        mutationRate: 0.1,
        eliteSize: 5,
        tournamentSize: 5,
        maxTimeMinutes: 5,
        preset: 'standard',
      },
      gaParamsByFactory: {
        F001: { populationSize: 100, generations: 200, crossoverRate: 0.8, mutationRate: 0.1, eliteSize: 5, tournamentSize: 5, maxTimeMinutes: 5, preset: 'standard' },
        F002: { populationSize: 100, generations: 200, crossoverRate: 0.8, mutationRate: 0.1, eliteSize: 5, tournamentSize: 5, maxTimeMinutes: 5, preset: 'standard' },
        F003: { populationSize: 100, generations: 200, crossoverRate: 0.8, mutationRate: 0.1, eliteSize: 5, tournamentSize: 5, maxTimeMinutes: 5, preset: 'standard' },
      },
      // gaParams：当前工厂的GA参数（与gaParamsByFactory[activeFactoryId]保持同步）
      gaParams: { populationSize: 100, generations: 200, crossoverRate: 0.8, mutationRate: 0.1, eliteSize: 5, tournamentSize: 5, maxTimeMinutes: 5, preset: 'standard' },
      setGaParams: (params) => set((s) => {
        const fid = s.activeFactoryId
        const next = { ...s.gaParams, ...params }
        return {
          gaParams: next,
          gaParamsByFactory: { ...s.gaParamsByFactory, [fid]: next },
        }
      }),

      // 排产开始日期时间（按工厂存储）
      productionStartByFactory: { F001: '', F002: '', F003: '' },
      productionStart: '', // 当前工厂
      setProductionStart: (val) => set((s) => ({
        productionStart: val,
        productionStartByFactory: { ...s.productionStartByFactory, [s.activeFactoryId]: val },
      })),

      // 优化结果
      optimizationResult: null,
      setOptimizationResult: (r) => set({ optimizationResult: r }),
      isOptimizing: false,
      setIsOptimizing: (v) => set({ isOptimizing: v }),

      // LLM 模型配置 - 有默认值，_hydrated标志用于区分"未恢复"和"已恢复"
      _hydrated: false,
      llmConfig: {
        baseUrl: '',
        modelName: '',
        apiKey: '',
        timeout: 120,
        maxTokens: 2048,
        temperature: 0.7,
      },
      setLlmConfig: (cfg) => set((s) => ({ llmConfig: { 
        baseUrl: '', modelName: '', apiKey: '', timeout: 120, maxTokens: 2048, temperature: 0.7,
        ...(s.llmConfig || {}),
        ...cfg 
      } })),
    }),
    {
      name: 'aaps-storage',
      // 注意：不设 version，避免 Zustand persist 因版本不匹配而丢弃 localStorage 中的已有数据
      // 如需未来做 schema 迁移，再加 version + migrate
      migrate: (persistedState) => {
        // 透传所有旧数据，不做任何丢弃
        return persistedState
      },
      // 恢复后同步 vehicles 与当前工厂数据一致，并恢复 llmConfig
      onRehydrateStorage: () => (state, error) => {
        console.log('🔄 onRehydrateStorage 被调用，state.llmConfig =', state?.llmConfig, 'error =', error)
        
        const defaultLlmConfig = {
          baseUrl: '',
          modelName: '',
          apiKey: '',
          timeout: 120,
          maxTokens: 2048,
          temperature: 0.7,
        }
        
        if (state) {
          const fid = state.activeFactoryId || 'F001'
          state.vehicles = state.vehiclesByFactory?.[fid] || []
          state.gaParams = state.gaParamsByFactory?.[fid] || state.gaParams
          state.productionStart = state.productionStartByFactory?.[fid] || ''
          
          // 合并 llmConfig：localStorage数据优先，确保所有字段有默认值
          if (state.llmConfig && typeof state.llmConfig === 'object') {
            state.llmConfig = { ...defaultLlmConfig, ...state.llmConfig }
          } else {
            state.llmConfig = { ...defaultLlmConfig }
          }
          console.log('🔄 恢复后的 llmConfig:', state.llmConfig)
          
          // 标记已完成恢复
          state._hydrated = true
        }
        // 如果 state 为 null（localStorage 没数据），_hydrated 保持 false
        // 组件侧用超时保底处理
      },
      partialize: (state) => ({
        vehiclesByFactory: state.vehiclesByFactory,
        vehicles: state.vehicles,
        masterData: state.masterData,
        factories: state.factories,
        activeFactoryId: state.activeFactoryId,
        rules: state.rules,
        gaParams: state.gaParams,
        gaParamsByFactory: state.gaParamsByFactory,
        productionStart: state.productionStart,
        productionStartByFactory: state.productionStartByFactory,
        optimizationResult: state.optimizationResult,
        optimizedSequence: state.optimizedSequence,
        language: state.language,
        llmConfig: state.llmConfig,
      }),
    }
  )
)
