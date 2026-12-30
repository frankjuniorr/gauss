package web

import (
	"encoding/xml"
	"strings"
	"testing"
	"time"

	"github.com/frankjuniorr/gauss/internal/store"
)

func TestMoonImage(t *testing.T) {
	rec := call(Handler(t.Context(), "1.2.3", &store.Memory{}), "GET", "/lua.svg", "")
	if rec.Code != 200 || rec.Header().Get("Content-Type") != "image/svg+xml" {
		t.Fatalf("%d %s", rec.Code, rec.Header())
	}
	var svg struct {
		XMLName xml.Name `xml:"svg"`
	}
	if err := xml.Unmarshal(rec.Body.Bytes(), &svg); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(rec.Body.String(), "scale(-1 1)") {
		t.Error("the default place is in the southern hemisphere")
	}
	// full moon of 2026-01-03
	if f := moonFraction(time.Date(2026, 1, 3, 12, 0, 0, 0, time.UTC)); f < 0.47 || f > 0.53 {
		t.Errorf("fraction %f", f)
	}
}

func TestMoonData(t *testing.T) {
	zone := time.FixedZone("", -3*3600)
	// full moon of 2026-01-03 and new moon of 2026-01-18
	if m := moonAt(time.Date(2026, 1, 3, 12, 0, 0, 0, zone), true); m.Name != "Lua cheia" || m.Lit < 99 || m.Icon != "🌕" {
		t.Errorf("%+v", m)
	}
	if m := moonAt(time.Date(2026, 1, 16, 12, 0, 0, 0, zone), true); m.Waxing || m.DaysNew != 2 {
		t.Errorf("%+v", m)
	}
	rec := call(Handler(t.Context(), "1.2.3", &store.Memory{}), "GET", "/api/lua", "")
	if rec.Code != 200 || !strings.Contains(rec.Body.String(), `"fase":`) || !strings.Contains(rec.Body.String(), `"dias_cheia":`) {
		t.Errorf("%d %s", rec.Code, rec.Body)
	}
}
