package web

import (
	"context"
	"fmt"
	"log/slog"
	"time"

	"github.com/frankjuniorr/gauss/internal/ticktick"
)

// firstYear is registered as soon as a token is saved, right after the list is emptied.
const firstYear = 2027

// schedule registers what is due, at start and then every hour: a restart or a failure only delays it.
func (s *server) schedule(ctx context.Context) {
	tick := time.NewTicker(time.Hour)
	defer tick.Stop()
	for {
		if err := s.register(ctx, time.Now()); err != nil {
			slog.Error("holiday registration failed", "error", err)
		}
		select {
		case <-ctx.Done():
			return
		case <-tick.C:
		}
	}
}

// due lists the years that should be in TickTick: firstYear, and the next year from 15 July on.
func due(now time.Time) []int {
	years := []int{firstYear}
	july := time.Date(now.Year(), time.July, 15, 0, 0, 0, 0, now.Location())
	if next := now.Year() + 1; next > firstYear && !now.Before(july) {
		years = append(years, next)
	}
	return years
}

// register sends the due years that are missing. Only the very first run deletes anything.
func (s *server) register(ctx context.Context, now time.Time) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	i, err := s.integration(ctx)
	if err != nil || i.Token == "" {
		return err
	}
	for _, year := range due(now) {
		if i.Years[year] {
			continue
		}
		d, err := s.data(ctx)
		if err != nil {
			return err
		}
		if !i.Reset {
			client := ticktick.Client{BaseURL: s.ticktick, Token: i.Token}
			project, err := client.ProjectID(ctx, i.List)
			if err != nil {
				return err
			}
			if err := client.Clear(ctx, project); err != nil {
				return err
			}
			// saved before creating: a later failure must not empty the list again
			i.Reset, i.Sent = true, map[string]string{}
			if err := s.store.Put(context.WithoutCancel(ctx), "ticktick", i); err != nil {
				return err
			}
		}
		created, skipped, err := s.send(ctx, &i, holidayTasks(d, year))
		if err != nil {
			return err
		}
		synced := time.Now()
		i.Years[year], i.SyncedAt = true, &synced
		if err := s.store.Put(context.WithoutCancel(ctx), "ticktick", i); err != nil {
			return err
		}
		slog.Info("holidays registered", "year", year, "created", created, "skipped", skipped)
	}
	return nil
}

// easter is Gregorian Easter Sunday, as in calendar.js.
func easter(y int) time.Time {
	a, b, c := y%19, y/100, y%100
	d, e := b/4, b%4
	f := (b + 8) / 25
	g := (b - f + 1) / 3
	h := (19*a + b - d - g + 15) % 30
	i, k := c/4, c%4
	l := (32 + 2*e + 2*i - h - k) % 7
	m := (a + 11*h + 22*l) / 451
	return time.Date(y, time.Month((h+l-7*m+114)/31), (h+l-7*m+114)%31+1, 0, 0, 0, 0, time.UTC)
}

// holidayTasks is what the year sends to TickTick: the holidays, not the days off.
// The keys match the ones of the settings screen, so neither duplicates the other.
func holidayTasks(d Data, year int) []ticktick.Task {
	var tasks []ticktick.Task
	add := func(id, name string, start, end time.Time) {
		tasks = append(tasks, ticktick.Task{Key: id + ":" + start.Format(time.DateOnly),
			Title: fmt.Sprintf("[FERIADO-%d] - %s", year, name),
			Start: start.Format(time.DateOnly), End: end.Format(time.DateOnly)})
	}
	for _, h := range d.Holidays {
		date := time.Date(year, time.Month(h.Month), h.Day, 0, 0, 0, 0, time.UTC)
		if h.On && h.Cat == "FERIADO" && (h.Year == nil || *h.Year == year) && int(date.Month()) == h.Month {
			add(h.ID, h.Name, date, date)
		}
	}
	e := easter(year)
	if d.Rules.Carnival {
		add("carnaval", "Carnaval", e.AddDate(0, 0, -51), e.AddDate(0, 0, -46))
	}
	if d.Rules.HolyWeek {
		add("santa", "Semana Santa", e.AddDate(0, 0, -2), e.AddDate(0, 0, -2))
	}
	if d.Rules.Corpus != nil && *d.Rules.Corpus {
		add("corpus", "Corpus Christi", e.AddDate(0, 0, 60), e.AddDate(0, 0, 60))
	}
	return tasks
}
