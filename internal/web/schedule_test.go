package web

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/frankjuniorr/gauss/internal/store"
)

func TestHolidayTasks(t *testing.T) {
	var got []string
	for _, task := range holidayTasks(seed(), 2027) {
		got = append(got, task.Start+" "+task.End+" "+task.Title)
	}
	for _, want := range []string{
		"2027-01-01 2027-01-01 [FERIADO-2027] - Ano Novo",
		"2027-02-05 2027-02-10 [FERIADO-2027] - Carnaval",
		"2027-05-27 2027-05-27 [FERIADO-2027] - Corpus Christi",
		"2027-12-25 2027-12-25 [FERIADO-2027] - Natal",
		"2027-03-26 2027-03-26 [FERIADO-2027] - Semana Santa",
	} {
		if !slices.Contains(got, want) {
			t.Errorf("missing %q in %q", want, got)
		}
	}
	if len(got) != 12 {
		t.Errorf("unexpected tasks: %q", got)
	}
}

func TestRegisterEmptiesOnceThenOnlyAdds(t *testing.T) {
	var deleted, titles []string
	failCreate := true
	api := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch {
		case r.Method == http.MethodDelete:
			deleted = append(deleted, r.URL.Path)
		case r.URL.Path == "/open/v1/project":
			_, _ = w.Write([]byte(`[{"id":"p1","name":"🏖Holidays"}]`))
		case r.URL.Path == "/open/v1/project/p1/data":
			_, _ = w.Write([]byte(`{"tasks":[{"id":"old"}]}`))
		case failCreate:
			w.WriteHeader(http.StatusInternalServerError)
		default:
			var task struct {
				Title    string `json:"title"`
				Priority int    `json:"priority"`
			}
			_ = json.NewDecoder(r.Body).Decode(&task)
			// the weekend holidays of 2027 and 2028 go with low priority, the rest with high
			low := []string{"2027] - Dia do Trabalhador", "2027] - Consciência Negra", "2027] - Natal", "2028] - Ano Novo"}
			want := 5
			if slices.ContainsFunc(low, func(end string) bool { return strings.HasSuffix(task.Title, end) }) {
				want = 1
			}
			if task.Priority != want {
				t.Errorf("%s: priority = %d, want %d", task.Title, task.Priority, want)
			}
			titles = append(titles, task.Title)
			_, _ = w.Write([]byte(`{"id":"new"}`))
		}
	}))
	defer api.Close()

	ctx := context.Background()
	s := &server{store: &store.Memory{}, ticktick: api.URL}
	at := func(year int, month time.Month, day int) error {
		return s.register(ctx, time.Date(year, month, day, 12, 0, 0, 0, time.UTC))
	}
	if err := at(2026, 12, 27); err != nil || len(deleted) != 0 {
		t.Fatalf("without a token nothing happens: %v %v", err, deleted)
	}
	if err := s.store.Put(ctx, "ticktick", integration{Token: "abc", List: "🏖 Holidays"}); err != nil {
		t.Fatal(err)
	}
	if err := at(2026, 12, 27); err == nil {
		t.Fatal("the failure was not reported")
	}
	failCreate = false
	for _, step := range []struct {
		year  int
		month time.Month
		day   int
		total int
	}{
		{2026, 12, 27, 12},
		{2027, 7, 14, 12},
		{2027, 7, 15, 12 + len(holidayTasks(seed(), 2028))},
		{2027, 8, 1, 12 + len(holidayTasks(seed(), 2028))},
	} {
		if err := at(step.year, step.month, step.day); err != nil || len(titles) != step.total {
			t.Fatalf("%d-%d-%d: %v, %d tasks, want %d", step.year, step.month, step.day, err, len(titles), step.total)
		}
	}
	if !slices.Equal(deleted, []string{"/open/v1/project/p1/task/old"}) {
		t.Errorf("deleted = %v", deleted)
	}
}
