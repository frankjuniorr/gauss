// Package web serves the screens, the API behind them and the health check.
package web

import (
	"context"
	"embed"
	"encoding/json"
	"errors"
	"io/fs"
	"log/slog"
	"mime"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/frankjuniorr/gauss/internal/store"
	"github.com/frankjuniorr/gauss/internal/ticktick"
)

//go:embed static
var files embed.FS

type options struct {
	Skip   bool `json:"skip"`
	AllDay bool `json:"allDay"`
	Remind bool `json:"remind"`
}

// integration is the stored TickTick state. The token never leaves the server.
type integration struct {
	Token    string            `json:"token"`
	List     string            `json:"list"`
	Options  options           `json:"opts"`
	SyncedAt *time.Time        `json:"syncedAt"`
	Sent     map[string]string `json:"sent"`  // task key -> TickTick id, so a new sync does not duplicate
	Reset    bool              `json:"reset"` // the list was emptied once, before the first automatic registration
	Years    map[int]bool      `json:"years"` // years already registered automatically
}

func (i integration) public() map[string]any {
	return map[string]any{"saved": i.Token != "", "list": i.List, "opts": i.Options, "syncedAt": i.SyncedAt}
}

type server struct {
	version  string
	store    store.Store
	ticktick string     // API base URL, empty for the real one
	mu       sync.Mutex // one change at a time (the app runs as a single replica)
}

func (s *server) data(ctx context.Context) (Data, error) {
	var d Data
	found, err := s.store.Get(ctx, "data", &d)
	if err == nil && !found {
		d = seed()
	}
	if d.Rules.Corpus == nil {
		d.Rules.Corpus = on()
	}
	return d, err
}

func (s *server) integration(ctx context.Context) (integration, error) {
	i := integration{List: "🏖Holidays", Options: options{Skip: true, AllDay: true}}
	_, err := s.store.Get(ctx, "ticktick", &i)
	if i.Sent == nil {
		i.Sent = map[string]string{}
	}
	if i.Years == nil {
		i.Years = map[int]bool{}
	}
	return i, err
}

func reply(w http.ResponseWriter, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	_ = json.NewEncoder(w).Encode(value)
}

func internal(w http.ResponseWriter, err error) {
	slog.Error("request failed", "error", err)
	http.Error(w, "erro interno", http.StatusInternalServerError)
}

// decode reads a JSON body. Requiring the content type stops plain cross-site forms.
func decode(w http.ResponseWriter, r *http.Request, out any) bool {
	if kind, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type")); kind != "application/json" {
		http.Error(w, "esperado application/json", http.StatusUnsupportedMediaType)
		return false
	}
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, 1<<20))
	if err := decoder.Decode(out); err != nil {
		http.Error(w, "JSON inválido", http.StatusBadRequest)
		return false
	}
	return true
}

func (s *server) getData(w http.ResponseWriter, r *http.Request) {
	d, err := s.data(r.Context())
	if err != nil {
		internal(w, err)
		return
	}
	i, err := s.integration(r.Context())
	if err != nil {
		internal(w, err)
		return
	}
	reply(w, struct {
		Data
		TickTick map[string]any `json:"ticktick"`
		Version  string         `json:"version"`
	}{d, i.public(), s.version})
}

func (s *server) putData(w http.ResponseWriter, r *http.Request) {
	var d Data
	if !decode(w, r, &d) {
		return
	}
	if err := d.validate(); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := s.store.Put(r.Context(), "data", d); err != nil {
		internal(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *server) putTickTick(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Token   string  `json:"token"`
		List    string  `json:"list"`
		Options options `json:"opts"`
	}
	if !decode(w, r, &in) {
		return
	}
	if in.List = strings.TrimSpace(in.List); in.List == "" || len(in.List) > 100 || len(in.Token) > 500 {
		http.Error(w, "lista ou chave inválida", http.StatusBadRequest)
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	i, err := s.integration(r.Context())
	if err != nil {
		internal(w, err)
		return
	}
	i.List, i.Options = in.List, in.Options
	if token := strings.TrimSpace(in.Token); token != "" {
		i.Token = token
	}
	if err := s.store.Put(r.Context(), "ticktick", i); err != nil {
		internal(w, err)
		return
	}
	reply(w, i.public())
}

func (s *server) deleteTickTick(w http.ResponseWriter, r *http.Request) {
	s.mu.Lock()
	defer s.mu.Unlock()
	i, err := s.integration(r.Context())
	if err != nil {
		internal(w, err)
		return
	}
	// what was already sent is remembered, so connecting again does not duplicate
	i.Token, i.SyncedAt = "", nil
	if err := s.store.Put(r.Context(), "ticktick", i); err != nil {
		internal(w, err)
		return
	}
	reply(w, i.public())
}

func (s *server) sync(w http.ResponseWriter, r *http.Request) {
	var in struct {
		Tasks []ticktick.Task `json:"tasks"`
	}
	if !decode(w, r, &in) {
		return
	}
	if len(in.Tasks) > 200 {
		http.Error(w, "tarefas demais", http.StatusBadRequest)
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	i, err := s.integration(r.Context())
	if err != nil {
		internal(w, err)
		return
	}
	if i.Token == "" {
		http.Error(w, "salve a chave antes de sincronizar", http.StatusConflict)
		return
	}
	created, skipped, err := s.send(r.Context(), &i, in.Tasks)
	var failed ticktickError
	if errors.As(err, &failed) {
		http.Error(w, err.Error(), http.StatusBadGateway)
		return
	}
	if err != nil {
		internal(w, err)
		return
	}
	now := time.Now()
	i.SyncedAt = &now
	if err := s.store.Put(r.Context(), "ticktick", i); err != nil {
		internal(w, err)
		return
	}
	reply(w, map[string]any{"created": created, "skipped": skipped, "ticktick": i.public()})
}

// ticktickError is a failure of TickTick itself, whose message can be shown to the user.
type ticktickError struct{ error }

// send creates the tasks that were not sent before. The caller holds s.mu.
func (s *server) send(ctx context.Context, i *integration, tasks []ticktick.Task) (created, skipped int, err error) {
	client := ticktick.Client{BaseURL: s.ticktick, Token: i.Token}
	project := ""
	for _, task := range tasks {
		if _, done := i.Sent[task.Key]; done {
			skipped++
			continue
		}
		if project == "" {
			if project, err = client.ProjectID(ctx, i.List); err != nil {
				return created, skipped, ticktickError{err}
			}
		}
		id, err := client.Create(ctx, project, task, i.Options.AllDay, i.Options.Remind)
		if err != nil {
			return created, skipped, ticktickError{err}
		}
		created++
		i.Sent[task.Key] = id
		// saved after each task: a failure half way does not duplicate on the next try
		if err := s.store.Put(context.WithoutCancel(ctx), "ticktick", *i); err != nil {
			return created, skipped, err
		}
	}
	return created, skipped, nil
}

// Handler returns the routes of the app and starts the yearly registration, which stops with ctx;
// version is shown on the About page.
func Handler(ctx context.Context, version string, st store.Store) http.Handler {
	s := &server{version: version, store: st}
	go s.schedule(ctx)
	return routes(s)
}

func routes(s *server) http.Handler {
	static, err := fs.Sub(files, "static")
	if err != nil {
		panic(err)
	}
	page := func(name string) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) { http.ServeFileFS(w, r, static, name) }
	}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte("ok\n"))
	})
	mux.HandleFunc("GET /{$}", page("painel.html"))
	for _, name := range []string{"lua", "cadastros", "ajustes", "sobre"} {
		mux.HandleFunc("GET /"+name, page(name+".html"))
	}
	mux.HandleFunc("GET /favicon.svg", page("favicon.svg"))
	mux.HandleFunc("GET /lua.svg", s.getMoon)
	mux.HandleFunc("GET /api/lua", s.getMoonData)
	assets := http.StripPrefix("/static/", http.FileServerFS(static))
	mux.HandleFunc("GET /static/", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-cache") // a new release is picked up at once
		assets.ServeHTTP(w, r)
	})
	mux.HandleFunc("GET /api/data", s.getData)
	mux.HandleFunc("PUT /api/data", s.putData)
	mux.HandleFunc("PUT /api/ticktick", s.putTickTick)
	mux.HandleFunc("DELETE /api/ticktick", s.deleteTickTick)
	mux.HandleFunc("POST /api/ticktick/sync", s.sync)
	return mux
}
