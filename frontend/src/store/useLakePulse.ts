import { create } from 'zustand'
import type {
  Source, Pipeline, PipelineMetrics, PipelineEvent, WALInfo, TableSchema
} from '../types'

const API = '/api'

interface LakePulseState {
  // Data
  sources: Source[]
  pipelines: Pipeline[]
  metrics: Record<string, PipelineMetrics>
  events: PipelineEvent[]
  walInfo: WALInfo | null
  selectedTable: TableSchema | null
  wsConnected: boolean

  // UI
  activePanel: 'dag' | 'ai' | 'schema'
  selectedPipelineId: string | null

  // Actions
  setWSConnected: (v: boolean) => void
  setActivePanel: (p: 'dag' | 'ai' | 'schema') => void
  setSelectedPipeline: (id: string | null) => void
  addEvent: (e: PipelineEvent) => void
  updateMetrics: (m: PipelineMetrics) => void
  updatePipelineStatus: (id: string, status: string) => void
  setWAL: (w: WALInfo) => void
  setSelectedTable: (t: TableSchema | null) => void

  // API
  fetchSources: () => Promise<void>
  fetchPipelines: () => Promise<void>
  fetchWAL: () => Promise<void>
  fetchTableSchema: (sourceId: string, table: string) => Promise<void>
  startPipeline: (id: string) => Promise<void>
  stopPipeline: (id: string) => Promise<void>
  createPipeline: (name: string, config: any) => Promise<void>
  deletePipeline: (id: string) => Promise<void>
}

export const useLakePulse = create<LakePulseState>((set, get) => ({
  sources: [],
  pipelines: [],
  metrics: {},
  events: [],
  walInfo: null,
  selectedTable: null,
  wsConnected: false,
  activePanel: 'dag',
  selectedPipelineId: null,

  setWSConnected: (v) => set({ wsConnected: v }),
  setActivePanel: (p) => set({ activePanel: p }),
  setSelectedPipeline: (id) => set({ selectedPipelineId: id }),
  setSelectedTable: (t) => set({ selectedTable: t }),

  addEvent: (e) =>
    set((s) => ({
      events: [{ ...e, timestamp: new Date().toISOString() }, ...s.events].slice(0, 200),
    })),

  updateMetrics: (m) =>
    set((s) => ({ metrics: { ...s.metrics, [m.pipeline_id]: m } })),

  updatePipelineStatus: (id, status) =>
    set((s) => ({
      pipelines: s.pipelines.map((p) => (p.id === id ? { ...p, status: status as any } : p)),
    })),

  setWAL: (w) => set({ walInfo: w }),

  fetchSources: async () => {
    const res = await fetch(`${API}/sources`)
    const data = await res.json()
    set({ sources: data || [] })
  },

  fetchPipelines: async () => {
    const res = await fetch(`${API}/pipelines`)
    const data = await res.json()
    set({ pipelines: data || [] })
  },

  fetchWAL: async () => {
    try {
      const res = await fetch(`${API}/wal/lsn`)
      const data = await res.json()
      set({ walInfo: data })
    } catch {}
  },

  fetchTableSchema: async (sourceId, table) => {
    const res = await fetch(`${API}/sources/${sourceId}/tables/${table}/schema`)
    const data = await res.json()
    set({ selectedTable: data })
  },

  startPipeline: async (id) => {
    await fetch(`${API}/pipelines/${id}/start`, { method: 'PUT' })
    get().updatePipelineStatus(id, 'running')
  },

  stopPipeline: async (id) => {
    await fetch(`${API}/pipelines/${id}/stop`, { method: 'PUT' })
    get().updatePipelineStatus(id, 'stopped')
  },

  createPipeline: async (name, config) => {
    const res = await fetch(`${API}/pipelines`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, config }),
    })
    const p = await res.json()
    set((s) => ({ pipelines: [p, ...s.pipelines] }))
  },

  deletePipeline: async (id) => {
    await fetch(`${API}/pipelines/${id}`, { method: 'DELETE' })
    set((s) => ({ pipelines: s.pipelines.filter((p) => p.id !== id) }))
  },
}))
