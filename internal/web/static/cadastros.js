import { DCLogic, change, mount, store } from "./runtime.js";

class Component extends DCLogic {
  renderVals() {
    const p2 = n => String(n).padStart(2, "0");
    const st = this.state || {};
    const { holidays, rules } = store.data;
    const fixedL = holidays.filter(h => !h.y), ones = holidays.filter(h => h.y);
    const save = (fixedNext, onesNext) => change({ holidays: fixedNext.concat(onesNext) });
    const rec = st.rec || "fixo", cat = st.cat || "FERIADO";
    const fName = st.fName || "", fDay = st.fDay || "", fMonth = st.fMonth || "";
    const fYear = st.fYear != null ? st.fYear : String(new Date().getFullYear());
    const set = o => this.setState(o);
    const track = on => ({ trackBg: on ? "#C98552" : "#2C3130", knobBg: on ? "#1A1C1C" : "#8A8577", knobLeft: on ? "25px" : "3px" });
    const sorted = arr => arr.slice().sort((a, b) => (a.y || 0) - (b.y || 0) || a.m - b.m || a.d - b.d);

    const fixed = sorted(fixedL).map(f => ({
      ...f, ...track(f.on),
      date: p2(f.d) + "/" + p2(f.m),
      ink: f.on ? "#EAE1CF" : "#8A877D",
      tagColor: f.cat === "FOLGA" ? "#9AA89F" : "#E9B98C",
      toggle: () => save(fixedL.map(x => x.id === f.id ? { ...x, on: !x.on } : x), ones),
      remove: () => confirm(`Remover "${f.name}"?`) && save(fixedL.filter(x => x.id !== f.id), ones)
    }));
    const oneRows = sorted(ones).map(o => ({
      ...o, date: p2(o.d) + "/" + p2(o.m) + "/" + o.y,
      tagColor: o.cat === "FOLGA" ? "#9AA89F" : "#E9B98C",
      remove: () => confirm(`Remover "${o.name}"?`) && save(fixedL, ones.filter(x => x.id !== o.id))
    }));

    const dN = parseInt(fDay, 10), mN = parseInt(fMonth, 10), yN = parseInt(fYear, 10);
    let hint = "Preencha nome, dia e mês.", ok = false;
    if (fName.trim() && dN && mN) {
      const yy = rec === "fixo" ? 2024 : yN;
      const dt = new Date(yy, mN - 1, dN);
      if (!yy || yy < 1583 || dt.getMonth() !== mN - 1 || dt.getDate() !== dN) hint = "Data inválida — confira os campos.";
      else { ok = true; hint = rec === "fixo" ? "Pronto: repete todo " + p2(dN) + "/" + p2(mN) + "." : "Pronto: vale só em " + p2(dN) + "/" + p2(mN) + "/" + yy + "."; }
    }
    const submit = e => {
      if (e && e.preventDefault) e.preventDefault();
      if (!ok) return;
      const id = "n" + Date.now();
      const entry = { id, name: fName.trim(), d: dN, m: mN, cat, on: true };
      Object.assign(this.state, { fName: "", fDay: "", fMonth: "" });
      if (rec === "fixo") save(fixedL.concat([entry]), ones);
      else save(fixedL, ones.concat([{ ...entry, y: yN }]));
    };
    const seg = on => on ? ["#C98552", "#1F2323"] : ["transparent", "#D8C9A0"];
    const [recFixedBg, recFixedInk] = seg(rec === "fixo"), [recOneBg, recOneInk] = seg(rec !== "fixo");
    const [catHolBg, catHolInk] = seg(cat === "FERIADO"), [catOffBg, catOffInk] = seg(cat === "FOLGA");
    const tog = k => () => change({ rules: { ...rules, [k]: !rules[k] } });

    return {
      fixed, ones: oneRows, noOnes: oneRows.length === 0,
      fixedActive: fixedL.filter(f => f.on).length, oneCount: ones.length,
      dynCount: (rules.carn ? 1 : 0) + (rules.santa ? 1 : 0) + (rules.corpus ? 1 : 0),
      totalCount: fixedL.length + ones.length + 3,
      nextId: p2(fixedL.length + ones.length + 1),
      isFixed: rec === "fixo", isOne: rec !== "fixo", isHol: cat === "FERIADO", isOff: cat === "FOLGA",
      recFixedBg, recFixedInk, recOneBg, recOneInk, catHolBg, catHolInk, catOffBg, catOffInk,
      setFixed: () => set({ rec: "fixo" }), setOne: () => set({ rec: "pontual" }),
      setHol: () => set({ cat: "FERIADO" }), setOff: () => set({ cat: "FOLGA" }),
      fName, fDay, fMonth, fYear, yearOpacity: rec === "fixo" ? 0.4 : 1,
      onName: e => set({ fName: e.target.value }), onDay: e => set({ fDay: e.target.value }),
      onMonth: e => set({ fMonth: e.target.value }), onYear: e => set({ fYear: e.target.value }),
      hint, hintInk: ok ? "#B7C9A8" : "#C9C2B0", submit,
      rules: [
        { name: "Carnaval", rule: "Páscoa − 51 → − 46 · sexta a quarta", on: rules.carn, ...track(rules.carn), toggle: tog("carn") },
        { name: "Semana Santa", rule: "Páscoa − 2 · Sexta-feira da Paixão", on: rules.santa, ...track(rules.santa), toggle: tog("santa") },
        { name: "Corpus Christi", rule: "Páscoa + 60 · quinta-feira", on: rules.corpus, ...track(rules.corpus), toggle: tog("corpus") },
        { name: "Pontes", rule: "terça → segunda · quinta → sexta", on: rules.ponte, ...track(rules.ponte), toggle: tog("ponte") }
      ]
    };
  }
}

mount(Component);
