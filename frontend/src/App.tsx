import { useState } from 'react'
import { LayoutDashboard, Sparkles, Hash } from 'lucide-react'
import { useWebSocket } from './hooks/useWebSocket'
import { useLakePulse } from './store/useLakePulse'
import SourcePanel from './components/panels/SourcePanel'
import MetricsBar from './components/panels/MetricsBar'
import EventLog from './components/panels/EventLog'
import AIPanel from './components/panels/AIPanel'
import SchemaPanel from './components/panels/SchemaPanel'
import DAGCanvas from './components/dag/DAGCanvas'
import ThroughputChart from './components/charts/Throughput'

export default function App() {
  useWebSocket()

  const { activePanel, setActivePanel } = useLakePulse()
  const [aiNodes, setAiNodes] = useState<any[]>([])
  const [aiEdges, setAiEdges] = useState<any[]>([])

  const handleDAGGenerated = (nodes: any[], edges: any[]) => {
    setAiNodes(nodes)
    setAiEdges(edges)
    setActivePanel('dag')
    // Switch back to dag panel to show the generated pipeline
    setTimeout(() => setActivePanel('dag'), 100)
  }

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-surface-0">
      {/* ── Top nav ── */}
      <nav className="flex items-center gap-4 px-4 py-2 bg-surface-1 border-b border-white/5 flex-shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-brand animate-pulse" />
          <span className="text-sm font-mono text-brand font-bold tracking-widest">LAKEPULSE</span>
          <span className="text-[10px] text-white/25 font-mono">AI</span>
        </div>

        <div className="flex gap-1 ml-4">
          {[
            { id: 'dag', icon: <LayoutDashboard size={11} />, label: 'DAG' },
            { id: 'ai', icon: <Sparkles size={11} />, label: 'AI' },
            { id: 'schema', icon: <Hash size={11} />, label: 'Schema' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActivePanel(tab.id as any)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-[11px] font-mono transition-colors ${
                activePanel === tab.id
                  ? 'bg-brand/15 text-brand border border-brand/25'
                  : 'text-white/40 hover:text-white/60 hover:bg-white/5'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>

        <div className="ml-auto flex items-center gap-3 text-[10px] font-mono text-white/25">
          <span>Go + goroutines</span>
          <span>·</span>
          <span>Apache Iceberg</span>
          <span>·</span>
          <span>Claude AI</span>
        </div>
      </nav>

      {/* ── Main layout ── */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left sidebar */}
        <aside className="w-56 flex-shrink-0 border-r border-white/5 overflow-hidden">
          <SourcePanel />
        </aside>

        {/* Center */}
        <main className="flex-1 flex flex-col overflow-hidden">
          {/* DAG / AI / Schema panel */}
          <div className="flex-1 overflow-hidden relative">
            {activePanel === 'dag' && (
              <DAGCanvas aiNodes={aiNodes} aiEdges={aiEdges} />
            )}
            {activePanel === 'ai' && (
              <div className="h-full overflow-y-auto">
                <AIPanel onDAGGenerated={handleDAGGenerated} />
              </div>
            )}
            {activePanel === 'schema' && (
              <div className="h-full overflow-hidden">
                <SchemaPanel />
              </div>
            )}
          </div>

          {/* Throughput chart */}
          <div className="flex-shrink-0 border-t border-white/5 bg-surface-1 pt-1">
            <div className="px-4 pt-1 text-[9px] font-mono text-white/20 uppercase tracking-widest">Throughput (rows/s)</div>
            <ThroughputChart />
          </div>

          {/* Event log */}
          <div className="h-44 flex-shrink-0 border-t border-white/5">
            <EventLog />
          </div>

          {/* Metrics bar */}
          <MetricsBar />
        </main>
      </div>
    </div>
  )
}
