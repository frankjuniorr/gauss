// The calendar rules in one place: Easter, the movable dates and what was registered.
export const WD = ["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"];
export const p2 = n => String(n).padStart(2, "0");
export const addDays = (date, n) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);
export const today = () => addDays(new Date(), 0);
export const formatDay = (date, fmt = "dot") => p2(date.getDate()) + (fmt === "slash" ? "/" : ".") + p2(date.getMonth() + 1);
export const iso = date => date.getFullYear() + "-" + p2(date.getMonth() + 1) + "-" + p2(date.getDate());

// Gregorian Easter Sunday (the arithmetic form of Gauss's method, valid from 1583 to 4099).
export function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return new Date(y, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1);
}

// Whether a suspension only covers Saturday and Sunday.
export function weekendOnly({ s, e }) {
  for (let d = s; d <= (e || s); d = addDays(d, 1)) if (d.getDay() % 6 !== 0) return false;
  return true;
}

// Everything that interrupts year y: {id, name, sub, s, e, kind, cat}; e is null for single days.
export function suspensions({ holidays, rules }, y) {
  const list = holidays.filter(h => h.on && (!h.y || h.y === y) && new Date(y, h.m - 1, h.d).getMonth() === h.m - 1)
    .map(h => ({ id: h.id, name: h.name, s: new Date(y, h.m - 1, h.d), e: null, kind: h.y ? "PONTUAL" : "FIXO", cat: h.cat }));
  const E = easter(y);
  if (rules.carn) list.push({ id: "carnaval", name: "Carnaval", s: addDays(E, -51), e: addDays(E, -46), kind: "MÓVEL", cat: "FERIADO" });
  if (rules.santa) list.push({ id: "santa", name: "Semana Santa", sub: "Sexta-feira da Paixão", s: addDays(E, -2), e: null, kind: "MÓVEL", cat: "FERIADO" });
  if (rules.corpus) list.push({ id: "corpus", name: "Corpus Christi", s: addDays(E, 60), e: null, kind: "MÓVEL", cat: "FERIADO" });
  return list.sort((a, b) => a.s - b.s);
}
