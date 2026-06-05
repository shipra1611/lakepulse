package main

import (
	"context"
	"fmt"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/go-chi/cors"
	"github.com/joho/godotenv"

	"lakepulse/internal/ai"
	"lakepulse/internal/db"
	"lakepulse/internal/pipeline"
	"lakepulse/internal/ws"
)

func main() {
	// Load .env
	if err := godotenv.Load(); err != nil {
		log.Println("No .env file, using environment variables")
	}

	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}

	// Connect to Postgres
	dbURL := os.Getenv("DATABASE_URL")
	if dbURL == "" {
		log.Fatal("DATABASE_URL is required")
	}

	store, err := db.New(dbURL)
	if err != nil {
		log.Fatalf("Failed to connect to Postgres: %v", err)
	}
	defer store.Close()
	fmt.Println("Connected to Postgres ✓")

	// WebSocket hub
	hub := ws.NewHub()
	go hub.Run()
	fmt.Println("WebSocket hub started ✓")

	// Pipeline runner
	runner := pipeline.NewRunner(store, hub)
	go runner.Start()

	// AI client
	aiClient := ai.New(os.Getenv("ANTHROPIC_API_KEY"))

	// Router
	r := chi.NewRouter()
	r.Use(middleware.Logger)
	r.Use(middleware.Recoverer)
	r.Use(middleware.RequestID)
	r.Use(cors.Handler(cors.Options{
		AllowedOrigins:   []string{"http://localhost:5173", "http://localhost:3000"},
		AllowedMethods:   []string{"GET", "POST", "PUT", "DELETE", "OPTIONS"},
		AllowedHeaders:   []string{"Accept", "Authorization", "Content-Type"},
		AllowCredentials: true,
	}))

	// REST routes
	r.Route("/api", func(r chi.Router) {
		// Sources
		r.Get("/sources", store.HandleListSources)
		r.Post("/sources", store.HandleAddSource)

		// Tables (schema introspection)
		r.Get("/sources/{sourceID}/tables", store.HandleListTables)
		r.Get("/sources/{sourceID}/tables/{table}/schema", store.HandleTableSchema)

		// Pipelines
		r.Get("/pipelines", store.HandleListPipelines)
		r.Post("/pipelines", store.HandleCreatePipeline)
		r.Put("/pipelines/{id}/start", runner.HandleStart)
		r.Put("/pipelines/{id}/stop", runner.HandleStop)
		r.Delete("/pipelines/{id}", store.HandleDeletePipeline)

		// WAL
		r.Get("/wal/lsn", store.HandleWALLSN)

		// AI endpoints
		r.Post("/ai/architect", aiClient.HandleArchitect)
		r.Post("/ai/schema-whisper", aiClient.HandleSchemaWhisper)
		r.Post("/ai/explain-anomaly", aiClient.HandleExplainAnomaly)
		r.Post("/ai/query-optimize", aiClient.HandleQueryOptimize)
		r.Post("/ai/log-search", aiClient.HandleLogSearch)
	})

	// WebSocket
	r.Get("/ws", func(w http.ResponseWriter, r *http.Request) {
		ws.ServeWS(hub, w, r)
	})

	// Health
	r.Get("/health", func(w http.ResponseWriter, r *http.Request) {
		w.Write([]byte(`{"status":"ok"}`))
	})

	srv := &http.Server{
		Addr:         ":" + port,
		Handler:      r,
		ReadTimeout:  15 * time.Second,
		WriteTimeout: 15 * time.Second,
	}

	// Graceful shutdown
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)

	go func() {
		fmt.Printf("LakePulse backend starting on :%s\n", port)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("Server error: %v", err)
		}
	}()

	<-quit
	fmt.Println("\nShutting down gracefully...")
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	runner.Stop()
	srv.Shutdown(ctx)
}
