import { useEffect, useState } from 'react'
import { Database, Table2, ChevronRight, RefreshCw } from 'lucide-react'
import { useLakePulse } from '../../store/useLakePulse'

export default function SourcePanel() {
  const { sources, pipelines, metrics, fetchSources, fetchPipelines, fetchTableSchema, startPipeline, stopPipeline, deletePipeline } = useLakePulse()
  const [tables, setTables] = useState<any[]>([])
  const [expandedSource, setExpandedSource] = useState<string | null>('default')

  useEffect(() => {
    fetchSources()
    fetchPipelines()
  }, [])

  const loadTables = async (sourceId: string) => {
    const res = await fetch(`/api/sources/${sourceId}/tables`)
    const data = await res.json()
    setTables(data || [])
    setExpandedSource(sourceId)
  }

  const handleTableClick = (table: string) => {
    fetchTableSchema('default', table)
    useLakePulse.getState().setActivePanel('schema')
  }

  const totalRowsPerSec = Object.values(metrics).reduce((a, m) => a + m.rows_per_sec, 0)
  const totalLag = Object.values(metrics).length
    ? Object.values(metrics).reduce((a, m) => a + m.lag_ms, 0) / Object.values(metrics).length
    : 0

  const runningCount = pipelines.filter((p) => p.status === 'running').length
  const alertCount = Object.values(metrics).filter((m) => m.errors > 0).length

  return (
    <div className="flex flex-col h-full gap-2 p-2">
      {/* Header stats */}
      <div className="panel p-3">
        <div className="flex items-center gap-1.5 mb-3">
          <div className="w-2 h-2 rounded-full bg-brand animate-pulse" />
          <span className="text-xs font-mono text-brand tracking-widest">LAKEPULSE</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {[
            { label: 'sources', value: sources.length },
            { label: 'running', value: runningCount, ok: true },
            { label: 'alerts', value: alertCount, warn: alertCount > 0 },
          ].map((s) => (
            <div key={s.label} className="text-center">
              <div className={`text-lg font-mono font-bold ${s.ok ? 'text-ok' : s.warn ? 'text-warn' : 'text-white'}`}>
                {s.value}
              </div>
              <div className="text-[10px] text-white/30 uppercase tracking-wider">{s.label}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Sources */}
      <div className="panel flex-1 overflow-hidden flex flex-col">
        <div className="panel-header">
          <Database size={10} />
          Sources
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {sources.map((src) => (
            <div key={src.id}>
              <button
                onClick={() => loadTables(src.id)}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-white/5 transition-colors text-left"
              >
                <span className="text-lg">🐘</span>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-mono text-white/80 truncate">{src.name}</div>
                  <div className="text-[10px] text-white/30 truncate">{src.db}</div>
                </div>
                <ChevronRight size={10} className={`text-white/30 transition-transform ${expandedSource === src.id ? 'rotate-90' : ''}`} />
              </button>

              {expandedSource === src.id && tables.length > 0 && (
                <div className="ml-4 mt-1 space-y-0.5">
                  {tables.map((t: any) => (
                    <button
                      key={t.name}
                      onClick={() => handleTableClick(t.name)}
                      className="w-full flex items-center gap-2 px-2 py-1 rounded hover:bg-white/5 transition-colors text-left"
                    >
                      <Table2 size={10} className="text-white/30 flex-shrink-0" />
                      <span className="text-[11px] font-mono text-white/60 flex-1 truncate">{t.name}</span>
                      <span className="text-[9px] text-white/20">{t.row_estimate}r</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Pipelines */}
      <div className="panel flex-1 overflow-hidden flex flex-col">
        <div className="panel-header">
          <RefreshCw size={10} />
          Pipelines
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
          {pipelines.map((p) => {
            const m = metrics[p.id]
            return (
              <div
                key={p.id}
                className={`panel p-2 cursor-pointer hover:border-white/10 transition-colors ${p.status === 'running' ? 'running-glow' : ''}`}
                onClick={() => useLakePulse.getState().setSelectedPipeline(p.id)}
              >
                <div className="flex items-center gap-2 mb-1">
                  <div className={`status-dot ${p.status === 'running' ? 'bg-ok' : 'bg-white/20'}`} />
                  <span className="text-xs font-mono text-white/70 flex-1 truncate">{p.name}</span>
                  <span className={`badge ${p.status === 'running' ? 'badge-ok' : 'badge-info'}`}>
                    {p.status}
                  </span>
                </div>
                {m && p.status === 'running' && (
                  <div className="text-[10px] text-white/30 font-mono">
                    {m.rows_per_sec.toFixed(0)}r/s · {m.lag_ms.toFixed(0)}ms lag
                  </div>
                )}
                <div className="flex gap-1 mt-1.5">
                  {p.status === 'stopped' ? (
                    <button onClick={(e) => { e.stopPropagation(); startPipeline(p.id) }} className="btn-primary text-[10px] px-2 py-0.5">
                      Start
                    </button>
                  ) : (
                    <button onClick={(e) => { e.stopPropagation(); stopPipeline(p.id) }} className="btn-ghost text-[10px] px-2 py-0.5">
                      Stop
                    </button>
                  )}
                  <button onClick={(e) => { e.stopPropagation(); deletePipeline(p.id) }} className="btn-danger text-[10px] px-2 py-0.5">
                    ×
                  </button>
                </div>
              </div>
            )
          })}

          <button
            onClick={() => {
              const name = prompt('Pipeline name:')
              if (name) useLakePulse.getState().createPipeline(name, {})
            }}
            className="w-full btn-ghost text-[10px] mt-1"
          >
            + New Pipeline
          </button>
        </div>
      </div>
    </div>
  )
}
