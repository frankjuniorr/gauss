// Renders the design templates ({{path}}, <sc-for>, <sc-if>, on* handlers) and keeps the app data in sync.
const BIND = /\{\{\s*([\w.]+)\s*\}\}/g;
const look = (scope, path) => path === "true" ? true : path === "false" ? false
  : path.split(".").reduce((value, key) => value == null ? value : value[key], scope);
const fill = (text, scope) => text.replace(BIND, (_, path) => look(scope, path) ?? "");
const whole = (text, scope) => { const m = text && text.match(/^\{\{\s*([\w.]+)\s*\}\}$/); return m ? look(scope, m[1]) : text; };
const FLAGS = new Set(["disabled", "checked", "selected"]);

function build(node, scope, into) {
  if (node.nodeType === Node.TEXT_NODE) return into.append(fill(node.data, scope));
  if (node.nodeType !== Node.ELEMENT_NODE) return;
  const tag = node.localName;
  if (tag === "sc-for") {
    for (const item of whole(node.getAttribute("list"), scope) || []) {
      const inner = { ...scope, [node.getAttribute("as")]: item };
      node.childNodes.forEach(child => build(child, inner, into));
    }
    return;
  }
  if (tag === "sc-if") {
    if (whole(node.getAttribute("value"), scope)) node.childNodes.forEach(child => build(child, scope, into));
    return;
  }
  const el = document.createElementNS(node.namespaceURI, tag);
  el._on = {};
  for (const { name, value } of node.attributes) {
    if (name.startsWith("on")) {
      const type = name === "onchange" ? "input" : name.slice(2);
      el._on[type] = whole(value, scope);
    } else if (FLAGS.has(name)) {
      if (whole(value, scope)) el.setAttribute(name, "");
    } else el.setAttribute(name, fill(value, scope));
  }
  node.childNodes.forEach(child => build(child, scope, el));
  into.append(el);
}

// Updates the page in place, so the focused field keeps its cursor while the user types.
function morph(parent, next) {
  const olds = [...parent.childNodes], news = [...next.childNodes];
  news.forEach((fresh, i) => {
    const old = olds[i];
    if (!old) return parent.append(adopt(fresh));
    if (old.nodeName !== fresh.nodeName) return old.replaceWith(adopt(fresh));
    if (fresh.nodeType === Node.TEXT_NODE) { if (old.data !== fresh.data) old.data = fresh.data; return; }
    for (const { name } of [...old.attributes]) if (!fresh.hasAttribute(name)) old.removeAttribute(name);
    for (const { name, value } of fresh.attributes) if (old.getAttribute(name) !== value) old.setAttribute(name, value);
    old._on = fresh._on;
    listen(old);
    if (old.localName === "input" && old.value !== (fresh.getAttribute("value") ?? "")) old.value = fresh.getAttribute("value") ?? "";
    morph(old, fresh);
  });
  olds.slice(news.length).forEach(old => old.remove());
}
function listen(el) {
  el._heard ||= new Set();
  for (const type of Object.keys(el._on || {})) {
    if (el._heard.has(type)) continue;
    el._heard.add(type);
    el.addEventListener(type, event => el._on[type]?.(event));
  }
}
function adopt(node) {
  if (node.nodeType === Node.ELEMENT_NODE) { listen(node); node.querySelectorAll("*").forEach(listen); }
  return node;
}

let screen = null;
export function render() {
  const next = document.createElement("div");
  document.getElementById("screen").content.childNodes.forEach(node => build(node, screen.renderVals(), next));
  morph(document.getElementById("app"), next);
}

export class DCLogic {
  state = {};
  setState(patch) { Object.assign(this.state, patch); render(); }
}

// --- data --------------------------------------------------------------------------------------------------------
export const store = { data: null };

export async function api(method, path, body) {
  const response = await fetch(path, { method, headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined });
  if (!response.ok) throw new Error((await response.text()).trim() || response.statusText);
  return response.status === 204 ? null : response.json();
}

let saving = Promise.resolve();
// Applies a change to the calendar data, redraws and saves it. Saves run one after the other.
export function change(patch) {
  Object.assign(store.data, patch);
  render();
  const { holidays, rules, prefs, place } = store.data;
  saving = saving.then(() => api("PUT", "/api/data", { holidays, rules, prefs, place }))
    .catch(error => alert("Não foi possível salvar: " + error.message));
}

export async function mount(Component) {
  try {
    store.data = await api("GET", "/api/data");
  } catch (error) {
    document.getElementById("app").textContent = "Não foi possível carregar o GAUSS: " + error.message;
    return;
  }
  screen = new Component();
  render();
}
