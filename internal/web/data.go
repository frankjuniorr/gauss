package web

import (
	"errors"
	"strings"
	"time"
)

// Holiday is a registered date: it repeats every year when Year is nil.
type Holiday struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Day   int    `json:"d"`
	Month int    `json:"m"`
	Year  *int   `json:"y,omitempty"`
	Cat   string `json:"cat"`
	On    bool   `json:"on"`
}

// Rules turns the movable dates and the bridge hints on and off.
type Rules struct {
	Carnival bool  `json:"carn"`
	HolyWeek bool  `json:"santa"`
	Bridges  bool  `json:"ponte"`
	Corpus   *bool `json:"corpus"` // Corpus Christi; nil in data saved before it existed, which means on
}

// Prefs are the general settings.
type Prefs struct {
	Span   string `json:"span"`
	Week   string `json:"week"`
	Format string `json:"fmt"`
	Bridge string `json:"ponte"`
}

// Place is where the sky is seen from; TZ is nil for the browser's own time zone.
type Place struct {
	Name string   `json:"name"`
	Lat  float64  `json:"lat"`
	Lon  float64  `json:"lon"`
	TZ   *float64 `json:"tz"`
}

// Data is everything the calendar is computed from.
type Data struct {
	Holidays []Holiday `json:"holidays"`
	Rules    Rules     `json:"rules"`
	Prefs    Prefs     `json:"prefs"`
	Place    *Place    `json:"place"`
}

func on() *bool { v := true; return &v }

// seed is the first state: only the national holidays, the rest is registered in the app.
func seed() Data {
	national := []struct {
		name     string
		day, mon int
	}{{"Ano Novo", 1, 1}, {"Tiradentes", 21, 4}, {"Dia do Trabalhador", 1, 5}, {"Independência do Brasil", 7, 9},
		{"Nossa Senhora Aparecida", 12, 10}, {"Finados", 2, 11}, {"Proclamação da República", 15, 11},
		{"Consciência Negra", 20, 11}, {"Natal", 25, 12}}
	d := Data{Rules: Rules{Carnival: true, HolyWeek: true, Bridges: true, Corpus: on()}, Prefs: Prefs{"two", "seg", "dot", "sim"}}
	for i, h := range national {
		d.Holidays = append(d.Holidays, Holiday{ID: "f" + string(rune('a'+i)), Name: h.name, Day: h.day, Month: h.mon,
			Cat: "FERIADO", On: true})
	}
	return d
}

func oneOf(value string, options ...string) bool {
	for _, o := range options {
		if value == o {
			return true
		}
	}
	return false
}

func (d Data) validate() error {
	if d.Holidays == nil || len(d.Holidays) > 1000 {
		return errors.New("lista de datas inválida")
	}
	seen := map[string]bool{}
	for _, h := range d.Holidays {
		year := 2024 // a leap year, so 29/02 can repeat
		if h.Year != nil {
			year = *h.Year
		}
		date := time.Date(year, time.Month(h.Month), h.Day, 0, 0, 0, 0, time.UTC)
		switch {
		case h.ID == "" || seen[h.ID]:
			return errors.New("identificador repetido ou vazio")
		case strings.TrimSpace(h.Name) == "" || len(h.Name) > 200:
			return errors.New("nome inválido")
		case !oneOf(h.Cat, "FERIADO", "FOLGA"):
			return errors.New("categoria inválida")
		case year < 1583 || year > 4099 || date.Day() != h.Day || int(date.Month()) != h.Month:
			return errors.New("data inválida")
		}
		seen[h.ID] = true
	}
	p := d.Prefs
	if !oneOf(p.Span, "one", "two") || !oneOf(p.Week, "dom", "seg") || !oneOf(p.Format, "dot", "slash") || !oneOf(p.Bridge, "sim", "nao") {
		return errors.New("preferência inválida")
	}
	if pl := d.Place; pl != nil && (len(pl.Name) > 100 || pl.Lat < -90 || pl.Lat > 90 || pl.Lon < -180 || pl.Lon > 180) {
		return errors.New("lugar inválido")
	}
	return nil
}
