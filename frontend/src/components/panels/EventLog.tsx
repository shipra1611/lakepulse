import { useRef, useEffect, useState } from 'react'
import { Terminal, Search, Trash2 } from 'lucide-react'
import { useLakePulse } from '../../store/useLakePulse'

const eventColors: Record<string, string> = {
  INSERT: '#00e676',
  SCHEMA_CHANGE: '#ffab40',
  PARTITION_ROLL: '#00d4ff',
  ERROR: '#ff5252',
  INFO: '#888',
}

export default function EventLog() {
  const events = useLakePulse((s) => s.events)
  const [filter, setFilter] = useState('')
  const [paused, setPaused] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!paused && bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [events, paused])

  const filtered = filter
    ? events.filter((e) =>
        e.message.toLowerCase().includes(filter.toLowerCase()) ||
        e.event_type.toLowerCase().includes(filter.toLowerCase())
      )
    : events

  return (
    <div className="panel flex flex-col h-full">
      <div className="panel-header justify-between">
        <div className="flex items-center gap-2">
          <Terminal size={10} />
          Live Events
          <span className="badge badge-info">{events.length}</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 bg-white/5 rounded px-2 py-0.5">
            <Search size={9} className="text-white/30" />
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="filter..."
              className="bg-transparent text-[10px] font-mono text-white/60 outline-none w-24 placeholder-white/20"
            />
          </div>
          <button
            onClick={() => setPaused((p) => !p)}
            className={`text-[9px] font-mono px-2 py-0.5 rounded border ${paused ? 'border-warn/30 text-warn' : 'border-white/10 text-white/30'}`}
          >
            {paused ? 'paused' : 'live'}
          </button>
          <button
            onClick={() => useLakePulse.setState({ events: [] })}
            className="text-white/20 hover:text-white/50 transition-colors"
          >
            <Trash2 size={10} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-0.5 font-mono text-[11px]">
        {filtered.map((e, i) => (
          <div
            key={i}
            className="flex items-start gap-2 py-0.5 px-1 rounded hover:bg-white/5 transition-colors"
          >
            <span className="text-white/20 flex-shrink-0 w-20 truncate">
              {e.timestamp ? new Date(e.timestamp).toLocaleTimeString('en', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '--:--:--'}
            </span>
            <span
              className="flex-shrink-0 w-20 uppercase text-[9px] font-bold tracking-wider pt-0.5"
              style={{ color: eventColors[e.event_type] || '#888' }}
            >
              {e.event_type.replace('_', ' ')}
            </span>
            <span className="text-white/50 flex-shrink-0 w-20 truncate">{e.pipeline_name}</span>
            <span
              className="flex-1 truncate"
              style={{ color: e.severity === 'warn' ? '#ffab40' : e.severity === 'error' ? '#ff5252' : 'rgba(255,255,255,0.65)' }}
            >
              {e.message}
            </span>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>
    </div>
  )
}
