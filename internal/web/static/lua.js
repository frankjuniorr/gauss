import { DCLogic, change, mount, store } from "./runtime.js";
import { placeName } from "./place.js";
import { WD, addDays, easter, formatDay, p2, suspensions } from "./calendar.js";

class Component extends DCLogic {
  renderVals() {
    const P = 29.530588853, REF = 2451550.09765, DAY = 86400000;
    const MON = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
    const { prefs } = store.data;
    const fmt = d => formatDay(d, prefs.fmt);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const st = this.state || {};
    const vy = st.vy != null ? st.vy : today.getFullYear();
    const vm = st.vm != null ? st.vm : today.getMonth();
    const sel = st.sel || { y: today.getFullYear(), m: today.getMonth(), d: today.getDate() };
    const hour = st.hour != null ? st.hour : 21;
    const place = store.data.place || { name: "Brasília, DF", lat: -15.7939, lon: -47.8828, tz: -3 };

    const frac = t => { const jd = t / DAY + 2440587.5; let x = ((jd - REF) / P) % 1; return x < 0 ? x + 1 : x; };
    const at = (y, m, d, h) => new Date(y, m, d, h || 0).getTime();
    const moonPath = (f, cx, cy, r) => {
      const rx = Math.abs(Math.cos(2 * Math.PI * f)) * r;
      const top = cx + " " + (cy - r), bot = cx + " " + (cy + r);
      if (f < 0.5) return "M " + top + " A " + r + " " + r + " 0 0 1 " + bot + " A " + rx.toFixed(2) + " " + r + " 0 0 " + (f < 0.25 ? 0 : 1) + " " + top + " Z";
      return "M " + top + " A " + r + " " + r + " 0 0 0 " + bot + " A " + rx.toFixed(2) + " " + r + " 0 0 " + (f < 0.75 ? 0 : 1) + " " + top + " Z";
    };
    const EV = [[0, "NOVA"], [0.25, "CRESCENTE"], [0.5, "CHEIA"], [0.75, "MINGUANTE"]];
    const eventOn = (y, m, d) => {
      const a = frac(at(y, m, d)), b = frac(at(y, m, d + 1));
      const span = (b - a + 1) % 1;
      const hit = EV.find(([q]) => ((q - a + 1) % 1) < span);
      return hit ? hit[1] : "";
    };
    const phaseName = f => {
      if (f < 0.0339 || f > 0.9661) return "Lua nova";
      if (Math.abs(f - 0.5) < 0.0339) return "Lua cheia";
      if (Math.abs(f - 0.25) < 0.0339) return "Quarto crescente";
      if (Math.abs(f - 0.75) < 0.0339) return "Quarto minguante";
      if (f < 0.25) return "Lua crescente";
      if (f < 0.5) return "Crescente gibosa";
      if (f < 0.75) return "Minguante gibosa";
      return "Lua minguante";
    };

    const holidays = y => {
      const map = {}, E = easter(y);
      map[E.getMonth() + "-" + E.getDate()] = "Páscoa";
      suspensions(store.data, y).forEach(h => {
        for (let d = h.s; d <= (h.e || h.s); d = addDays(d, 1)) map[d.getMonth() + "-" + d.getDate()] = h.name;
      });
      return map;
    };

    const E = easter(vy);
    let paschal = null;
    for (let k = 8; k >= 0; k--) { const d = new Date(vy, E.getMonth(), E.getDate() - k); if (eventOn(d.getFullYear(), d.getMonth(), d.getDate()) === "CHEIA") paschal = d; }
    const isPaschal = (y, m, d) => paschal && paschal.getFullYear() === y && paschal.getMonth() === m && paschal.getDate() === d;

    const hol = holidays(vy);
    const first = new Date(vy, vm, 1), dim = new Date(vy, vm + 1, 0).getDate();
    const cells = [];
    const start = prefs.week === "seg" ? 1 : 0;
    const lead = (first.getDay() - start + 7) % 7;
    for (let i = 0; i < lead; i++) {
      const d = new Date(vy, vm, 1 - lead + i);
      cells.push({ day: d.getDate(), event: "", holiday: "", dot: "transparent", path: moonPath(frac(at(d.getFullYear(), d.getMonth(), d.getDate(), 21)), 17, 17, 15), ring: "#3A3B33", ringW: 1, border: "transparent", bg: "transparent", numInk: "#8A877D", opacity: 0.35, title: "", off: true, selected: false, selRing: "none", pick: null });
    }
    for (let d = 1; d <= dim; d++) {
      const f = frac(at(vy, vm, d, 21));
      const ev = eventOn(vy, vm, d);
      const h = hol[vm + "-" + d] || "";
      const isToday = vy === today.getFullYear() && vm === today.getMonth() && d === today.getDate();
      const pas = isPaschal(vy, vm, d);
      cells.push({
        day: d, event: pas ? "PASCAL" : ev, holiday: h, dot: h ? "#C98552" : "transparent",
        path: moonPath(f, 17, 17, 15),
        ring: pas ? "#C98552" : (ev === "CHEIA" ? "#B9A77D" : "#3A3B33"), ringW: pas ? 2.5 : 1,
        border: isToday ? "#C98552" : "#2C3130", bg: isToday ? "#2A241D" : "#171A1A",
        numInk: isToday ? "#E9B98C" : "#EAE1CF", opacity: 1,
        title: p2(d) + "/" + p2(vm + 1) + " · " + phaseName(f) + (h ? " · " + h : ""),
        off: false, selected: sel.y === vy && sel.m === vm && sel.d === d,
        selRing: (sel.y === vy && sel.m === vm && sel.d === d) ? "inset 0 0 0 1px #E9B98C, 0 0 0 1px #E9B98C" : "none",
        pick: () => this.setState({ sel: { y: vy, m: vm, d } })
      });
    }
    while (cells.length % 7) cells.push({ day: "", event: "", holiday: "", dot: "transparent", path: "", ring: "transparent", ringW: 0, border: "transparent", bg: "transparent", numInk: "#8A877D", opacity: 0, title: "", off: true, selected: false, selRing: "none", pick: null });

    const fulls = [];
    for (let m = 0; m < 12; m++) {
      const n = new Date(vy, m + 1, 0).getDate();
      for (let d = 1; d <= n; d++) if (eventOn(vy, m, d) === "CHEIA") {
        const pas = isPaschal(vy, m, d), dt = new Date(vy, m, d);
        const past = dt < today;
        fulls.push({ date: fmt(dt), label: pas ? "LUA PASCAL" : WD[dt.getDay()] + (past ? " · PASSOU" : ""), labelInk: pas ? "#E9B98C" : "#9AA89F", bg: pas ? "#2A241D" : "#171A1A", border: pas ? "#C98552" : "#2C3130", ring: pas ? "#C98552" : "#B9A77D" });
      }
    }


    const STARS = [["Sirius",6.752,-16.716,-1.46,"Cão Maior"],["Canopus",6.399,-52.696,-0.74,"Quilha"],["Alfa Centauri",14.660,-60.834,-0.27,"Centauro"],["Arcturus",14.261,19.182,-0.05,"Boieiro"],["Vega",18.616,38.784,0.03,"Lira"],["Capella",5.278,45.998,0.08,"Cocheiro"],["Rigel",5.242,-8.202,0.13,"Órion"],["Procyon",7.655,5.225,0.34,"Cão Menor"],["Achernar",1.629,-57.237,0.46,"Erídano"],["Betelgeuse",5.919,7.407,0.5,"Órion"],["Hadar",14.064,-60.373,0.61,"Centauro"],["Altair",19.846,8.868,0.76,"Águia"],["Acrux",12.443,-63.099,0.76,"Cruzeiro do Sul"],["Aldebaran",4.599,16.509,0.86,"Touro"],["Antares",16.490,-26.432,0.96,"Escorpião"],["Spica",13.420,-11.161,0.97,"Virgem"],["Pollux",7.755,28.026,1.14,"Gêmeos"],["Fomalhaut",22.961,-29.622,1.16,"Peixe Austral"],["Deneb",20.690,45.280,1.25,"Cisne"],["Mimosa",12.795,-59.689,1.25,"Cruzeiro do Sul"],["Regulus",10.139,11.967,1.35,"Leão"],["Adhara",6.977,-28.972,1.5,"Cão Maior"],["Castor",7.577,31.888,1.58,"Gêmeos"],["Gacrux",12.519,-57.113,1.59,"Cruzeiro do Sul"],["Shaula",17.560,-37.104,1.62,"Escorpião"],["Bellatrix",5.419,6.350,1.64,"Órion"],["Miaplacidus",9.220,-69.717,1.67,"Quilha"],["Alnilam",5.604,-1.202,1.69,"Órion · Três Marias"],["Mirfak",3.405,49.861,1.79,"Perseu"],["Kaus Australis",18.403,-34.385,1.85,"Sagitário"],["Avior",8.375,-59.51,1.86,"Quilha"],["Peacock",20.427,-56.735,1.94,"Pavão"],["Polaris",2.530,89.264,1.98,"Ursa Menor"],["Nunki",18.921,-26.297,2.05,"Sagitário"],["Alpheratz",0.140,29.091,2.06,"Andrômeda"],["Plêiades",3.791,24.105,2.87,"Touro"]];
    const DIRS = ["N","NE","L","SE","S","SO","O","NO"];
    const rad = Math.PI / 180;
    const tz = place.tz != null ? place.tz : -new Date().getTimezoneOffset() / 60;
    const obsMs = Date.UTC(sel.y, sel.m, sel.d + (hour < 12 ? 1 : 0), hour) - tz * 3600000;
    const jd = obsMs / DAY + 2440587.5;
    const lst = ((280.46061837 + 360.98564736629 * (jd - 2451545) + place.lon) % 360 + 360) % 360;
    const phi = place.lat * rad;
    const sky = STARS.map(([name, ra, dec, mag, cons]) => {
      const H = (lst - ra * 15) * rad, d = dec * rad;
      const alt = Math.asin(Math.sin(phi) * Math.sin(d) + Math.cos(phi) * Math.cos(d) * Math.cos(H)) / rad;
      const A = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(d) * Math.cos(phi)) / rad;
      const az = (A + 180 + 360) % 360;
      return { name, mag, cons, alt, az };
    });
    const up = sky.filter(s => s.alt > 0).sort((a, b) => a.mag - b.mag);
    const pctS = v => (v / 400 * 100).toFixed(2) + "%";
    const proj = s => { const r = (90 - s.alt) / 90 * 180; return [200 - r * Math.sin(s.az * rad), 200 - r * Math.cos(s.az * rad)]; };
    const starColor = n => ({ Betelgeuse: "#F2A86B", Antares: "#F08A5D", Aldebaran: "#F2B27A", Arcturus: "#F4C48E", Pollux: "#F0CFA0" })[n] || "#F4EEDF";
    const skyDots = up.map(s => { const [x, y] = proj(s); const sz = Math.max(3, 9 - s.mag * 2.2); return { left: pctS(x), top: pctS(y), size: sz.toFixed(1) + "px", color: starColor(s.name), title: s.name + " · " + s.cons + " · " + Math.round(s.alt) + "°" }; });
    const skyLabels = up.filter(s => s.alt > 15 && s.mag < 1).slice(0, 9).map(s => { const [x, y] = proj(s); return { left: pctS(x), top: pctS(y), name: s.name }; });
    const consts = [];
    up.filter(s => s.alt > 10).forEach(s => { const c = s.cons.split(" · ")[0]; if (consts.indexOf(c) < 0) consts.push(c); });
    if (up.some(s => s.name === "Alnilam" && s.alt > 10)) consts.push("Três Marias");
    const skyRows = up.slice(0, 10).map(s => ({ name: s.name, const: s.cons, alt: Math.round(s.alt) + "°", dir: DIRS[Math.round(s.az / 45) % 8], color: starColor(s.name) }));
    const selDate = new Date(sel.y, sel.m, sel.d);
    const hourOpts = [[19, "19h"], [21, "21h"], [23, "23h"], [3, "03h"]];
    const locate = () => {
      try {
        if (!navigator.geolocation) { this.setState({ locMsg: "Este navegador não informa a localização." }); return; }
        this.setState({ locMsg: "Buscando sua posição…" });
        navigator.geolocation.getCurrentPosition(
          async pos => {
            const { latitude: lat, longitude: lon } = pos.coords;
            const name = await placeName(lat, lon);
            this.state.locMsg = "";
            change({ place: { name, lat, lon, tz: null } });
          },
          () => this.setState({ locMsg: "Localização indisponível — mantendo " + place.name + "." })
        );
      } catch (e) { this.setState({ locMsg: "Localização indisponível — mantendo " + place.name + "." }); }
    };
    const tNow = now.getTime(), fNow = frac(tNow);
    const findNext = q => { for (let k = 0; k < 40; k++) { const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + k); const lbl = eventOn(d.getFullYear(), d.getMonth(), d.getDate()); if (lbl === q && (k > 0 || frac(tNow) <= ({ CHEIA: 0.5, NOVA: 1 })[q])) return { d, k }; } return null; };
    const nf = findNext("CHEIA"), nn = findNext("NOVA");
    const ago = (o) => o ? fmt(o.d) + (o.k === 0 ? " · hoje" : " · " + o.k + " d") : "—";
    const ang = fNow * 2 * Math.PI - Math.PI / 2;
    const name = phaseName(fNow);

    return {
      todayLabel: fmt(today) + "." + today.getFullYear(),
      todayPhase: name, todayPhaseShort: name.toUpperCase(),
      todayTrend: fNow < 0.5 ? "A LUZ CRESCE · " + Math.round(fNow * 1000) / 10 + "% DO CICLO" : "A LUZ MINGUA · " + Math.round(fNow * 1000) / 10 + "% DO CICLO",
      todayPath: moonPath(fNow, 150, 150, 104),
      agePin: { x: (150 + 126 * Math.cos(ang)).toFixed(2), y: (150 + 126 * Math.sin(ang)).toFixed(2) },
      age: (fNow * P).toFixed(1).replace(".", ","),
      illum: Math.round((1 - Math.cos(2 * Math.PI * fNow)) / 2 * 100),
      nextFull: ago(nf), nextNew: ago(nn),
      hemi: place.lat < 0 ? "VISTA DO HEMISFÉRIO SUL" : "VISTA DO HEMISFÉRIO NORTE",
      flip: place.lat < 0 ? "scaleX(-1)" : "none",
      skyDots, skyLabels, consts, skyRows, locate, locMsg: st.locMsg || "",
      skyDay: fmt(selDate) + "." + sel.y + " · " + WD[selDate.getDay()],
      skyTitle: up.filter(s => s.alt > 15).length + " estrelas brilhantes sobre " + place.name,
      skyStamp: fmt(selDate) + " · " + p2(hour) + "H",
      placeLabel: place.name + " · " + Math.abs(place.lat).toFixed(2) + "°" + (place.lat < 0 ? "S" : "N") + " " + Math.abs(place.lon).toFixed(2) + "°" + (place.lon < 0 ? "O" : "L"),
      hours: hourOpts.map(([h, label]) => ({ label: h === 3 ? label + " +1" : label, on: hour === h, bg: hour === h ? "#C98552" : "transparent", ink: hour === h ? "#1A1C1C" : "#D8C9A0", pick: () => this.setState({ hour: h }) })),
      weekdays: WD.map((_, i) => WD[(i + start) % 7]), monthName: MON[vm], viewYear: vy, cells, fulls,
      easterLabel: fmt(E),
      prev: () => this.setState(vm === 0 ? { vm: 11, vy: vy - 1 } : { vm: vm - 1, vy }),
      next: () => this.setState(vm === 11 ? { vm: 0, vy: vy + 1 } : { vm: vm + 1, vy }),
      reset: () => this.setState({ vm: today.getMonth(), vy: today.getFullYear() })
    };
  }
}

mount(Component);
