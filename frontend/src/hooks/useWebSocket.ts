import { useEffect, useRef } from 'react'
import { useLakePulse } from '../store/useLakePulse'
import type { WSEvent } from '../types'

export function useWebSocket() {
  const wsRef = useRef<WebSocket | null>(null)
  const reconnectRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const { setWSConnected, addEvent, updateMetrics, updatePipelineStatus } = useLakePulse()

  const connect = () => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`)
    wsRef.current = ws

    ws.onopen = () => {
      setWSConnected(true)
      console.log('WS connected')
    }

    ws.onmessage = (e) => {
      try {
        const msg: WSEvent = JSON.parse(e.data)
        handleEvent(msg)
      } catch (err) {
        console.warn('WS parse error:', err)
      }
    }

    ws.onclose = () => {
      setWSConnected(false)
      // Auto-reconnect in 3s
      reconnectRef.current = setTimeout(connect, 3000)
    }

    ws.onerror = () => {
      ws.close()
    }
  }

  const handleEvent = (msg: WSEvent) => {
    switch (msg.type) {
      case 'pipeline.event':
        addEvent({ ...msg.data, timestamp: msg.timestamp })
        break
      case 'pipeline.metrics':
        updateMetrics(msg.data)
        break
      case 'pipeline.status':
        updatePipelineStatus(msg.data.id, msg.data.status)
        break
    }
  }

  useEffect(() => {
    connect()
    return () => {
      if (reconnectRef.current) clearTimeout(reconnectRef.current)
      wsRef.current?.close()
    }
  }, [])
}
