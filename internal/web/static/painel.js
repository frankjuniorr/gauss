import { DCLogic, mount, store } from "./runtime.js";
import { WD, addDays, formatDay, suspensions, today as now } from "./calendar.js";

class Component extends DCLogic {
  renderVals() {
    const DAY = 86400000;
    const MO = ["JAN","FEV","MAR","ABR","MAI","JUN","JUL","AGO","SET","OUT","NOV","DEZ"];
    const { prefs, rules } = store.data;
    const today = now();
    const cy = today.getFullYear();
    const st = this.state || {};
    let base = st.base != null ? st.base : cy;
    base = Math.max(1583, Math.min(4098, base));
    const setBase = y => this.setState({ base: Math.max(1583, Math.min(4098, y)) });

    const add = addDays;
    const diff = (a, b) => Math.round((a - b) / DAY);
    const fmt = d => formatDay(d, prefs.fmt);
    const bridges = rules.ponte && prefs.ponte === "sim";
    const build = y => {
      const L = suspensions(store.data, y);
      return L.map(h => {
        const end = h.e || h.s, wd = h.s.getDay();
        let status, label;
        if (end < today) { status = "past"; label = "decorrido"; }
        else if (h.s <= today) { status = "today"; label = "hoje"; }
        else { status = "next"; const n = diff(h.s, today); label = n === 1 ? "amanhã" : "em " + n + " d"; }
        const notes = [];
        if (h.sub) notes.push(h.sub);
        if (h.e) notes.push("sexta a quarta de cinzas");
        else if (wd === 0 || wd === 6) notes.push("cai no fim de semana");
        else if (bridges && wd === 2) notes.push("terça · ponte na segunda");
        else if (bridges && wd === 4) notes.push("quinta · ponte na sexta");
        const past = status === "past";
        const wkd = !h.e && (wd === 0 || wd === 6);
        return {
          ...h, status, label, past,
          movel: h.kind !== "FIXO" || h.cat === "FOLGA", kind: h.cat === "FOLGA" ? "FOLGA" : h.kind,
          date: h.e ? fmt(h.s) + "–" + fmt(h.e) : fmt(h.s),
          wd: h.e ? WD[h.s.getDay()] + "–" + WD[h.e.getDay()] : WD[wd],
          note: notes.join(" · "),
          wkd, pad: wkd ? "7px 12px" : "11px 12px",
          rowBg: wkd ? "repeating-linear-gradient(135deg, rgba(185,167,125,.045) 0 2px, transparent 2px 7px)" : "transparent",
          nameSize: wkd ? "15px" : "18px", nameStyle: wkd ? "italic" : "normal",
          dateSize: wkd ? "13px" : "15px", dateWeight: wkd ? "500" : "600",
          lampSize: wkd ? "7px" : "11px",
          lampBorder: wkd ? "1px solid #6E6650" : (past ? "2px solid #7E8A83" : "2px solid #C98552"),
          wdInk: wkd ? "#B5B2A6" : (past ? "#8A877D" : "#9AA89F"),
          wdPad: wkd ? "2px 6px" : "0", wdBorder: wkd ? "1px dashed #6E6650" : "0",
          badgeBorder: wkd && !past ? "1px solid #3F4540" : "0",
          ink: (past || wkd) ? "#8A877D" : "#EAE1CF",
          soft: past ? "#8A877D" : "#9AA89F",
          lampFill: (past || wkd) ? "transparent" : "#C98552",
          lampStroke: past ? "#7E8A83" : "#C98552",
          tagColor: h.cat !== "FOLGA" ? (past ? "#8A877D" : "#E9B98C") : (past ? "#8A877D" : "#9AA89F"),
          badgeBg: (past || (wkd && status !== "today")) ? "transparent" : (status === "today" ? "#C98552" : "#2E2820"),
          badgeInk: past ? "#8A877D" : (status === "today" ? "#1A1C1C" : (wkd ? "#9AA89F" : "#E9B98C"))
        };
      });
    };
    const isLeap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

    const baseList = build(base);
    const dy = isLeap(base) ? 366 : 365;
    const doy = d => Math.round((d - new Date(d.getFullYear(), 0, 1)) / DAY);
    const ang = dd => (dd + 0.5) / dy * 360 - 90;
    const P = (r, a) => { const t = a * Math.PI / 180; return [240 + r * Math.cos(t), 240 + r * Math.sin(t)]; };
    const pct = v => (v / 480 * 100).toFixed(3) + "%";

    const monthLabels = MO.map((label, m) => {
      const [x, y] = P(205, ang(doy(new Date(base, m, 15))));
      return { label, left: pct(x), top: pct(y) };
    });
    const markers = baseList.map(h => {
      const [x, y] = P(156, ang(doy(h.s)));
      const up = !h.past, wk = h.wkd;
      return {
        left: pct(x), top: pct(y),
        title: h.name + " · " + h.date + (wk ? " · fim de semana" : ""),
        size: wk ? "8px" : "13px", bw: wk ? "1.5px" : "2px",
        fill: wk ? "#171A1A" : (up ? "#C98552" : "#171A1A"), stroke: wk ? "#6E6650" : (up ? "#E9B98C" : "#7E8A83"),
        glow: (up && !wk) ? "0 0 0 4px rgba(201,133,82,.28), 0 0 14px rgba(201,133,82,.55)" : "none"
      };
    });

    let arcPath = "", hand = { x1: 240, y1: 240, x2: 240, y2: 240 }, handOpacity = 0, dialLine1, dialLine2;
    if (base === cy) {
      const td = doy(today), a = ang(td);
      const [sx, sy] = P(124, -90), [ex, ey] = P(124, a);
      arcPath = "M " + sx.toFixed(2) + " " + sy.toFixed(2) + " A 124 124 0 " + ((a + 90) > 180 ? 1 : 0) + " 1 " + ex.toFixed(2) + " " + ey.toFixed(2);
      const [hx1, hy1] = P(112, a), [hx2, hy2] = P(198, a);
      hand = { x1: hx1.toFixed(2), y1: hy1.toFixed(2), x2: hx2.toFixed(2), y2: hy2.toFixed(2) };
      handOpacity = 1;
      dialLine1 = "DIA " + (td + 1) + " / " + dy;
      dialLine2 = ((td + 1) / dy * 100).toFixed(1).replace(".", ",") + "% PERCORRIDO";
    } else if (base < cy) {
      arcPath = "M 240 116 A 124 124 0 1 1 239.9 116";
      dialLine1 = "ANO ENCERRADO";
      dialLine2 = "100% PERCORRIDO";
    } else {
      dialLine1 = "ANO POR VIR";
      dialLine2 = "FALTAM " + diff(new Date(base, 0, 1), today) + " DIAS";
    }

    const ledgers = (prefs.span === "one" ? [base] : [base, base + 1]).map((y, idx) => {
      const items = idx === 0 ? baseList : build(y);
      const passed = items.filter(i => i.past).length;
      return {
        year: y, items, passed, total: items.length,
        kicker: y === cy ? "ANO CORRENTE" : (y === cy + 1 ? "ANO SEGUINTE" : (y < cy ? "ANO PASSADO" : "ANO FUTURO")),
        useful: items.filter(i => !i.wkd).length,
        usefulLeft: items.filter(i => !i.wkd && !i.past).length,
        weekend: items.filter(i => i.wkd).length,
        segs: items.map(i => ({ h: i.wkd ? "5px" : "12px", border: i.wkd ? "#2C3130" : "#3F4540", bg: i.past ? (i.wkd ? "#5A5648" : "#B9A77D") : (i.status === "today" ? "#C98552" : "transparent") }))
      };
    });

    const all = build(cy).concat(build(cy + 1));
    const nx = all.find(i => !i.past && !i.wkd);
    let nextDays = "—", nextUnit = "", nextName = "—", nextDate = "", nextKind = "";
    if (nx) {
      const n = nx.status === "today" ? 0 : diff(nx.s, today);
      nextDays = String(n);
      nextUnit = n === 0 ? "É HOJE" : (n === 1 ? "DIA" : "DIAS");
      nextName = nx.name + (nx.sub ? " · " + nx.sub : "");
      nextDate = fmt(nx.s) + "." + nx.s.getFullYear() + " · " + WD[nx.s.getDay()];
      nextKind = nx.kind;
    }

    return {
      base, baseNext: base + 1, daysInYear: dy,
      todayLabel: fmt(today) + "." + cy + " · " + WD[today.getDay()],
      monthLabels, markers, arcPath, hand, handOpacity, dialLine1, dialLine2,
      ledgers,
      nextDays, nextUnit, nextName, nextDate, nextKind,
      back10: () => setBase(base - 10), back1: () => setBase(base - 1),
      fwd1: () => setBase(base + 1), fwd10: () => setBase(base + 10),
      reset: () => this.setState({ base: cy })
    };
  }
}

mount(Component);
