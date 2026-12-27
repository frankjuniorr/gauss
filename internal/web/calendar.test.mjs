// node --test internal/web/calendar.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { easter, iso, suspensions, weekendOnly } from "./static/calendar.js";
import { nearest } from "./static/place.js";

test("Easter", () => {
  for (const [y, want] of [[1900, "1900-04-15"], [2026, "2026-04-05"], [2027, "2027-03-28"], [2038, "2038-04-25"]])
    assert.equal(iso(easter(y)), want);
});

test("movable dates and registered ones", () => {
  const holidays = [{ id: "a", name: "Uma vez", d: 3, m: 5, y: 2027, cat: "FOLGA", on: true },
    { id: "b", name: "Desligado", d: 1, m: 1, cat: "FERIADO", on: false }];
  const list = suspensions({ holidays, rules: { carn: true, santa: true } }, 2027);
  assert.deepEqual(list.map(h => [h.name, iso(h.s), h.e && iso(h.e)]), [["Carnaval", "2027-02-05", "2027-02-10"],
    ["Semana Santa", "2027-03-26", null], ["Uma vez", "2027-05-03", null]]);
  assert.equal(suspensions({ holidays, rules: {} }, 2028).length, 0);
});

test("city of a position", () => {
  const cities = JSON.parse(readFileSync(new URL("./static/cities.json", import.meta.url)));
  assert.equal(nearest(cities, -15.79, -47.88), "Brasília-DF");
  assert.equal(nearest(cities, -23.55, -46.63), "São Paulo-SP");
  assert.equal(nearest(cities, 38.72, -9.14), null);
});

test("Corpus Christi and weekend dates", () => {
  const [corpus] = suspensions({ holidays: [], rules: { corpus: true } }, 2027);
  assert.equal(iso(corpus.s), "2027-05-27");
  assert.equal(weekendOnly({ s: new Date(2027, 11, 25), e: null }), true);
  assert.equal(weekendOnly({ s: new Date(2027, 1, 6), e: new Date(2027, 1, 10) }), false);
});
