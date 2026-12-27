// Package ticktick creates and deletes tasks through the TickTick Open API with a personal API token.
package ticktick

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
	_ "time/tzdata" // the image may not ship the time zone database
)

const (
	zone   = "America/Sao_Paulo"
	layout = "2006-01-02T15:04:05-0700"

	priorityLow  = 1
	priorityHigh = 5
)

// Client talks to the API; BaseURL is only changed by tests.
type Client struct {
	BaseURL string
	Token   string
}

// Task is one holiday to create. Start and End are YYYY-MM-DD and End is the last day.
type Task struct {
	Key   string `json:"key"`
	Title string `json:"title"`
	Start string `json:"start"`
	End   string `json:"end"`
}

func (c Client) call(ctx context.Context, method, path string, body, out any) error {
	var reader io.Reader
	if body != nil {
		raw, err := json.Marshal(body)
		if err != nil {
			return err
		}
		reader = bytes.NewReader(raw)
	}
	ctx, cancel := context.WithTimeout(ctx, 20*time.Second)
	defer cancel()
	base := c.BaseURL
	if base == "" {
		base = "https://api.ticktick.com"
	}
	req, err := http.NewRequestWithContext(ctx, method, base+path, reader)
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+c.Token)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		return err
	}
	defer res.Body.Close()
	switch {
	case res.StatusCode == http.StatusUnauthorized:
		return errors.New("o TickTick recusou a chave")
	case res.StatusCode >= 300:
		return fmt.Errorf("o TickTick respondeu %d em %s", res.StatusCode, path)
	case out == nil:
		return nil
	}
	return json.NewDecoder(res.Body).Decode(out)
}

// plain ignores spaces and the emoji variation selector, which are easy to type differently.
func plain(name string) string {
	return strings.NewReplacer(" ", "", "\ufe0f", "").Replace(name)
}

// ProjectID returns the id of the list with that name, creating it when there is none.
func (c Client) ProjectID(ctx context.Context, name string) (string, error) {
	type project struct {
		ID   string `json:"id"`
		Name string `json:"name"`
	}
	var projects []project
	if err := c.call(ctx, http.MethodGet, "/open/v1/project", nil, &projects); err != nil {
		return "", err
	}
	for _, p := range projects {
		if strings.EqualFold(plain(p.Name), plain(name)) {
			return p.ID, nil
		}
	}
	var created project
	err := c.call(ctx, http.MethodPost, "/open/v1/project", map[string]any{"name": name}, &created)
	if err == nil && created.ID == "" {
		err = errors.New("o TickTick não devolveu a lista criada")
	}
	return created.ID, err
}

// Clear deletes every open task of the list; completed ones are not returned by the API and stay.
func (c Client) Clear(ctx context.Context, projectID string) error {
	var data struct {
		Tasks []struct {
			ID string `json:"id"`
		} `json:"tasks"`
	}
	path := "/open/v1/project/" + url.PathEscape(projectID)
	if err := c.call(ctx, http.MethodGet, path+"/data", nil, &data); err != nil {
		return err
	}
	for _, t := range data.Tasks {
		if err := c.call(ctx, http.MethodDelete, path+"/task/"+url.PathEscape(t.ID), nil, nil); err != nil {
			return err
		}
	}
	return nil
}

// Create adds the task to the list and returns its id.
func (c Client) Create(ctx context.Context, projectID string, t Task, allDay, remind bool) (string, error) {
	location, err := time.LoadLocation(zone)
	if err != nil {
		return "", err
	}
	start, err := time.ParseInLocation(time.DateOnly, t.Start, location)
	if err != nil {
		return "", err
	}
	end, err := time.ParseInLocation(time.DateOnly, t.End, location)
	if err != nil {
		return "", err
	}
	// low for what only covers a weekend, high for anything that takes a working day
	priority := priorityLow
	for d := start; !d.After(end); d = d.AddDate(0, 0, 1) {
		if d.Weekday() != time.Saturday && d.Weekday() != time.Sunday {
			priority = priorityHigh
			break
		}
	}
	if !allDay {
		start, end = start.Add(9*time.Hour), end.Add(10*time.Hour)
	} else if end.After(start) {
		end = end.AddDate(0, 0, 1) // the end of an all-day range is exclusive
	}
	body := map[string]any{"title": t.Title, "projectId": projectID, "isAllDay": allDay, "timeZone": zone,
		"startDate": start.Format(layout), "dueDate": end.Format(layout), "priority": priority}
	if remind {
		trigger := "TRIGGER:-P1DT0H0M0S" // a day before
		if allDay {
			trigger = "TRIGGER:-P0DT15H0M0S" // 9:00 of the day before
		}
		body["reminders"] = []string{trigger}
	}
	var created struct {
		ID string `json:"id"`
	}
	err = c.call(ctx, http.MethodPost, "/open/v1/task", body, &created)
	return created.ID, err
}
