# gauss

**GAUSS** — Guia Anual Unificado de Solenidades e Suspensões. A holiday calendar that looks like an observatory
instrument: countdown to the next day off, fixed, one-off and movable holidays (Easter by Gauss's method, from 1583
to 4099), a lunar calendar with a sky map, and export to TickTick. The interface is in Portuguese.

## How it is built

- `internal/web/static/` — the screens. `runtime.js` renders their templates (no framework, no build step) and
  `calendar.js` holds the calendar rules used by every screen.
- `internal/web/` — the Go server: pages, a small JSON API and `/healthz`.
- `internal/store/` — JSON documents in PostgreSQL (`DATABASE_URL`), or in memory without it.
- `internal/ticktick/` — TickTick Open API. The personal token is stored in the database and never sent back to the
  browser.

**Usar minha localização** names the position with the nearest Brazilian municipality from a list shipped with
the app (`static/cities.json`), so coordinates are not sent to any service.

A new database starts with the Brazilian national holidays; local ones are registered in the app. There is no login:
run it only on a private network.

| Variable | Default | |
|---|---|---|
| `ADDR` | `:8080` | listen address |
| `DATABASE_URL` | — | PostgreSQL; without it nothing survives a restart |

`just run`, `just test` and `just image` work locally. `just release X.Y.Z` publishes and deploys.
