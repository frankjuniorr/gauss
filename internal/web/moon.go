package web

import (
	"fmt"
	"math"
	"net/http"
	"time"
)

// The drawing of the moon of the day, the same of the lunar screen (lua.html and lua.js): keep them in step.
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
