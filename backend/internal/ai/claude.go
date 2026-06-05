package ai

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
)

const claudeAPI = "https://api.anthropic.com/v1/messages"
const model = "claude-sonnet-4-20250514"

type Client struct {
	apiKey string
}

func New(apiKey string) *Client {
	return &Client{apiKey: apiKey}
}

// ── Claude API call ──────────────────────────────────────────────────────────

type anthropicRequest struct {
	Model     string    `json:"model"`
	MaxTokens int       `json:"max_tokens"`
	System    string    `json:"system,omitempty"`
	Messages  []message `json:"messages"`
}

type message struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

type anthropicResponse struct {
	Content []struct {
		Type string `json:"type"`
		Text string `json:"text"`
	} `json:"content"`
	Error *struct {
		Message string `json:"message"`
	} `json:"error"`
}

func (c *Client) ask(system, userMsg string, maxTokens int) (string, error) {
	reqBody := anthropicRequest{
		Model:     model,
		MaxTokens: maxTokens,
		System:    system,
		Messages:  []message{{Role: "user", Content: userMsg}},
	}

	body, _ := json.Marshal(reqBody)
	req, _ := http.NewRequest("POST", claudeAPI, bytes.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("x-api-key", c.apiKey)
	req.Header.Set("anthropic-version", "2023-06-01")

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return "", fmt.Errorf("HTTP error: %w", err)
	}
	defer resp.Body.Close()

	data, _ := io.ReadAll(resp.Body)
	var ar anthropicResponse
	if err := json.Unmarshal(data, &ar); err != nil {
		return "", fmt.Errorf("decode error: %w", err)
	}
	if ar.Error != nil {
		return "", fmt.Errorf("Claude error: %s", ar.Error.Message)
	}
	if len(ar.Content) == 0 {
		return "", fmt.Errorf("empty response")
	}
	return ar.Content[0].Text, nil
}

// ── Handler: AI Pipeline Architect ──────────────────────────────────────────

type ArchitectRequest struct {
	Description string `json:"description"`
	Tables      []struct {
		Name    string `json:"name"`
		Columns []struct {
			Name string `json:"name"`
			Type string `json:"type"`
		} `json:"columns"`
	} `json:"tables"`
}

func (c *Client) HandleArchitect(w http.ResponseWriter, r *http.Request) {
	var req ArchitectRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, err.Error(), 400)
		return
	}

	system := `You are LakePulse AI, an expert in Apache Iceberg data pipelines.
When given a plain-English description and available table schemas, you generate a pipeline DAG.

Respond ONLY with a JSON object (no markdown, no backticks) with this exact structure:
{
  "nodes": [
    {"id": "node-1", "type": "source", "label": "table_name", "data": {"table": "orders", "description": "Source table"}},
    {"id": "node-2", "type": "filter", "label": "Filter", "data": {"condition": "status = active", "description": "Filter description"}},
    {"id": "node-3", "type": "transform", "label": "Dedupe", "data": {"key": "id", "description": "Deduplicate on primary key"}},
    {"id": "node-4", "type": "sink", "label": "Iceberg Sink", "data": {"partition": "month", "strategy": "MONTH(created_at)", "description": "Write to Iceberg"}}
  ],
  "edges": [
    {"id": "e1-2", "source": "node-1", "target": "node-2"},
    {"id": "e2-3", "source": "node-2", "target": "node-3"},
    {"id": "e3-4", "source": "node-3", "target": "node-4"}
  ],
  "explanation": "2-3 sentence explanation of the pipeline design",
  "partition_strategy": "month|day|identity|bucket",
  "estimated_throughput": "2.4k rows/sec"
}`

	userMsg := fmt.Sprintf("Description: %s\n\nAvailable tables: %s",
		req.Description,
		tablesSummary(req.Tables))

	result, err := c.ask(system, userMsg, 1500)
	if err != nil {
		jsonErr(w, err.Error())
		return
	}

	// Parse and re-emit as JSON to validate
	var parsed interface{}
	if err := json.Unmarshal([]byte(strings.TrimSpace(result)), &parsed); err != nil {
		// Return raw if parse fails
		w.Header().Set("Content-Type", "application/json")
		w.Write([]byte(result))
		return
	}
	jsonResp(w, parsed)
}

// ── Handler: Schema Whisperer ────────────────────────────────────────────────

type SchemaWhisperRequest struct {
	Table   string `json:"table"`
	Columns []struct {
		Name     string `json:"name"`
		Type     string `json:"type"`
		Nullable bool   `json:"nullable"`
		IsPK     bool   `json:"is_pk"`
	} `json:"columns"`
	UseCase string `json:"use_case"`
}

func (c *Client) HandleSchemaWhisper(w http.ResponseWriter, r *http.Request) {
	var req SchemaWhisperRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, err.Error(), 400)
		return
	}

	system := `You are an Apache Iceberg partitioning expert. Given a table schema, recommend the best Iceberg partition spec.
Respond ONLY with JSON (no markdown):
{
  "recommendation": "MONTH(created_at)",
  "strategy": "month",
  "column": "created_at",
  "reasoning": "detailed explanation",
  "alternatives": [
    {"spec": "BUCKET(customer_id, 32)", "when": "when you need even distribution"},
    {"spec": "IDENTITY(status)", "when": "when filtering by status heavily"}
  ],
  "estimated_files_per_day": 24,
  "compaction_needed": false
}`

	colsDesc := ""
	for _, col := range req.Columns {
		pk := ""
		if col.IsPK {
			pk = " (PK)"
		}
		colsDesc += fmt.Sprintf("- %s %s%s\n", col.Name, col.Type, pk)
	}

	userMsg := fmt.Sprintf("Table: %s\nUse case: %s\nColumns:\n%s", req.Table, req.UseCase, colsDesc)
	result, err := c.ask(system, userMsg, 800)
	if err != nil {
		jsonErr(w, err.Error())
		return
	}

	var parsed interface{}
	json.Unmarshal([]byte(strings.TrimSpace(result)), &parsed)
	jsonResp(w, parsed)
}

// ── Handler: Anomaly Explainer ───────────────────────────────────────────────

type AnomalyRequest struct {
	PipelineName string  `json:"pipeline_name"`
	LagMs        float64 `json:"lag_ms"`
	RowsPerSec   float64 `json:"rows_per_sec"`
	Errors       int     `json:"errors"`
	RecentEvents []struct {
		Type    string `json:"type"`
		Message string `json:"message"`
	} `json:"recent_events"`
}

func (c *Client) HandleExplainAnomaly(w http.ResponseWriter, r *http.Request) {
	var req AnomalyRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, err.Error(), 400)
		return
	}

	system := `You are an SRE expert in data pipeline operations and Apache Iceberg.
Given pipeline metrics and recent events, diagnose what is happening and provide actionable steps.
Respond ONLY with JSON (no markdown):
{
  "diagnosis": "1-2 sentence summary of what's happening",
  "severity": "ok|warn|critical",
  "root_cause": "detailed root cause analysis",
  "actions": [
    {"priority": 1, "action": "specific thing to do", "command": "optional CLI command"},
    {"priority": 2, "action": "next thing to do"}
  ],
  "eta_resolution": "~5 minutes"
}`

	eventsStr := ""
	for _, e := range req.RecentEvents {
		eventsStr += fmt.Sprintf("- [%s] %s\n", e.Type, e.Message)
	}

	userMsg := fmt.Sprintf(`Pipeline: %s
Metrics: lag=%.1fms, rows/sec=%.0f, errors=%d
Recent events:
%s`, req.PipelineName, req.LagMs, req.RowsPerSec, req.Errors, eventsStr)

	result, err := c.ask(system, userMsg, 800)
	if err != nil {
		jsonErr(w, err.Error())
		return
	}

	var parsed interface{}
	json.Unmarshal([]byte(strings.TrimSpace(result)), &parsed)
	jsonResp(w, parsed)
}

// ── Handler: Query Optimizer ─────────────────────────────────────────────────

type QueryOptRequest struct {
	Query     string `json:"query"`
	TableName string `json:"table_name"`
	Partition string `json:"partition"`
}

func (c *Client) HandleQueryOptimize(w http.ResponseWriter, r *http.Request) {
	var req QueryOptRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, err.Error(), 400)
		return
	}

	system := `You are an expert in Apache Iceberg query optimization for columnar storage.
Given a SQL query, rewrite it to be optimal for Iceberg's file format and partition pruning.
Respond ONLY with JSON:
{
  "optimized_query": "the rewritten SQL",
  "changes": ["list of changes made"],
  "explanation": "why these changes help",
  "estimated_speedup": "3-5x",
  "partitions_pruned": true
}`

	userMsg := fmt.Sprintf("Table: %s (partitioned by %s)\nOriginal query:\n%s",
		req.TableName, req.Partition, req.Query)

	result, err := c.ask(system, userMsg, 1000)
	if err != nil {
		jsonErr(w, err.Error())
		return
	}

	var parsed interface{}
	json.Unmarshal([]byte(strings.TrimSpace(result)), &parsed)
	jsonResp(w, parsed)
}

// ── Handler: Natural Language Log Search ─────────────────────────────────────

type LogSearchRequest struct {
	Query  string        `json:"query"`
	Events []interface{} `json:"events"`
}

func (c *Client) HandleLogSearch(w http.ResponseWriter, r *http.Request) {
	var req LogSearchRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		http.Error(w, err.Error(), 400)
		return
	}

	eventsJSON, _ := json.Marshal(req.Events)
	system := `You are a log analysis assistant. Given a natural language query and a list of pipeline events,
return only the matching events and a brief summary.
Respond ONLY with JSON:
{
  "summary": "Found N events matching your query",
  "matching_indices": [0, 2, 5],
  "insight": "brief insight about what these events indicate"
}`

	userMsg := fmt.Sprintf("Query: %s\nEvents: %s", req.Query, string(eventsJSON))
	result, err := c.ask(system, userMsg, 500)
	if err != nil {
		jsonErr(w, err.Error())
		return
	}

	var parsed interface{}
	json.Unmarshal([]byte(strings.TrimSpace(result)), &parsed)
	jsonResp(w, parsed)
}

// ── Helpers ──────────────────────────────────────────────────────────────────

func tablesSummary(tables []struct {
	Name    string `json:"name"`
	Columns []struct {
		Name string `json:"name"`
		Type string `json:"type"`
	} `json:"columns"`
}) string {
	var sb strings.Builder
	for _, t := range tables {
		sb.WriteString(fmt.Sprintf("Table %s: ", t.Name))
		cols := make([]string, len(t.Columns))
		for i, c := range t.Columns {
			cols[i] = c.Name + " " + c.Type
		}
		sb.WriteString(strings.Join(cols, ", "))
		sb.WriteString("\n")
	}
	return sb.String()
}

func jsonResp(w http.ResponseWriter, v interface{}) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(v)
}

func jsonErr(w http.ResponseWriter, msg string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(500)
	json.NewEncoder(w).Encode(map[string]string{"error": msg})
}
