package web

import (
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"time"
)

// The drawing of the moon of the day, the same of the lunar screen (lua.html and lua.js): keep them in step.
// Other apps read it from here (/lua.svg and /api/lua), so that none of them repeats the arithmetic.
// It is served as a file so that other apps of the house can show it.

const (
	moonCycle = 29.530588853
	knownNew  = 2451550.09765 // julian day of a known new moon
)

// moonFraction is how much of the cycle has run, from 0 to 1.
func moonFraction(t time.Time) float64 {
	x := math.Mod((float64(t.Unix())/86400+2440587.5-knownNew)/moonCycle, 1)
	if x < 0 {
		x++
	}
	return x
}

// moonPath is the lit part of a disc.
func moonPath(f, cx, cy, r float64) string {
	rx := math.Abs(math.Cos(2*math.Pi*f)) * r
	top, bottom := fmt.Sprintf("%g %g", cx, cy-r), fmt.Sprintf("%g %g", cx, cy+r)
	side, sweep := 1, 0
	if f < 0.5 {
		if f >= 0.25 {
			sweep = 1
		}
	} else {
		side = 0
		if f >= 0.75 {
			sweep = 1
		}
	}
	return fmt.Sprintf("M %s A %g %g 0 0 %d %s A %.2f %g 0 0 %d %s Z", top, r, r, side, bottom, rx, r, sweep, top)
}

// moonSVG draws the phase; southern mirrors it, as the sky is seen from below the equator.
func moonSVG(f float64, southern bool) string {
	angle := f*2*math.Pi - math.Pi/2
	mirror := ""
	if southern {
		mirror = ` transform="translate(300 0) scale(-1 1)"`
	}
	return fmt.Sprintf(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300" width="300" height="300">
<defs><radialGradient id="lit" cx="42%%" cy="38%%" r="70%%"><stop offset="0%%" stop-color="#F4EBD8"/><stop offset="70%%" stop-color="#E2D4B4"/><stop offset="100%%" stop-color="#BFAE86"/></radialGradient></defs>
<g%s>
<circle cx="150" cy="150" r="146" fill="none" stroke="#3A3B33" stroke-width="1"/>
<circle cx="150" cy="150" r="138" fill="none" stroke="#6E6650" stroke-width="6" stroke-dasharray="0.8 6.42"/>
<circle cx="150" cy="150" r="126" fill="none" stroke="#B9A77D" stroke-width="1"/>
<circle cx="150" cy="150" r="104" fill="#0D0F0F" stroke="#3A3B33" stroke-width="1"/>
<path d="%s" fill="url(#lit)"/>
<g fill="#000" opacity="0.07"><circle cx="118" cy="120" r="16"/><circle cx="170" cy="170" r="22"/><circle cx="182" cy="104" r="10"/><circle cx="128" cy="186" r="9"/><circle cx="150" cy="140" r="6"/></g>
<circle cx="150" cy="150" r="104" fill="none" stroke="#6E6650" stroke-width="1"/>
<circle cx="%.2f" cy="%.2f" r="6" fill="#C98552"/>
</g>
</svg>
`, mirror, moonPath(f, 150, 150, 104), 150+126*math.Cos(angle), 150+126*math.Sin(angle))
}

// moonInfo is the moon of a moment as data, for the other apps of the house.
type moonInfo struct {
	Name     string  `json:"fase"`
	Icon     string  `json:"icone"`
	Lit      int     `json:"iluminacao"`
	Age      float64 `json:"idade"`
	DaysFull int     `json:"dias_cheia"`
	DaysNew  int     `json:"dias_nova"`
	Waxing   bool    `json:"crescendo"`
}

// moonDaysUntil counts the days, from the day of now, to when the moon passes by the point q of the cycle.
func moonDaysUntil(now time.Time, q float64) int {
	y, m, d := now.Date()
	midnight := time.Date(y, m, d, 0, 0, 0, 0, now.Location())
	for k := range 40 {
		a := moonFraction(midnight.AddDate(0, 0, k))
		if math.Mod(q-a+1, 1) < math.Mod(moonFraction(midnight.AddDate(0, 0, k+1))-a+1, 1) {
			return k
		}
	}
	return -1
}

// moonAt names the phase; the icons are drawn as seen from below the equator, or mirrored above it.
func moonAt(now time.Time, southern bool) moonInfo {
	f := moonFraction(now)
	const near = 0.0339
	phases := []string{"Lua nova", "Lua crescente", "Quarto crescente", "Crescente gibosa", "Lua cheia", "Minguante gibosa", "Quarto minguante", "Lua minguante"}
	var i int
	switch {
	case f < near || f > 1-near:
		i = 0
	case math.Abs(f-0.5) < near:
		i = 4
	case math.Abs(f-0.25) < near:
		i = 2
	case math.Abs(f-0.75) < near:
		i = 6
	case f < 0.25:
		i = 1
	case f < 0.5:
		i = 3
	case f < 0.75:
		i = 5
	default:
		i = 7
	}
	icons := []string{"🌑", "🌘", "🌗", "🌖", "🌕", "🌔", "🌓", "🌒"}
	if !southern {
		icons = []string{"🌑", "🌒", "🌓", "🌔", "🌕", "🌖", "🌗", "🌘"}
	}
	return moonInfo{
		Name: phases[i], Icon: icons[i], Waxing: f < 0.5,
		Lit:      int(math.Round((1 - math.Cos(2*math.Pi*f)) / 2 * 100)),
		Age:      math.Round(f*moonCycle*10) / 10,
		DaysFull: moonDaysUntil(now, 0.5),
		DaysNew:  moonDaysUntil(now, 0),
	}
}

// getMoonData answers the moon of now; the days are counted in the time zone of the registered place.
func (s *server) getMoonData(w http.ResponseWriter, r *http.Request) {
	d, err := s.data(r.Context())
	if err != nil {
		internal(w, err)
		return
	}
	southern, offset := true, -3.0 // the house's default, as in getMoon
	if d.Place != nil {
		southern = d.Place.Lat < 0
		if d.Place.TZ != nil {
			offset = *d.Place.TZ
		}
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-cache")
	_ = json.NewEncoder(w).Encode(moonAt(time.Now().In(time.FixedZone("", int(offset*3600))), southern))
}

// getMoon serves the moon of now, as seen from the registered place (the house's default is south).
func (s *server) getMoon(w http.ResponseWriter, r *http.Request) {
	d, err := s.data(r.Context())
	if err != nil {
		internal(w, err)
		return
	}
	southern := d.Place == nil || d.Place.Lat < 0
	w.Header().Set("Content-Type", "image/svg+xml")
	w.Header().Set("Cache-Control", "no-cache")
	_, _ = w.Write([]byte(moonSVG(moonFraction(time.Now()), southern)))
}
