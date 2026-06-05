import React, { useCallback, useState } from 'react'
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  BackgroundVariant,
  type Connection,
  type NodeTypes,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { Database, Filter, Zap, DownloadCloud } from 'lucide-react'
import { useLakePulse } from '../../store/useLakePulse'

// ── Custom Node Components ────────────────────────────────────────────────────

const nodeStyles: Record<string, { bg: string; border: string; icon: React.ReactNode; color: string }> = {
  source:    { bg: '#0a1a2e', border: '#0066aa', icon: <Database size={12} />, color: '#00aaff' },
  filter:    { bg: '#1a1a0a', border: '#665500', icon: <Filter size={12} />, color: '#ffaa00' },
  transform: { bg: '#1a0a1a', border: '#550066', icon: <Zap size={12} />, color: '#cc66ff' },
  sink:      { bg: '#0a1a0a', border: '#005500', icon: <DownloadCloud size={12} />, color: '#00cc66' },
}

function DAGNode({ data, type }: { data: any; type: string }) {
  const style = nodeStyles[type] || nodeStyles.source
  const metrics = useLakePulse((s) => Object.values(s.metrics)[0])

  return (
    <div
      style={{
        background: style.bg,
        border: `1px solid ${style.border}`,
        borderRadius: 8,
        padding: '10px 14px',
        minWidth: 140,
        fontFamily: 'JetBrains Mono, monospace',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
        <span style={{ color: style.color }}>{style.icon}</span>
        <span style={{ color: style.color, fontSize: 10, fontWeight: 600, letterSpacing: '0.1em', textTransform: 'uppercase' }}>
          {type}
        </span>
      </div>
      <div style={{ color: '#e0e8ff', fontSize: 13, fontWeight: 500 }}>{data.label}</div>
      {data.description && (
        <div style={{ color: 'rgba(255,255,255,0.35)', fontSize: 10, marginTop: 3 }}>{data.description}</div>
      )}
      {type === 'sink' && data.partition && (
        <div style={{ marginTop: 6, padding: '2px 6px', background: 'rgba(0,204,102,0.1)', border: '1px solid rgba(0,204,102,0.2)', borderRadius: 4, color: '#00cc66', fontSize: 10 }}>
          partition: {data.partition}
        </div>
      )}
      {type === 'source' && metrics && (
        <div style={{ marginTop: 6, color: 'rgba(255,255,255,0.4)', fontSize: 9 }}>
          {metrics.rows_per_sec.toFixed(0)} rows/s
        </div>
      )}
    </div>
  )
}

const nodeTypes: NodeTypes = {
  source: (p) => <DAGNode {...p} type="source" />,
  filter: (p) => <DAGNode {...p} type="filter" />,
  transform: (p) => <DAGNode {...p} type="transform" />,
  sink: (p) => <DAGNode {...p} type="sink" />,
}

// ── Default pipeline DAG ──────────────────────────────────────────────────────

const defaultNodes = [
  {
    id: 'source-1',
    type: 'source',
    position: { x: 50, y: 120 },
    data: { label: 'postgres.orders', table: 'orders', description: 'Source table via WAL' },
  },
  {
    id: 'filter-1',
    type: 'filter',
    position: { x: 250, y: 60 },
    data: { label: 'Status Filter', condition: "status != 'failed'", description: "Exclude failed orders" },
  },
  {
    id: 'transform-1',
    type: 'transform',
    position: { x: 250, y: 180 },
    data: { label: 'Dedupe', key: 'id', description: 'Deduplicate on PK' },
  },
  {
    id: 'sink-1',
    type: 'sink',
    position: { x: 470, y: 120 },
    data: { label: 'Iceberg Sink', partition: 'month', strategy: 'MONTH(created_at)', description: 'Write to data lake' },
  },
]

const defaultEdges = [
  { id: 'e1', source: 'source-1', target: 'filter-1', animated: true, style: { stroke: 'rgba(0,212,255,0.5)' } },
  { id: 'e2', source: 'source-1', target: 'transform-1', animated: true, style: { stroke: 'rgba(0,212,255,0.5)' } },
  { id: 'e3', source: 'filter-1', target: 'sink-1', animated: true, style: { stroke: 'rgba(0,212,255,0.5)' } },
  { id: 'e4', source: 'transform-1', target: 'sink-1', animated: true, style: { stroke: 'rgba(0,212,255,0.5)' } },
]

// ── DAG Canvas ────────────────────────────────────────────────────────────────

interface DAGCanvasProps {
  aiNodes?: any[]
  aiEdges?: any[]
}

export default function DAGCanvas({ aiNodes, aiEdges }: DAGCanvasProps) {
  const [nodes, setNodes, onNodesChange] = useNodesState(
    aiNodes?.length ? aiNodes.map((n: any, i: number) => ({
      id: n.id,
      type: n.type,
      position: { x: 50 + i * 200, y: 120 + (i % 2) * -60 },
      data: { ...n.data, label: n.label },
    })) : defaultNodes
  )
  const [edges, setEdges, onEdgesChange] = useEdgesState(
    aiEdges?.length ? aiEdges.map((e: any) => ({ ...e, animated: true, style: { stroke: 'rgba(0,212,255,0.5)' } })) : defaultEdges
  )

  const onConnect = useCallback(
    (params: Connection) =>
      setEdges((eds) =>
        addEdge({ ...params, animated: true, style: { stroke: 'rgba(0,212,255,0.5)' } }, eds)
      ),
    [setEdges]
  )

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      onConnect={onConnect}
      nodeTypes={nodeTypes}
      fitView
      fitViewOptions={{ padding: 0.3 }}
      attributionPosition="bottom-right"
    >
      <Background
        variant={BackgroundVariant.Dots}
        gap={24}
        size={1}
        color="rgba(255,255,255,0.05)"
      />
      <Controls />
      <MiniMap
        nodeColor={(n) => nodeStyles[n.type || 'source']?.color || '#555'}
        maskColor="rgba(10,13,20,0.8)"
      />
    </ReactFlow>
  )
}
