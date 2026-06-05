package db

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Store wraps the Postgres pool
type Store struct {
	pool    *pgxpool.Pool
	sources map[string]*Source // in-memory source registry
}

type Source struct {
	ID   string `json:"id"`
	Name string `json:"name"`
	URL  string `json:"url"`
	DB   string `json:"db"`
}

type Column struct {
	Name       string `json:"name"`
	Type       string `json:"type"`
	Nullable   bool   `json:"nullable"`
	IsPK       bool   `json:"is_pk"`
	IsFK       bool   `json:"is_fk"`
	Default    string `json:"default,omitempty"`
}

type TableSchema struct {
	Name    string   `json:"name"`
	Schema  string   `json:"schema"`
	Columns []Column `json:"columns"`
	RowEst  int64    `json:"row_estimate"`
}

type Pipeline struct {
	ID        string          `json:"id"`
	Name      string          `json:"name"`
	Status    string          `json:"status"`
	Config    json.RawMessage `json:"config"`
	CreatedAt time.Time       `json:"created_at"`
	UpdatedAt time.Time       `json:"updated_at"`
}

type WALInfo struct {
	LSN        string  `json:"lsn"`
	LSNNumeric int64   `json:"lsn_numeric"`
	Progress   float64 `json:"progress"`
}

func New(url string) (*Store, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		return nil, fmt.Errorf("pgxpool.New: %w", err)
	}
	if err := pool.Ping(ctx); err != nil {
		return nil, fmt.Errorf("pool.Ping: %w", err)
	}

	s := &Store{
		pool:    pool,
		sources: make(map[string]*Source),
	}

	// Register the main DB as default source
	s.sources["default"] = &Source{
		ID:   "default",
		Name: "prod-pg (local)",
		URL:  url,
		DB:   "lakepulse",
	}

	return s, nil
}

func (s *Store) Close() {
	s.pool.Close()
}

func (s *Store) Pool() *pgxpool.Pool {
	return s.pool
}

// ── HTTP Handlers ────────────────────────────────────────────────────────────

func (s *Store) HandleListSources(w http.ResponseWriter, r *http.Request) {
	sources := make([]*Source, 0, len(s.sources))
	for _, src := range s.sources {
		sources = append(sources, src)
	}
	jsonResp(w, sources)
}

func (s *Store) HandleAddSource(w http.ResponseWriter, r *http.Request) {
	var src Source
	if err := json.NewDecoder(r.Body).Decode(&src); err != nil {
		http.Error(w, err.Error(), 400)
		return
	}
	src.ID = fmt.Sprintf("src-%d", time.Now().UnixMilli())
	s.sources[src.ID] = &src
	jsonResp(w, src)
}

func (s *Store) HandleListTables(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	rows, err := s.pool.Query(ctx, `
		SELECT 
			t.table_name,
			t.table_schema,
			COALESCE(s.n_live_tup, 0) as row_estimate
		FROM information_schema.tables t
		LEFT JOIN pg_stat_user_tables s ON s.relname = t.table_name
		WHERE t.table_schema = 'public'
		  AND t.table_type = 'BASE TABLE'
		ORDER BY t.table_name
	`)
	if err != nil {
		http.Error(w, err.Error(), 500)
		return
	}
	defer rows.Close()

	var tables []map[string]interface{}
	for rows.Next() {
		var name, schema string
		var rowEst int64
		rows.Scan(&name, &schema, &rowEst)
		tables = append(tables, map[string]interface{}{
			"name":         name,
			"schema":       schema,
			"row_estimate": rowEst,
		})
	}
	jsonResp(w, tables)
}

func (s *Store) HandleTableSchema(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	table := r.PathValue("table") // chi route param

	// Get columns
	rows, err := s.pool.Query(ctx, `
		SELECT
			c.column_name,
			c.data_type,
			c.is_nullable = 'YES' as nullable,
			COALESCE(c.column_default, '') as col_default,
			COALESCE(kcu.column_name IS NOT NULL, false) as is_pk
		FROM information_schema.columns c
		LEFT JOIN information_schema.table_constraints tc
			ON tc.table_name = c.table_name
			AND tc.constraint_type = 'PRIMARY KEY'
			AND tc.table_schema = c.table_schema
		LEFT JOIN information_schema.key_column_usage kcu
			ON kcu.constraint_name = tc.constraint_name
			AND kcu.column_name = c.column_name
		WHERE c.table_schema = 'public'
		  AND c.table_name = $1
		ORDER BY c.ordinal_position
	`, table)
	if err != nil {
		http.Error(w, err.Error(), 500)
		return
	}
	defer rows.Close()

	var cols []Column
	for rows.Next() {
		var col Column
		rows.Scan(&col.Name, &col.Type, &col.Nullable, &col.Default, &col.IsPK)
		cols = append(cols, col)
	}

	// Row estimate
	var rowEst int64
	s.pool.QueryRow(ctx, `
		SELECT n_live_tup FROM pg_stat_user_tables WHERE relname = $1
	`, table).Scan(&rowEst)

	jsonResp(w, TableSchema{
		Name:    table,
		Schema:  "public",
		Columns: cols,
		RowEst:  rowEst,
	})
}

func (s *Store) HandleListPipelines(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	rows, err := s.pool.Query(ctx, `
		SELECT id, name, status, config, created_at, updated_at
		FROM pipelines ORDER BY created_at DESC
	`)
	if err != nil {
		http.Error(w, err.Error(), 500)
		return
	}
	defer rows.Close()

	var pipelines []Pipeline
	for rows.Next() {
		var p Pipeline
		rows.Scan(&p.ID, &p.Name, &p.Status, &p.Config, &p.CreatedAt, &p.UpdatedAt)
		pipelines = append(pipelines, p)
	}
	jsonResp(w, pipelines)
}

func (s *Store) HandleCreatePipeline(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	var p Pipeline
	if err := json.NewDecoder(r.Body).Decode(&p); err != nil {
		http.Error(w, err.Error(), 400)
		return
	}

	if p.Config == nil {
		p.Config = json.RawMessage(`{}`)
	}

	err := s.pool.QueryRow(ctx, `
		INSERT INTO pipelines (name, status, config)
		VALUES ($1, 'stopped', $2)
		RETURNING id, name, status, config, created_at, updated_at
	`, p.Name, p.Config).Scan(&p.ID, &p.Name, &p.Status, &p.Config, &p.CreatedAt, &p.UpdatedAt)
	if err != nil {
		http.Error(w, err.Error(), 500)
		return
	}
	w.WriteHeader(http.StatusCreated)
	jsonResp(w, p)
}

func (s *Store) HandleDeletePipeline(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	id := r.PathValue("id")
	s.pool.Exec(ctx, `DELETE FROM pipeline_events WHERE pipeline_id = $1`, id)
	s.pool.Exec(ctx, `DELETE FROM pipelines WHERE id = $1`, id)
	w.WriteHeader(http.StatusNoContent)
}

func (s *Store) HandleWALLSN(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	var lsn string
	var lsnNum int64
	err := s.pool.QueryRow(ctx, `
		SELECT 
			pg_current_wal_lsn()::text,
			pg_wal_lsn_diff(pg_current_wal_lsn(), '0/0')
	`).Scan(&lsn, &lsnNum)
	if err != nil {
		http.Error(w, err.Error(), 500)
		return
	}

	// Simulate progress 0-100% based on LSN numeric value mod a window
	progress := float64(lsnNum%1000000) / 10000.0
	if progress > 100 {
		progress = 100
	}

	jsonResp(w, WALInfo{
		LSN:        lsn,
		LSNNumeric: lsnNum,
		Progress:   progress,
	})
}

// UpdatePipelineStatus is used internally by pipeline runner
func (s *Store) UpdatePipelineStatus(id, status string) error {
	_, err := s.pool.Exec(context.Background(), `
		UPDATE pipelines SET status = $1, updated_at = NOW() WHERE id = $2
	`, status, id)
	return err
}

// InsertEvent saves a pipeline event
func (s *Store) InsertEvent(pipelineID, eventType, message string, metadata map[string]interface{}) {
	metaJSON, _ := json.Marshal(metadata)
	s.pool.Exec(context.Background(), `
		INSERT INTO pipeline_events (pipeline_id, event_type, message, metadata)
		VALUES ($1, $2, $3, $4)
	`, pipelineID, eventType, message, metaJSON)
}

// ── Helpers ──────────────────────────────────────────────────────────────────

func jsonResp(w http.ResponseWriter, v interface{}) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(v)
}
