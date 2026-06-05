import { useState } from 'react'
import { Sparkles, ChevronDown } from 'lucide-react'
import { useLakePulse } from '../../store/useLakePulse'
import type { ArchitectResult, SchemaWhisperResult, AnomalyResult } from '../../types'

type AIMode = 'architect' | 'schema' | 'anomaly' | 'query' | 'logsearch'

const modes: { id: AIMode; label: string; desc: string; placeholder: string }[] = [
  { id: 'architect', label: 'Pipeline Architect', desc: 'Describe → generate DAG', placeholder: 'e.g. "replicate orders table to Iceberg, partition by month, deduplicate on id"' },
  { id: 'schema', label: 'Schema Whisperer', desc: 'Best Iceberg partition strategy', placeholder: 'e.g. "orders table, we query mostly by date and customer"' },
  { id: 'anomaly', label: 'Anomaly Explainer', desc: 'Diagnose pipeline issues', placeholder: 'e.g. "lag spiked to 800ms after partition roll"' },
  { id: 'query', label: 'Query Optimizer', desc: 'Rewrite SQL for Iceberg', placeholder: 'Paste your slow SQL query here...' },
  { id: 'logsearch', label: 'Log Search', desc: 'Natural language log filter', placeholder: 'e.g. "show me all schema changes in the last hour"' },
]

export default function AIPanel({ onDAGGenerated }: { onDAGGenerated?: (nodes: any[], edges: any[]) => void }) {
  const [mode, setMode] = useState<AIMode>('architect')
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<any>(null)
  const [error, setError] = useState<string | null>(null)

  const { pipelines, metrics, events, selectedTable } = useLakePulse()
  const currentMode = modes.find((m) => m.id === mode)!

  const handleSubmit = async () => {
    if (!input.trim() || loading) return
    setLoading(true)
    setResult(null)
    setError(null)

    try {
      let endpoint = ''
      let body: any = {}

      if (mode === 'architect') {
        endpoint = '/api/ai/architect'
        body = {
          description: input,
          tables: [
            { name: 'orders', columns: [{ name: 'id', type: 'integer' }, { name: 'customer_id', type: 'integer' }, { name: 'amount', type: 'numeric' }, { name: 'status', type: 'varchar' }, { name: 'created_at', type: 'timestamptz' }] },
            { name: 'customers', columns: [{ name: 'id', type: 'integer' }, { name: 'email', type: 'varchar' }, { name: 'tier', type: 'varchar' }, { name: 'created_at', type: 'timestamptz' }] },
          ],
        }
      } else if (mode === 'schema') {
        endpoint = '/api/ai/schema-whisper'
        body = {
          table: selectedTable?.name || 'orders',
          columns: selectedTable?.columns || [{ name: 'id', type: 'integer', is_pk: true }, { name: 'created_at', type: 'timestamptz' }, { name: 'customer_id', type: 'integer' }],
          use_case: input,
        }
      } else if (mode === 'anomaly') {
        const running = pipelines.find((p) => p.status === 'running')
        const m = running ? metrics[running.id] : null
        endpoint = '/api/ai/explain-anomaly'
        body = {
          pipeline_name: running?.name || 'orders_etl',
          lag_ms: m?.lag_ms || 50,
          rows_per_sec: m?.rows_per_sec || 1000,
          errors: m?.errors || 0,
          recent_events: events.slice(0, 10).map((e) => ({ type: e.event_type, message: e.message })),
        }
      } else if (mode === 'query') {
        endpoint = '/api/ai/query-optimize'
        body = {
          query: input,
          table_name: 'orders',
          partition: 'MONTH(created_at)',
        }
      } else if (mode === 'logsearch') {
        endpoint = '/api/ai/log-search'
        body = {
          query: input,
          events: events.slice(0, 50).map((e) => ({
            type: e.event_type,
            message: e.message,
            pipeline: e.pipeline_name,
            timestamp: e.timestamp,
          })),
        }
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const data = await res.json()

      if (data.error) {
        setError(data.error)
      } else {
        setResult(data)
        // If architect, push to DAG
        if (mode === 'architect' && data.nodes && onDAGGenerated) {
          onDAGGenerated(data.nodes, data.edges)
        }
      }
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="panel flex flex-col h-full">
      <div className="panel-header">
        <Sparkles size={10} className="text-brand" />
        AI Assistant
      </div>

      {/* Mode selector */}
      <div className="p-3 border-b border-white/5">
        <div className="grid grid-cols-1 gap-1">
          {modes.map((m) => (
            <button
              key={m.id}
              onClick={() => { setMode(m.id); setResult(null); setError(null) }}
              className={`flex items-center gap-2 px-2 py-1.5 rounded text-left transition-colors ${
                mode === m.id ? 'bg-brand/10 border border-brand/20' : 'hover:bg-white/5 border border-transparent'
              }`}
            >
              <div className="flex-1 min-w-0">
                <div className={`text-xs font-mono ${mode === m.id ? 'text-brand' : 'text-white/60'}`}>{m.label}</div>
                <div className="text-[10px] text-white/25 truncate">{m.desc}</div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Input */}
      <div className="p-3 border-b border-white/5">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && e.metaKey) handleSubmit() }}
          placeholder={currentMode.placeholder}
          rows={3}
          className="w-full bg-surface-0 border border-white/10 rounded px-3 py-2 text-[12px] font-mono text-white/70 placeholder-white/20 outline-none focus:border-brand/30 resize-none"
        />
        <button
          onClick={handleSubmit}
          disabled={loading || !input.trim()}
          className="w-full mt-2 btn-primary flex items-center justify-center gap-2"
        >
          {loading ? (
            <>
              <span className="animate-spin">⟳</span>
              <span>Asking Claude...</span>
            </>
          ) : (
            <>
              <Sparkles size={11} />
              <span>Ask AI (⌘↵)</span>
            </>
          )}
        </button>
      </div>

      {/* Result */}
      <div className="flex-1 overflow-y-auto p-3">
        {error && (
          <div className="p-3 bg-error/10 border border-error/20 rounded text-xs text-error font-mono">
            {error.includes('API key') || error.includes('auth') ? (
              <span>⚠ Add your ANTHROPIC_API_KEY to backend/.env</span>
            ) : (
              error
            )}
          </div>
        )}

        {result && mode === 'architect' && <ArchitectResult result={result} />}
        {result && mode === 'schema' && <SchemaResult result={result} />}
        {result && mode === 'anomaly' && <AnomalyResult result={result} />}
        {result && mode === 'query' && <QueryResult result={result} />}
        {result && mode === 'logsearch' && <LogSearchResult result={result} events={events} />}
      </div>
    </div>
  )
}

// ── Result sub-components ─────────────────────────────────────────────────────

function ArchitectResult({ result }: { result: ArchitectResult }) {
  return (
    <div className="space-y-3">
      <div className="p-3 bg-brand/5 border border-brand/15 rounded">
        <div className="text-[10px] text-brand/70 uppercase tracking-wider mb-1">Explanation</div>
        <p className="text-xs text-white/70">{result.explanation}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Stat label="Throughput" value={result.estimated_throughput} />
        <Stat label="Partition" value={result.partition_strategy} />
      </div>
      <div>
        <div className="text-[10px] text-white/30 uppercase tracking-wider mb-2">Generated Nodes</div>
        {result.nodes?.map((n) => (
          <div key={n.id} className="flex items-center gap-2 py-1 border-b border-white/5 last:border-0">
            <span className={`badge ${n.type === 'source' ? 'badge-info' : n.type === 'sink' ? 'badge-ok' : 'badge-warn'}`}>{n.type}</span>
            <span className="text-xs font-mono text-white/60">{n.label}</span>
          </div>
        ))}
      </div>
      <div className="text-[10px] text-ok/60 text-center">↑ DAG has been updated above</div>
    </div>
  )
}

function SchemaResult({ result }: { result: SchemaWhisperResult }) {
  return (
    <div className="space-y-3">
      <div className="p-3 bg-ok/5 border border-ok/15 rounded">
        <div className="text-[10px] text-ok/70 uppercase tracking-wider mb-1">Recommendation</div>
        <div className="text-sm font-mono text-ok font-bold">{result.recommendation}</div>
      </div>
      <p className="text-xs text-white/60">{result.reasoning}</p>
      <div>
        <div className="text-[10px] text-white/30 uppercase tracking-wider mb-2">Alternatives</div>
        {result.alternatives?.map((a, i) => (
          <div key={i} className="py-1.5 border-b border-white/5 last:border-0">
            <div className="text-xs font-mono text-brand">{a.spec}</div>
            <div className="text-[10px] text-white/35">{a.when}</div>
          </div>
        ))}
      </div>
      <div className="flex gap-2">
        <Stat label="Files/day" value={String(result.estimated_files_per_day)} />
        <Stat label="Compaction" value={result.compaction_needed ? 'needed' : 'not needed'} />
      </div>
    </div>
  )
}

function AnomalyResult({ result }: { result: AnomalyResult }) {
  const colors: Record<string, string> = { ok: '#00e676', warn: '#ffab40', critical: '#ff5252' }
  return (
    <div className="space-y-3">
      <div className="p-3 rounded border" style={{ background: `${colors[result.severity]}10`, borderColor: `${colors[result.severity]}25` }}>
        <div className="text-[10px] uppercase tracking-wider mb-1" style={{ color: `${colors[result.severity]}90` }}>
          {result.severity} · {result.eta_resolution}
        </div>
        <p className="text-xs text-white/70">{result.diagnosis}</p>
      </div>
      <p className="text-[11px] text-white/50">{result.root_cause}</p>
      <div>
        <div className="text-[10px] text-white/30 uppercase tracking-wider mb-2">Actions</div>
        {result.actions?.map((a) => (
          <div key={a.priority} className="flex gap-2 py-1.5 border-b border-white/5 last:border-0">
            <span className="text-[10px] font-mono text-brand/60 flex-shrink-0">#{a.priority}</span>
            <div>
              <div className="text-xs text-white/70">{a.action}</div>
              {a.command && <code className="text-[10px] text-ok/70 bg-surface-0 px-1 rounded">{a.command}</code>}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function QueryResult({ result }: { result: any }) {
  return (
    <div className="space-y-3">
      <div>
        <div className="text-[10px] text-white/30 uppercase tracking-wider mb-2">Optimized Query</div>
        <pre className="bg-surface-0 border border-white/5 rounded p-3 text-[11px] font-mono text-ok/80 overflow-x-auto whitespace-pre-wrap">
          {result.optimized_query}
        </pre>
      </div>
      <div className="flex gap-2">
        <Stat label="Speedup" value={result.estimated_speedup} />
        <Stat label="Partition Pruning" value={result.partitions_pruned ? 'yes' : 'no'} />
      </div>
      <div>
        <div className="text-[10px] text-white/30 uppercase tracking-wider mb-1">Changes</div>
        {result.changes?.map((c: string, i: number) => (
          <div key={i} className="text-[11px] text-white/50 py-0.5">· {c}</div>
        ))}
      </div>
    </div>
  )
}

function LogSearchResult({ result, events }: { result: any; events: any[] }) {
  const matching = (result.matching_indices || []).map((i: number) => events[i]).filter(Boolean)
  return (
    <div className="space-y-3">
      <div className="p-3 bg-brand/5 border border-brand/15 rounded">
        <p className="text-xs text-brand">{result.summary}</p>
        {result.insight && <p className="text-[11px] text-white/50 mt-1">{result.insight}</p>}
      </div>
      {matching.map((e: any, i: number) => (
        <div key={i} className="py-1.5 border-b border-white/5 last:border-0">
          <div className="text-[10px] text-white/30">{e.timestamp}</div>
          <div className="text-xs font-mono text-white/60">{e.message}</div>
        </div>
      ))}
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex-1 p-2 bg-surface-0 border border-white/5 rounded text-center">
      <div className="text-xs font-mono text-brand">{value}</div>
      <div className="text-[9px] text-white/30 uppercase tracking-wider">{label}</div>
    </div>
  )
}
