import { Key, Link, Hash, HelpCircle } from 'lucide-react'
import { useLakePulse } from '../../store/useLakePulse'

const typeColors: Record<string, string> = {
  integer: '#00aaff',
  bigint: '#00aaff',
  serial: '#00aaff',
  numeric: '#00cc66',
  varchar: '#ffaa00',
  text: '#ffaa00',
  timestamptz: '#cc66ff',
  timestamp: '#cc66ff',
  boolean: '#ff6699',
  jsonb: '#ff9944',
  uuid: '#44ddff',
}

export default function SchemaPanel() {
  const { selectedTable, setActivePanel } = useLakePulse()

  if (!selectedTable) {
    return (
      <div className="panel h-full flex flex-col items-center justify-center gap-3 text-center p-6">
        <Hash size={24} className="text-white/20" />
        <div className="text-xs text-white/30 font-mono">
          Click a table in Sources panel to inspect its schema
        </div>
      </div>
    )
  }

  return (
    <div className="panel h-full flex flex-col">
      <div className="panel-header justify-between">
        <div className="flex items-center gap-2">
          <Hash size={10} />
          {selectedTable.schema}.{selectedTable.name}
        </div>
        <div className="flex items-center gap-2">
          <span className="text-white/25">~{selectedTable.row_estimate.toLocaleString()} rows</span>
          <button
            onClick={() => {
              useLakePulse.getState().setActivePanel('ai')
              useLakePulse.getState().setActivePanel('ai')
            }}
            className="btn-primary text-[9px] px-2 py-0.5"
          >
            ✦ Partition Advice
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {/* Column headers */}
        <div className="grid grid-cols-12 gap-2 px-4 py-2 text-[9px] text-white/25 uppercase tracking-wider border-b border-white/5">
          <div className="col-span-1"></div>
          <div className="col-span-3">Column</div>
          <div className="col-span-3">Type</div>
          <div className="col-span-2">Nullable</div>
          <div className="col-span-3">Default</div>
        </div>

        {selectedTable.columns?.map((col) => (
          <div
            key={col.name}
            className="grid grid-cols-12 gap-2 px-4 py-2 border-b border-white/[0.03] hover:bg-white/[0.02] transition-colors items-center"
          >
            {/* Icons */}
            <div className="col-span-1 flex items-center gap-0.5">
              {col.is_pk && <Key size={9} className="text-warn" />}
              {col.is_fk && <Link size={9} className="text-brand" />}
            </div>

            {/* Name */}
            <div className="col-span-3">
              <span className="text-xs font-mono text-white/80">{col.name}</span>
            </div>

            {/* Type */}
            <div className="col-span-3">
              <span
                className="text-[11px] font-mono"
                style={{ color: typeColors[col.type] || '#888' }}
              >
                {col.type}
              </span>
            </div>

            {/* Nullable */}
            <div className="col-span-2">
              <span className={`text-[10px] font-mono ${col.nullable ? 'text-white/30' : 'text-error/60'}`}>
                {col.nullable ? 'null' : 'not null'}
              </span>
            </div>

            {/* Default */}
            <div className="col-span-3">
              <span className="text-[10px] font-mono text-white/25 truncate">{col.default || '—'}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Legend */}
      <div className="px-4 py-2 border-t border-white/5 flex items-center gap-4 text-[9px] text-white/25">
        <div className="flex items-center gap-1"><Key size={9} className="text-warn" /> Primary Key</div>
        <div className="flex items-center gap-1"><Link size={9} className="text-brand" /> Foreign Key</div>
        <div className="flex items-center gap-1"><HelpCircle size={9} /> Nullable</div>
      </div>
    </div>
  )
}
