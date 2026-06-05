# LakePulse AI — Baby Step Setup Guide

## What You're Building
A real-time Iceberg pipeline observatory with AI features:
- Real Postgres WAL offset tracking
- Live pipeline DAG editor (drag & drop)
- Schema evolution detection
- AI Pipeline Architect (describe → auto-generate DAG)
- AI Schema Whisperer (best partition strategy)
- AI Anomaly Explainer (auto-diagnose lag/errors)

---

## Prerequisites Checklist
- [x] Docker installed
- [x] Go installed (1.21+)
- [ ] Node.js 18+ (`node --version`)
- [ ] Anthropic API key (get at console.anthropic.com)

---

## STEP 1 — Start Postgres with Docker

```bash
cd lakepulse
docker run -d \
  --name lakepulse-pg \
  -e POSTGRES_PASSWORD=lakepulse \
  -e POSTGRES_USER=lakepulse \
  -e POSTGRES_DB=lakepulse \
  -p 5432:5432 \
  postgres:16
```

Wait 5 seconds, then seed demo data:
```bash
docker exec -i lakepulse-pg psql -U lakepulse -d lakepulse < backend/seed.sql
```

---

## STEP 2 — Configure Environment

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env`:
```
DATABASE_URL=postgres://lakepulse:lakepulse@localhost:5432/lakepulse?sslmode=disable
ANTHROPIC_API_KEY=your_key_here
PORT=8080
```

---

## STEP 3 — Run Go Backend

```bash
cd backend
go mod tidy
go run cmd/server/main.go
```

You should see:
```
LakePulse backend starting on :8080
Connected to Postgres ✓
WebSocket hub started ✓
```

---

## STEP 4 — Run React Frontend

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173

---

## STEP 5 — Try It Out

1. **Connect a Source**: Click "Add Source" → enter your Postgres URL
2. **Schema Introspection**: Click any table → see real columns/types/PKs
3. **Build a Pipeline**: Drag nodes on the DAG canvas
4. **AI Architect**: Click "AI" button → type "replicate orders table to Iceberg by month"
5. **Watch WAL**: LSN progress bar updates every 2 seconds
6. **Trigger Schema Change**: Add a column in Postgres → LakePulse detects it

---

## Architecture
```
[React Frontend :5173]
        |
        | WebSocket (ws://localhost:8080/ws)
        | REST API (http://localhost:8080/api/*)
        |
[Go Backend :8080]
        |
        |── Real Postgres (pg_catalog introspection + WAL LSN)
        |── Pipeline Runner (goroutine per pipeline)
        |── Claude AI (Anthropic API)
        └── Event Bus (channels + WebSocket broadcast)
```

## File Map
```
lakepulse/
├── backend/
│   ├── cmd/server/main.go          ← Entry point
│   ├── internal/
│   │   ├── db/postgres.go          ← PG connection + introspection
│   │   ├── pipeline/runner.go      ← Goroutine pipeline engine
│   │   ├── ws/hub.go               ← WebSocket hub
│   │   ├── ai/claude.go            ← Claude AI integration
│   │   └── schema/evolution.go     ← Schema change detection
│   ├── seed.sql                    ← Demo tables
│   ├── .env.example
│   └── go.mod
└── frontend/
    ├── src/
    │   ├── App.tsx                 ← Root layout
    │   ├── components/
    │   │   ├── dag/DAGCanvas.tsx   ← React Flow pipeline editor
    │   │   ├── panels/
    │   │   │   ├── SourcePanel.tsx
    │   │   │   ├── MetricsBar.tsx
    │   │   │   ├── EventLog.tsx
    │   │   │   └── AIPanel.tsx     ← AI chat panel
    │   │   └── charts/Throughput.tsx
    │   ├── store/useLakePulse.ts   ← Zustand state
    │   ├── hooks/useWebSocket.ts
    │   └── types/index.ts
    ├── package.json
    └── vite.config.ts
```
