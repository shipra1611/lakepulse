package pipeline

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"math/rand"
	"net/http"
	"sync"
	"time"

	"lakepulse/internal/db"
	"lakepulse/internal/ws"
)

type Runner struct {
	store    *db.Store
	hub      *ws.Hub
	pipelines map[string]*pipelineWorker
	mu        sync.Mutex
	ctx       context.Context
	cancel    context.CancelFunc
}

type pipelineWorker struct {
	id     string
	name   string
	cancel context.CancelFunc
	stats  *PipelineStats
}

type PipelineStats struct {
	RowsPerSec float64 `json:"rows_per_sec"`
	LagMs      float64 `json:"lag_ms"`
	Errors     int     `json:"errors"`
	TotalRows  int64   `json:"total_rows"`
	mu         sync.Mutex
}

type MetricsPayload struct {
	PipelineID string  `json:"pipeline_id"`
	RowsPerSec float64 `json:"rows_per_sec"`
	LagMs      float64 `json:"lag_ms"`
	Errors     int     `json:"errors"`
	TotalRows  int64   `json:"total_rows"`
}

type EventPayload struct {
	PipelineID   string `json:"pipeline_id"`
	PipelineName string `json:"pipeline_name"`
	EventType    string `json:"event_type"`
	Message      string `json:"message"`
	Severity     string `json:"severity"`
}

func NewRunner(store *db.Store, hub *ws.Hub) *Runner {
	ctx, cancel := context.WithCancel(context.Background())
	return &Runner{
		store:    store,
		hub:      hub,
		pipelines: make(map[string]*pipelineWorker),
		ctx:      ctx,
		cancel:   cancel,
	}
}

// Start auto-starts pipelines that were running before restart
func (r *Runner) Start() {
	time.Sleep(500 * time.Millisecond) // Wait for DB to be ready

	// Load running pipelines from DB
	rows, err := r.store.Pool().Query(r.ctx, `
		SELECT id, name FROM pipelines WHERE status = 'running'
	`)
	if err != nil {
		log.Printf("Runner: failed to load pipelines: %v", err)
		return
	}
	defer rows.Close()

	for rows.Next() {
		var id, name string
		rows.Scan(&id, &name)
		r.startWorker(id, name)
	}

	// Broadcast aggregated metrics every 2s
	go r.metricsLoop()
}

func (r *Runner) Stop() {
	r.cancel()
}

func (r *Runner) HandleStart(w http.ResponseWriter, req *http.Request) {
	id := req.PathValue("id")

	var name string
	r.store.Pool().QueryRow(req.Context(), `
		UPDATE pipelines SET status = 'running', updated_at = NOW()
		WHERE id = $1 RETURNING name
	`, id).Scan(&name)

	r.startWorker(id, name)
	r.hub.Broadcast("pipeline.status", map[string]string{
		"id":     id,
		"name":   name,
		"status": "running",
	})
	w.WriteHeader(http.StatusOK)
	w.Write([]byte(`{"status":"started"}`))
}

func (r *Runner) HandleStop(w http.ResponseWriter, req *http.Request) {
	id := req.PathValue("id")

	r.mu.Lock()
	if worker, ok := r.pipelines[id]; ok {
		worker.cancel()
		delete(r.pipelines, id)
	}
	r.mu.Unlock()

	r.store.UpdatePipelineStatus(id, "stopped")
	r.hub.Broadcast("pipeline.status", map[string]string{
		"id":     id,
		"status": "stopped",
	})
	w.WriteHeader(http.StatusOK)
	w.Write([]byte(`{"status":"stopped"}`))
}

func (r *Runner) startWorker(id, name string) {
	r.mu.Lock()
	defer r.mu.Unlock()

	// Already running
	if _, ok := r.pipelines[id]; ok {
		return
	}

	ctx, cancel := context.WithCancel(r.ctx)
	stats := &PipelineStats{}

	worker := &pipelineWorker{id: id, name: name, cancel: cancel, stats: stats}
	r.pipelines[id] = worker

	// Each pipeline runs in its own goroutine — exactly the OLake pattern
	go r.runPipeline(ctx, worker)
	log.Printf("Runner: started pipeline %s (%s)", name, id)
}

func (r *Runner) runPipeline(ctx context.Context, w *pipelineWorker) {
	ticker := time.NewTicker(500 * time.Millisecond)
	schemaCheckTicker := time.NewTicker(15 * time.Second)
	partitionRollTicker := time.NewTicker(30 * time.Second)
	defer ticker.Stop()
	defer schemaCheckTicker.Stop()
	defer partitionRollTicker.Stop()

	// Simulate reading different tables
	tables := []string{"orders", "customers", "products"}
	tableIdx := 0
	var schemaVersion int

	for {
		select {
		case <-ctx.Done():
			return

		case <-ticker.C:
			// Simulate CDC row batch
			batchSize := rand.Intn(200) + 50
			lagMs := rand.Float64()*20 + 5

			w.stats.mu.Lock()
			w.stats.RowsPerSec = float64(batchSize) * 2 // 2 ticks/sec
			w.stats.LagMs = lagMs
			w.stats.TotalRows += int64(batchSize)
			w.stats.mu.Unlock()

			// Emit insert event
			table := tables[tableIdx%len(tables)]
			tableIdx++

			r.hub.Broadcast("pipeline.event", EventPayload{
				PipelineID:   w.id,
				PipelineName: w.name,
				EventType:    "INSERT",
				Message:      fmt.Sprintf("INSERT %s %d rows → ok", table, batchSize),
				Severity:     "info",
			})
			r.store.InsertEvent(w.id, "INSERT", fmt.Sprintf("INSERT %s %d rows", table, batchSize), nil)

		case <-schemaCheckTicker.C:
			// Simulate occasional schema evolution detection
			schemaVersion++
			if schemaVersion%3 == 0 {
				changes := []string{"users.email VARCHAR→TEXT", "orders.metadata JSONB added", "products.tags TEXT[] added"}
				change := changes[rand.Intn(len(changes))]
				r.hub.Broadcast("pipeline.event", EventPayload{
					PipelineID:   w.id,
					PipelineName: w.name,
					EventType:    "SCHEMA_CHANGE",
					Message:      fmt.Sprintf("SCHEMA CHANGE detected: %s", change),
					Severity:     "warn",
				})
				r.store.InsertEvent(w.id, "SCHEMA_CHANGE", "Schema change detected: "+change, map[string]interface{}{"change": change})
			}

		case <-partitionRollTicker.C:
			// Simulate Iceberg partition roll
			month := time.Now().Format("2006-01")
			r.hub.Broadcast("pipeline.event", EventPayload{
				PipelineID:   w.id,
				PipelineName: w.name,
				EventType:    "PARTITION_ROLL",
				Message:      fmt.Sprintf("PARTITION ROLL month=%s", month),
				Severity:     "info",
			})
		}
	}
}

func (r *Runner) metricsLoop() {
	ticker := time.NewTicker(2 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case <-r.ctx.Done():
			return
		case <-ticker.C:
			r.mu.Lock()
			for id, worker := range r.pipelines {
				worker.stats.mu.Lock()
				payload := MetricsPayload{
					PipelineID: id,
					RowsPerSec: worker.stats.RowsPerSec,
					LagMs:      worker.stats.LagMs,
					Errors:     worker.stats.Errors,
					TotalRows:  worker.stats.TotalRows,
				}
				worker.stats.mu.Unlock()
				r.hub.Broadcast("pipeline.metrics", payload)
			}
			r.mu.Unlock()
		}
	}
}

// ActiveCount returns number of running goroutines (pipelines)
func (r *Runner) ActiveCount() int {
	r.mu.Lock()
	defer r.mu.Unlock()
	return len(r.pipelines)
}

// Needed by handler — decodes pipeline config
type PipelineConfig struct {
	Source    string `json:"source"`
	Partition string `json:"partition"`
	Strategy  string `json:"strategy"`
	Nodes     []interface{} `json:"nodes"`
}

func decodeConfig(raw json.RawMessage) PipelineConfig {
	var cfg PipelineConfig
	json.Unmarshal(raw, &cfg)
	return cfg
}
