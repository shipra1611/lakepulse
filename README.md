# LakePulse AI

### Real-Time Iceberg Pipeline Observatory for Modern Data Platforms

LakePulse AI is a production-style data observability and pipeline orchestration platform built to simulate how modern data infrastructure teams monitor CDC ingestion, schema evolution, and Iceberg-based analytics pipelines in real time.

Designed with platform engineering and distributed systems concepts in mind, LakePulse combines:

* concurrent Go services,
* real PostgreSQL introspection,
* live WebSocket streaming,
* DAG-based orchestration,
* and AI-assisted diagnostics

into a unified operational dashboard that mirrors real-world internal tooling used by data platform and SRE teams.

---

# Core Features

### Real-Time Pipeline Monitoring

* Live pipeline execution tracking
* WAL/LSN progress monitoring from PostgreSQL
* Continuous event streaming over WebSockets
* Throughput and latency metrics updating in real time

### Interactive DAG Pipeline Builder

* Drag-and-drop DAG editor using React Flow
* Dynamic pipeline orchestration visualization
* Node-based ETL workflow simulation
* Concurrent pipeline execution using goroutines/channels

### Schema Intelligence

* Automatic PostgreSQL schema introspection
* Table metadata discovery
* Schema evolution detection
* Column/type change monitoring

### AI-Powered Operations Assistant

LakePulse integrates LLM-assisted operational tooling for platform workflows:

* **AI Pipeline Architect**
  Generate pipeline DAGs from natural language prompts

* **AI Schema Whisperer**
  Recommend optimal Iceberg partitioning strategies

* **AI Anomaly Explainer**
  Diagnose lag spikes, ingestion failures, and operational anomalies

* **AI Query Optimizer**
  Rewrite analytical SQL for Iceberg-friendly execution patterns

---

# System Architecture

```text
┌──────────────────────────────────────────────┐
│              React Frontend                 │
│        Vite + TypeScript + Zustand          │
│                                              │
│  • DAG Builder                              │
│  • Metrics Dashboard                        │
│  • AI Operations Panel                      │
│  • Event Streaming UI                       │
└──────────────────────────────────────────────┘
                     │
                     │ REST + WebSocket
                     ▼
┌──────────────────────────────────────────────┐
│                Go Backend                    │
│                                              │
│  • Concurrent Pipeline Runner                │
│  • WebSocket Event Hub                       │
│  • Schema Evolution Engine                   │
│  • AI Integration Layer                      │
│  • PostgreSQL Introspection                  │
└──────────────────────────────────────────────┘
                     │
                     ▼
┌──────────────────────────────────────────────┐
│               PostgreSQL                     │
│                                              │
│  • WAL / LSN Tracking                        │
│  • pg_catalog Introspection                  │
│  • Simulated CDC Workloads                   │
└──────────────────────────────────────────────┘
```

---

# Tech Stack

## Backend

* Go 1.21+
* Chi Router
* Gorilla WebSocket
* pgx PostgreSQL Driver
* Goroutines + Channels for concurrency

## Frontend

* React 18
* TypeScript
* Vite
* Zustand
* TailwindCSS
* React Flow

## Infrastructure

* PostgreSQL 16
* Docker
* WebSockets
* REST APIs

## AI Integration

* Anthropic Claude API
* Gemini-compatible integration support

---

# Quick Start

## Prerequisites

* Docker Desktop
* Go 1.21+
* Node.js 18+
* Anthropic or Gemini API Key

---

# 1. Clone Repository

```bash
git clone https://github.com/your-username/lakepulse.git
cd lakepulse
```

---

# 2. Start PostgreSQL

```bash
docker run -d \
  --name sl-postgres \
  -e POSTGRES_PASSWORD=lakepulse \
  -e POSTGRES_USER=lakepulse \
  -e POSTGRES_DB=lakepulse \
  -p 5432:5432 \
  postgres:16
```

Seed demo data:

```bash
docker exec -i sl-postgres psql -U lakepulse -d lakepulse < backend/seed.sql
```

---

# 3. Configure Environment

```bash
cp backend/.env.example backend/.env
```

Edit `.env`:

```env
DATABASE_URL=postgres://lakepulse:lakepulse@localhost:5432/lakepulse?sslmode=disable
ANTHROPIC_API_KEY=your_key_here
PORT=8080
```

---

# 4. Start Backend

```bash
cd backend
go mod tidy
go run cmd/server/main.go
```

Expected output:

```text
Connected to Postgres ✓
WebSocket hub started ✓
LakePulse backend starting on :8080
```

---

# 5. Start Frontend

```bash
cd frontend
npm install
npm run dev
```

Open:

```text
http://localhost:5173
```

---

# Example Workflows

## Build a Pipeline

Create ETL-style DAGs visually using drag-and-drop nodes.

## Monitor WAL Progress

Observe real-time LSN movement and ingestion simulation.

## Detect Schema Evolution

Modify PostgreSQL tables and watch LakePulse detect changes instantly.

## Use AI Operations Assistant

Ask:

* “Partition orders table for time-series analytics”
* “Why is ingestion lagging?”
* “Generate a CDC pipeline for payments”

---

# Repository Structure

```text
lakepulse/
├── backend/
│   ├── cmd/server/main.go
│   ├── internal/
│   │   ├── ai/
│   │   ├── db/
│   │   ├── pipeline/
│   │   ├── schema/
│   │   └── ws/
│   ├── seed.sql
│   └── go.mod
│
└── frontend/
    ├── src/
    │   ├── components/
    │   ├── hooks/
    │   ├── store/
    │   └── types/
    ├── package.json
    └── vite.config.ts
```

---

# Why This Project Exists

Modern data platforms require:

* observability,
* orchestration,
* streaming infrastructure,
* schema governance,
* and operational intelligence.

LakePulse was built to simulate these production concepts in a compact, developer-friendly environment while demonstrating backend systems design, concurrent programming, real-time event architectures, and AI-assisted infrastructure workflows.

---

# Future Improvements

* Apache Iceberg catalog integration
* Kafka-based CDC ingestion
* Distributed worker scheduling
* RBAC + multi-tenant support
* OpenTelemetry tracing
* Kubernetes deployment support
* Persistent pipeline state management

---

# License

MIT License
