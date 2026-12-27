import { DCLogic, api, change, mount, store } from "./runtime.js";
import { formatDay, iso, p2, suspensions, today as now, weekendOnly } from "./calendar.js";

const stamp = d => formatDay(d) + " " + p2(d.getHours()) + ":" + p2(d.getMinutes());

class Component extends DCLogic {
  renderVals() {
    const st = this.state || {};
    const set = o => this.setState(o);
    const cy = new Date().getFullYear();
    const sec = st.sec || "int";
    const tt = store.data.ticktick;
    const apiKey = st.apiKey || "", saved = tt.saved, showKey = !!st.showKey;
    const listName = st.listName != null ? st.listName : tt.list;
    const yrs = st.yrs || { [cy]: true, [cy + 1]: true };
    const op = tt.opts;
    const gen = store.data.prefs;
    const busy = !!st.busy;
    // saves the integration settings; `token` only travels when the user saves a new key
    const keep = async (patch, token) => {
      const next = { list: listName.trim() || "🏖Holidays", opts: op, ...patch };
      try {
        store.data.ticktick = await api("PUT", "/api/ticktick", { list: next.list, opts: next.opts, token: token || "" });
        this.setState({ error: "", ...(token ? { apiKey: "" } : {}) });
      } catch (error) { this.setState({ error: error.message }); }
    };
    const track = on => ({ trackBg: on ? "#C98552" : "#2C3130", knobBg: on ? "#1A1C1C" : "#8A8577", knobLeft: on ? "25px" : "3px" });
    const navStyle = on => on ? ["#2E2820", "#E9B98C"] : ["transparent", "#C9C4B6"];
    const [geralBg, geralInk] = navStyle(sec === "geral"), [intBg, intInk] = navStyle(sec === "int");

    const today = now();
    const synced = tt.syncedAt ? stamp(new Date(tt.syncedAt)) : "";
    let state = "off";
    if (apiKey) state = "typed";
    else if (saved) state = synced ? "synced" : "ready";
    const lamp = { off: ["#8A877D", "DESCONECTADO", "SEM CHAVE"], typed: ["#E9B98C", "CHAVE NÃO SALVA", "PENDENTE"], ready: ["#B7C9A8", "CHAVE CONFIGURADA", "PRONTO"], synced: ["#B7C9A8", "SINCRONIZADO " + synced, "EM DIA"] }[state];

    // what will be sent: exactly the preview
    const tasks = [];
    const log = [];
    [cy, cy + 1].forEach(y => {
      if (!yrs[y]) { log.push({ text: "› " + y + " · fora do envio", ink: "#8A877D" }); return; }
      const all = suspensions(store.data, y);
      const picked = op.skip ? all.filter(h => (h.e || h.s) >= today) : all;
      const past = all.length - picked.length;
      log.push({ text: "› " + y + " · " + all.length + " datas" + (past ? " · " + past + " decorridas ignoradas" : "") + " → " + picked.length + " tarefas", ink: "#B7C9A8" });
      picked.forEach(h => {
        log.push({ text: "   " + formatDay(h.s, gen.fmt) + (h.e ? "–" + formatDay(h.e, gen.fmt) : "") + " · " + h.name + (weekendOnly(h) ? " · fim de semana (baixa)" : ""), ink: "#C9C4B6" });
        tasks.push({ key: h.id + ":" + iso(h.s), title: "[" + h.cat + "-" + y + "] - " + h.name, start: iso(h.s), end: iso(h.e || h.s) });
      });
    });
    const total = tasks.length;
    log.push({ text: "› lista: " + (listName.trim() || "—") + (op.allDay ? " · dia inteiro" : "") + (op.remind ? " · lembrete na véspera" : ""), ink: "#C9C4B6" });
    log.push({ text: "Σ " + total + " tarefas", ink: "#E9B98C" });
    if (st.result) log.push({ text: "› " + st.result, ink: "#B7C9A8" });
    if (st.error) log.push({ text: "✖ " + st.error, ink: "#F2A86B" });
    const sync = async () => {
      this.setState({ busy: true, error: "", result: "" });
      try {
        await keep({});
        const reply = await api("POST", "/api/ticktick/sync", { tasks });
        store.data.ticktick = reply.ticktick;
        this.setState({ result: reply.created + " criada(s) · " + reply.skipped + " já enviada(s)" });
      } catch (error) { this.setState({ error: error.message }); }
      this.setState({ busy: false });
    };
    const cantSync = busy || !saved || total === 0 || !listName.trim();
    return {
      showInt: sec === "int", showGeral: sec === "geral",
      geralBg, geralInk, intBg, intInk,
      geralCurrent: sec === "geral" ? "page" : "false", intCurrent: sec === "int" ? "page" : "false",
      goGeral: () => set({ sec: "geral" }), goInt: () => set({ sec: "int" }),
      lampColor: lamp[0], lampHalo: "rgba(185,167,125,.18)", statusLong: lamp[1], statusShort: lamp[2],
      apiKey, keyType: showKey ? "text" : "password", showKey, showLabel: showKey ? "Ocultar chave" : "Mostrar chave",
      onKey: e => set({ apiKey: e.target.value }),
      toggleShow: () => set({ showKey: !showKey }),
      noKey: !apiKey && !saved, saveLabel: saved && !apiKey ? "Salva" : "Salvar", saveInk: saved && !apiKey ? "#B7C9A8" : "#D8C9A0",
      saveKey: () => apiKey && keep({}, apiKey.trim()),
      disconnect: async () => {
        try { store.data.ticktick = await api("DELETE", "/api/ticktick"); this.setState({ apiKey: "", error: "", result: "" }); }
        catch (error) { this.setState({ error: error.message }); }
      },
      listName, onList: e => set({ listName: e.target.value }), keepList: () => listName !== tt.list && keep({}),
      years: [cy, cy + 1].map(y => ({ year: y, on: !!yrs[y], bg: yrs[y] ? "#2E2820" : "#121414", border: yrs[y] ? "#C98552" : "#3F4540", ink: yrs[y] ? "#E9B98C" : "#B5B2A6", box: yrs[y] ? "#C98552" : "transparent", toggle: () => set({ yrs: { ...yrs, [y]: !yrs[y] } }) })),
      opts: [
        { k: "skip", name: "Ignorar datas já decorridas", desc: "Não cria tarefas para feriados que já passaram." },
        { k: "allDay", name: "Tarefas de dia inteiro", desc: "Cada feriado ocupa a data toda, sem horário." },
        { k: "remind", name: "Lembrete na véspera", desc: "Avisa um dia antes de cada feriado." }
      ].map(o => ({ ...o, on: !!op[o.k], ...track(!!op[o.k]), toggle: () => keep({ opts: { ...op, [o.k]: !op[o.k] } }) })),
      log, cantSync,
      syncBg: cantSync ? "#2C3130" : "#C98552", syncInk: cantSync ? "#8A877D" : "#1A1C1C",
      syncHint: busy ? "ENVIANDO…" : !saved ? "SALVE A CHAVE PARA HABILITAR" : (total === 0 ? "NADA A ENVIAR" : total + " TAREFAS PRONTAS"),
      sync,
      general: [
        { k: "span", name: "Anos no painel", desc: "Quais anos aparecem ao abrir o GAUSS.", opts: [["one", "Corrente"], ["two", "Corrente + seguinte"]] },
        { k: "week", name: "Início da semana", desc: "Primeiro dia nas grades de calendário.", opts: [["dom", "DOM"], ["seg", "SEG"]] },
        { k: "fmt", name: "Formato de data", desc: "Como as datas são escritas nas tabelas.", opts: [["dot", "25.12"], ["slash", "25/12"]] },
        { k: "ponte", name: "Destacar pontes", desc: "Marca feriados em terça ou quinta.", opts: [["sim", "Sim"], ["nao", "Não"]] }
      ].map(g => ({ ...g, choices: g.opts.map(([v, label]) => ({ label, on: gen[g.k] === v, bg: gen[g.k] === v ? "#C98552" : "transparent", ink: gen[g.k] === v ? "#1A1C1C" : "#D8C9A0", pick: () => change({ prefs: { ...gen, [g.k]: v } }) })) }))
    };
  }
}

mount(Component);
