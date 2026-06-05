import { useEffect } from 'react'
import { Activity, Clock, AlertCircle, Wifi, WifiOff } from 'lucide-react'
import { useLakePulse } from '../../store/useLakePulse'

export default function MetricsBar() {
  const { metrics, walInfo, wsConnected, fetchWAL } = useLakePulse()

  useEffect(() => {
    fetchWAL()
    const t = setInterval(fetchWAL, 2000)
    return () => clearInterval(t)
  }, [])

  const agg = Object.values(metrics).reduce(
    (a, m) => ({
      rowsPerSec: a.rowsPerSec + m.rows_per_sec,
      lagMs: a.lagMs + m.lag_ms,
      errors: a.errors + m.errors,
    }),
    { rowsPerSec: 0, lagMs: 0, errors: 0 }
  )

  const count = Object.values(metrics).length || 1
  const avgLag = agg.lagMs / count

  return (
    <div className="flex items-center gap-4 px-4 py-2 bg-surface-1 border-t border-white/5 text-[11px] font-mono">
      {/* WS status */}
      <div className={`flex items-center gap-1.5 ${wsConnected ? 'text-ok' : 'text-error'}`}>
        {wsConnected ? <Wifi size={11} /> : <WifiOff size={11} />}
        <span>{wsConnected ? 'live' : 'reconnecting'}</span>
      </div>

      <div className="w-px h-4 bg-white/10" />

      {/* rows/sec */}
      <div className="flex items-center gap-1.5 text-white/60">
        <Activity size={11} className="text-brand" />
        <span>rows/sec:</span>
        <span className="text-brand font-bold">{agg.rowsPerSec.toFixed(1)}k</span>
      </div>

      {/* lag */}
      <div className="flex items-center gap-1.5 text-white/60">
        <Clock size={11} className="text-ok" />
        <span>lag:</span>
        <span className={`font-bold ${avgLag > 100 ? 'text-warn' : 'text-ok'}`}>{avgLag.toFixed(0)}ms</span>
      </div>

      {/* errors */}
      <div className="flex items-center gap-1.5 text-white/60">
        <AlertCircle size={11} className={agg.errors > 0 ? 'text-error' : 'text-white/30'} />
        <span>errors:</span>
        <span className={agg.errors > 0 ? 'text-error font-bold' : 'text-white/30'}>{agg.errors}</span>
      </div>

      {/* WAL LSN */}
      {walInfo && (
        <>
          <div className="w-px h-4 bg-white/10" />
          <div className="flex items-center gap-2 text-white/50">
            <span>WAL LSN:</span>
            <span className="text-white/70">{walInfo.lsn}</span>
            <div className="flex items-center gap-1.5">
              <div className="w-24 h-1.5 bg-white/10 rounded-full overflow-hidden">
                <div
                  className="h-full bg-brand rounded-full transition-all duration-500"
                  style={{ width: `${walInfo.progress}%` }}
                />
              </div>
              <span className="text-brand">{walInfo.progress.toFixed(0)}%</span>
            </div>
          </div>
        </>
      )}

      <div className="ml-auto text-white/20">{new Date().toLocaleTimeString()}</div>
    </div>
  )
}
