import { useEffect, useRef, useState } from 'react'
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { useLakePulse } from '../../store/useLakePulse'

interface DataPoint {
  t: string
  rows: number
  lag: number
}

export default function ThroughputChart() {
  const metrics = useLakePulse((s) => s.metrics)
  const [data, setData] = useState<DataPoint[]>([])
  const maxPoints = 30

  useEffect(() => {
    const agg = Object.values(metrics).reduce(
      (a, m) => ({ rows: a.rows + m.rows_per_sec, lag: a.lag + m.lag_ms }),
      { rows: 0, lag: 0 }
    )
    const point: DataPoint = {
      t: new Date().toLocaleTimeString('en', { hour12: false, second: '2-digit' }),
      rows: Math.round(agg.rows),
      lag: Math.round(agg.lag),
    }
    setData((prev) => [...prev.slice(-maxPoints + 1), point])
  }, [metrics])

  if (data.length < 2) return null

  return (
    <div className="h-20 px-2">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 4, right: 0, left: -30, bottom: 0 }}>
          <defs>
            <linearGradient id="rowsGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#00d4ff" stopOpacity={0.3} />
              <stop offset="95%" stopColor="#00d4ff" stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis dataKey="t" tick={{ fontSize: 8, fill: 'rgba(255,255,255,0.2)' }} tickLine={false} axisLine={false} interval="preserveStartEnd" />
          <YAxis tick={{ fontSize: 8, fill: 'rgba(255,255,255,0.2)' }} tickLine={false} axisLine={false} />
          <Tooltip
            contentStyle={{ background: '#0f1420', border: '1px solid rgba(255,255,255,0.05)', borderRadius: 6, fontSize: 10, fontFamily: 'JetBrains Mono' }}
            itemStyle={{ color: '#00d4ff' }}
            labelStyle={{ color: 'rgba(255,255,255,0.4)' }}
          />
          <Area type="monotone" dataKey="rows" stroke="#00d4ff" strokeWidth={1.5} fill="url(#rowsGrad)" dot={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
