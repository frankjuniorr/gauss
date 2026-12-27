// node --test internal/web/calendar.test.mjs
import assert from "node:assert/strict";
import test from "node:test";
import { easter, iso, suspensions } from "./static/calendar.js";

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
