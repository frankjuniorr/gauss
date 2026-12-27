package web

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/frankjuniorr/gauss/internal/store"
)

func call(h http.Handler, method, path, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	if body != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestPages(t *testing.T) {
	h := Handler(t.Context(), "1.2.3", &store.Memory{})
	for path, code := range map[string]int{"/healthz": 200, "/": 200, "/lua": 200, "/cadastros": 200, "/ajustes": 200,
		"/sobre": 200, "/favicon.svg": 200, "/static/runtime.js": 200, "/nope": 404} {
		if rec := call(h, "GET", path, ""); rec.Code != code {
			t.Errorf("GET %s = %d", path, rec.Code)
		}
	}
}

func TestData(t *testing.T) {
	h := Handler(t.Context(), "1.2.3", &store.Memory{})
	first := call(h, "GET", "/api/data", "")
	var d Data
	if err := json.Unmarshal(first.Body.Bytes(), &d); err != nil || len(d.Holidays) != 9 || !strings.Contains(first.Body.String(), "1.2.3") {
		t.Fatalf("seed: %v %s", err, first.Body.String())
	}
	d.Holidays = d.Holidays[:1]
	body, _ := json.Marshal(d)
	if rec := call(h, "PUT", "/api/data", string(body)); rec.Code != 204 {
		t.Fatalf("PUT = %d %s", rec.Code, rec.Body.String())
	}
	d.Holidays[0].Day, d.Holidays[0].Month = 31, 2
	body, _ = json.Marshal(d)
	if rec := call(h, "PUT", "/api/data", string(body)); rec.Code != 400 {
		t.Errorf("31/02 accepted: %d", rec.Code)
	}
	req := httptest.NewRequest("POST", "/api/ticktick/sync", strings.NewReader(`{"tasks":[]}`))
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	if rec.Code != 415 {
		t.Errorf("form post accepted: %d", rec.Code)
	}
}

func TestSync(t *testing.T) {
	var tasks []map[string]any
	api := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.Method + " " + r.URL.Path {
		case "GET /open/v1/project":
			_, _ = w.Write([]byte(`[{"id":"p1","name":"feriados"}]`))
		case "POST /open/v1/task":
			var task map[string]any
			_ = json.NewDecoder(r.Body).Decode(&task)
			tasks = append(tasks, task)
			_, _ = w.Write([]byte(`{"id":"t1"}`))
		}
	}))
	defer api.Close()
	h := routes(&server{store: &store.Memory{}, ticktick: api.URL})

	saved := call(h, "PUT", "/api/ticktick", `{"token":"abc123","list":"Feriados","opts":{"allDay":true,"remind":true}}`)
	if saved.Code != 200 || strings.Contains(saved.Body.String(), "abc123") {
		t.Fatalf("save: %d %s", saved.Code, saved.Body.String())
	}
	if strings.Contains(call(h, "GET", "/api/data", "").Body.String(), "abc123") {
		t.Fatal("the token was sent back")
	}
	body := `{"tasks":[{"key":"carnaval:2027-02-05","title":"Feriado: Carnaval","start":"2027-02-05","end":"2027-02-10"}]}`
	for _, want := range []string{`"created":1`, `"skipped":1`} {
		if rec := call(h, "POST", "/api/ticktick/sync", body); !strings.Contains(rec.Body.String(), want) {
			t.Fatalf("sync: %d %s, want %s", rec.Code, rec.Body.String(), want)
		}
	}
	if len(tasks) != 1 || tasks[0]["projectId"] != "p1" || tasks[0]["dueDate"] != "2027-02-11T00:00:00-0300" {
		t.Errorf("tasks sent: %v", tasks)
	}
}
