export interface Source {
  id: string
  name: string
  url: string
  db: string
}

export interface Column {
  name: string
  type: string
  nullable: boolean
  is_pk: boolean
  is_fk: boolean
  default?: string
}

export interface TableInfo {
  name: string
  schema: string
  row_estimate: number
}

export interface TableSchema {
  name: string
  schema: string
  columns: Column[]
  row_estimate: number
}

export interface Pipeline {
  id: string
  name: string
  status: 'running' | 'stopped' | 'error'
  config: {
    source?: string
    partition?: string
    strategy?: string
    nodes?: any[]
  }
  created_at: string
  updated_at: string
}

export interface PipelineMetrics {
  pipeline_id: string
  rows_per_sec: number
  lag_ms: number
  errors: number
  total_rows: number
}

export interface PipelineEvent {
  pipeline_id: string
  pipeline_name: string
  event_type: 'INSERT' | 'SCHEMA_CHANGE' | 'PARTITION_ROLL' | 'ERROR' | 'INFO'
  message: string
  severity: 'info' | 'warn' | 'error'
  timestamp: string
}

export interface WALInfo {
  lsn: string
  lsn_numeric: number
  progress: number
}

export interface WSEvent {
  type: string
  timestamp: string
  data: any
}

// AI types
export interface DAGNode {
  id: string
  type: 'source' | 'filter' | 'transform' | 'sink'
  label: string
  data: {
    table?: string
    condition?: string
    key?: string
    partition?: string
    strategy?: string
    description: string
  }
}

export interface DAGEdge {
  id: string
  source: string
  target: string
}

export interface ArchitectResult {
  nodes: DAGNode[]
  edges: DAGEdge[]
  explanation: string
  partition_strategy: string
  estimated_throughput: string
}

export interface SchemaWhisperResult {
  recommendation: string
  strategy: string
  column: string
  reasoning: string
  alternatives: { spec: string; when: string }[]
  estimated_files_per_day: number
  compaction_needed: boolean
}

export interface AnomalyResult {
  diagnosis: string
  severity: 'ok' | 'warn' | 'critical'
  root_cause: string
  actions: { priority: number; action: string; command?: string }[]
  eta_resolution: string
}
