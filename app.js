'use strict';
/* =====================================================================
   Cronos Plan — programador de proyectos con diagrama de Gantt
   App web autónoma: HTML + JS, sin servidor. Datos en localStorage.
   ===================================================================== */

const DAYMS = 86400000, RH = 34;
const BASE_DAY = Math.floor(Date.UTC(1990, 0, 1) / DAYMS), SPAN = 45000;
const STORE = 'cronosplan.v1';
const ZOOMS = { day: { ppd: 30, l: 'Día' }, week: { ppd: 13, l: 'Semana' }, month: { ppd: 4, l: 'Mes' }, quarter: { ppd: 1.5, l: 'Trimestre' } };
const STATUS = [['E0', 'E0 · Oferta', '#a78bfa'], ['E1', 'E1 · Solicitado', '#94a3b8'], ['E2', 'E2 · Programado', '#64748b'], ['E3', 'E3 · En Ejecución', '#3b82f6'],
  ['E4', 'E4 · Terminado', '#10b981'], ['E5', 'E5 · Suspendido', '#f97316'], ['E6', 'E6 · Eliminado', '#ef4444'], ['E7', 'E7 · En Revisión ÁREA', '#f59e0b'],
  ['E8', 'E8 · Entregado R-A', '#06b6d4'], ['E9', 'E9 · Entregado R-B', '#0891b2'], ['E10', 'E10 · Entregado R-C', '#0e7490'], ['E11', 'E11 · En Revisión DIG', '#eab308'],
  ['E12', 'E12 · Entregado R-0', '#14b8a6'], ['E13', 'E13 · Facturado', '#16a34a'], ['E14', 'E14 · En Informe Final', '#8b5cf6'], ['E15', 'E15 · Lecciones Aprendidas', '#334155']];
const ST_DEF = 'E2', ST_OLD = { todo: 'E2', doing: 'E3', review: 'E7', done: 'E4' };
const stN = k => { const m = /^E(\d+)$/.exec(k || ''); return m ? +m[1] : -1; };
const stKey = k => ST_OLD[k] || (STATUS.some(s => s[0] === k) ? k : ST_DEF); // migra estados anteriores al equivalente E0–E15
const stDone = k => k === 'E4' || stN(k) >= 7; // terminado o en etapas posteriores (revisión, entregas, facturación, cierre)
const stPre = k => stN(k) >= 0 && stN(k) <= 3; // antes de terminar (E0–E3)
const PRIORITY = [['low', 'Baja', '#94a3b8'], ['normal', 'Normal', '#3b82f6'], ['high', 'Alta', '#f97316'], ['urgent', 'Urgente', '#e11d48']];
const COLORS = ['#14b8a6', '#3b82f6', '#8b5cf6', '#ec4899', '#f97316', '#eab308', '#22c55e', '#64748b'];
const RCOLORS = ['#0ea5e9', '#8b5cf6', '#f97316', '#10b981', '#ec4899', '#eab308', '#6366f1', '#ef4444'];
const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const MONTHS_L = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const DOWL = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
const DEPT = { FS: 'Fin → Inicio', SS: 'Inicio → Inicio', FF: 'Fin → Fin', SF: 'Inicio → Fin' };
const COLS = [
  { k: 'wbs', t: 'EDT', w: 46 }, { k: 'name', t: 'Nombre de la tarea', w: 250 }, { k: 'start', t: 'Inicio', w: 84 },
  { k: 'end', t: 'Fin', w: 84 }, { k: 'dur', t: 'Dur.', w: 52 }, { k: 'prog', t: 'Avance', w: 86 },
  { k: 'qp', t: 'Cant. prog.', w: 78 }, { k: 'qe', t: 'Cant. ejec.', w: 78 },
  { k: 'pred', t: 'Predec.', w: 80 }
];

/* ---------- utilidades ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const toDay = s => {
  if (!s) return null; s = String(s).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return Math.floor(Date.UTC(+m[1], m[2] - 1, +m[3]) / DAYMS);
  m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/); if (m) { let y = +m[3]; if (y < 100) y += 2000; return Math.floor(Date.UTC(y, m[2] - 1, +m[1]) / DAYMS); }
  return null;
};
const iso = n => new Date(n * DAYMS).toISOString().slice(0, 10);
const dow = n => (((n + 4) % 7) + 7) % 7;
const ymd = n => { const d = new Date(n * DAYMS); return [d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()]; };
const dayOf = (y, m, d) => Math.floor(Date.UTC(y, m, d) / DAYMS);
const fmtD = n => { const [y, m, d] = ymd(n); return `${String(d).padStart(2, '0')}/${String(m + 1).padStart(2, '0')}/${String(y).slice(2)}`; };
const fmtL = n => { const [y, m, d] = ymd(n); return `${d} ${MONTHS[m]} ${y}`; };
const todayDay = () => { const t = new Date(); return dayOf(t.getFullYear(), t.getMonth(), t.getDate()); };
const money = v => (P.currency || '$') + ' ' + Math.round(v).toLocaleString('es-CO');
const initials = s => String(s || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
const isoWeek = n => { const d = n + 3 - ((dow(n) + 6) % 7); const y = ymd(d)[0]; return 1 + Math.floor((d - dayOf(y, 0, 4) + ((dow(dayOf(y, 0, 4)) + 6) % 7) - 3 + 3) / 7); };
const I = {
  plus: 'M12 5v14M5 12h14', ms: 'M12 3l8 9-8 9-8-9z', indent: 'M3 5h18M11 10h10M11 15h10M3 20h18M3 9l4 3-4 3',
  outdent: 'M3 5h18M11 10h10M11 15h10M3 20h18M7 9l-4 3 4 3', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M18 13l-6 6-6-6',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3', undo: 'M9 14L4 9l5-5M4 9h11a5 5 0 010 10h-4',
  redo: 'M15 14l5-5-5-5M20 9H9a5 5 0 000 10h4', today: 'M4 6h16v14H4zM4 10h16M9 3v4M15 3v4M12 14v2',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM20 20l-4-4', expand: 'M7 10l5 5 5-5', collapse: 'M7 14l5-5 5 5',
  link: 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1',
  info: 'M12 3a9 9 0 100 18 9 9 0 000-18zM12 11v6M12 7.5v.5', fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'
};
const ic = n => `<svg class="ic" viewBox="0 0 24 24"><path d="${I[n]}"/></svg>`;

/* ---------- estado ---------- */
let DB, P, CAL, R = {}, RANGE = null;
const UI = { sideW: 15, view: 'kpi', sel: null, drawer: null, filter: '', showCrit: true, showBase: true, gridW: 980 };
const UNDO = [], REDO = [];

/* ---------- calendario laboral ---------- */
function buildCal() {
  if (!P.workdays || !P.workdays.length) P.workdays = [1, 2, 3, 4, 5];
  const wset = new Set(P.workdays.map(Number)), hol = new Set((P.holidays || []).map(toDay).filter(x => x != null));
  const pre = new Int32Array(SPAN + 1), works = [];
  for (let i = 0; i < SPAN; i++) { pre[i] = works.length; const d = BASE_DAY + i; if (wset.has(dow(d)) && !hol.has(d)) works.push(d); }
  pre[SPAN] = works.length;
  CAL = { pre, works, isWork: d => wset.has(dow(d)) && !hol.has(d) };
}
const wi = d => CAL.pre[clamp(d - BASE_DAY, 0, SPAN)];        // índice laboral (nº de días laborables antes de d)
const wd = i => CAL.works[clamp(i, 0, CAL.works.length - 1)]; // i-ésimo día laborable
const snap = d => wd(wi(d));                                   // siguiente día laborable (o el mismo)

/* ---------- modelo ---------- */
function newProject(name) {
  const t = todayDay();
  return { id: uid(), name: name || 'Nuevo proyecto', start: t - ((dow(t) + 6) % 7), workdays: [1, 2, 3, 4, 5], holidays: [], hpd: 8,
    currency: '$', auto: true, tasks: [], resources: [], baseline: null, zoom: 'week', created: Date.now() };
}
function newTask(o) {
  return Object.assign({ id: uid(), name: 'Nueva tarea', parent: null, start: P.start, dur: 1, milestone: false, progress: 0,
    status: ST_DEF, priority: 'normal', color: '', deps: [], res: [], cost: 0, notes: '', collapsed: false }, o);
}
const T = () => P.tasks;
const byId = id => R[id] && R[id].t;
const isSum = id => R[id] && R[id].kids.length > 0;
const startDay = r => wd(r.es);
const endDay = r => r.ef > r.es ? wd(r.ef - 1) : wd(r.es);
const durOf = r => r.ef - r.es;

/* ---------- cálculo: jerarquía, programación automática, ruta crítica ---------- */
function compute() {
  const tasks = T(); R = {}; tasks.forEach(t => { t.status = stKey(t.status); if ((t.costs && t.costs.length) || t.cobros) normCosts(t); });
  tasks.forEach(t => { R[t.id] = { t, kids: [], lvl: 0, wbs: '' }; });
  tasks.forEach(t => { if (t.parent && R[t.parent] && t.parent !== t.id) R[t.parent].kids.push(t.id); else t.parent = null; });
  const num = (ids, pre, lvl) => ids.forEach((id, i) => { const r = R[id]; r.wbs = pre + (i + 1); r.lvl = lvl; num(r.kids, r.wbs + '.', lvl + 1); });
  num(tasks.filter(t => !t.parent).map(t => t.id), '', 0);
  tasks.forEach(t => { t.deps = (t.deps || []).filter(d => R[d.id] && d.id !== t.id); });
  // hojas
  for (const t of tasks) {
    const r = R[t.id];
    if (r.kids.length) continue;
    if (t.milestone) t.dur = 0; else t.dur = Math.max(1, Math.round(t.dur || 1));
    r.es = wi(snap(t.start)); r.ef = r.es + t.dur; t.start = wd(r.es);
  }
  rollup();
  if (P.auto) {
    for (let pass = 0; pass < tasks.length + 2; pass++) {
      let changed = false;
      for (const t of tasks) {
        const r = R[t.id]; if (r.kids.length || !t.deps.length) continue;
        const c = constraint(r);
        if (c > r.es) { const d = r.ef - r.es; r.es = c; r.ef = c + d; t.start = wd(c); changed = true; }
      }
      rollup();
      if (!changed) break;
    }
  }
  cpm();
}
function rollup() {
  const tasks = T();
  for (let i = tasks.length - 1; i >= 0; i--) {
    const t = tasks[i], r = R[t.id];
    if (!r.kids.length) { const w = t.milestone ? 0 : r.ef - r.es; r.w = w; r.pw = w * (t.progress || 0) / 100; r.cnt = 1; r.done = (t.progress || 0) >= 100 ? 1 : 0; r.qp = +t.qp || 0; r.qe = qExec(t); r.unit = t.unit || ''; continue; }
    let es = Infinity, ef = -Infinity, w = 0, pw = 0, cnt = 0, done = 0, qp = 0, qe = 0, units = new Set();
    for (const k of r.kids) { const c = R[k]; es = Math.min(es, c.es); ef = Math.max(ef, c.ef); w += c.w; pw += c.pw; cnt += c.cnt; done += c.done; qp += c.qp; qe += c.qe; if (c.qp) units.add(c.unit); }
    r.qp = qp; r.qe = qe; r.unit = units.size === 1 ? [...units][0] : (units.size ? '*' : '');
    r.es = es; r.ef = ef; r.w = w; r.pw = pw; r.cnt = cnt; r.done = done;
    t.progress = w ? Math.round(pw / w * 100) : (cnt ? Math.round(done / cnt * 100) : 0);
    t.start = wd(es); t.dur = ef - es; t.milestone = false;
  }
}
function constraint(r) {
  let c = -Infinity; const dur = r.ef - r.es;
  for (const d of r.t.deps) {
    const p = R[d.id]; if (!p) continue; const lag = +d.lag || 0;
    if (d.type === 'SS') c = Math.max(c, p.es + lag);
    else if (d.type === 'FF') c = Math.max(c, p.ef + lag - dur);
    else if (d.type === 'SF') c = Math.max(c, p.es + lag - dur);
    else c = Math.max(c, p.ef + lag);
  }
  return c;
}
function cpm() {
  const tasks = T(); let end = -Infinity;
  for (const t of tasks) end = Math.max(end, R[t.id].ef);
  for (const t of tasks) { const r = R[t.id]; r.lf = end; r.ls = end - (r.ef - r.es); }
  for (let pass = 0; pass < tasks.length + 2; pass++) {
    let ch = false;
    for (const t of tasks) {
      const s = R[t.id]; if (s.kids.length) continue;
      for (const d of t.deps) {
        const p = R[d.id]; if (!p || p.kids.length) continue;
        const lag = +d.lag || 0, dp = p.ef - p.es; let lf;
        if (d.type === 'SS') lf = s.ls - lag + dp; else if (d.type === 'FF') lf = s.lf - lag; else if (d.type === 'SF') lf = s.lf - lag + dp; else lf = s.ls - lag;
        if (lf < p.lf) { p.lf = lf; p.ls = lf - dp; ch = true; }
      }
    }
    if (!ch) break;
  }
  for (const t of tasks) { const r = R[t.id]; r.float = r.lf - r.ef; r.crit = !r.kids.length && r.float <= 0; }
  for (let i = tasks.length - 1; i >= 0; i--) { const r = R[tasks[i].id]; if (r.kids.length) { r.float = Math.min(...r.kids.map(k => R[k].float)); r.crit = false; } }
  R.__end = end;
}
function taskCost(id) {
  const r = R[id]; if (!r) return 0;
  if (r.kids.length) return r.kids.reduce((s, k) => s + taskCost(k), 0);
  const t = r.t, d = r.ef - r.es;
  return (+t.cost || 0) + (t.res || []).reduce((s, a) => { const rs = P.resources.find(x => x.id === a.id); return s + (rs ? d * (P.hpd || 8) * (a.u ?? 100) / 100 * (+rs.rate || 0) : 0); }, 0);
}
function predText(t) {
  return (t.deps || []).map(d => { const p = R[d.id]; if (!p) return ''; const lag = +d.lag || 0;
    return p.wbs + (d.type !== 'FS' || lag ? d.type : '') + (lag ? (lag > 0 ? '+' : '') + lag : ''); }).filter(Boolean).join(', ');
}
function reaches(fromId, toId) { // ¿existe camino de dependencias fromId → ... → toId?
  const succ = {}; T().forEach(t => t.deps.forEach(d => (succ[d.id] = succ[d.id] || []).push(t.id)));
  const seen = new Set(), st = [fromId];
  while (st.length) { const x = st.pop(); if (x === toId) return true; if (seen.has(x)) continue; seen.add(x); (succ[x] || []).forEach(y => st.push(y)); }
  return false;
}
function isAncestor(a, b) { let x = byId(b); while (x && x.parent) { if (x.parent === a) return true; x = byId(x.parent); } return false; }
function canLink(pred, succ) {
  if (pred === succ) return 'Una tarea no puede depender de sí misma.';
  if (isSum(succ)) return 'Las dependencias se asignan a tareas, no a fases resumen.';
  if (isAncestor(pred, succ) || isAncestor(succ, pred)) return 'No se puede enlazar una fase con sus propias tareas.';
  if (reaches(succ, pred)) return 'Ese vínculo crearía una dependencia circular.';
  const s = byId(succ); if (s.deps.some(d => d.id === pred)) return 'Ese vínculo ya existe.';
  return null;
}
function addDep(pred, succ, type = 'FS', lag = 0) {
  if (ALL()) return mutate(() => { });
  const err = canLink(pred, succ); if (err) { toast(err); return false; }
  mutate(() => byId(succ).deps.push({ id: pred, type, lag }));
  toast(`Dependencia ${DEPT[type]} creada`); return true;
}

/* ---------- persistencia / deshacer ---------- */
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(STORE));
    if (d && d.projects && d.projects.length) {
      const i = d.projects.findIndex(p => (p.name === 'Ejemplo · Construcción de vivienda' || p.name === 'Plantilla de proyecto') && !p.updated);
      if (i >= 0) { const s = sampleProject(); if (d.current === d.projects[i].id) d.current = s.id; d.projects[i] = s; }
      return d;
    }
  } catch (e) { }
  const s = sampleProject(); return { projects: [s], current: s.id, ui: {} };
}
let saveT;
function save() {
  GVER++; if (DB.projects) catMigrate();
  DB.ui = { q: 1, bd: UI.bd, dlv: UI.dlv, darea: UI.darea, cvw: UI.cvw, ceac: UI.ceac, carea: UI.carea, cgr: UI.cgr, cser: UI.cser, geoCol: UI.geoCol, rkv: UI.rkv, rkm: UI.rkm, rkf: UI.rkf, repAdv: UI.repAdv, sideW: UI.sideW, view: UI.view, showCrit: UI.showCrit, showBase: UI.showBase, gridW: UI.gridW, drW: UI.drW };
  $('#saveState').textContent = 'Guardando…';
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    try { localStorage.setItem(STORE, JSON.stringify(DB)); $('#saveState').textContent = 'Copia local ' + new Date().toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }); if (typeof fsAfterSave === 'function') fsAfterSave(); }
    catch (e) { $('#saveState').textContent = 'Error al guardar'; toast('No se pudo guardar la copia de trabajo del navegador. Guarde el proyecto en su archivo (Ctrl+S).'); }
  }, 250);
}
const ALLID = '__all__', ALL = () => P && P.id === ALLID;
function mutate(fn, keepView) {
  if (ALL()) { toast('La vista consolidada es de solo lectura. Elija un proyecto en el árbol (o doble clic en la tarea) para editar.'); render(); return; }
  UNDO.push(JSON.stringify(P)); if (UNDO.length > 100) UNDO.shift(); REDO.length = 0;
  fn(); P.updated = Date.now(); compute(); save(); render(keepView);
}
function swapP(json) { const np = JSON.parse(json); const i = DB.projects.findIndex(p => p.id === P.id); DB.projects[i] = np; P = np; buildCal(); compute(); save(); render(); }
function undo() { if (!UNDO.length) return toast('Nada que deshacer'); REDO.push(JSON.stringify(P)); swapP(UNDO.pop()); }
function redo() { if (!REDO.length) return toast('Nada que rehacer'); UNDO.push(JSON.stringify(P)); swapP(REDO.pop()); }

/* ---------- operaciones de estructura ---------- */
function subtreeEnd(i) { const tasks = T(), lvl = R[tasks[i].id].lvl; let j = i + 1; while (j < tasks.length && R[tasks[j].id].lvl > lvl) j++; return j; }
function idx(id) { return T().findIndex(t => t.id === id); }
function addTask(milestone) {
  if (ALL()) return mutate(() => { });
  let t;
  mutate(() => {
    const sel = UI.sel && byId(UI.sel);
    const base = { start: P.start, milestone: !!milestone, dur: milestone ? 0 : (P.defDur || 3), name: milestone ? 'Nuevo hito' : 'Nueva tarea' };
    if (sel) {
      const r = R[sel.id];
      base.parent = sel.parent; base.start = r.kids.length ? wd(r.es) : (milestone ? endDay(r) : wd(r.ef));
      if (r.kids.length && !sel.collapsed && UI.addInside !== false) { // dentro de la fase seleccionada, al final
        base.parent = sel.id; base.start = wd(r.ef - 1);
      }
      t = newTask(base);
      const i = idx(sel.id); T().splice(subtreeEnd(i), 0, t);
    } else { t = newTask(base); T().push(t); }
    UI.sel = t.id;
  });
  scrollToRow(t.id); editCell(t.id, 'name');
}
function prevSibling(t) { const tasks = T(); for (let i = idx(t.id) - 1; i >= 0; i--) { if (tasks[i].parent === t.parent) return tasks[i]; if (R[tasks[i].id].lvl < R[t.id].lvl) return null; } return null; }
function nextSibling(t) { const tasks = T(); const j = subtreeEnd(idx(t.id)); return tasks[j] && tasks[j].parent === t.parent ? tasks[j] : null; }
function indent() {
  const t = UI.sel && byId(UI.sel); if (!t) return toast('Seleccione una tarea');
  const p = prevSibling(t); if (!p) return toast('No hay una tarea superior a la cual subordinarla');
  mutate(() => { t.parent = p.id; p.collapsed = false; if (!R[p.id].kids.length) { p.res = []; } });
}
function outdent() {
  const t = UI.sel && byId(UI.sel); if (!t || !t.parent) return toast('La tarea ya está en el primer nivel');
  mutate(() => {
    const tasks = T(), i = idx(t.id), j = subtreeEnd(i), block = tasks.splice(i, j - i);
    const pi = idx(t.parent), pe = subtreeEnd(pi);
    t.parent = byId(t.parent).parent; tasks.splice(pe, 0, ...block);
  });
}
function moveRow(dir) {
  const t = UI.sel && byId(UI.sel); if (!t) return;
  const o = dir < 0 ? prevSibling(t) : nextSibling(t); if (!o) return;
  mutate(() => {
    const tasks = T(); const a = dir < 0 ? o : t, b = dir < 0 ? t : o;
    const ai = idx(a.id), ae = subtreeEnd(ai), be = subtreeEnd(ae);
    const A = tasks.slice(ai, ae), B = tasks.slice(ae, be);
    tasks.splice(ai, be - ai, ...B, ...A);
  });
}
function delTasks(id) {
  if (ALL()) return mutate(() => { });
  id = id || UI.sel; const t = byId(id); if (!t) return toast('Seleccione una tarea');
  const r = R[id]; if (r.kids.length && !confirm(`¿Eliminar la fase "${t.name}" y sus ${r.cnt} tareas?`)) return;
  mutate(() => {
    const tasks = T(), i = idx(id), j = subtreeEnd(i), gone = new Set(tasks.slice(i, j).map(x => x.id));
    const vis = visibleRows(); const vi = vis.findIndex(x => x.id === id);
    tasks.splice(i, j - i);
    tasks.forEach(x => x.deps = x.deps.filter(d => !gone.has(d.id)));
    const nx = vis.slice(vi + 1).find(x => !gone.has(x.id)) || vis.slice(0, vi).reverse().find(x => !gone.has(x.id));
    UI.sel = nx ? nx.id : null; if (gone.has(UI.drawer)) UI.drawer = null;
  });
}
const qExec = t => (t.log || []).reduce((s, x) => s + (+x.q || 0), 0);
const fmtQ = v => (Math.round(v * 100) / 100).toLocaleString('es-CO');
function logProgress(t) { const d = todayDay(); t.plog = (t.plog || []).filter(x => x.d !== d); t.plog.push({ d, p: t.progress }); t.plog.sort((a, b) => a.d - b.d); }
function addExec(t, q, d) { // registra cantidad ejecutada (delta) en una fecha y sincroniza el avance
  if (!q) return; (t.log = t.log || []).push({ d: d ?? todayDay(), q: +q }); t.log.sort((a, b) => a.d - b.d); syncQtyProgress(t);
}
function syncQtyProgress(t) { if (+t.qp > 0) { setProgress(t, Math.min(100, qExec(t) / t.qp * 100), true); } }
function setProgress(t, v, fromQty) {
  v = clamp(Math.round(v), 0, 100);
  if (!fromQty && +t.qp > 0) { const want = t.qp * v / 100, d = want - qExec(t); if (Math.abs(d) > 1e-9) { (t.log = t.log || []).push({ d: todayDay(), q: d }); } }
  t.progress = v; logProgress(t);
  t.status = stKey(t.status);
  if (t.progress >= 100) { if (stPre(t.status)) t.status = 'E4'; }
  else if (t.progress > 0 && (stN(t.status) <= 2 || t.status === 'E4')) t.status = 'E3';
  else if (t.progress === 0 && t.status === 'E4') t.status = ST_DEF;
}
function setPredText(t, v) {
  const out = [];
  for (const tok of String(v).split(/[,;]/).map(s => s.trim()).filter(Boolean)) {
    const m = tok.toUpperCase().replace(/\s/g, '').match(/^([\d.]+?)(FS|SS|FF|SF|FC|CC|II|FF)?([+-]\d+)?D?$/);
    if (!m) { toast(`No entiendo "${tok}". Use p. ej. 3, 2.1FS+2, 4SS`); continue; }
    const typ = { FC: 'FS', CC: 'SS', II: 'SS' }[m[2]] || m[2] || 'FS';
    const p = Object.values(R).find(r => r && r.wbs === m[1]); if (!p) { toast(`No existe la tarea ${m[1]}`); continue; }
    const old = t.deps; t.deps = out.slice(); const err = canLink(p.t.id, t.id); t.deps = old;
    if (err) { toast(err); continue; }
    out.push({ id: p.t.id, type: typ, lag: m[3] ? parseInt(m[3]) : 0 });
  }
  t.deps = out;
}
function applyField(id, f, v) {
  mutate(() => {
    const t = byId(id), r = R[id];
    if (f === 'name') t.name = v.trim() || t.name;
    else if (f === 'start') { const d = toDay(v); if (d != null) t.start = snap(d); }
    else if (f === 'end') { const d = toDay(v); if (d != null) { if (t.milestone) t.start = snap(d); else t.dur = Math.max(1, CAL.pre[d + 1 - BASE_DAY] - wi(snap(t.start))); } }
    else if (f === 'dur') { const n = parseFloat(String(v).replace(',', '.')); if (n === 0) { t.milestone = true; t.dur = 0; } else if (n > 0) { t.milestone = false; t.dur = Math.round(n); } }
    else if (f === 'prog') setProgress(t, parseFloat(v) || 0);
    else if (f === 'pred') setPredText(t, v);
    else if (f === 'qp') { t.qp = Math.max(0, parseFloat(String(v).replace(',', '.')) || 0); syncQtyProgress(t); }
    else if (f === 'qe') { const n = parseFloat(String(v).replace(',', '.')); if (!isNaN(n)) { if (!(+t.qp > 0)) toast('Defina primero la cantidad programada para calcular el avance'); addExec(t, n - qExec(t)); } }
  });
}

/* ---------- vista ---------- */
function visibleRows() {
  const f = UI.filter.trim().toLowerCase(); let keep = null;
  if (f) { keep = new Set(); T().forEach(t => { if (t.name.toLowerCase().includes(f) || R[t.id].wbs.startsWith(f)) { let x = t; while (x) { keep.add(x.id); x = x.parent && byId(x.parent); } } }); }
  const out = [];
  for (const t of T()) {
    if (keep) { if (keep.has(t.id)) out.push(t); continue; }
    let p = t.parent, hid = false; while (p) { const pt = byId(p); if (pt.collapsed) { hid = true; break; } p = pt.parent; }
    if (!hid) out.push(t);
  }
  return out;
}
function render(keepView) {
  $('#projName').textContent = ALL() ? (inAll().length === DB.projects.length ? 'Todos los proyectos (consolidado)' : `Consolidado: ${inAll().length} proyectos`) : P.name; renderTree(); if (typeof fsUI === 'function') fsUI();
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.view === UI.view));
  renderToolbar();
  if (UI.view === 'res' || UI.view === 'dash') UI.view = 'kpi'; if (UI.view === 'rcs') UI.view = 'cfgpe';
  const v = UI.view;
  if (v === 'gantt') renderGantt(); else if (v === 'board') renderBoard(); else if (v === 'kpi') renderDashboard(); else if (v === 'rep') renderReports(); else if (v === 'cost') renderCosts(); else if (v === 'geo') renderGeo(); else if (v === 'risk') renderRisk(); else if (CFG_V[v]) renderCfg(CFG_V[v]); else renderDashboard();
  renderDrawer();
}
function uiMut(fn) { if (ALL()) { fn(); compute(); render(); } else mutate(fn); }
function setView(v) { UI.view = v; mountView(); render(); save(); }

/* ---------- barra de herramientas ---------- */
function renderToolbar() {
  const tb = $('#toolbar'), v = UI.view, s = !!UI.sel && !!byId(UI.sel);
  let h = '';
  if (CFG_V[v]) { tb.innerHTML = `<span class="tag" style="background:#e0f2fe;color:#075985">Configuración general · información compartida por todos los proyectos</span>`; $('#drawer').style.top = tb.getBoundingClientRect().bottom + 'px'; return; }
  if (ALL()) h += `<span class="tag" style="background:#e0f2fe;color:#075985">Consolidado · solo lectura</span><span class="sep"></span>`;
  if ((v === 'gantt' || v === 'board') && !ALL()) {
    h += `<button class="tb add" data-a="add">${ic('plus')} Tarea</button><button class="tb" data-a="addms" title="Nuevo hito">${ic('ms')} Hito</button><span class="sep"></span>`;
  }
  if (v === 'gantt' && !ALL()) {
    h += `<button class="tb" data-a="outdent" title="Subir de nivel (Shift+Tab)" ${s ? '' : 'disabled'}>${ic('outdent')}</button>
      <button class="tb" data-a="indent" title="Bajar de nivel / subordinar (Tab)" ${s ? '' : 'disabled'}>${ic('indent')}</button>
      <button class="tb" data-a="up" title="Mover arriba (Alt+↑)" ${s ? '' : 'disabled'}>${ic('up')}</button>
      <button class="tb" data-a="down" title="Mover abajo (Alt+↓)" ${s ? '' : 'disabled'}>${ic('down')}</button>
      <button class="tb" data-a="del" title="Eliminar (Supr)" ${s ? '' : 'disabled'}>${ic('trash')}</button><span class="sep"></span>`;
  }
  h += `<button class="tb" data-a="undo" title="Deshacer (Ctrl+Z)" ${UNDO.length ? '' : 'disabled'}>${ic('undo')}</button>
    <button class="tb" data-a="redo" title="Rehacer (Ctrl+Y)" ${REDO.length ? '' : 'disabled'}>${ic('redo')}</button>`;
  if (v === 'gantt' || v === 'board') h += `<span class="sep"></span><label class="search">${ic('search')}<input id="q" placeholder="Buscar tarea…" value="${esc(UI.filter)}"></label>`;
  if (v === 'gantt') {
    h += `<span class="sep"></span><button class="tb" data-a="expand" title="Expandir todo">${ic('expand')}</button><button class="tb" data-a="collapse" title="Contraer todo">${ic('collapse')}</button>
      <span class="grow"></span>
      <label class="chk" title="Resaltar tareas sin holgura"><input type="checkbox" data-t="showCrit" ${UI.showCrit ? 'checked' : ''}> Crítica</label>
      <label class="chk" title="Mostrar línea base guardada"><input type="checkbox" data-t="showBase" ${UI.showBase ? 'checked' : ''}> Línea base</label>
      <button class="tb" data-a="baseline" title="Guardar o borrar línea base">▾</button>
      <label class="chk" title="Mover automáticamente las tareas sucesoras al cambiar fechas"><input type="checkbox" data-t="auto" ${P.auto ? 'checked' : ''}> Auto</label>
      <span class="sep"></span>
      <div class="seg">${Object.entries(ZOOMS).map(([k, z]) => `<button data-zoom="${k}" class="${P.zoom === k ? 'on' : ''}">${z.l}</button>`).join('')}</div>
      <button class="tb" data-a="today" title="Ir a hoy">${ic('today')}</button>
      <button class="tb" data-a="fit" title="Ajustar el proyecto a la pantalla">${ic('fit')}</button>`;
  }
  if (v === 'geo') h += `<span class="sep"></span><button class="tb" data-a="geofit" title="Ajustar el mapa a las tareas">${ic('fit')} Ajustar</button><span class="grow"></span><button class="btn" data-a="geokml" title="Para Google Earth / Google My Maps">KML</button><button class="btn" data-a="geocsv">Excel (CSV)</button>`;
  tb.innerHTML = h;
  const q = $('#q', tb); if (q) q.oninput = () => { UI.filter = q.value; render(); const n = $('#q'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); };
  const dr = $('#drawer'); dr.style.top = (tb.getBoundingClientRect().bottom) + 'px';
}
function onToolbar(e) {
  const b = e.target.closest('[data-a],[data-zoom],[data-t]'); if (!b) return;
  if (b.dataset.zoom) { P.zoom = b.dataset.zoom; if (ALL()) DB.allZoom = P.zoom; save(); const c = centerDay(); render(); scrollToDay(c, true); return; }
  if (b.dataset.t) {
    if (e.type !== 'change') return;
    const k = b.dataset.t;
    if (k === 'auto') { mutate(() => { P.auto = b.checked; }); toast(P.auto ? 'Auto-programación activada: las sucesoras se ajustan solas' : 'Auto-programación desactivada'); }
    else { UI[k] = b.checked; save(); render(); }
    return;
  }
  if (e.type === 'change') return;
  const a = b.dataset.a;
  ({ add: () => addTask(false), addms: () => addTask(true), indent, outdent, up: () => moveRow(-1), down: () => moveRow(1), del: () => delTasks(),
    undo, redo, today: () => scrollToDay(todayDay(), true), fit: fitProject, baseline: () => baselineMenu(b),
    geofit: geoFit, geokml: geoKML, geocsv: geoCSV,
    expand: () => uiMut(() => T().forEach(t => t.collapsed = false)), collapse: () => uiMut(() => T().forEach(t => { if (R[t.id].kids.length) t.collapsed = true; })) }[a] || (() => { }))();
}

/* ---------- Gantt ---------- */
function mountView() {
  const m = $('#main');
  if (UI.view === 'gantt') {
    m.innerHTML = `<div class="gantt"><div class="grid" id="grid"><div class="g-head" id="ghead"></div><div class="g-body" id="gbody"></div></div>
      <div class="splitter" id="split"></div>
      <div class="chart"><div class="c-head" id="chead"><div class="c-head-in" id="cheadin"></div></div><div class="c-body" id="cbody"><div class="c-canvas" id="ccanvas"></div></div></div></div>`;
    const gb = $('#gbody'), cb = $('#cbody'), ch = $('#chead');
    let lock = false;
    gb.addEventListener('scroll', () => { if (lock) { lock = false; return; } lock = true; cb.scrollTop = gb.scrollTop; });
    cb.addEventListener('scroll', () => { ch.scrollLeft = cb.scrollLeft; if (gb.scrollTop !== cb.scrollTop) { lock = true; gb.scrollTop = cb.scrollTop; } hideTip(); });
    gb.addEventListener('wheel', e => { if (!e.shiftKey) { cb.scrollTop += e.deltaY; e.preventDefault(); } }, { passive: false });
    gb.addEventListener('click', onGridClick); gb.addEventListener('dblclick', onGridDbl);
    cb.addEventListener('pointerdown', onChartDown); cb.addEventListener('dblclick', onChartDbl);
    cb.addEventListener('click', onDepClick);
    $('#split').addEventListener('pointerdown', onSplit);
  } else m.innerHTML = '';
  if (GEO.map) { GEO.map.remove(); GEO.map = null; } GEO.pick = null;
}
function colTpl() { const ws = COLS.map(c => c.k === 'name' ? 'minmax(200px,1fr)' : c.w + 'px'); return ws.join(' '); }
const colMin = () => COLS.reduce((s, c) => s + (c.k === 'name' ? 200 : c.w), 0);
function renderGantt() {
  if (!$('#gbody')) mountView();
  const grid = $('#grid'); const mw = $('#main').clientWidth; grid.style.width = Math.min(UI.gridW, DEV() === 'cel' ? Math.max(150, mw * 0.5) : Math.max(260, mw - 280)) + 'px';
  const tpl = colTpl(); $('#ghead').style.minWidth = $('#gbody').style.minWidth = colMin() + 'px';
  $('#ghead').style.gridTemplateColumns = tpl;
  $('#ghead').innerHTML = COLS.map(c => `<div class="${c.k === 'dur' || c.k === 'prog' ? 'num' : ''}">${c.t}</div>`).join('');
  const rows = visibleRows();
  let g = '';
  for (const t of rows) {
    const r = R[t.id], sum = r.kids.length > 0;
    g += `<div class="row ${UI.sel === t.id ? 'sel' : ''} ${sum ? 'sum' : ''}" data-id="${t.id}" style="grid-template-columns:${tpl}">
      <div class="c wbs">${r.wbs}</div>
      <div class="c name" style="padding-left:${6 + r.lvl * 18}px">${sum ? `<span class="tog" data-tog>${t.collapsed ? '▶' : '▼'}</span>` : '<span class="tog"></span>'}${t.milestone ? '<span class="mi">◆</span>' : ''}<span class="nm" data-f="name" title="${esc(t.name)}">${esc(t.name)}</span><button class="open" data-open title="Detalles">···</button></div>
      <div class="c ${sum ? 'dim' : ''}" data-f="start">${fmtD(startDay(r))}</div>
      <div class="c ${sum ? 'dim' : ''}" data-f="end">${fmtD(endDay(r))}</div>
      <div class="c num ${sum ? 'dim' : ''}" data-f="dur">${t.milestone ? '0' : durOf(r)}d</div>
      <div class="c" data-f="prog"><span class="pbar"><i style="width:${t.progress}%"></i></span>${t.progress}%</div>
      <div class="c num ${sum ? 'dim' : ''}" data-f="qp" title="${esc(r.unit === '*' ? 'Unidades mixtas' : r.unit)}">${r.qp ? fmtQ(r.qp) + (r.unit && r.unit !== '*' ? ' ' + esc(r.unit) : '') : ''}</div>
      <div class="c num ${sum ? 'dim' : ''}" data-f="qe">${r.qp || r.qe ? fmtQ(r.qe) : ''}</div>
      <div class="c ${sum ? 'dim' : ''}" data-f="pred">${esc(predText(t))}</div></div>`;
  }
  g += `<div class="add-row" data-addrow>+ Agregar tarea</div>`;
  $('#gbody').innerHTML = g;
  renderChart(rows);
}
function computeRange() {
  let a = Infinity, b = -Infinity;
  for (const t of T()) { const r = R[t.id]; a = Math.min(a, startDay(r)); b = Math.max(b, endDay(r)); }
  if (P.baseline) for (const k in P.baseline.tasks) { const x = P.baseline.tasks[k]; a = Math.min(a, x.s); b = Math.max(b, x.e); }
  if (!isFinite(a)) { a = P.start; b = P.start + 60; }
  const tdy = todayDay(); a = Math.min(a, tdy); b = Math.max(b, tdy);
  const z = P.zoom, pad = { day: 10, week: 21, month: 60, quarter: 120 }[z];
  a -= pad; b += pad * 3;
  if (z === 'day' || z === 'week') a -= (dow(a) + 6) % 7; else { const [y, m] = ymd(a); a = z === 'month' ? dayOf(y, m, 1) : dayOf(y, Math.floor(m / 3) * 3, 1); }
  const minSpan = Math.ceil(($('#cbody')?.clientWidth || 1200) / ZOOMS[z].ppd) + 7;
  if (b - a < minSpan) b = a + minSpan;
  return { a, b };
}
function unitNext(d, u) {
  const [y, m] = ymd(d);
  if (u === 'day') return d + 1; if (u === 'week') return d - ((dow(d) + 6) % 7) + 7;
  if (u === 'month') return dayOf(y, m + 1, 1); if (u === 'quarter') return dayOf(y, Math.floor(m / 3) * 3 + 3, 1); return dayOf(y + 1, 0, 1);
}
function unitLabel(d, u, top) {
  const [y, m, dd] = ymd(d);
  if (u === 'day') return `${dd}<small>${DOWL[dow(d)]}</small>`;
  if (u === 'week') return `${dd} ${MONTHS[m]}<small>S${isoWeek(d)}</small>`;
  if (u === 'month') return top ? `${MONTHS_L[m]} ${y}` : MONTHS[m];
  if (u === 'quarter') return `T${Math.floor(m / 3) + 1}`;
  return String(y);
}
function renderChart(rows) {
  const z = P.zoom, ppd = ZOOMS[z].ppd; RANGE = computeRange(); const { a, b } = RANGE;
  const W = (b - a) * ppd, H = Math.max(rows.length * RH + RH, ($('#cbody').clientHeight || 400) - 2);
  const units = { day: ['month', 'day'], week: ['month', 'week'], month: ['year', 'month'], quarter: ['year', 'quarter'] }[z];
  const tdy = todayDay();
  let hh = '';
  for (const [li, u] of units.entries()) {
    for (let d = a; d < b;) {
      const n = Math.min(unitNext(d, u), b), x = (d - a) * ppd, w = (n - d) * ppd;
      const cls = li ? 'bot' + (u === 'day' && !CAL.isWork(d) ? ' nwk' : '') + (u === 'day' && d === tdy ? ' tdy' : '') : 't1';
      hh += `<div class="hu ${cls}" style="left:${x}px;width:${w}px">${unitLabel(d, u, li === 0)}</div>`; d = n;
    }
  }
  const hin = $('#cheadin'); hin.style.width = W + 'px'; hin.innerHTML = hh;
  let c = '';
  if (z === 'day' || z === 'week') for (let d = a; d < b; d++) if (!CAL.isWork(d)) c += `<div class="nw" style="left:${(d - a) * ppd}px;width:${ppd}px"></div>`;
  const si = rows.findIndex(t => t.id === UI.sel); if (si >= 0) c += `<div class="rowsel" style="top:${si * RH}px"></div>`;
  if (tdy >= a && tdy < b) c += `<div class="todayl" style="left:${(tdy - a) * ppd + (z === 'day' ? ppd / 2 : 0)}px" title="Hoy"></div>`;
  const pos = {};
  rows.forEach((t, i) => {
    const r = R[t.id], sd = startDay(r), ed = endDay(r), y = i * RH;
    const crit = UI.showCrit && r.crit ? 'crit' : '', sel = UI.sel === t.id ? 'sel' : '';
    const bl = UI.showBase && P.baseline && P.baseline.tasks[t.id];
    if (t.milestone) {
      const cx = (sd - a) * ppd + (ppd >= 20 ? ppd / 2 : 0);
      c += `<div class="bar ms ${crit} ${sel} ${t.progress >= 100 ? 'done' : ''}" data-id="${t.id}" style="left:${cx - 9}px;top:${y + 8}px;--c:#7c3aed"><div class="dot dot-l"></div><div class="dot dot-r"></div></div>`;
      c += `<div class="blabel" style="left:${cx + 16}px;top:${y + 7}px">${esc(t.name)}<small>${fmtL(sd)}</small></div>`;
      pos[t.id] = { l: cx - 2, r: cx + 2, y: y + RH / 2 };
      if (bl) c += `<div class="bl ms" style="left:${(bl.s - a) * ppd + (ppd >= 20 ? ppd / 2 : 0) - 4}px;top:${y + RH - 9}px"></div>`;
      return;
    }
    const x = (sd - a) * ppd, w = Math.max((ed + 1 - sd) * ppd, 6), sum = r.kids.length > 0;
    const col = t.color || (sum ? '#334155' : '#14b8a6');
    if (sum) {
      c += `<div class="bar sum ${sel}" data-id="${t.id}" style="left:${x}px;top:${y + 9}px;width:${w}px;--c:${col}"><div class="prog" style="width:${t.progress}%"></div><div class="dot dot-l"></div><div class="dot dot-r"></div></div>`;
      c += `<div class="blabel" style="left:${x + w + 10}px;top:${y + 5}px;font-weight:600">${esc(t.name)}<small>${t.progress}%</small></div>`;
      pos[t.id] = { l: x, r: x + w, y: y + 15 };
    } else {
      c += `<div class="bar ${crit} ${sel}" data-id="${t.id}" style="left:${x}px;top:${y + 7}px;width:${w}px;--c:${col}"><div class="prog" style="width:${t.progress}%"></div>${w > 44 ? `<span class="pt">${t.progress}%</span>` : ''}
        <div class="h h-l"></div><div class="h h-r"></div><div class="dot dot-l"></div><div class="dot dot-r"></div><div class="h-p" style="left:${t.progress}%"></div></div>`;
      c += `<div class="blabel" style="left:${x + w + 10}px;top:${y + 7}px">${esc(t.name)}</div>`;
      pos[t.id] = { l: x, r: x + w, y: y + RH / 2 };
    }
    if (bl) c += `<div class="bl" style="left:${(bl.s - a) * ppd}px;width:${Math.max((bl.e + 1 - bl.s) * ppd, 3)}px;top:${y + RH - 7}px" title="Línea base: ${fmtD(bl.s)} – ${fmtD(bl.e)}"></div>`;
  });
  // dependencias
  let s = `<defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#94a3b8"/></marker>
    <marker id="arrc" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#e11d48"/></marker></defs>`;
  for (const t of rows) for (const d of t.deps) {
    const A = pos[d.id], B = pos[t.id]; if (!A || !B) continue;
    const sx = d.type[0] === 'F' ? 1 : -1, tS = d.type[1] === 'S';
    const x1 = sx > 0 ? A.r : A.l, y1 = A.y, x2 = tS ? B.l : B.r, y2 = B.y;
    const ex = x1 + sx * 10, nx = x2 + (tS ? -10 : 10), ym = y2 + (y1 < y2 ? -RH / 2 : RH / 2);
    let p;
    if (d.type === 'FF') p = `M${x1} ${y1}H${Math.max(ex, nx)}V${y2}H${x2}`;
    else if (d.type === 'SS') p = `M${x1} ${y1}H${Math.min(ex, nx)}V${y2}H${x2}`;
    else if (d.type === 'FS' && nx >= ex) p = `M${x1} ${y1}H${ex}V${y2}H${x2}`;
    else if (d.type === 'SF' && nx <= ex) p = `M${x1} ${y1}H${ex}V${y2}H${x2}`;
    else p = `M${x1} ${y1}H${ex}V${ym}H${nx}V${y2}H${x2}`;
    const cr = UI.showCrit && R[d.id].crit && R[t.id].crit;
    s += `<path class="hit" d="${p}" data-s="${t.id}" data-p="${d.id}"/><path class="l ${cr ? 'crit' : ''}" d="${p}" marker-end="url(#${cr ? 'arrc' : 'arr'})"/>`;
  }
  s += `<line class="tmp" id="tmpl" x1="0" y1="0" x2="0" y2="0" style="display:none"/>`;
  c += `<svg class="deps" id="deps" width="${W}" height="${H}">${s}</svg>`;
  const cv = $('#ccanvas'); cv.style.width = W + 'px'; cv.style.height = H + 'px'; cv.innerHTML = c;
}
function centerDay() { const cb = $('#cbody'); if (!cb || !RANGE) return todayDay(); return RANGE.a + Math.round((cb.scrollLeft + cb.clientWidth / 2) / ZOOMS[P.zoom].ppd); }
function scrollToDay(d, center) {
  const cb = $('#cbody'); if (!cb || !RANGE) return; const ppd = ZOOMS[P.zoom].ppd;
  cb.scrollLeft = Math.max(0, (d - RANGE.a) * ppd - (center ? cb.clientWidth / 2 : 40));
}
function scrollToRow(id) {
  const cb = $('#cbody'); if (!cb) return; const i = visibleRows().findIndex(t => t.id === id); if (i < 0) return;
  const y = i * RH; if (y < cb.scrollTop) cb.scrollTop = y; else if (y + RH > cb.scrollTop + cb.clientHeight - 20) cb.scrollTop = y - cb.clientHeight + RH * 3;
  const r = R[id]; const x = (startDay(r) - RANGE.a) * ZOOMS[P.zoom].ppd;
  if (x < cb.scrollLeft || x > cb.scrollLeft + cb.clientWidth - 100) cb.scrollLeft = Math.max(0, x - 80);
}
function fitProject() {
  const ts = T(); if (!ts.length) return;
  let a = Infinity, b = -Infinity; ts.forEach(t => { const r = R[t.id]; a = Math.min(a, startDay(r)); b = Math.max(b, endDay(r)); });
  const w = ($('#cbody').clientWidth || 900) - 80, span = b - a + 1;
  P.zoom = Object.keys(ZOOMS).find(k => span * ZOOMS[k].ppd <= w) || 'quarter';
  save(); render(); scrollToDay(a);
}

/* --- grilla: clics y edición --- */
function select(id, scroll) {
  UI.sel = id;
  $$('.row.sel').forEach(r => r.classList.remove('sel')); const row = $(`.row[data-id="${id}"]`); if (row) row.classList.add('sel');
  $$('.bar.sel').forEach(r => r.classList.remove('sel')); const bar = $(`.bar[data-id="${id}"]`); if (bar) bar.classList.add('sel');
  const rs = $('.rowsel'), i = visibleRows().findIndex(t => t.id === id);
  if (rs && i >= 0) rs.style.top = i * RH + 'px'; else if (UI.view === 'gantt' && i >= 0) { const d = document.createElement('div'); d.className = 'rowsel'; d.style.top = i * RH + 'px'; $('#ccanvas').prepend(d); }
  if (UI.drawer && UI.drawer !== id) { UI.drawer = id; renderDrawer(); }
  renderToolbar();
  if (scroll) scrollToRow(id);
}
function onGridClick(e) {
  if (e.target.closest('[data-addrow]')) { UI.sel = null; return addTask(false); }
  const row = e.target.closest('.row'); if (!row) return; const id = row.dataset.id;
  if (e.target.closest('[data-tog]')) { const t = byId(id); t.collapsed = !t.collapsed; save(); render(); return; }
  if (e.target.closest('[data-open]')) { UI.sel = id; openDrawer(id); return; }
  const cell = e.target.closest('[data-f]');
  if (cell && UI.sel === id && cell.dataset.f === 'name' && !ALL()) return editCell(id, 'name');
  select(id);
}
function onGridDbl(e) {
  const row = e.target.closest('.row'); if (!row) return;
  if (ALL()) return openDrawer(row.dataset.id); const cell = e.target.closest('[data-f]');
  if (cell) editCell(row.dataset.id, cell.dataset.f); else openDrawer(row.dataset.id);
}
function editCell(id, f) {
  const cell = $(`.row[data-id="${id}"] [data-f="${f}"]`); if (!cell) return;
  const t = byId(id), r = R[id], sum = r.kids.length > 0;
  if (sum && f !== 'name') return toast('Las fechas, duración y avance de una fase se calculan de sus tareas');
  let val, type = 'text';
  if (f === 'name') val = t.name;
  else if (f === 'start') { val = iso(startDay(r)); type = 'date'; }
  else if (f === 'end') { val = iso(endDay(r)); type = 'date'; }
  else if (f === 'dur') { val = String(durOf(r)); type = 'number'; }
  else if (f === 'prog') { val = String(t.progress); type = 'number'; }
  else if (f === 'pred') val = predText(t);
  else if (f === 'qp') { val = String(+t.qp || 0); type = 'number'; }
  else if (f === 'qe') { val = String(qExec(t)); type = 'number'; }
  const target = f === 'name' ? cell.parentElement : cell;
  const inp = document.createElement('input'); inp.type = type; inp.value = val; inp.className = 'cell-ed';
  if (type === 'number') { inp.min = 0; if (f === 'prog') inp.max = 100; }
  if (f === 'pred') inp.placeholder = 'Ej: 2, 3.1FS+2';
  if (f === 'name') { cell.replaceWith(inp); target.querySelector('.open')?.remove(); } else cell.replaceChildren(inp);
  inp.focus(); if (inp.select) try { inp.select(); } catch (e) { }
  let done = false;
  const commit = ok => { if (done) return; done = true; if (ok && inp.value !== val) applyField(id, f, inp.value); else render(); };
  inp.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') { e.preventDefault(); commit(true); if (f === 'name' && e.ctrlKey) addTask(false); }
    else if (e.key === 'Escape') commit(false);
    else if (e.key === 'Tab') {
      e.preventDefault(); commit(true);
      const ks = ['name', 'start', 'end', 'dur', 'prog', 'qp', 'qe', 'pred'], n = ks[(ks.indexOf(f) + (e.shiftKey ? -1 : 1) + ks.length) % ks.length];
      setTimeout(() => editCell(id, n), 0);
    }
  });
  inp.addEventListener('blur', () => commit(true));
}

/* --- diagrama: arrastrar, redimensionar, avance y vínculos --- */
let DRAG = null;
function chartPt(e) { const r = $('#ccanvas').getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
function onChartDown(e) {
  if (e.button !== 0) return;
  const bar = e.target.closest('.bar');
  if (!bar) {
    if (e.target.closest('path.hit')) return;
    const p = chartPt(e), rows = visibleRows(), t = rows[Math.floor(p.y / RH)]; if (t) select(t.id); return;
  }
  const id = bar.dataset.id, r = R[id], t = r.t, cl = e.target.classList;
  let mode = 'move';
  if (cl.contains('dot')) mode = 'link'; else if (cl.contains('h-l')) mode = 'left'; else if (cl.contains('h-r')) mode = 'right'; else if (cl.contains('h-p')) mode = 'prog';
  if (r.kids.length && mode !== 'link') mode = 'move';
  e.preventDefault();
  bar.setPointerCapture(e.pointerId);
  const ppd = ZOOMS[P.zoom].ppd, p0 = chartPt(e);
  DRAG = { mode, id, bar, x0: e.clientX, moved: false, sd: startDay(r), ed: endDay(r), es: r.es, ef: r.ef, left: bar.offsetLeft, width: bar.offsetWidth, ppd,
    side: cl.contains('dot-l') ? 'S' : 'F', p0 };
  if (mode === 'link') {
    const l = $('#tmpl'), cx = DRAG.side === 'S' ? bar.offsetLeft : bar.offsetLeft + bar.offsetWidth, cy = bar.offsetTop + bar.offsetHeight / 2;
    l.setAttribute('x1', cx); l.setAttribute('y1', cy); l.setAttribute('x2', cx); l.setAttribute('y2', cy); l.style.display = '';
  }
  bar.onpointermove = onChartMove; bar.onpointerup = onChartUp; bar.onpointercancel = onChartUp;
}
function onChartMove(e) {
  const D = DRAG; if (!D) return;
  const dx = e.clientX - D.x0; if (Math.abs(dx) > 3) D.moved = true; if (!D.moved && D.mode !== 'link') return;
  const delta = Math.round(dx / D.ppd), bar = D.bar;
  if (D.mode === 'move') {
    bar.style.left = (D.left + delta * D.ppd) + 'px';
    const ns = snap(D.sd + delta), dur = D.ef - D.es, ne = dur ? wd(wi(ns) + dur - 1) : ns;
    D.val = ns; tip(e, `${fmtL(ns)} → ${fmtL(ne)}`);
  } else if (D.mode === 'left') {
    const ns = Math.min(D.sd + delta, D.ed); bar.style.left = (D.left + (ns - D.sd) * D.ppd) + 'px'; bar.style.width = Math.max(6, (D.ed + 1 - ns) * D.ppd) + 'px';
    D.val = snap(ns); tip(e, `Inicio: ${fmtL(D.val)} · ${Math.max(1, D.ef - wi(D.val))} días`);
  } else if (D.mode === 'right') {
    const ne = Math.max(D.sd, D.ed + delta); bar.style.width = Math.max(6, (ne + 1 - D.sd) * D.ppd) + 'px';
    D.val = Math.max(1, CAL.pre[ne + 1 - BASE_DAY] - D.es); tip(e, `Fin: ${fmtL(wd(D.es + D.val - 1))} · ${D.val} días`);
  } else if (D.mode === 'prog') {
    const rc = bar.getBoundingClientRect(); D.val = clamp(Math.round((e.clientX - rc.left) / rc.width * 100 / 5) * 5, 0, 100);
    $('.prog', bar).style.width = D.val + '%'; $('.h-p', bar).style.left = D.val + '%'; const pt = $('.pt', bar); if (pt) pt.textContent = D.val + '%';
    tip(e, `Avance: ${D.val}%`);
  } else if (D.mode === 'link') {
    const p = chartPt(e), l = $('#tmpl'); l.setAttribute('x2', p.x); l.setAttribute('y2', p.y);
    $$('.blink-target').forEach(x => x.classList.remove('blink-target'));
    const el = document.elementFromPoint(e.clientX, e.clientY), tb = el && el.closest('.bar');
    if (tb && tb.dataset.id !== D.id) { tb.classList.add('blink-target'); const rc = tb.getBoundingClientRect(); const ts = e.clientX < rc.left + rc.width / 2 ? 'S' : 'F'; tip(e, `Vincular: ${DEPT[D.side + ts]} con "${byId(tb.dataset.id).name}"`); }
    else tip(e, 'Suelte sobre otra barra para crear la dependencia');
  }
}
function onChartUp(e) {
  const D = DRAG; DRAG = null; if (!D) return; hideTip();
  D.bar.onpointermove = D.bar.onpointerup = D.bar.onpointercancel = null;
  try { D.bar.releasePointerCapture(e.pointerId); } catch (x) { }
  if (D.mode === 'link') {
    $('#tmpl').style.display = 'none'; $$('.blink-target').forEach(x => x.classList.remove('blink-target'));
    const el = document.elementFromPoint(e.clientX, e.clientY), tb = el && el.closest('.bar');
    if (tb && tb.dataset.id !== D.id) { const rc = tb.getBoundingClientRect(); const ts = e.clientX < rc.left + rc.width / 2 ? 'S' : 'F'; addDep(D.id, tb.dataset.id, D.side + ts); }
    else if (!D.moved) select(D.id);
    return;
  }
  if (!D.moved) { select(D.id); return; }
  if (D.val == null) return render();
  const t = byId(D.id);
  if (D.mode === 'move') {
    if (isSum(D.id)) {
      const shift = wi(D.val) - D.es;
      mutate(() => { const i = idx(D.id), j = subtreeEnd(i); T().slice(i + 1, j).forEach(x => { if (!R[x.id].kids.length) x.start = wd(R[x.id].es + shift); }); });
    } else mutate(() => { t.start = D.val; });
  } else if (D.mode === 'left') mutate(() => { const ef = D.ef; t.start = D.val; t.dur = Math.max(1, ef - wi(D.val)); });
  else if (D.mode === 'right') mutate(() => { t.dur = D.val; });
  else if (D.mode === 'prog') mutate(() => setProgress(t, D.val));
}
function onChartDbl(e) { const bar = e.target.closest('.bar'); if (bar) openDrawer(bar.dataset.id); }
function onDepClick(e) {
  const h = e.target.closest('path.hit'); if (!h) return;
  const s = byId(h.dataset.s), dep = s && s.deps.find(d => d.id === h.dataset.p); if (!dep) return;
  $$('path.l.hl').forEach(x => x.classList.remove('hl')); h.nextElementSibling.classList.add('hl');
  closePop();
  const pop = document.createElement('div'); pop.className = 'pop'; pop.id = 'pop';
  pop.innerHTML = `<div style="font-weight:600;margin-bottom:8px">Dependencia</div>
    <div style="font-size:12px;color:var(--muted);margin-bottom:8px">${esc(R[dep.id].wbs + ' ' + byId(dep.id).name)} → ${esc(R[s.id].wbs + ' ' + s.name)}</div>
    <div class="two"><div class="fld"><label>Tipo</label><select class="in" id="dpT">${Object.entries(DEPT).map(([k, v]) => `<option value="${k}" ${dep.type === k ? 'selected' : ''}>${k} · ${v}</option>`).join('')}</select></div>
    <div class="fld"><label>Desfase (días)</label><input class="in" id="dpL" type="number" value="${dep.lag || 0}"></div></div>
    <div style="display:flex;gap:8px;justify-content:space-between"><button class="btn danger" id="dpD">Eliminar</button><button class="btn primary" id="dpOk">Aplicar</button></div>`;
  document.body.appendChild(pop);
  pop.style.left = Math.min(e.clientX + 10, innerWidth - 270) + 'px'; pop.style.top = Math.min(e.clientY + 10, innerHeight - 220) + 'px';
  const sid = s.id, pid = dep.id;
  $('#dpOk').onclick = () => { const ty = $('#dpT').value, lg = parseInt($('#dpL').value) || 0; closePop(); mutate(() => { const d = byId(sid).deps.find(x => x.id === pid); if (d) { d.type = ty; d.lag = lg; } }); };
  $('#dpD').onclick = () => { closePop(); mutate(() => { const x = byId(sid); x.deps = x.deps.filter(d => d.id !== pid); }); toast('Dependencia eliminada'); };
}
function closePop() { $('#pop')?.remove(); $$('path.l.hl').forEach(x => x.classList.remove('hl')); }
function onSplit(e) {
  const sp = e.currentTarget, x0 = e.clientX, w0 = UI.gridW; sp.classList.add('drag'); sp.setPointerCapture(e.pointerId);
  sp.onpointermove = ev => { UI.gridW = clamp(w0 + ev.clientX - x0, 220, innerWidth - 200); $('#grid').style.width = UI.gridW + 'px'; };
  sp.onpointerup = () => { sp.classList.remove('drag'); sp.onpointermove = sp.onpointerup = null; save(); render(); };
}

/* ---------- panel de detalles ---------- */
function openDrawer(id) {
  if (ALL()) { const t = byId(id); if (!t) return; const src = t._src; if (id === 'prj_' + src) return openProject(src);
    openProject(src); UI.sel = id; UI.drawer = id; render(); scrollToRow(id); toast('Abierto en su proyecto para editar'); return; }
  _openDrawer(id); }
function _openDrawer(id) { UI.drawer = id; if (UI.sel !== id) { UI.sel = id; render(); } else renderDrawer(); }
// panel de detalles acoplado a la izquierda (entre navegación y zona de trabajo); al abrir/cerrar se reajusta el módulo
let drWas = false;
function drLayout(open) {
  const dr = $('#drawer'); dr.style.width = (UI.drW || 380) + 'px'; document.body.classList.toggle('dr-on', open);
  if (open !== drWas) { drWas = open; render(); }
}
function renderDrawer() {
  const dr = $('#drawer'), t = UI.drawer && byId(UI.drawer);
  if (!t) { dr.classList.remove('open'); drLayout(false); return; }
  const r = R[t.id], sum = r.kids.length > 0, bl = P.baseline && P.baseline.tasks[t.id];
  const dis = sum ? 'disabled' : '';
  const others = T().filter(x => x.id !== t.id);
  const sc = dr.querySelector('.dr-b'), keep = sc && dr.dataset.tid === t.id ? sc.scrollTop : 0; dr.dataset.tid = t.id;
  const S = UI.drSec = Object.assign({ cfg: true, ctl: true, rec: true, inf: false }, UI.drSec || {});
  const sec = (k, ttl, sub, html) => `<details class="dsec dsec-${k}" data-sec="${k}" ${S[k] ? 'open' : ''}><summary><span class="dsec-t">${ttl}</span>${sub ? `<small>${sub}</small>` : ''}</summary><div class="dsec-b">${html}</div></details>`;
  dr.innerHTML = `<div class="dr-h"><span class="tag" style="background:${sum ? '#e2e8f0' : t.milestone ? '#ede9fe' : '#ccfbf1'}">${sum ? 'Fase' : t.milestone ? 'Hito' : 'Tarea'} ${r.wbs}</span><span class="ttl">${esc(t.name)}</span><button class="x" data-close title="Cerrar">✕</button></div>
  ${drNavHtml(t)}
  <div class="dr-b">
    ${sec('cfg', 'Configuración inicial', 'datos de planificación', `
    <div class="fld"><label>Nombre</label><input class="in" data-k="name" value="${esc(t.name)}"></div>
    ${sum ? '' : `<div class="fld"><label>Tipo</label><div class="seg"><button data-type="task" class="${t.milestone ? '' : 'on'}">Tarea</button><button data-type="ms" class="${t.milestone ? 'on' : ''}">Hito</button></div></div>`}
    <div class="three">
      <div class="fld"><label>Inicio</label><input class="in" type="date" data-k="start" value="${iso(startDay(r))}" ${dis}></div>
      <div class="fld"><label>Duración (días)</label><input class="in" type="number" min="0" data-k="dur" value="${durOf(r)}" ${dis || (t.milestone ? 'disabled' : '')}></div>
      <div class="fld"><label>Fin</label><input class="in" type="date" data-k="end" value="${iso(endDay(r))}" ${dis}></div>
    </div>
    <div class="two">
      <div class="fld"><label>Prioridad</label><select class="in" data-k="priority">${PRIORITY.map(([k, l]) => `<option value="${k}" ${t.priority === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="fld"><label>Color de la barra</label><div class="sw">${['', ...COLORS].map(c => `<button data-color="${c}" class="${(t.color || '') === c ? 'on' : ''}" style="background:${c || (sum ? '#334155' : '#14b8a6')}" title="${c ? c : 'Predeterminado'}"></button>`).join('')}</div></div>
    </div>
    ${sum ? '' : `<div class="fld"><label>Predecesoras</label><div class="lst">${t.deps.map((d, i) => `<div class="li"><span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${R[d.id].wbs} ${esc(byId(d.id).name)}</span>
      <select class="in" data-dt="${i}" style="width:62px">${Object.keys(DEPT).map(k => `<option ${d.type === k ? 'selected' : ''}>${k}</option>`).join('')}</select>
      <input class="in" type="number" data-dl="${i}" value="${d.lag || 0}" style="width:54px" title="Desfase en días"><button class="x" data-dx="${i}">✕</button></div>`).join('') || '<div class="li" style="color:var(--muted)">Sin predecesoras</div>'}</div>
      <select class="in" data-addpred style="margin-top:6px"><option value="">+ Agregar predecesora…</option>${others.map(x => `<option value="${x.id}">${R[x.id].wbs} ${esc(x.name)}</option>`).join('')}</select></div>
    <div class="fld"><label>Cantidad programada</label><div class="two" style="margin:0">
      <div><input class="in" data-k="unit" value="${esc(t.unit || '')}" placeholder="Unidad (m, und…)" title="Unidad de medida"><small style="color:var(--muted)">Unidad</small></div>
      <div><input class="in" type="number" min="0" step="any" data-k="qp" value="${+t.qp || 0}" title="Cantidad programada"><small style="color:var(--muted)">Programada</small></div></div></div>${geoFld(t)}`}
    ${costCfg(t, r)}`)}
    ${sec('ctl', 'Control de ejecución', `corte ${fmtD(cutDay())}`, `
    <div class="fld"><label>Avance: <b id="pv">${t.progress}%</b></label><input type="range" min="0" max="100" step="5" data-k="prog" value="${t.progress}" ${dis} style="width:100%;accent-color:var(--accent)"></div>
    <div class="fld"><label>Estado</label><select class="in" data-k="status">${STATUS.map(([k, l]) => `<option value="${k}" ${t.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    ${sum ? (r.qp ? `<div class="info" style="margin-bottom:12px"><span>Cantidad programada</span><b>${fmtQ(r.qp)} ${r.unit === '*' ? '(unidades mixtas)' : esc(r.unit)}</b><span>Cantidad ejecutada</span><b>${fmtQ(r.qe)} (${Math.round(r.qe / r.qp * 100)}%)</b></div>` : '') : `
    <div class="fld"><label>Cantidad ejecutada</label><div class="qbar"><span>${fmtQ(qExec(t))} de ${fmtQ(+t.qp || 0)} ${esc(t.unit || '')}</span><b>${+t.qp > 0 ? Math.round(qExec(t) / t.qp * 100) + '%' : 'sin cantidad programada'}</b></div>
      <div class="lst">${(t.log || []).map((x, i) => `<div class="li"><span style="flex:1">${fmtL(x.d)}</span><b>${x.q > 0 ? '+' : ''}${fmtQ(x.q)} ${esc(t.unit || '')}</b><button class="x" data-lx="${i}" title="Eliminar registro">✕</button></div>`).join('') || '<div class="li" style="color:var(--muted)">Sin registros</div>'}</div>
      <div style="display:flex;gap:6px;margin-top:6px"><input class="in" type="date" id="lgD" value="${iso(todayDay())}" style="flex:1"><input class="in" type="number" step="any" id="lgQ" placeholder="Cantidad" style="width:100px"><button class="btn primary" data-lgadd>Registrar</button></div></div>`}
    ${costCtl(t, r)}`)}
    ${sec('rec', 'Recursos', (() => { const rc = t.rec || {}, ne = (rc.eq || []).length, np = (rc.pe || []).length; return r.kids.length ? 'de sus tareas' : `${ne} equipo${ne === 1 ? '' : 's'} · ${np} persona${np === 1 ? '' : 's'}`; })(), rcSec(t, r))}
    ${sec('inf', 'Notas e indicadores', '', `
    <div class="fld"><label>Notas</label><textarea class="in" data-k="notes" placeholder="Descripción, entregables, observaciones…">${esc(t.notes)}</textarea></div>
    <div class="info">
      <span>Costo total (BAC)</span><b>${money(costTot(t.id).bac)}</b>
      <span>Holgura total</span><b>${r.float} días ${r.crit ? '<span class="tag" style="background:#ffe4e6;color:#be123c">Crítica</span>' : ''}</b>
      ${bl ? `<span>Línea base</span><b>${fmtD(bl.s)} – ${fmtD(bl.e)}</b><span>Variación fin</span><b style="color:${wi(endDay(r)) - wi(bl.e) > 0 ? 'var(--crit)' : '#059669'}">${(() => { const v = wi(endDay(r)) - wi(bl.e); return (v > 0 ? '+' : '') + v; })()} días</b>` : ''}
      ${sum ? `<span>Tareas</span><b>${r.done} de ${r.cnt} completadas</b>` : ''}
    </div>${rkDrawer(t)}`)}
    <div style="margin-top:16px;display:flex;justify-content:space-between"><button class="btn danger" data-del>Eliminar</button><button class="btn" data-close>Cerrar</button></div>
  </div>`;
  dr.classList.add('open'); if (keep) dr.querySelector('.dr-b').scrollTop = keep; drLayout(true);
}
/* selector de tarea del panel: cambia de tarea sin salir del módulo activo */
function drNavAll() { const out = [], walk = ids => ids.forEach(id => { out.push(R[id].t); walk(R[id].kids); }); walk(T().filter(t => !t.parent).map(t => t.id)); return out; }
const drTop = t => { let x = t; while (x.parent && byId(x.parent)) x = byId(x.parent); return x.id; };
function drNavList() {
  const N = UI.drNav = Object.assign({ area: '', q: '', leaf: false }, UI.drNav || {}), q = N.q.trim().toLowerCase();
  if (N.area && !byId(N.area)) N.area = '';
  return drNavAll().filter(t => (!N.area || drTop(t) === N.area) && (!N.leaf || !R[t.id].kids.length) && (!q || (R[t.id].wbs + ' ' + t.name).toLowerCase().includes(q)));
}
const drOpt = (x, cur) => `<option value="${x.id}" ${x.id === cur ? 'selected' : ''}>${'\u00a0\u00a0'.repeat(R[x.id].lvl)}${R[x.id].wbs} ${esc(x.name)}</option>`;
function drNavHtml(t) {
  const L = drNavList(), N = UI.drNav, i = L.findIndex(x => x.id === t.id), tops = T().filter(x => !x.parent);
  return `<div class="dr-nav">
    <div class="dn-r"><select class="in" data-dnarea title="Filtrar por fase / área"><option value="">Todas las fases</option>${tops.map(x => `<option value="${x.id}" ${N.area === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
      <label class="chk" title="Mostrar solo tareas (sin fases)"><input type="checkbox" data-dnleaf ${N.leaf ? 'checked' : ''}> Solo tareas</label></div>
    <div class="dn-r"><button class="btn" data-dnstep="-1" title="Tarea anterior" ${i <= 0 ? 'disabled' : ''}>◀</button>
      <input class="in" data-dnq value="${esc(N.q)}" placeholder="Buscar tarea (código o nombre)…">
      <button class="btn" data-dnstep="1" title="Tarea siguiente" ${i < 0 || i >= L.length - 1 ? 'disabled' : ''}>▶</button></div>
    <div class="dn-r"><select class="in" data-dnsel title="Cambiar de tarea">${i < 0 ? `<option value="" selected>— ${R[t.id].wbs} ${esc(t.name)} (fuera del filtro) —</option>` : ''}${L.map(x => drOpt(x, t.id)).join('') || ''}</select><small class="dn-c">${i < 0 ? 0 : i + 1}/${L.length}</small></div>
  </div>`;
}
function drGo(id) {
  if (!id || id === UI.drawer || !byId(id)) return;
  openDrawer(id);
  if (UI.view === 'gantt') scrollToRow(id); else if (UI.view === 'geo' && hasLL(byId(id))) geoFocus(id);
}
function onDrNav(e) {
  const el = e.target, dn = el.closest && el.closest('.dr-nav'); if (!dn) return false;
  const N = UI.drNav, t = byId(UI.drawer);
  if (e.type === 'click') { const b = el.closest('[data-dnstep]'); if (b) { const L = drNavList(), i = L.findIndex(x => x.id === t.id), n = L[i + +b.dataset.dnstep]; if (n) drGo(n.id); } return true; }
  if (e.type === 'input' && el.dataset.dnq != null) { // filtra el desplegable sin redibujar el panel (mantiene el foco)
    N.q = el.value; const L = drNavList(), sel = $('[data-dnsel]', dn), i = L.findIndex(x => x.id === t.id);
    sel.innerHTML = (i < 0 ? `<option value="" selected>— ${L.length ? L.length + ' coincidencia' + (L.length === 1 ? '' : 's') : 'sin coincidencias'} —</option>` : '') + L.map(x => drOpt(x, t.id)).join('');
    $('.dn-c', dn).textContent = (i < 0 ? 0 : i + 1) + '/' + L.length; return true; }
  if (e.type === 'keydown') { if (el.dataset.dnq != null && e.key === 'Enter') { const L = drNavList(); if (L.length) drGo((L.find(x => x.id !== t.id) || L[0]).id); } return true; }
  if (e.type !== 'change') return true;
  if (el.dataset.dnsel != null) { drGo(el.value); return true; }
  if (el.dataset.dnarea != null || el.dataset.dnleaf != null) {
    if (el.dataset.dnarea != null) N.area = el.value; else N.leaf = el.checked;
    const L = drNavList(); if (L.length && !L.some(x => x.id === t.id)) drGo(L[0].id); else renderDrawer(); return true; }
  return true;
}
function onDrawer(e) {
  const el = e.target, id = UI.drawer, t = byId(id); if (!t) return;
  if (onDrNav(e)) return;
  if (onRecDrawer(e, t)) return;
  if (e.type === 'click') {
    if (el.closest('[data-close]')) { UI.drawer = null; renderDrawer(); return; }
    if (el.closest('[data-del]')) return delTasks(id);
    const ty = el.closest('[data-type]'); if (ty) return mutate(() => { t.milestone = ty.dataset.type === 'ms'; if (!t.milestone) t.dur = Math.max(1, t.dur || 1); });
    const c = el.closest('[data-color]'); if (c) return mutate(() => { t.color = c.dataset.color; });
    const lx = el.closest('[data-lx]'); if (lx) return mutate(() => { t.log.splice(+lx.dataset.lx, 1); syncQtyProgress(t); });
    const bx = el.closest('[data-bx]'); if (bx) return mutate(() => { normCosts(t); t.cobros.splice(+bx.dataset.bx, 1); });
    if (el.closest('[data-cbadd]')) { const v = parseM($('#cbV').value), d = toDay($('#cbD').value); if (!(v > 0)) return toast('Escriba el valor cobrado');
      return mutate(() => { normCosts(t); t.cobros.push({ d: d ?? todayDay(), v }); t.cobros.sort((a, b) => (a.d ?? 0) - (b.d ?? 0)); }); }
    if (el.closest('[data-lgadd]')) { const q = parseFloat($('#lgQ').value), d = toDay($('#lgD').value); if (!q) return toast('Escriba la cantidad ejecutada');
      if (!(+t.qp > 0)) toast('Sin cantidad programada: el registro no cambia el avance'); return mutate(() => addExec(t, q, d ?? todayDay())); }
    if (el.closest('[data-geoclr]')) return mutate(() => { t.lat = t.lon = null; });
    const ro = el.closest('[data-rkopen]'); if (ro) { UI.rkv = 'reg'; setView('risk'); return rkEdit(ro.dataset.rkopen); }
    if (el.closest('[data-geomap]')) { setView('geo'); setTimeout(() => geoFocus(t.id), 400); return; }
    const dx = el.closest('[data-dx]'); if (dx) return mutate(() => t.deps.splice(+dx.dataset.dx, 1));
    return;
  }
  if (e.type === 'input' && el.dataset.k === 'prog') { $('#pv').textContent = el.value + '%'; return; }
  if (e.type !== 'change') return;
  if (el.dataset.k) {
    const k = el.dataset.k, v = el.value;
    if (['start', 'end', 'dur', 'prog', 'name'].includes(k)) return applyField(id, k, v);
    return mutate(() => { if (k === 'status') { t.status = v; if (stDone(v) && t.progress < 100) setProgress(t, 100); } else if (k === 'cost') t.cost = +v || 0; else if (k === 'qp') { t.qp = Math.max(0, +v || 0); syncQtyProgress(t); } else t[k] = v; });
  }
  if (el.dataset.geo) return onGeoInput(t, el);
  if (el.dataset.cc) return mutate(() => { normCosts(t); const it = t.costs.find(x => x.cat === el.dataset.cc); if (it) it[el.dataset.cf] = Math.max(0, parseM(el.value)); if (el.dataset.cf === 'ac') logAC(t); });
  if (el.dataset.bi != null) return mutate(() => { normCosts(t); const x = t.cobros[+el.dataset.bi]; if (!x) return; if (el.dataset.bf === 'd') x.d = toDay(el.value) ?? x.d; else x.v = Math.max(0, parseM(el.value)); });
  if (el.dataset.dt != null) return mutate(() => { t.deps[+el.dataset.dt].type = el.value; });
  if (el.dataset.dl != null) return mutate(() => { t.deps[+el.dataset.dl].lag = parseInt(el.value) || 0; });
  if (el.dataset.addpred != null && el.value) return addDep(el.value, id, 'FS');
}

/* ---------- línea base ---------- */
function baselineMenu(btn) {
  openMenu(btn, `<div class="mh">Línea base ${P.baseline ? '· ' + new Date(P.baseline.date).toLocaleDateString('es') : ''}</div>
    <button data-m="bsave">Guardar línea base actual</button>${P.baseline ? '<button data-m="bclear">Borrar línea base</button>' : ''}`);
}
function saveBaseline() {
  if (ALL()) return toast('Guarde la línea base desde cada proyecto');
  if (P.baseline && !confirm('¿Reemplazar la línea base existente?')) return;
  mutate(() => { const tasks = {}; T().forEach(t => { const r = R[t.id]; tasks[t.id] = { s: startDay(r), e: endDay(r) }; }); P.baseline = { date: Date.now(), tasks }; });
  UI.showBase = true; save(); render(); toast('Línea base guardada');
}

/* ---------- tablero (estilo Trello / ClickUp) ---------- */
const BGROUPS = [['ini', 'Inicio', ['E0', 'E1', 'E2']], ['eje', 'Ejecución', ['E3', 'E4', 'E5']], ['rev', 'Revisión y entregas', ['E7', 'E8', 'E9', 'E10', 'E11', 'E12']],
  ['cie', 'Cierre', ['E13', 'E14', 'E15']], ['del', 'Eliminadas', ['E6']]];
const BLANES = [['none', 'Sin carriles'], ['phase', 'Fase'], ['res', 'Recurso'], ['prio', 'Prioridad']];
const BQF = [['late', 'Atrasadas'], ['crit', 'Críticas'], ['hi', 'Prioridad alta'], ['week', 'Esta semana'], ['open', 'Sin terminar'], ['mine', 'Con recursos']];
function bdCfg() { const b = UI.bd = UI.bd || {}; b.lane = b.lane || 'none'; b.dens = b.dens || 'cmf'; b.qf = b.qf || []; b.gc = b.gc || { del: true }; b.cc = b.cc || {}; b.lc = b.lc || {}; b.views = b.views || []; b.rf = b.rf || ''; b.pf = b.pf || ''; return b; }
const bdView = b => ({ lane: b.lane, dens: b.dens, qf: [...b.qf], gc: { ...b.gc }, cc: { ...b.cc }, rf: b.rf, pf: b.pf, filter: UI.filter });
const mnyK = v => { const a = Math.abs(v), s = (P.currency || '$') + ' '; return s + (a >= 1e9 ? (v / 1e9).toFixed(1) + ' mil M' : a >= 1e6 ? (v / 1e6).toFixed(1) + ' M' : a >= 1e3 ? Math.round(v / 1e3) + ' k' : Math.round(v)); };
const topOf = t => { let x = t; while (x.parent && byId(x.parent)) x = byId(x.parent); return x; };
function setStatus(t, st) { // cambia el estado y ajusta el avance de forma coherente
  const n = stN(st); if (stDone(st)) { if (t.progress < 100) setProgress(t, 100); } else if (n <= 2) setProgress(t, 0); else if (n === 3 && t.progress >= 100) setProgress(t, 90); t.status = st;
}
function bdRecs(t) { const rc = t.rec || {}; return [...(rc.pe || []).map(x => ['pe', x]), ...(rc.eq || []).map(x => ['eq', x])]; }
function bdTasks() {
  const b = bdCfg(), f = UI.filter.trim().toLowerCase(), tdy = todayDay(), ws = tdy - (dow(tdy) + 6) % 7, we = ws + 6;
  return T().filter(t => {
    const r = R[t.id]; if (r.kids.length) return false;
    if (f && !(t.name.toLowerCase().includes(f) || String(r.wbs).includes(f))) return false;
    const s = startDay(r), e = endDay(r);
    for (const q of b.qf) {
      if (q === 'late' && !(t.progress < 100 && e < tdy)) return false;
      if (q === 'crit' && !r.crit) return false;
      if (q === 'hi' && !['high', 'urgent'].includes(t.priority)) return false;
      if (q === 'week' && !(s <= we && e >= ws)) return false;
      if (q === 'open' && t.progress >= 100) return false;
      if (q === 'mine' && !bdRecs(t).length) return false;
    }
    if (b.rf && !bdRecs(t).some(([k, x]) => k + ':' + x.c === b.rf)) return false;
    if (b.pf && topOf(t).id !== b.pf) return false;
    return true;
  });
}
function bdLanes(ts) { // [[clave, título, color, tareas]]
  const b = bdCfg();
  if (b.lane === 'phase') { const m = new Map(); ts.forEach(t => { const p = topOf(t); if (!m.has(p.id)) m.set(p.id, [p.id, (p === t ? '' : R[p.id].wbs + ' ') + p.name, p.color || 'var(--accent)', []]); m.get(p.id)[3].push(t); });
    const ix = new Map(T().map((t, i) => [t.id, i])); return [...m.values()].sort((x, y) => ix.get(x[0]) - ix.get(y[0])); }
  if (b.lane === 'prio') return [...PRIORITY].reverse().map(([k, l, c]) => [k, 'Prioridad ' + l.toLowerCase(), c, ts.filter(t => (t.priority || 'normal') === k)]).filter(l => l[3].length);
  if (b.lane === 'res') { const m = new Map(), none = []; ts.forEach(t => { const rs = bdRecs(t); if (!rs.length) none.push(t); rs.forEach(([k, x]) => { const key = k + ':' + x.c; if (!m.has(key)) m.set(key, [key, `${x.c} · ${catName(k, x.c, x.n) || ''}`, k === 'pe' ? '#0ea5e9' : '#f97316', []]); m.get(key)[3].push(t); }); });
    const out = [...m.values()].sort((x, y) => x[0].localeCompare(y[0])); if (none.length) out.push(['__none', 'Sin recursos asignados', '#94a3b8', none]); return out; }
  return [['__all', '', '', ts]];
}
function bdAvatars(t, max) {
  const rs = bdRecs(t); if (!rs.length) return '';
  const av = ([k, x]) => { const n = catName(k, x.c, x.n) || x.c, ini = k === 'pe' ? initials(n) : x.c[0] + (parseInt(x.c.replace(/\D/g, ''), 10) || ''); return `<i class="av ${k}" title="${esc((k === 'pe' ? 'Personal · ' : 'Equipo · ') + x.c + ' · ' + n + ' · ' + rcShL(x.s)[1])}">${esc(ini)}</i>`; };
  return `<span class="avs">${rs.slice(0, max).map(av).join('')}${rs.length > max ? `<i class="av more" title="${rs.slice(max).map(([k, x]) => x.c).join(', ')}">+${rs.length - max}</i>` : ''}</span>`;
}
function bdCard(t) {
  const b = bdCfg(), r = R[t.id], pr = PRIORITY.find(p => p[0] === t.priority) || PRIORITY[1], par = t.parent && byId(t.parent), tdy = todayDay(), s = startDay(r), e = endDay(r);
  const late = t.progress < 100 && e < tdy, done = t.progress >= 100, cmp = b.dens === 'cmp';
  const sh = new Set(bdRecs(t).map(([, x]) => x.s || 'D')), shf = (sh.has('D') || sh.has('DN') ? '<span class="sh d" title="Turno Día 06:00–18:00">☀</span>' : '') + (sh.has('N') || sh.has('DN') ? '<span class="sh n" title="Turno Noche 18:00–06:00">☾</span>' : '');
  const due = done ? '<span class="due ok">✓ Completa</span>' : late ? `<span class="due late">Atrasada ${wi(tdy) - wi(e)} d</span>` : s > tdy ? `<span class="due">Inicia en ${wi(s) - wi(tdy)} d</span>` : `<span class="due">Quedan ${Math.max(0, wi(e) - wi(tdy))} d</span>`;
  const ct = costTot(t.id), cost = ct.bac > 0 ? `<span class="cst ${ct.ac > 0 ? (ct.res >= 0 ? 'pos' : 'neg') : ''}" title="Presupuesto (BAC) ${money(ct.bac)} · Costo real ${money(ct.ac)} · Facturado ${money(ct.fac)} · Resultado ${money(ct.res)}">${mnyK(ct.bac)}</span>` : '';
  const prT = `<span class="pri" style="--p:${pr[2]}" title="Prioridad ${pr[1]}">${pr[1]}</span>`;
  const crit = UI.showCrit && r.crit && !done ? '<span class="crt" title="Ruta crítica (sin holgura)">Crítica</span>' : '';
  return `<div class="bcard${cmp ? ' cmp' : ''}${late ? ' late' : ''}${done ? ' done' : ''}" draggable="${!ALL()}" data-id="${t.id}" style="--c:${t.color || (t.milestone ? '#7c3aed' : stColor(t.status))}">
    ${cmp ? '' : `<div class="bc-top"><code>${esc(r.wbs)}</code>${par ? `<span class="bc-par" title="${esc(par.name)}">${esc(par.name)}</span>` : '<span class="grow"></span>'}<button class="bc-mn" data-bmenu="${t.id}" title="Acciones">⋯</button></div>`}
    <div class="bc-t">${cmp ? `<code>${esc(r.wbs)}</code> ` : ''}${t.milestone ? '◆ ' : ''}${esc(t.name)}</div>
    ${cmp ? `<div class="bc-m"><span class="dt${late ? ' late' : ''}">${fmtD(e)}</span>${prT}${crit}<span class="grow"></span>${bdAvatars(t, 3)}<span class="pc">${t.progress}%</span></div><div class="pbar thin"><i style="width:${t.progress}%"></i></div>`
      : `<div class="bc-m"><span class="dt${late ? ' late' : ''}" title="Inicio – fin">📅 ${fmtD(s)} – ${fmtD(e)}</span>${prT}${crit}${cost}</div>
    <div class="bc-p"><div class="pbar"><i style="width:${t.progress}%"></i></div><span class="pc">${t.progress}%</span></div>
    <div class="bc-f">${due}${shf}<span class="grow"></span>${bdAvatars(t, 4)}</div>`}
  </div>`;
}
const stColor = k => (STATUS.find(s => s[0] === stKey(k)) || STATUS[2])[2];
function bdColOpen(b, k, n) { return b.cc[k] != null ? !b.cc[k] : n > 0; } // por defecto las columnas vacías quedan como franja
function renderBoard() {
  const b = bdCfg(), ts = bdTasks(), lanes = bdLanes(ts), cmp = b.dens === 'cmp', byS = k => ts.filter(t => stKey(t.status) === k);
  const used = new Map(); T().forEach(t => bdRecs(t).forEach(([k, x]) => used.set(k + ':' + x.c, `${x.c} · ${catName(k, x.c, x.n) || ''}`)));
  const phases = T().filter(t => !t.parent && R[t.id].kids.length);
  const lab = k => { const s = STATUS.find(x => x[0] === k); return [s[1].replace(/^E\d+ · /, ''), s[2]]; };
  // columnas visibles (por grupo)
  const cols = []; BGROUPS.forEach(([g, gl, ks]) => { if (b.gc[g]) cols.push({ g, gl, ks, n: ks.reduce((s, k) => s + byS(k).length, 0), gcol: true }); else ks.forEach(k => { const n = byS(k).length; cols.push({ g, k, n, open: bdColOpen(b, k, n) }); }); });
  const W = cmp ? 232 : 272, cw = c => c.gcol ? 112 : !c.open ? 42 : W;
  const tpl = cols.map(c => cw(c) + 'px').join(' ');
  const head = () => {
    let gh = '', ch = '';
    BGROUPS.forEach(([g, gl, ks]) => { const span = b.gc[g] ? 1 : ks.length, n = ks.reduce((s, k) => s + byS(k).length, 0);
      gh += `<div class="bg-h${b.gc[g] ? ' shut' : ''}" style="grid-column:span ${span}" data-bgrp="${g}" title="${b.gc[g] ? 'Desplegar' : 'Plegar'} grupo">${b.gc[g] ? `<span class="tw">▸</span><span class="gl">${gl}</span><span class="n">${n}</span>` : `<span class="tw">▾</span>${gl}<span class="n">${n}</span>`}</div>`; });
    cols.forEach(c => {
      if (c.gcol) { ch += `<div class="bcol-h shut grp" data-bgrp="${c.g}" title="Desplegar grupo"><span class="sk">${c.ks.join(' · ')}</span></div>`; return; }
      const [l, col] = lab(c.k), cs = byS(c.k), pa = cs.length ? Math.round(cs.reduce((s, t) => s + t.progress, 0) / cs.length) : 0, bac = cs.reduce((s, t) => s + costTot(t.id).bac, 0);
      ch += c.open ? `<div class="bcol-h" style="--s:${col}" data-st="${c.k}"><div class="bh1"><i class="dot"></i><b title="${esc(c.k + ' · ' + l)}"><small>${c.k}</small> ${esc(l)}</b><span class="n">${c.n}</span><button class="bh-x" data-bcol="${c.k}" title="Contraer columna">‹</button></div>
        <div class="bh2">${cs.length ? `<span title="Avance medio">${pa}% avance</span>${bac ? `<span title="Presupuesto (BAC) de la columna">${mnyK(bac)}</span>` : ''}` : '<span>Sin tareas</span>'}</div></div>`
        : `<div class="bcol-h shut" style="--s:${col}" data-st="${c.k}" data-bcol="${c.k}" title="${esc(c.k + ' · ' + l)}${c.n ? ' · ' + c.n + ' tareas' : ''} · clic para expandir"><span class="sk"><i class="dot"></i><b>${c.k}</b>${c.n ? `<span class="n">${c.n}</span>` : ''}</span></div>`;
    });
    return `<div class="bd-row bd-gh" style="grid-template-columns:${tpl}">${gh}</div><div class="bd-row bd-ch" style="grid-template-columns:${tpl}">${ch}</div>`;
  };
  const body = lanes.map(([lk, ll, lc, lt]) => {
    const shut = b.lane !== 'none' && b.lc[b.lane + '|' + lk];
    const lh = b.lane === 'none' ? '' : `<div class="lane-h" style="--l:${lc}" data-blane="${esc(lk)}"><span class="tw">${shut ? '▸' : '▾'}</span><i class="dot"></i><b>${esc(ll)}</b><span class="n">${lt.length} tarea${lt.length === 1 ? '' : 's'}</span><span class="pc">${lt.length ? Math.round(lt.reduce((s, t) => s + t.progress, 0) / lt.length) : 0}%</span></div>`;
    if (shut) return lh;
    return lh + `<div class="bd-row lane" data-lane="${esc(lk)}" style="grid-template-columns:${tpl}">${cols.map(c => {
      if (c.gcol) return `<div class="bcell shut"></div>`;
      const cs = lt.filter(t => stKey(t.status) === c.k);
      if (!c.open) return `<div class="bcell shut" data-st="${c.k}">${cs.length ? `<span class="nb">${cs.length}</span>` : ''}</div>`;
      return `<div class="bcell" data-st="${c.k}">${cs.map(bdCard).join('')}${cs.length ? '' : '<div class="bempty">Arrastre aquí</div>'}</div>`;
    }).join('')}</div>`;
  }).join('');
  const seg = (attr, opts, cur) => `<div class="seg">${opts.map(([k, l]) => `<button ${attr}="${k}" class="${cur === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const nf = b.qf.length + (b.rf ? 1 : 0) + (b.pf ? 1 : 0) + (UI.filter ? 1 : 0);
  $('#main').innerHTML = `<div class="bwrap${cmp ? ' cmp' : ''}">
    <div class="bdbar">
      <div class="qf">${BQF.map(([k, l]) => `<button class="qchip${b.qf.includes(k) ? ' on' : ''}" data-bqf="${k}">${l}</button>`).join('')}
        <select class="in sm" data-bsel="rf" title="Filtrar por recurso"><option value="">Recurso: todos</option>${[...used].sort().map(([k, l]) => `<option value="${esc(k)}" ${b.rf === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
        <select class="in sm" data-bsel="pf" title="Filtrar por fase de la EDT"><option value="">Fase: todas</option>${phases.map(p => `<option value="${p.id}" ${b.pf === p.id ? 'selected' : ''}>${esc(R[p.id].wbs + ' ' + p.name)}</option>`).join('')}</select>
        ${nf ? `<button class="link" data-bclr="1">Limpiar filtros (${nf})</button>` : ''}</div>
      <span class="grow"></span>
      <span class="bgrp"><span class="blab">Carriles</span>${seg('data-blanes', BLANES, b.lane)}</span>
      ${seg('data-bdens', [['cmf', 'Cómodo'], ['cmp', 'Compacto']], b.dens)}
      <button class="btn" data-bviews="1" title="Vistas guardadas">★ Vistas ▾</button>
    </div>
    <div class="bd"><div class="bd-in">${head()}${ts.length ? body : `<div class="bnone">No hay tareas que cumplan los filtros.${nf ? ' <button class="link" data-bclr="1">Limpiar filtros</button>' : ''}</div>`}</div></div>
  </div>`;
  const m = $('#main');
  let dragId = null;
  m.ondragstart = e => { const c = e.target.closest('.bcard'); if (!c) return; dragId = c.dataset.id; e.dataTransfer.setData('text/plain', dragId); e.dataTransfer.effectAllowed = 'move'; requestAnimationFrame(() => c.classList.add('dragging')); m.classList.add('is-drag'); };
  m.ondragend = () => { dragId = null; m.classList.remove('is-drag'); $$('.dragging,.over', m).forEach(x => x.classList.remove('dragging', 'over')); };
  m.ondragover = e => { const c = e.target.closest('.bcell[data-st],.bcol-h[data-st]'); if (!c || !dragId) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move';
    const st = c.dataset.st; $$('.over', m).forEach(x => x.dataset.st !== st && x.classList.remove('over')); $$(`[data-st="${st}"]`, m).forEach(x => x.classList.add('over')); };
  m.ondrop = e => { const c = e.target.closest('.bcell[data-st],.bcol-h[data-st]'); $$('.over', m).forEach(x => x.classList.remove('over')); if (!c) return; e.preventDefault();
    const t = byId(e.dataTransfer.getData('text/plain')); if (!t) return; const st = c.dataset.st, lane = c.closest('.lane'), lk = lane && lane.dataset.lane;
    const newPr = b.lane === 'prio' && lk && PRIORITY.some(p => p[0] === lk) && lk !== t.priority ? lk : null;
    if (stKey(t.status) === st && !newPr) return;
    mutate(() => { if (stKey(t.status) !== st) setStatus(t, st); if (newPr) t.priority = newPr; });
    if (!ALL()) toast(`${t.name} → ${st}${newPr ? ' · prioridad ' + PRIORITY.find(p => p[0] === newPr)[1] : ''}`); };
  m.oncontextmenu = e => { const c = e.target.closest('.bcard'); if (!c) return; e.preventDefault(); bdMenu(c.dataset.id, e.clientX, e.clientY); };
  m.onchange = e => { const s = e.target.closest('[data-bsel]'); if (s) { b[s.dataset.bsel] = s.value; save(); renderBoard(); } };
  m.onclick = e => {
    const el = e.target;
    const mn = el.closest('[data-bmenu]'); if (mn) { e.stopPropagation(); const r = mn.getBoundingClientRect(); return bdMenu(mn.dataset.bmenu, r.left, r.bottom + 4); }
    const q = el.closest('[data-bqf]'); if (q) { const k = q.dataset.bqf; b.qf = b.qf.includes(k) ? b.qf.filter(x => x !== k) : [...b.qf, k]; save(); return renderBoard(); }
    if (el.closest('[data-bclr]')) { b.qf = []; b.rf = b.pf = ''; UI.filter = ''; save(); return render(); }
    const ln = el.closest('[data-blanes]'); if (ln) { b.lane = ln.dataset.blanes; save(); return renderBoard(); }
    const dn = el.closest('[data-bdens]'); if (dn) { b.dens = dn.dataset.bdens; save(); return renderBoard(); }
    const vw = el.closest('[data-bviews]'); if (vw) { e.stopPropagation(); return bdViewsMenu(vw); }
    const gr = el.closest('[data-bgrp]'); if (gr) { const g = gr.dataset.bgrp; b.gc[g] = !b.gc[g]; save(); return renderBoard(); }
    const cc = el.closest('[data-bcol]'); if (cc) { const k = cc.dataset.bcol, n = byS(k).length; b.cc[k] = bdColOpen(b, k, n); save(); return renderBoard(); }
    const lh = el.closest('[data-blane]'); if (lh) { const k = b.lane + '|' + lh.dataset.blane; b.lc[k] = !b.lc[k]; save(); return renderBoard(); }
    const c = el.closest('.bcard'); if (c) openDrawer(c.dataset.id);
  };
}
function bdMenu(id, x, y) {
  const t = byId(id); if (!t) return; const cur = stKey(t.status);
  const m = $('#menu');
  m.innerHTML = `<div class="mh">${esc(t.name)}</div><button data-m="bopen:${id}">Abrir detalles</button><button data-m="bgantt:${id}">Ver en Gantt</button>
    <hr><div class="mh">Mover a estado</div><div class="mst">${BGROUPS.map(([g, gl, ks]) => `<div class="mg">${gl}</div>` + ks.map(k => { const s = STATUS.find(z => z[0] === k); return `<button data-m="bst:${id}:${k}" class="${k === cur ? 'on' : ''}"><i class="dot" style="background:${s[2]}"></i>${esc(s[1])}</button>`; }).join('')).join('')}</div>
    <hr><div class="mh">Prioridad</div><div class="mpr">${PRIORITY.map(([k, l, c]) => `<button data-m="bpr:${id}:${k}" class="${(t.priority || 'normal') === k ? 'on' : ''}"><i class="dot" style="background:${c}"></i>${l}</button>`).join('')}</div>`;
  m.classList.add('open', 'bmenu');
  m.style.left = Math.max(8, Math.min(x, innerWidth - m.offsetWidth - 10)) + 'px'; m.style.top = Math.max(8, Math.min(y, innerHeight - m.offsetHeight - 10)) + 'px';
}
function bdViewsMenu(btn) {
  const b = bdCfg();
  openMenu(btn, `<div class="mh">Vistas guardadas</div>${b.views.length ? b.views.map((v, i) => `<div class="mvw"><button data-m="bvw:${i}">★ ${esc(v.n)}</button><button class="x" data-m="bvx:${i}" title="Eliminar vista">✕</button></div>`).join('') : '<div class="mh" style="text-transform:none;font-weight:400">Aún no hay vistas guardadas</div>'}
    <hr><button data-m="bvsave">＋ Guardar vista actual…</button><button data-m="bvreset">Restablecer vista predeterminada</button>`);
}
function bdMenuAct(a) { // acciones del menú del tablero (data-m)
  const b = bdCfg(), [k, id, v] = a.split(':');
  if (k === 'bopen') return openDrawer(id);
  if (k === 'bgantt') return geoToGantt(id);
  if (k === 'bst') { const t = byId(id); if (t && stKey(t.status) !== v) mutate(() => setStatus(t, v)); return; }
  if (k === 'bpr') { const t = byId(id); if (t && t.priority !== v) mutate(() => { t.priority = v; }); return; }
  if (k === 'bvw') { const w = b.views[+id]; if (!w) return; Object.assign(b, JSON.parse(JSON.stringify(w.cfg))); UI.filter = w.cfg.filter || ''; delete b.filter; save(); return render(); }
  if (k === 'bvx') { const w = b.views[+id]; if (w && confirm(`¿Eliminar la vista "${w.n}"?`)) { b.views.splice(+id, 1); save(); } return; }
  if (k === 'bvsave') { const n = (prompt('Nombre de la vista:', 'Mi vista') || '').trim(); if (!n) return; const i = b.views.findIndex(w => w.n === n), cfg = bdView(b); if (i >= 0) b.views[i].cfg = cfg; else b.views.push({ n, cfg }); save(); return toast(`Vista "${n}" guardada`); }
  if (k === 'bvreset') { Object.assign(b, { lane: 'none', dens: 'cmf', qf: [], gc: { del: true }, cc: {}, lc: {}, rf: '', pf: '' }); UI.filter = ''; save(); return render(); }
}

/* ---------- recursos y carga de trabajo ---------- */
function projSpan() { let a = Infinity, b = -Infinity; T().forEach(t => { const r = R[t.id]; a = Math.min(a, startDay(r)); b = Math.max(b, endDay(r)); }); if (!isFinite(a)) { a = P.start; b = P.start + 30; } return { a, b }; }

/* ---------- dashboard: curva S e indicadores de rendimiento ---------- */
// Contexto de cantidades (curva S física) usado por los tableros Estratégico y Operativo.
function dashCtx() {
  const tdy = cutDay(), { a, b } = projSpan();
  // Solo las tareas con cantidad programada construyen la curva S (peso = cantidad programada)
  const leaves = T().filter(t => !R[t.id].kids.length && !t.milestone && +t.qp > 0);
  const mode = 'qty', ws = leaves.map(t => +t.qp);
  const W = ws.reduce((s, x) => s + x, 0) || 1;
  const frac = (es, ef, D) => ef > es ? clamp((wi(D + 1) - es) / (ef - es), 0, 1) : (wi(D + 1) > es ? 1 : 0);
  const exec = (t, D) => clamp((t.log || []).reduce((s, x) => s + (x.d <= D ? +x.q : 0), 0) / t.qp, 0, 1);
  const plan = D => leaves.reduce((s, t, i) => s + ws[i] * frac(R[t.id].es, R[t.id].ef, D), 0) / W * 100;
  const base = P.baseline ? D => leaves.reduce((s, t, i) => { const x = P.baseline.tasks[t.id]; if (!x) return s; return s + ws[i] * frac(wi(snap(x.s)), wi(x.e + 1), D); }, 0) / W * 100 : null;
  const real = D => leaves.reduce((s, t, i) => s + ws[i] * exec(t, D), 0) / W * 100;
  let a2 = Infinity, b2 = -Infinity; leaves.forEach(t => { a2 = Math.min(a2, startDay(R[t.id])); b2 = Math.max(b2, endDay(R[t.id])); (t.log || []).forEach(x => { a2 = Math.min(a2, x.d); b2 = Math.max(b2, x.d); }); });
  if (!isFinite(a2)) { a2 = a; b2 = b; } if (P.baseline) leaves.forEach(t => { const x = P.baseline.tasks[t.id]; if (x) { a2 = Math.min(a2, x.s); b2 = Math.max(b2, x.e); } });
  const series = step => { const pts = []; for (let d = a2 - 1; d < b2; d += step) pts.push(d); pts.push(b2); if (tdy > a2 && tdy < b2 && !pts.includes(tdy)) pts.push(tdy); pts.sort((x, y) => x - y);
    return pts.map(d => ({ d, p: plan(d), b: base ? base(d) : null, e: d <= tdy ? real(d) : null })); };
  const S = series(b2 - a2 > 500 ? 3 : 1), SW = series(7);
  const a0 = Math.min(...leaves.map(t => startDay(R[t.id]))), b0 = Math.max(...leaves.map(t => endDay(R[t.id])));
  return { a0, b0, tdy, a: a2, b: b2, leaves, ws, W, S, SW, plan, base, real, mode };
}
/* ---------- dashboard por nivel: Gerencial (CEO), Estratégico y Operativo ---------- */
const DLVL = [['ceo', 'Gerencial (CEO)', 'Cartera de la firma: rentabilidad, salud de los proyectos, facturación y capacidad'],
  ['est', 'Estratégico', 'Desempeño y pronóstico del proyecto: valor ganado, fases, hitos, ruta crítica y riesgos'],
  ['ope', 'Operativo', 'Ejecución del día y de la semana: agenda, atrasos, recursos en campo, rendimientos y registros']];
const dK = (l, v, s, col) => `<div class="kpi"><div class="k">${l}</div><div class="v" style="${col ? 'color:' + col : ''}">${v}</div><div class="s">${s || ''}</div></div>`;
const dCard = (title, body, extra) => `<div class="db-card${extra ? ' ' + extra : ''}"><h4>${title}</h4>${body}</div>`;
const dPct = v => v == null || !isFinite(v) ? '—' : (Math.round(v * 10) / 10).toLocaleString('es-CO') + '%';
const dHB = (rows, fmt) => { const mx = Math.max(1e-9, ...rows.map(r => Math.abs(r.v))); // barras horizontales [{l, v, c, s}]
  return rows.length ? `<div class="db-hb">${rows.map(r => `<div class="db-hr" ${r.attr || ''}><span title="${esc(r.l)}">${esc(r.l)}</span><div class="db-tr"><i style="width:${Math.abs(r.v) / mx * 100}%;background:${r.c || 'var(--accent)'}"></i></div><b>${fmt ? fmt(r.v) : r.v}</b></div>`).join('')}</div>` : '<div class="empty">Sin datos</div>'; };
const dPR = (l, plan, real, sub, attr) => `<div class="db-pr${l ? '' : ' nl'}" ${attr || ''}>${l ? `<span title="${esc(l)}">${esc(l)}</span>` : ''}<div class="db-pb"><i class="p" style="width:${clamp(plan, 0, 100)}%"></i><i class="r" style="width:${clamp(real, 0, 100)}%;background:${real + 2 < plan ? 'var(--crit)' : '#059669'}"></i></div><b>${Math.round(real)}% <small>/ ${Math.round(plan)}%</small></b>${sub ? `<em>${sub}</em>` : ''}</div>`;
const dLight = h => `<i class="db-sem ${h}" title="${{ g: 'En control', a: 'En observación', r: 'En riesgo', x: 'Terminado' }[h]}"></i>`;
function dHealth(o) { if (o.prog >= 100) return 'x'; const s = o.spi, c = o.cpi;
  if ((s != null && s < 0.9) || (c != null && c < 0.9) || (o.ac > 0 && o.res < 0 && o.prog > 50)) return 'r';
  if ((s != null && s < 0.97) || (c != null && c < 1) || o.late || (o.rk && o.rk.E)) return 'a'; return 'g'; }
function dProj(cut) { // indicadores del proyecto activo (P/R ya calculados)
  const ts = T(), leaves = ts.filter(t => !R[t.id].kids.length), roots = ts.filter(t => !t.parent);
  const W = leaves.reduce((s, t) => s + R[t.id].w, 0);
  const prog = W ? leaves.reduce((s, t) => s + R[t.id].pw, 0) / W * 100 : (leaves.length ? leaves.filter(t => t.progress >= 100).length / leaves.length * 100 : 0);
  const plan = W ? leaves.reduce((s, t) => s + R[t.id].w * planFrac(t, cut), 0) / W * 100 : 0;
  const k = { bac: 0, pv: 0, ev: 0, ac: 0, fac: 0, res: 0 }; roots.forEach(t => { const x = costTot(t.id, cut); for (const f in k) k[f] += x[f]; });
  let a = Infinity, b = -Infinity; ts.forEach(t => { const r = R[t.id]; a = Math.min(a, startDay(r)); b = Math.max(b, endDay(r)); }); if (!isFinite(a)) a = b = cut;
  const live = leaves.filter(t => t.status !== 'E6');
  const late = live.filter(t => t.progress < 100 && endDay(R[t.id]) < cut);
  const blEnd = P.baseline && Object.keys(P.baseline.tasks).length ? Math.max(...Object.values(P.baseline.tasks).map(x => x.e)) : null;
  const spi = k.pv > 0 ? k.ev / k.pv : plan > 0 ? prog / plan : null, cpi = k.ac > 0 ? k.ev / k.ac : null;
  const durW = wi(b + 1) - wi(a), spiP = plan > 0 ? prog / plan : null;
  const fin = prog >= 100 ? null : spiP && spiP > 0.05 && cut >= a ? wd(wi(a) + Math.round(durW / Math.min(spiP, 5)) - 1) : b;
  return { ts, leaves, live, roots, prog, plan, ...k, a, b, late, blEnd, varE: blEnd != null ? wi(b) - wi(blEnd) : null, spi, cpi, fin, crit: live.filter(t => R[t.id].crit && t.progress < 100) };
}
function dPortfolio(cut, ids, area) {
  const cur = P, out = [];
  DB.projects.forEach((q0, qi) => { if (!ids.includes(q0.id)) return; const q = P = dScope(q0, area); buildCal(); compute(); const o = dProj(cut); dPts(q0);
    const stg = {}; o.live.forEach(t => { const g = (BGROUPS.find(g => g[2].includes(t.status)) || BGROUPS[0])[0]; const c = costTot(t.id, cut); stg[g] = (stg[g] || 0) + (c.bac || 0); });
    const cob = []; q.tasks.forEach(t => (t.cobros || []).forEach(c => cob.push(c)));
    out.push({ id: q.id, name: q.name, col: RCOLORS[qi % RCOLORS.length], prog: o.prog, plan: o.plan, bac: o.bac, pv: o.pv, ev: o.ev, ac: o.ac, fac: o.fac, res: o.res, spi: o.spi, cpi: o.cpi,
      a: o.a, b: o.b, fin: o.fin, varE: o.varE, late: o.late.length, n: o.live.length, stg, cob, rk: rkSum(rkDB(q0).items.map(it => ({ it, p: q0 })).filter(x => !area || rkPhase(x.it, x.p) === area), cut) });
  });
    P = cur; if (P) { buildCal(); compute(); }
  out.forEach(o => o.h = dHealth(o));
  return out;
}
function dScope(proj, area) { // copia del proyecto con solo las tareas del área (fase principal) elegida
  if (!area) return proj;
  const c = JSON.parse(JSON.stringify(proj)), by = {}; c.tasks.forEach(t => by[t.id] = t);
  const isPrj = id => String(id).startsWith('prj_'), areaOf = t => { let x = t; while (x.parent && by[x.parent] && !isPrj(x.parent)) x = by[x.parent]; return x; };
  const keep = new Set(c.tasks.filter(t => !isPrj(t.id) && areaOf(t).name === area).map(t => t.id));
  c.tasks.forEach(t => { if (isPrj(t.id) && c.tasks.some(x => x.parent === t.id && keep.has(x.id))) keep.add(t.id); });
  c.tasks = c.tasks.filter(t => keep.has(t.id)); c.auto = false; return c;
}
function dAreas(ids) { // áreas = fases principales de los proyectos del alcance
  const n = new Set(); DB.projects.forEach(p => { if (ids.includes(p.id)) p.tasks.forEach(t => { if (!t.parent && t.name) n.add(t.name.trim()); }); }); return [...n];
}
let DPTS = []; // puntos de exploración para el mapa del tablero
function dPts(src) { T().forEach(t => { if (!hasLL(t) || !isGeo(t)) return; const c = geoCat(t), st = STATUS.find(s => s[0] === t.status) || STATUS[0], ps = src || (t._src ? DB.projects.find(p => p.id === t._src) : null);
  DPTS.push({ id: t.id, n: t.name, lat: t.lat, lon: t.lon, col: c[3], cat: c[1], st: st[1], pr: t.progress, prj: ps ? ps.name : P.name, pid: ps ? ps.id : P.id }); }); }
const DBM = { map: null };
function dMapBox() { return `<div class="db-card db-mapc"><h4>Ubicación de las exploraciones <small>${DPTS.length} punto${DPTS.length === 1 ? '' : 's'}</small></h4><div class="db-map" id="dbMap">${DPTS.length ? '<div class="geo-msg">Cargando cartografía…</div>' : '<div class="geo-msg">Sin exploraciones con coordenadas. Ubíquelas en el módulo GeoEspacial o en el panel de detalles.</div>'}</div>
  <div class="db-leg">${GEO_CATS.map(g => `<span><i style="background:${g[3]};border-radius:50%"></i>${g[1]} <b>${DPTS.filter(p => p.cat === g[1]).length}</b></span>`).join('')}</div></div>`; }
function dDrawMap() {
  const el = $('#dbMap'); if (!el || !DPTS.length) return;
  loadLeaflet().then(() => { if (!document.body.contains(el)) return; el.innerHTML = '';
    const map = DBM.map = L.map(el, { zoomControl: true, attributionControl: false, worldCopyJump: true }).setView([4.6, -74.08], 6);
    const B = geoBases(), bk = B[DB.geoBase] ? DB.geoBase : 'Calles'; B[bk].addTo(map); L.control.layers(B, null, { position: 'topright', collapsed: true }).addTo(map);
    map.on('baselayerchange', e => { DB.geoBase = e.name; save(); });
    const g = L.featureGroup().addTo(map);
    DPTS.forEach(p => L.circleMarker([p.lat, p.lon], { radius: 7, color: '#fff', weight: 2, fillColor: p.col, fillOpacity: .95 })
      .bindTooltip(`<b>${esc(p.n)}</b><br>${p.cat} · ${esc(p.prj)}<br>${esc(p.st)} · ${p.pr}%`, { direction: 'top', offset: [0, -6] })
      .on('click', () => { if (p.pid === P.id || ALL()) { if (byId(p.id)) openDrawer(p.id); } else { UI.sel = p.id; openProject(p.pid); if (byId(p.id)) openDrawer(p.id); } }).addTo(g));
    setTimeout(() => { if (!DBM.map) return; map.invalidateSize(); const b = g.getBounds(); if (b.isValid()) map.fitBounds(b.pad(0.2), { maxZoom: 14 }); }, 30);
  }).catch(() => { el.innerHTML = '<div class="geo-msg">No se pudo cargar el mapa (requiere internet para la cartografía).</div>'; });
}
function dCapacity(day) { // personal y equipos del catálogo ocupados en el día (cualquier turno)
  const G = gOcc(), C = catDB(), r = {};
  ['pe', 'eq'].forEach(kind => { const act = C[kind].filter(x => !x.off); let busy = 0, over = 0;
    act.forEach(x => { const o = G.M[rcKey(kind, x.c)] || {}, ld = Math.max(0, ...['D', 'N'].map(s => rcSum(o[day + s] || []))); if (ld > 0) busy++; if (ld > 100) over++; });
    r[kind] = { tot: act.length, busy, over }; });
  return r;
}
function renderDashboard() {
  const lv = DLVL.some(x => x[0] === UI.dlv) ? UI.dlv : (UI.dlv = 'ceo'), L = DLVL.find(x => x[0] === lv), cut = cutDay();
  const ids = ALL() ? inAll() : [P.id], areas = dAreas(ids); if (UI.darea && !areas.includes(UI.darea)) UI.darea = '';
  const area = UI.darea || '', real = P; let body, SC = null; DPTS = [];
  if (DBM.map) { DBM.map.remove(); DBM.map = null; }
  try {
    if (lv === 'ceo') body = dbCeo(cut, ids, area);
    else { if (area) { P = dScope(real, area); buildCal(); compute(); } dPts(); SC = dashCtx(); body = lv === 'est' ? dbEst(cut) : dbOpe(cut); }
  } catch (err) { console.error(err); body = `<div class="empty">No fue posible calcular el tablero: ${esc(err.message)}</div>`; }
  if (P !== real) { P = real; buildCal(); compute(); }
  const scope = ALL() ? (ids.length === DB.projects.length ? `Todos los proyectos (${ids.length})` : `Consolidado de ${ids.length} proyectos`) : P.name;
  $('#main').innerHTML = `<div class="page db">
    <div class="db-top"><div class="db-sel" role="tablist" aria-label="Tipo de tablero">${DLVL.map(([k, l]) => `<button data-dlv="${k}" class="${k === lv ? 'on' : ''}" role="tab" aria-selected="${k === lv}">${l}</button>`).join('')}</div>
      <label class="db-f">Proyecto <select class="in" data-dprjsel><option value="${ALLID}" ${ALL() ? 'selected' : ''}>Todos los proyectos</option>${DB.projects.map(p => `<option value="${p.id}" ${!ALL() && p.id === P.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
      <label class="db-f">Área <select class="in" data-dareasel><option value="">Todas las áreas</option>${areas.map(a => `<option value="${esc(a)}" ${a === area ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></label>
      <span class="grow"></span>${cutInput()}</div>
    <div class="db-hd"><h2>Tablero ${L[1]} · ${esc(scope)}${area ? ' · ' + esc(area) : ''}</h2><span>${L[2]}</span></div>
    ${body}</div>`;
  const m = $('#main'); m.oninput = null;
  m.onchange = e => { if (onCutChange(e)) return; const el = e.target;
    if (el.dataset.dprjsel != null) { if (el.value === ALLID) { DB.allSel = null; return openAll(); } return openProject(el.value); }
    if (el.dataset.dareasel != null) { UI.darea = el.value; save(); return render(); } };
  m.onclick = e => {
    if (e.target.closest('[data-cutreset]')) { P.cut = null; save(); return render(); }
    const b = e.target.closest('[data-dlv]'); if (b) { UI.dlv = b.dataset.dlv; save(); return render(); }
    const rk = e.target.closest('[data-rkid]'); if (rk) { const pid = rk.dataset.rkp; if (ALL() || pid !== P.id) openProject(pid); UI.rkv = 'reg'; setView('risk'); return rkEdit(rk.dataset.rkid); }
    const p = e.target.closest('[data-dprj]'); if (p) { UI.dlv = 'est'; return openProject(p.dataset.dprj); }
    if (e.target.closest('[data-gorisk]')) { e.preventDefault(); UI.rkv = 'mat'; return setView('risk'); }
    const t = e.target.closest('[data-id]'); if (t && byId(t.dataset.id)) openDrawer(t.dataset.id);
  };
  const svg = $('#scurve'); if (svg) {
    const C = SC || dashCtx();
    svg.onmousemove = e => { const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 1000; const g = svg._geo; if (!g) return;
      const d = Math.round(g.a + (x - g.L) / g.k); if (d < g.a || d > g.b) return hideTip();
      const pt = C.S.reduce((q, s) => s.d <= d ? s : q, C.S[0]), p = pt.p, bb = pt.b, ex = pt.e;
      const ln = $('#scur'); ln.setAttribute('x1', g.X(d)); ln.setAttribute('x2', g.X(d)); ln.style.display = '';
      tip(e, `${fmtL(d)} · Programado ${p.toFixed(1)}%` + (bb != null ? ` · Línea base ${bb.toFixed(1)}%` : '') + (ex != null ? ` · Ejecutado ${ex.toFixed(1)}%` : '')); };
    svg.onmouseleave = () => { hideTip(); $('#scur').style.display = 'none'; };
    const L0 = 50, w = 1000 - L0 - 20, k = w / Math.max(1, C.b - C.a + 1);
    svg._geo = { a: C.a, b: C.b, L: L0, k, X: d => L0 + (d - C.a + 1) * k };
  }
  dDrawMap();
}

/* --- Gerencial (CEO): cartera de la firma --- */
function dbCeo(cut, ids, area) {
  const PF = dPortfolio(cut, ids, area), act = PF.filter(o => o.prog < 100), S = f => PF.reduce((s, o) => s + (o[f] || 0), 0);
  const bac = S('bac'), pv = S('pv'), ev = S('ev'), ac = S('ac'), fac = S('fac'), res = fac - ac;
  const cpi = ac ? ev / ac : null, spi = pv ? ev / pv : null, mg = fac ? res / fac * 100 : null;
  const S2 = f => PF.reduce((s, o) => s + (o.rk[f] || 0), 0);
  const risk = PF.filter(o => o.h === 'r').length, obs = PF.filter(o => o.h === 'a').length, cap = dCapacity(cut);
  const pctCap = c => c.tot ? Math.round(c.busy / c.tot * 100) : null;
  // facturación mensual (últimos 12 meses hasta el corte)
  const [cy, cm] = ymd(cut), months = []; for (let i = 11; i >= 0; i--) { let y = cy, mo = cm - i; while (mo < 0) { mo += 12; y--; } months.push({ y, m: mo, v: 0 }); }
  PF.forEach(o => o.cob.forEach(c => { if (c.d == null || c.d > cut) return; const [y, mo] = ymd(c.d), x = months.find(z => z.y === y && z.m === mo); if (x) x.v += +c.v || 0; }));
  const mx = Math.max(1, ...months.map(z => z.v)), ytd = months.filter(z => z.y === cy).reduce((s, z) => s + z.v, 0);
  const bars = `<div class="db-col">${months.map(z => `<div title="${MONTHS_L[z.m]} ${z.y}: ${money(z.v)}"><i style="height:${z.v / mx * 100}%"></i><span>${MONTHS[z.m]}</span></div>`).join('')}</div>`;
  const stgT = {}; BGROUPS.filter(g => g[0] !== 'del').forEach(g => stgT[g[0]] = PF.reduce((s, o) => s + (o.stg[g[0]] || 0), 0));
  const stgTot = Object.values(stgT).reduce((s, v) => s + v, 0), SC = { ini: '#94a3b8', eje: '#3b82f6', rev: '#f59e0b', cie: '#10b981' };
  const stack = stgTot ? `<div class="db-stack">${BGROUPS.filter(g => stgT[g[0]]).map(g => `<i style="width:${stgT[g[0]] / stgTot * 100}%;background:${SC[g[0]]}" title="${g[1]}: ${money(stgT[g[0]])}"></i>`).join('')}</div>
    <div class="db-leg">${BGROUPS.filter(g => g[0] !== 'del').map(g => `<span><i style="background:${SC[g[0]]}"></i>${g[1]} <b>${money(stgT[g[0]])}</b> <small>${stgTot ? Math.round(stgT[g[0]] / stgTot * 100) : 0}%</small></span>`).join('')}</div>` : '<div class="empty">Registre presupuestos (BAC) en las tareas para ver la cartera por etapa.</div>';
  const top = PF.slice().sort((x, y) => y.fac - x.fac);
  return `<div class="db-hero"><div class="kpis">
      ${dK('Proyectos activos', `${act.length} <small>/ ${PF.length}</small>`, `${risk} en riesgo · ${obs} en observación`, risk ? 'var(--crit)' : '')}
      ${dK('Cartera (BAC)', money(bac), 'presupuesto total de costos')}
      ${dK('Facturación acumulada', money(fac), `${money(ytd)} en ${cy}`)}
      ${dK('Costo real (AC)', money(ac), `${bac ? Math.round(ac / bac * 100) : 0}% del BAC ejecutado`)}
      ${dK('Resultado', money(res), mg == null ? 'facturación − AC' : `margen ${dPct(mg)} sobre facturación`, cVar(res))}
      ${dK('CPI cartera', fIdx(cpi), cpi == null ? 'sin costo real' : cpi < 1 ? 'eficiencia en costos baja' : 'eficiente en costos', cIdx(cpi))}
      ${dK('SPI cartera', fIdx(spi), spi == null ? 'sin valor planificado' : spi < 1 ? 'avance por debajo del plan' : 'según o mejor que el plan', cIdx(spi))}
      ${(() => { const E = S2('E'), A = S2('A'), ov = S2('over'); return dK('Riesgos de la cartera', `${E} <small>extremos</small> · ${A} <small>altos</small>`, `${ov} fuera del nivel aceptable · ${S2('lateA')} acciones vencidas`, E ? 'var(--crit)' : A ? '#ea580c' : '#059669'); })()}
      ${dK('Capacidad ocupada', pctCap(cap.pe) == null ? '—' : pctCap(cap.pe) + '%', `personal ${cap.pe.busy}/${cap.pe.tot} · equipos ${cap.eq.busy}/${cap.eq.tot}${cap.pe.over ? ` · ${cap.pe.over} sobreasignados` : ''}`, cap.pe.over ? 'var(--crit)' : '')}
    </div>${dMapBox()}</div>
    <div class="db-grid">
      ${dCard('Salud de la cartera <small>clic en un proyecto para ver su tablero estratégico</small>', `<div class="wl-wrap"><table class="tbl db-t"><thead><tr><th></th><th>Proyecto</th><th>Avance real / prog.</th><th class="num">SPI</th><th class="num">CPI</th><th class="num">BAC</th><th class="num">Facturación</th><th class="num">Resultado</th><th>Fin previsto</th><th class="num">Atrasadas</th><th title="Riesgos residuales extremos y altos (ISO 31000)">Riesgos E / A</th></tr></thead><tbody>
        ${PF.map(o => `<tr data-dprj="${o.id}" class="db-link"><td>${dLight(o.h)}</td><td><b>${esc(o.name)}</b></td><td style="min-width:170px">${dPR('', o.plan, o.prog)}</td><td class="num" style="color:${cIdx(o.spi)}">${fIdx(o.spi)}</td><td class="num" style="color:${cIdx(o.cpi)}">${fIdx(o.cpi)}</td>
          <td class="num">${money(o.bac)}</td><td class="num">${money(o.fac)}</td><td class="num" style="color:${cVar(o.res)}">${o.fac || o.ac ? money(o.res) : '—'}</td><td>${o.fin ? fmtL(o.fin) : 'Terminado'}${o.varE ? ` <small style="color:${o.varE > 0 ? 'var(--crit)' : '#059669'}">${o.varE > 0 ? '+' : ''}${o.varE} d LB</small>` : ''}</td><td class="num" style="color:${o.late ? 'var(--crit)' : ''}">${o.late}</td><td>${rkPills(o.rk)}</td></tr>`).join('')}
      </tbody></table></div><div class="db-leg">${dLight('g')}En control ${dLight('a')}En observación ${dLight('r')}En riesgo (SPI o CPI &lt; 0,90 o pérdida) ${dLight('x')}Terminado · un riesgo extremo activo pasa el proyecto a observación</div>`, 'w2')}
      ${dCard('Exposición al riesgo por proyecto <small>ISO 31000 · nivel residual de los riesgos activos</small>', rkCeoCard(PF), 'w2')}
      ${dCard('Facturación mensual · últimos 12 meses', bars)}
      ${dCard('Facturación vs. costo real por proyecto', top.some(o => o.fac || o.ac) ? `<div class="db-dual">${top.map(o => { const m2 = Math.max(1, ...top.map(z => Math.max(z.fac, z.ac)));
        return `<div class="db-hr" data-dprj="${o.id}"><span title="${esc(o.name)}">${esc(o.name)}</span><div><div class="db-tr"><i style="width:${o.fac / m2 * 100}%;background:#10b981"></i></div><div class="db-tr"><i style="width:${o.ac / m2 * 100}%;background:#f97316"></i></div></div><b style="color:${cVar(o.res)}">${money(o.res)}</b></div>`; }).join('')}</div>
        <div class="db-leg"><span><i style="background:#10b981"></i>Facturación</span><span><i style="background:#f97316"></i>Costo real (AC)</span><span>Cifra: resultado</span></div>` : '<div class="empty">Sin facturación ni costos registrados</div>')}
      ${dCard('Cartera por etapa (BAC según estado de las tareas)', stack)}
      ${dCard('Avance por proyecto', dHB(PF.map(o => ({ l: o.name, v: Math.round(o.prog), c: o.col, attr: `data-dprj="${o.id}"` })), v => v + '%'))}
    </div>`;
}

/* --- Estratégico: desempeño y pronóstico del proyecto --- */
function dbEst(cut) {
  const o = dProj(cut), X = evmIdx(o), eac = o.cpi ? o.bac / o.cpi : o.bac, etc = Math.max(0, eac - o.ac), vac = o.bac - eac;
  const tcpi = o.bac - o.ac > 0 ? (o.bac - o.ev) / (o.bac - o.ac) : null, tdy = cut;
  // curva de valor planificado con EV y AC al corte
  let evm;
  if (o.bac > 0) {
    const a = o.a, b = Math.max(o.b, cut), pts = [], st = Math.max(1, Math.round((b - a) / 120));
    for (let d = a - 1; d <= b; d += st) pts.push(d); if (pts[pts.length - 1] !== b) pts.push(b);
    const pvAt = d => o.roots.reduce((s, t) => s + costTot(t.id, d).pv, 0), ser = pts.map(d => [d, pvAt(d)]);
    const top = Math.max(o.bac, eac, o.ac) * 1.08, L0 = 70, Rr = 20, Tp = 14, B = 30, w = 1000 - L0 - Rr, h = 280 - Tp - B;
    const Xd = d => L0 + (d - a + 1) / Math.max(1, b - a + 1) * w, Y = v => Tp + h - v / top * h;
    let g = ''; for (let i = 0; i <= 4; i++) { const v = top / 4 * i; g += `<line x1="${L0}" x2="${L0 + w}" y1="${Y(v)}" y2="${Y(v)}" style="stroke:var(--line)"/><text x="${L0 - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="10" style="fill:var(--muted)">${(P.currency || '$')} ${Math.round(v / 1e6 * 10) / 10 >= 0.1 ? (Math.round(v / 1e6 * 10) / 10).toLocaleString('es-CO') + ' M' : Math.round(v).toLocaleString('es-CO')}</text>`; }
    for (let d = a, i = 0; d <= b; d = unitNext(d, 'month'), i++) { const [y, mo] = ymd(d); if (d > a && i % Math.max(1, Math.ceil((b - a) / 360)) === 0) g += `<text x="${Xd(d) + 2}" y="${Tp + h + 16}" font-size="10" style="fill:var(--muted)">${MONTHS[mo]} ${String(y).slice(2)}</text>`; }
    const cx = Xd(Math.min(cut, b));
    evm = `<svg viewBox="0 0 1000 280" style="width:100%;height:auto;display:block">${g}
      <line x1="${L0}" x2="${L0 + w}" y1="${Y(o.bac)}" y2="${Y(o.bac)}" stroke="#64748b" stroke-dasharray="6 4"/><text x="${L0 + 4}" y="${Y(o.bac) - 4}" font-size="11" fill="#64748b">BAC ${money(o.bac)}</text>
      ${Math.abs(eac - o.bac) > 0.5 ? `<line x1="${L0}" x2="${L0 + w}" y1="${Y(eac)}" y2="${Y(eac)}" stroke="${eac > o.bac ? '#e11d48' : '#059669'}" stroke-dasharray="2 3"/><text x="${L0 + w - 4}" y="${Y(eac) - 4}" text-anchor="end" font-size="11" fill="${eac > o.bac ? '#e11d48' : '#059669'}">EAC ${money(eac)}</text>` : ''}
      <path d="M${ser.map(([d, v]) => `${Xd(d).toFixed(1)} ${Y(v).toFixed(1)}`).join('L')}" fill="none" stroke="#0d9488" stroke-width="2.5"/>
      <line x1="${cx}" x2="${cx}" y1="${Tp}" y2="${Tp + h}" stroke="#f97316" stroke-dasharray="4 3"/>
      <circle cx="${cx}" cy="${Y(o.pv)}" r="5" fill="#0d9488"/><circle cx="${cx}" cy="${Y(o.ev)}" r="6" fill="#3b82f6"/><circle cx="${cx}" cy="${Y(o.ac)}" r="6" fill="#f97316" stroke="#fff" stroke-width="1.5"/></svg>
      <div class="db-leg"><span><i style="background:#0d9488"></i>PV planificado ${money(o.pv)}</span><span><i style="background:#3b82f6"></i>EV ganado ${money(o.ev)}</span><span><i style="background:#f97316"></i>AC real ${money(o.ac)}</span><span>Corte ${fmtL(cut)}</span></div>`;
  } else evm = '<div class="empty">Registre el presupuesto (BAC) por categoría en las tareas para ver el valor ganado y el pronóstico.</div>';
  // fases: programado vs real
  const ph = o.roots.map(t => { const r = R[t.id], lv = []; const walk = x => { const rx = R[x]; if (rx.kids.length) rx.kids.forEach(walk); else lv.push(rx.t); }; walk(t.id);
    const W = lv.reduce((s, x) => s + R[x.id].w, 0), pl = W ? lv.reduce((s, x) => s + R[x.id].w * planFrac(x, cut), 0) / W * 100 : 0;
    return dPR(`${r.wbs} ${t.name}`, pl, t.progress, `${fmtD(startDay(r))} – ${fmtD(endDay(r))}`, `data-id="${t.id}"`); }).join('');
  // costos por categoría
  const cat = {}; COSTC.forEach(([c]) => cat[c] = { bac: 0, ac: 0 }); o.roots.forEach(t => { const k = costTot(t.id, cut); COSTC.forEach(([c]) => { cat[c].bac += k.cat[c].bac; cat[c].ac += k.cat[c].ac; }); });
  const cm = Math.max(1, ...COSTC.map(([c]) => Math.max(cat[c].bac, cat[c].ac)));
  const cats = COSTC.some(([c]) => cat[c].bac || cat[c].ac) ? `<div class="db-dual">${COSTC.map(([c, l, col]) => `<div class="db-hr"><span><i class="cdot" style="background:${col}"></i>${l}</span><div><div class="db-tr"><i style="width:${cat[c].bac / cm * 100}%;background:${col};opacity:.45"></i></div><div class="db-tr"><i style="width:${cat[c].ac / cm * 100}%;background:${cat[c].ac > cat[c].bac ? 'var(--crit)' : col}"></i></div></div><b>${cat[c].bac ? Math.round(cat[c].ac / cat[c].bac * 100) + '%' : '—'}</b></div>`).join('')}</div>
    <div class="db-leg"><span><i style="background:#94a3b8;opacity:.5"></i>BAC</span><span><i style="background:#64748b"></i>AC</span><span>Cifra: % del BAC gastado</span></div>` : '<div class="empty">Sin costos registrados</div>';
  // hitos
  const ms = o.live.filter(t => t.milestone).sort((x, y) => R[x.id].es - R[y.id].es);
  const hit = ms.length ? `<div class="db-ms">${ms.map(t => { const d = startDay(R[t.id]), ok = t.progress >= 100, bl = P.baseline && P.baseline.tasks[t.id], vv = bl ? wi(d) - wi(bl.s) : 0;
    return `<div data-id="${t.id}" class="${ok ? 'ok' : d < tdy ? 'late' : ''}"><b>◆</b><span>${esc(t.name)}</span><small>${fmtL(d)}${vv ? ` · <em style="color:${vv > 0 ? 'var(--crit)' : '#059669'}">${vv > 0 ? '+' : ''}${vv} d LB</em>` : ''}</small><span class="tag" style="${ok ? 'background:#d1fae5;color:#065f46' : d < tdy ? 'background:#ffe4e6;color:#be123c' : 'background:#e0f2fe;color:#075985'}">${ok ? 'Cumplido' : d < tdy ? 'Vencido' : `En ${wi(d) - wi(tdy)} d háb.`}</span></div>`; }).join('')}</div>` : '<div class="empty">Sin hitos definidos</div>';
  // riesgos
  const delayed = P.baseline ? o.live.filter(t => { const x = P.baseline.tasks[t.id]; return x && wi(endDay(R[t.id])) > wi(x.e); }).length : null;
  let over = 0; try { const G = gOcc(); o.live.forEach(t => { if (!t.rec) return; const days = rcTaskDays(t); ['eq', 'pe'].forEach(kind => (t.rec[kind] || []).forEach(x => { if (rcBusy(kind, x.c, days, rcShs(x.s), null, 0).length) over++; })); }); } catch (e) { over = 0; }
  const rk = (l, v, s, bad) => `<div class="db-rk ${bad ? 'bad' : ''}"><b>${v}</b><span>${l}</span><small>${s}</small></div>`;
  const risks = `<div class="db-rks">${rk('Tareas atrasadas', o.late.length, 'fin vencido sin terminar', o.late.length)}${rk('Críticas pendientes', o.crit.length, 'sin holgura', o.crit.length > 0 && o.spi != null && o.spi < 1)}
    ${rk('Retrasadas vs. LB', delayed == null ? '—' : delayed, delayed == null ? 'sin línea base' : 'fin posterior a la LB', delayed)}${rk('Asignaciones en conflicto', over, 'recursos sobreasignados', over)}</div>
    ${o.crit.length ? `<table class="tbl db-t"><thead><tr><th>Ruta crítica pendiente</th><th>Fin</th><th class="num">Avance</th></tr></thead><tbody>${o.crit.sort((x, y) => R[x.id].es - R[y.id].es).slice(0, 8).map(t => `<tr data-id="${t.id}" class="db-link"><td>${R[t.id].wbs} ${esc(t.name)}</td><td>${fmtD(endDay(R[t.id]))}</td><td class="num">${t.progress}%</td></tr>`).join('')}</tbody></table>` : ''}`;
  const C = dashCtx();
  return `<div class="db-hero"><div class="kpis">
      ${dK('Avance real', dPct(o.prog), `programado ${dPct(o.plan)}`, o.prog + 2 < o.plan ? 'var(--crit)' : '#059669')}
      ${dK('Fin programado', fmtL(o.b), o.varE == null ? 'sin línea base' : `${o.varE > 0 ? '+' : ''}${o.varE} d háb. vs. línea base`, o.varE > 0 ? 'var(--crit)' : '')}
      ${dK('Fin proyectado', o.fin ? fmtL(o.fin) : 'Terminado', 'según ritmo de avance (SPI físico)', o.fin && o.fin > o.b ? 'var(--crit)' : '#059669')}
      ${dK('SPI / CPI', `${fIdx(o.spi)} / ${fIdx(o.cpi)}`, 'cronograma / costos', (o.spi != null && o.spi < 1) || (o.cpi != null && o.cpi < 1) ? 'var(--crit)' : '#059669')}
      ${dK('EAC · costo estimado final', money(eac), `BAC ${money(o.bac)} / CPI`)}
      ${dK('VAC = BAC − EAC', money(vac), vac < -0.5 ? 'sobrecosto proyectado' : 'dentro del presupuesto', cVar(vac))}
      ${dK('ETC · por gastar', money(etc), 'EAC − AC')}
      ${dK('TCPI', fIdx(tcpi), tcpi == null ? '' : tcpi > 1.1 ? 'eficiencia requerida difícil de lograr' : 'eficiencia requerida para cumplir BAC', tcpi != null && tcpi > 1.1 ? 'var(--crit)' : '')}
      ${dK('Resultado', money(o.res), `facturación ${money(o.fac)} − AC`, cVar(o.res))}
      ${(() => { const k = rkSum(rkDScope(), cut); return dK('Riesgos E / A', `${k.E} / ${k.A}`, k.n ? `${k.over} fuera del nivel aceptable · exposición ${k.exp}` : 'sin riesgos registrados', k.E ? 'var(--crit)' : k.A ? '#ea580c' : '#059669'); })()}
    </div>${dMapBox()}</div>
    <div class="db-grid">
      ${dCard('Valor ganado y pronóstico de costo', evm, 'w2')}
      ${dCard('Avance por fase <small>real vs. programado al corte</small>', ph || '<div class="empty">Sin fases</div>')}
      ${dCard('Ejecución presupuestal por categoría', cats)}
      ${dCard('Hitos', hit)}
      ${dCard('Riesgos y ruta crítica', risks)}
      ${dCard('Riesgos ISO 31000 <small>matriz residual, principales riesgos y tratamiento · clic para abrir</small>', rkDash(cut), 'w2')}
      ${C.leaves.length ? dCard('Curva S física (cantidades)', dwSCurve(C).replace(/^<h3>[^<]*<\/h3>/, ''), 'w2') : ''}
    </div>`;
}

/* --- Operativo: ejecución diaria y semanal --- */
function dbOpe(cut) {
  const o = dProj(cut), d0 = cut, d7 = cut + 7, d14 = cut + 14, lv = o.live.filter(t => !t.milestone);
  const run = lv.filter(t => startDay(R[t.id]) <= d0 && endDay(R[t.id]) >= d0 && t.progress < 100);
  const starts = lv.filter(t => startDay(R[t.id]) > d0 && startDay(R[t.id]) <= d7);
  const ends = lv.filter(t => endDay(R[t.id]) >= d0 && endDay(R[t.id]) <= d7 && t.progress < 100);
  const msn = o.live.filter(t => t.milestone && t.progress < 100 && startDay(R[t.id]) >= d0 && startDay(R[t.id]) <= d14);
  const logs = []; o.leaves.forEach(t => (t.log || []).forEach(x => { if (x.d <= d0 && x.d > d0 - 7) logs.push({ t, d: x.d, q: +x.q }); })); logs.sort((x, y) => y.d - x.d);
  // recursos en campo hoy (este proyecto)
  const rec = []; run.concat(lv.filter(t => t.progress >= 100 && startDay(R[t.id]) <= d0 && endDay(R[t.id]) >= d0)).forEach(t => { if (!t.rec || !CAL.isWork(d0)) return;
    ['pe', 'eq'].forEach(kind => (t.rec[kind] || []).forEach(x => { const it = catFind(kind, x.c); rec.push({ kind, c: x.c, n: it ? it.n : x.n, s: x.s, f: kind === 'pe' ? rcF(x) : null, t }); })); });
  const nPe = new Set(rec.filter(r => r.kind === 'pe').map(r => r.c)).size, nEq = new Set(rec.filter(r => r.kind === 'eq').map(r => r.c)).size;
  const resC = t => t.rec ? ['pe', 'eq'].flatMap(k => (t.rec[k] || []).map(x => `<code class="db-c">${esc(x.c)}</code>`)).join(' ') : '';
  const stc = s => { const S = STATUS.find(x => x[0] === s) || STATUS[2]; return `<span class="tag" style="background:${S[2]}22;color:${S[2]}">${esc(S[1])}</span>`; };
  // agenda de 14 días
  const ag = lv.filter(t => t.progress < 100 && startDay(R[t.id]) <= d14 && endDay(R[t.id]) >= d0 - 0).sort((x, y) => startDay(R[x.id]) - startDay(R[y.id]));
  const lateDays = t => wi(cut) - wi(endDay(R[t.id]) + 1) + 1;
  const agenda = ag.length ? `<div class="wl-wrap" style="max-height:340px"><table class="tbl db-t"><thead><tr><th>Tarea</th><th>Inicio</th><th>Fin</th><th class="num">Avance</th><th>Estado</th><th>Recursos</th></tr></thead><tbody>${ag.map(t => { const r = R[t.id], now = startDay(r) <= d0;
    return `<tr data-id="${t.id}" class="db-link"><td>${now ? '<i class="db-dot"></i>' : ''}${r.wbs} ${esc(t.name)}</td><td>${fmtD(startDay(r))}</td><td style="${endDay(r) <= d7 ? 'font-weight:600' : ''}">${fmtD(endDay(r))}</td><td class="num">${t.progress}%</td><td>${stc(t.status)}</td><td>${resC(t)}</td></tr>`; }).join('')}</tbody></table></div>` : '<div class="empty">Nada programado en los próximos 14 días</div>';
  const late = o.late.slice().sort((x, y) => endDay(R[x.id]) - endDay(R[y.id]));
  const lateT = late.length ? `<table class="tbl db-t"><thead><tr><th>Tarea</th><th>Fin previsto</th><th class="num">Días háb. de atraso</th><th class="num">Avance</th></tr></thead><tbody>${late.slice(0, 12).map(t => `<tr data-id="${t.id}" class="db-link"><td>${R[t.id].wbs} ${esc(t.name)}</td><td>${fmtD(endDay(R[t.id]))}</td><td class="num" style="color:var(--crit);font-weight:600">${lateDays(t)}</td><td class="num">${t.progress}%</td></tr>`).join('')}</tbody></table>` : '<div class="empty" style="color:#059669">Sin tareas atrasadas</div>';
  const recT = rec.length ? `<table class="tbl db-t"><thead><tr><th>Código</th><th>Nombre</th><th>Turno</th><th class="num">Dedic.</th><th>Tarea</th></tr></thead><tbody>${rec.map(r => `<tr data-id="${r.t.id}" class="db-link"><td><code class="db-c" style="--c:${rcKind(r.kind, r.c.slice(0, 3))[2]}">${esc(r.c)}</code></td><td>${esc(r.n || '')}</td><td>${rcShL(r.s)[1]}</td><td class="num">${r.f == null ? '' : r.f + '%'}</td><td>${R[r.t.id].wbs} ${esc(r.t.name)}</td></tr>`).join('')}</tbody></table>` : `<div class="empty">${CAL.isWork(d0) ? 'Sin recursos asignados a tareas en curso' : 'Día no laborable'}</div>`;
  const stCnt = STATUS.map(([k, l, c]) => ({ l, v: o.leaves.filter(t => t.status === k).length, c })).filter(x => x.v);
  const logT = logs.length ? `<table class="tbl db-t"><thead><tr><th>Fecha</th><th>Tarea</th><th class="num">Cantidad</th></tr></thead><tbody>${logs.slice(0, 12).map(x => `<tr data-id="${x.t.id}" class="db-link"><td>${fmtD(x.d)}</td><td>${R[x.t.id].wbs} ${esc(x.t.name)}</td><td class="num">${fmtQ(x.q)} ${esc(x.t.unit || '')}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Sin registros de ejecución en los últimos 7 días</div>';
  const C = dashCtx();
  return `<div class="db-hero"><div class="kpis">
      ${dK('En ejecución hoy', run.length, fmtL(d0))}
      ${dK('Inician en 7 días', starts.length, 'próxima semana')}
      ${dK('Terminan en 7 días', ends.length, 'sin terminar aún', ends.length ? '#f97316' : '')}
      ${dK('Atrasadas', o.late.length, 'fin vencido sin terminar', o.late.length ? 'var(--crit)' : '#059669')}
      ${dK('Personal en campo', nPe, 'hoy, en este proyecto')}
      ${dK('Equipos en campo', nEq, 'hoy, en este proyecto')}
      ${dK('Hitos en 14 días', msn.length, msn.length ? msn.map(t => t.name).slice(0, 2).join(' · ') : 'ninguno próximo')}
      ${dK('Registros en 7 días', logs.length, 'cantidades ejecutadas reportadas')}
      ${(() => { const k = rkSum(rkDScope(), cut); return dK('Acciones de riesgo', `${k.lateA} <small>vencidas</small> · ${k.weekA} <small>en 7 d</small>`, `${k.revW} revisiones de riesgo en 7 días`, k.lateA ? 'var(--crit)' : ''); })()}
    </div>${dMapBox()}</div>
    <div class="db-grid">
      ${dCard('Agenda de los próximos 14 días <small>● en curso · fin en negrita si vence esta semana</small>', agenda, 'w2')}
      ${dCard('Tareas atrasadas', lateT)}
      ${dCard('Recursos en campo hoy', recT)}
      ${dCard('Tareas por estado', dHB(stCnt))}
      ${dCard('Registro de ejecución · últimos 7 días', logT)}
      ${dCard('Riesgos de las tareas en curso y próximas <small>controles a verificar en campo</small>', rkOpeTasks(run.concat(starts)))}
      ${dCard('Riesgos · acciones y revisiones de la semana', rkOpeWeek(cut), 'w2')}
    </div>
    <h3>Avance físico (cantidades) <small style="color:var(--muted);font-weight:400">${C.leaves.length} tareas con cantidad programada</small></h3>
    ${C.leaves.length ? [dwKpis, dwPeriods, dwYield].map(f => f(C)).join('') : '<div class="empty">Ninguna tarea tiene cantidad programada. Defínala en la columna "Cant. prog." del Gantt o en el panel de detalles de la tarea.</div>'}`;
}

function dwKpis(C) {
  const t = C.tdy, p = C.plan(t), e = C.real(t), bb = C.base ? C.base(t) : null, spi = p > 0 ? e / p : null;
  const a = C.a0, b = C.b0, durW = wi(b + 1) - wi(a);
  const proj = spi && spi > 0 && e < 100 ? wd(wi(a) + Math.round(durW / Math.min(spi, 5)) - 1) : null;
  const k = (l, v, s, col) => `<div class="kpi"><div class="k">${l}</div><div class="v" style="${col ? 'color:' + col : ''}">${v}</div><div class="s">${s || ''}</div></div>`;
  return `<div class="kpis" style="margin-top:12px">
    ${k(P.cut ? 'Programado al corte' : 'Programado a hoy', p.toFixed(1) + '%', fmtL(t))}
    ${k(P.cut ? 'Ejecutado al corte' : 'Ejecutado a hoy', e.toFixed(1) + '%', 'según cantidades ejecutadas', e + 0.05 < p ? 'var(--crit)' : '#059669')}
    ${k('Desviación', (e - p >= 0 ? '+' : '') + (e - p).toFixed(1) + ' pp', 'ejecutado − programado', e - p < -0.05 ? 'var(--crit)' : '#059669')}
    ${k('SPI físico', spi == null ? '—' : spi.toFixed(2), 'índice de desempeño del cronograma', spi != null && spi < 0.95 ? 'var(--crit)' : spi != null ? '#059669' : '')}
    ${bb != null ? k('Línea base a hoy', bb.toFixed(1) + '%', 'programación original') : ''}
    ${k('Fin proyectado', proj ? fmtL(proj) : e >= 100 ? 'Terminado' : '—', proj ? `programado: ${fmtL(b)}` : 'según SPI actual', proj && proj > b ? 'var(--crit)' : '')}
  </div>`;
}
function dwSCurve(C) {
  const L = 50, Rr = 20, Tp = 20, B = 40, w = 1000 - L - Rr, h = 340 - Tp - B, k = w / Math.max(1, C.b - C.a + 1);
  const X = d => L + (d - C.a + 1) * k, Y = v => Tp + h - v / 100 * h;
  const path = key => { const ps = C.S.filter(s => s[key] != null); return ps.length ? 'M' + ps.map(s => `${X(s.d).toFixed(1)} ${Y(s[key]).toFixed(1)}`).join('L') : ''; };
  let g = '';
  for (let v = 0; v <= 100; v += 20) g += `<line x1="${L}" x2="${L + w}" y1="${Y(v)}" y2="${Y(v)}" style="stroke:var(--line)"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end" font-size="11" style="fill:var(--muted)">${v}%</text>`;
  const step = (C.b - C.a) > 400 ? 3 : 1;
  for (let d = C.a, i = 0; d <= C.b; d = unitNext(d, 'month'), i++) { const [y, m] = ymd(d); if (d > C.a && i % step === 0) g += `<line x1="${X(d)}" x2="${X(d)}" y1="${Tp}" y2="${Tp + h}" style="stroke:var(--line-2)"/><text x="${X(d) + 3}" y="${Tp + h + 16}" font-size="11" style="fill:var(--muted)">${MONTHS[m]} ${String(y).slice(2)}</text>`; }
  if (C.tdy >= C.a && C.tdy <= C.b) g += `<line x1="${X(C.tdy)}" x2="${X(C.tdy)}" y1="${Tp}" y2="${Tp + h}" stroke="#f97316" stroke-dasharray="4 3"/><text x="${X(C.tdy) + 4}" y="${Tp + 12}" font-size="11" fill="#f97316">${P.cut ? 'Corte' : 'Hoy'}</text>`;
  const lg = (c, l, dash) => `<span style="display:inline-flex;align-items:center;gap:6px;margin-right:16px"><svg width="26" height="8"><line x1="0" y1="4" x2="26" y2="4" stroke="${c}" stroke-width="3" ${dash ? 'stroke-dasharray="5 3"' : ''}/></svg>${l}</span>`;
  return `<h3>Curva S de ejecución</h3><div style="background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px 14px">
    <div style="font-size:12px;color:var(--text2);margin-bottom:6px">${lg('#0d9488', 'Programado')}${C.base ? lg('#94a3b8', 'Línea base', 1) : ''}${lg('#f97316', 'Ejecutado')}</div>
    <svg id="scurve" viewBox="0 0 1000 340" style="width:100%;height:auto;display:block">${g}
      ${C.base ? `<path d="${path('b')}" fill="none" stroke="#94a3b8" stroke-width="2" stroke-dasharray="6 4"/>` : ''}
      <path d="${path('p')}" fill="none" stroke="#0d9488" stroke-width="2.5"/>
      <path d="${path('e')}" fill="none" stroke="#f97316" stroke-width="3"/>
      ${C.SW.filter(s => s.e != null).map(s => `<circle cx="${X(s.d)}" cy="${Y(s.e)}" r="3" fill="#f97316"/>`).join('')}
      <line id="scur" x1="0" x2="0" y1="${Tp}" y2="${Tp + h}" stroke-width="1" style="display:none;stroke:var(--text)"/></svg>
    <div style="font-size:12px;color:var(--muted);margin-top:6px">Programado: cantidad programada de cada tarea repartida uniformemente en sus días laborables. Ejecutado: cantidades registradas en su fecha de ejecución. Solo cuentan las tareas con cantidad programada (${C.leaves.length}); el % es sobre la cantidad total programada.${C.base ? '' : ' Guarde una línea base en el Gantt para comparar con la programación original.'}</div></div>`;
}
function dwPeriods(C) {
  const rows = C.SW.filter(s => s.d >= C.a); let pp = 0, pe = 0;
  return `<h3>Avance por semana</h3><div class="wl-wrap" style="max-height:320px"><table class="tbl" style="border:0;width:100%"><thead><tr><th>Corte</th><th>Prog. semana</th><th>Prog. acumulado</th>${C.base ? '<th>Línea base acum.</th>' : ''}<th>Ejec. semana</th><th>Ejec. acumulado</th><th>Desviación</th></tr></thead><tbody>
    ${rows.map(s => { const dp = s.p - pp, de = s.e != null ? s.e - pe : null; pp = s.p; if (s.e != null) pe = s.e;
      return `<tr style="${s.d === C.tdy ? 'background:#fff7ed;font-weight:600' : ''}"><td>${fmtL(s.d)}${s.d === C.tdy ? (P.cut ? ' (corte)' : ' (hoy)') : ''}</td><td>${dp.toFixed(1)}%</td><td>${s.p.toFixed(1)}%</td>${C.base ? `<td>${s.b.toFixed(1)}%</td>` : ''}<td>${de == null ? '' : de.toFixed(1) + '%'}</td><td>${s.e == null ? '' : s.e.toFixed(1) + '%'}</td>
      <td style="color:${s.e != null && s.e - s.p < -0.05 ? 'var(--crit)' : '#059669'}">${s.e == null ? '' : (s.e - s.p >= 0 ? '+' : '') + (s.e - s.p).toFixed(1) + ' pp'}</td></tr>`; }).join('')}</tbody></table></div>`;
}
function dwYield(C) {
  const ts = C.leaves.filter(t => +t.qp > 0);
  if (!ts.length) return `<h3>Rendimientos por tarea</h3><div class="empty" style="background:var(--panel);border:1px solid var(--line);border-radius:12px">Defina la cantidad programada de las tareas (columna "Cant. prog." o panel de detalles) para ver rendimientos.</div>`;
  return `<h3>Rendimientos por tarea</h3><div class="wl-wrap"><table class="tbl" style="border:0;width:100%"><thead><tr><th>Tarea</th><th>Unidad</th><th>Programada</th><th>Ejecutada</th><th>%</th><th>Rend. programado</th><th>Rend. real</th><th>Días háb. restantes (est.)</th></tr></thead><tbody>
    ${ts.map(t => { const r = R[t.id], qe = qExec(t), dur = Math.max(1, r.ef - r.es), rp = t.qp / dur;
      const first = (t.log || []).filter(x => x.q > 0).map(x => x.d)[0];
      const el = first != null ? Math.max(1, wi(Math.min(C.tdy, Math.max(...t.log.map(x => x.d))) + 1) - wi(snap(Math.min(first, startDay(r))))) : 0;
      const rr = el ? qe / el : 0, rest = qe >= t.qp ? 0 : rr > 0 ? Math.ceil((t.qp - qe) / rr) : null, u = esc(t.unit || '');
      return `<tr><td>${r.wbs} ${esc(t.name)}</td><td>${u}</td><td>${fmtQ(t.qp)}</td><td>${fmtQ(qe)}</td><td>${Math.round(qe / t.qp * 100)}%</td><td>${fmtQ(rp)} ${u}/día</td>
        <td style="color:${rr && rr < rp * 0.95 ? 'var(--crit)' : '#059669'}">${rr ? fmtQ(rr) + ' ' + u + '/día' : '—'}</td><td>${rest == null ? '—' : rest}</td></tr>`; }).join('')}</tbody></table></div>`;
}


/* ---------- informes con filtros ---------- */
const RCOLS = [
  ['wbs', 'EDT'], ['proj', 'Proyecto'], ['name', 'Tarea'], ['phase', 'Fase'], ['type', 'Tipo'], ['start', 'Inicio'], ['end', 'Fin'], ['dur', 'Duración'], ['prog', 'Avance %'],
  ['status', 'Estado'], ['priority', 'Prioridad'], ['pred', 'Predecesoras'], ['float', 'Holgura'], ['crit', 'Crítica'],
  ['unit', 'Unidad'], ['qp', 'Cant. programada'], ['qe', 'Cant. ejecutada'], ['qpct', '% cantidad'], ['qpend', 'Cant. pendiente'], ['bac', 'Costo total (BAC)'], ['pv', 'PV'], ['ev', 'EV'], ['ac', 'AC'], ['cv', 'CV'], ['sv', 'SV'], ['cpi', 'CPI'], ['spi', 'SPI'], ['ib', 'Facturación (cobros)'], ['ia', 'Resultado (fact. − AC)'],
  ['lat', 'Latitud (GMS)'], ['lon', 'Longitud (GMS)'], ['bls', 'Inicio LB'], ['ble', 'Fin LB'], ['blv', 'Var. fin (días)'], ['late', 'Atrasada'], ['rkn', 'Riesgos asociados'], ['rkmax', 'Mayor riesgo residual'], ['rkcodes', 'Códigos de riesgo'], ['notes', 'Notas']];
const LCOLS = [['date', 'Fecha'], ['wbs', 'EDT'], ['proj', 'Proyecto'], ['name', 'Tarea'], ['phase', 'Fase'], ['unit', 'Unidad'], ['q', 'Cantidad'], ['acc', 'Acumulado tarea'], ['pct', '% tarea']];
// secciones del selector de columnas
const RGROUPS = [
  ['Identificación', ['wbs', 'proj', 'name', 'phase', 'type']],
  ['Programación', ['start', 'end', 'dur', 'pred']],
  ['Avance y estado', ['prog', 'status', 'priority', 'late']],
  ['Ruta crítica', ['float', 'crit']],
  ['Cantidades', ['unit', 'qp', 'qe', 'qpct', 'qpend']],
  ['Costos · valor ganado', ['bac', 'pv', 'ev', 'ac', 'cv', 'sv', 'cpi', 'spi']],
  ['Facturación y resultado', ['ib', 'ia']],
  ['Línea base', ['bls', 'ble', 'blv']],
  ['Ubicación', ['lat', 'lon']],
  ['Riesgos (ISO 31000)', ['rkn', 'rkmax', 'rkcodes']],
  ['Otros', ['notes']]];
const LGROUPS = [['Registro', ['date', 'q', 'acc', 'pct']], ['Tarea', ['wbs', 'proj', 'name', 'phase', 'unit']]];
// vistas rápidas: conjuntos de columnas listos
const RPRESETS = [
  ['General', ['wbs', 'name', 'phase', 'start', 'end', 'dur', 'prog', 'status']],
  ['Cantidades', ['wbs', 'name', 'phase', 'unit', 'qp', 'qe', 'qpct', 'qpend', 'prog']],
  ['Costos (EVM)', ['wbs', 'name', 'phase', 'prog', 'bac', 'pv', 'ev', 'ac', 'cv', 'sv', 'cpi', 'spi']],
  ['Facturación', ['wbs', 'name', 'phase', 'prog', 'ac', 'ib', 'ia']],
  ['Ruta crítica', ['wbs', 'name', 'start', 'end', 'dur', 'pred', 'float', 'crit']],
  ['Línea base', ['wbs', 'name', 'start', 'end', 'bls', 'ble', 'blv', 'late']],
  ['Ubicación', ['wbs', 'name', 'phase', 'lat', 'lon', 'status', 'prog']],
  ['Riesgos', ['wbs', 'name', 'phase', 'status', 'prog', 'rkn', 'rkmax', 'rkcodes']]];
const RCONDS = [['', 'Cualquiera'], ['late', 'Atrasadas'], ['now', 'En ejecución hoy'], ['qty', 'Con cantidad programada'], ['exec', 'Con cantidad ejecutada'], ['noexec', 'Programadas sin ejecución'], ['delay', 'Retrasadas vs. línea base'], ['risk', 'Con riesgos asociados']];
const RTYPES = [['leaf', 'Tareas e hitos'], ['task', 'Solo tareas'], ['ms', 'Solo hitos'], ['sum', 'Solo fases'], ['all', 'Todo']];
const MONEYC = new Set(['rcost', 'cost', 'bac', 'pv', 'ev', 'ac', 'cv', 'sv', 'ib', 'ia']);
const NUMC = new Set(['rkn', 'p0', 'i0', 'inh', 'p', 'i', 'res', 'pt', 'it', 'tgt', 'acn', 'acd', 'acl', 'rcost', 'bac', 'pv', 'ev', 'ac', 'cv', 'sv', 'cpi', 'spi', 'ib', 'ia', 'dur', 'prog', 'float', 'qp', 'qe', 'qpct', 'qpend', 'cost', 'blv', 'q', 'acc', 'pct']);
function repDefaults() {
  return { kind: 'tasks', phase: '', from: '', to: '', per: '', status: '', priority: '', res: '', unit: '', type: 'leaf', crit: '', pmin: 0, pmax: 100, cond: '', q: '', group: '', sort: 'wbs', dir: 1,
    cols: ['wbs', 'name', 'phase', 'start', 'end', 'dur', 'prog', 'status', 'unit', 'qp', 'qe', 'qpct'], lcols: LCOLS.map(x => x[0]).filter(k => k !== 'proj'),
    kcols: KPRESETS[0][1].slice(), rtype: '', rcat: '', rlv: '', rst: '', rcond: '' };
}
// rango de fechas de los periodos rápidos
function repPeriod(k) {
  const d = todayDay(), [y, m] = ymd(d), w0 = d - ((dow(d) + 6) % 7);
  if (k === 'week') return [w0, w0 + 6];
  if (k === 'month') return [dayOf(y, m, 1), dayOf(y, m + 1, 0)];
  if (k === 'n30') return [d, d + 30];
  if (k === 'p30') return [d - 30, d];
  return null;
}
const RPERS = [['', 'Todo'], ['week', 'Esta semana'], ['month', 'Este mes'], ['n30', 'Próx. 30 días'], ['p30', 'Últimos 30 días']];
function phaseOf(t) { let x = t; while (x.parent) x = byId(x.parent); return x; }
// en el combinado la raíz es el proyecto y la fase es el nivel siguiente
function repPhase(t) { if (!ALL()) { const ph = phaseOf(t); return [P.name, ph.id === t.id ? '' : ph.name]; } let x = t, y = null; while (x.parent) { y = x; x = byId(x.parent); } return [x.name, y && y.id !== t.id ? y.name : ''];  }
function repRow(t) {
  const r = R[t.id], bl = P.baseline && P.baseline.tasks[t.id], sum = r.kids.length > 0, tdy = todayDay(), ph = phaseOf(t);
  const qp = r.qp || 0, qe = sum ? r.qe : qExec(t); const [pj, phn] = repPhase(t);
  return { id: t.id, t, wbs: r.wbs, name: t.name, proj: pj, phase: phn, type: sum ? 'Fase' : t.milestone ? 'Hito' : 'Tarea', start: startDay(r), end: endDay(r), dur: durOf(r),
    prog: t.progress, status: (STATUS.find(s => s[0] === t.status) || STATUS[0])[1], priority: (PRIORITY.find(s => s[0] === t.priority) || PRIORITY[1])[1],
    pred: predText(t), float: r.float, crit: r.crit ? 'Sí' : 'No',
    unit: r.unit === '*' ? 'Mixta' : (r.unit || ''), qp: qp || null, qe: qp || qe ? qe : null, qpct: qp ? Math.round(qe / qp * 1000) / 10 : null, qpend: qp ? Math.max(0, qp - qe) : null,
    ...(k => { const x = evmIdx(k); return { bac: k.bac || null, pv: k.bac ? k.pv : null, ev: k.bac ? k.ev : null, ac: k.bac || k.ac ? k.ac : null, cv: k.bac ? x.cv : null, sv: k.bac ? x.sv : null, cpi: x.cpi == null ? null : Math.round(x.cpi * 100) / 100, spi: x.spi == null ? null : Math.round(x.spi * 100) / 100, ib: k.fac || null, ia: k.fac || k.ac ? k.fac - k.ac : null }; })(costTot(t.id)), bls: bl ? bl.s : null, ble: bl ? bl.e : null, blv: bl ? wi(endDay(r)) - wi(bl.e) : null,
    lat: hasLL(t) ? fmtDMS(t.lat, true) : '', lon: hasLL(t) ? fmtDMS(t.lon, false) : '',
    late: t.progress < 100 && endDay(r) < tdy ? 'Sí' : 'No', ...rkTaskCols(t), notes: t.notes || '' };
}
function repData(F) {
  const tdy = todayDay(), from = toDay(F.from), to = toDay(F.to), q = (F.q || '').toLowerCase(); RKTM = null;
  if (F.kind === 'risk') return rkRepRows(F, from, to, q);
  if (F.kind === 'log') {
    const out = [];
    for (const t of T()) { if (R[t.id].kids.length) continue; let acc = 0;
      for (const x of (t.log || [])) { acc += +x.q;
        if (from != null && x.d < from) continue; if (to != null && x.d > to) continue;
        const ph = phaseOf(t); if (F.phase && ph.id !== F.phase) continue; if (F.unit && (t.unit || '') !== F.unit) continue;
        if (q && !t.name.toLowerCase().includes(q)) continue;
        const [pj, phn] = repPhase(t); out.push({ id: t.id, date: x.d, wbs: R[t.id].wbs, name: t.name, proj: pj, phase: phn, unit: t.unit || '', q: +x.q, acc, pct: +t.qp > 0 ? Math.round(acc / t.qp * 1000) / 10 : null }); } }
    return out;
  }
  return T().filter(t => {
    const r = R[t.id], sum = r.kids.length > 0;
    if (F.type === 'leaf' && sum) return false; if (F.type === 'task' && (sum || t.milestone)) return false; if (F.type === 'ms' && !t.milestone) return false; if (F.type === 'sum' && !sum) return false;
    if (F.phase && phaseOf(t).id !== F.phase) return false;
    if (from != null && endDay(r) < from) return false; if (to != null && startDay(r) > to) return false;
    if (F.status && t.status !== F.status) return false; if (F.priority && t.priority !== F.priority) return false;
    if (F.unit && (t.unit || '') !== F.unit) return false;
    if (F.crit === 'y' && !r.crit) return false; if (F.crit === 'n' && r.crit) return false;
    if (t.progress < +F.pmin || t.progress > +F.pmax) return false;
    if (F.cond === 'late' && !(t.progress < 100 && endDay(r) < tdy)) return false;
    if (F.cond === 'qty' && !(r.qp > 0)) return false;
    if (F.cond === 'exec' && !(r.qe > 0)) return false;
    if (F.cond === 'noexec' && !(r.qp > 0 && r.qe <= 0)) return false;
    if (F.cond === 'now' && !(startDay(r) <= tdy && endDay(r) >= tdy)) return false;
    if (F.cond === 'risk' && !rkTaskCols(t).rkn) return false;
    if (F.cond === 'delay' && !(P.baseline && P.baseline.tasks[t.id] && wi(endDay(r)) > wi(P.baseline.tasks[t.id].e))) return false;
    if (q && !(t.name.toLowerCase().includes(q) || (t.notes || '').toLowerCase().includes(q) || r.wbs.startsWith(q))) return false;
    return true;
  }).map(repRow);
}
function repFmt(k, v) {
  if (v == null || v === '') return '';
  if (['start', 'end', 'bls', 'ble', 'date', 'di', 'dr'].includes(k)) return fmtD(v);
  if (MONEYC.has(k)) return money(v);
  if (k === 'prog' || k === 'qpct' || k === 'pct') return v + '%';
  if (NUMC.has(k)) return fmtQ(v);
  return String(v);
}
// filtros activos: [clave, texto] (para chips, contador y resumen impreso)
function repActive(F, L) {
  const out = [], ph = F.phase && byId(F.phase), lb = (list, v) => (list.find(x => x[0] === v) || [, v])[1];
  if (F.q) out.push(['q', 'Texto: “' + F.q + '”']);
  if (ph) out.push(['phase', (ALL() ? 'Proyecto: ' : 'Fase: ') + ph.name]);
  if (F.from || F.to) out.push(['per', F.per ? lb(RPERS, F.per) : (F.from ? 'Desde ' + fmtD(toDay(F.from)) : '') + (F.from && F.to ? ' ' : '') + (F.to ? 'hasta ' + fmtD(toDay(F.to)) : '')]);
  if (F.unit && F.kind !== 'risk') out.push(['unit', 'Unidad: ' + F.unit]);
  if (F.kind === 'risk') {
    if (F.rtype) out.push(['rtype', F.rtype === 'o' ? 'Oportunidades' : 'Amenazas']);
    if (F.rcat) out.push(['rcat', 'Categoría: ' + lb(RK_CAT, F.rcat)]);
    if (F.rlv) out.push(['rlv', F.rlv === 'EA' ? 'Extremos y altos' : 'Residual ' + lb(RK_LV, F.rlv)]);
    if (F.rst) out.push(['rst', F.rst === 'act' ? 'Solo activos' : 'Estado: ' + lb(RK_ST, F.rst)]);
    if (F.rcond) out.push(['rcond', lb(KCONDS, F.rcond)]);
  } else if (!L) {
    if (F.type !== 'leaf') out.push(['type', lb(RTYPES, F.type)]);
    if (F.status) out.push(['status', 'Estado: ' + lb(STATUS, F.status)]);
    if (F.priority) out.push(['priority', 'Prioridad: ' + lb(PRIORITY, F.priority)]);
    if (F.crit) out.push(['crit', F.crit === 'y' ? 'Solo críticas' : 'No críticas']);
    if (F.cond) out.push(['cond', lb(RCONDS, F.cond)]);
    if (+F.pmin > 0 || +F.pmax < 100) out.push(['pr', `Avance ${F.pmin}–${F.pmax}%`]);
  }
  return out;
}
function renderReports() {
  const F = P.report = Object.assign(repDefaults(), P.report || {}); if (ALL()) DB.allReport = F; if (F.status) F.status = stKey(F.status);
  if (!F.kcols) Object.assign(F, { kcols: repDefaults().kcols });
  if (F.kind === 'exec' && typeof ieRender === 'function') return ieRender();   // informe ejecutivo (informe.js)
  const L = F.kind === 'log', K = F.kind === 'risk', colsDef = K ? KCOLS : L ? LCOLS : RCOLS, groupsDef = K ? KGROUPS : L ? LGROUPS : RGROUPS, ckey = K ? 'kcols' : L ? 'lcols' : 'cols', PRS = K ? KPRESETS : RPRESETS;
  if (ALL() && !F.pjc) { F.pjc = 1; ['cols', 'lcols', 'kcols'].forEach(k => { if (F[k] && !F[k].includes('proj')) F[k].splice(Math.max(0, F[k].indexOf('name')), 0, 'proj'); }); }   // en el combinado se muestra la columna Proyecto
  const cols = F[ckey].filter(k => colsDef.some(c => c[0] === k));
  if (F.per && repPeriod(F.per)) { const [a, b] = repPeriod(F.per); F.from = iso(a); F.to = iso(b); }   // los periodos rápidos se recalculan con la fecha de hoy
  let rows = repData(F);
  const sk = F.sort && cols.includes(F.sort) ? F.sort : (K ? (cols.includes('code') ? 'code' : cols[0]) : L ? 'date' : 'wbs');
  const wkey = s => String(s).split('.').map(n => n.padStart(4, '0')).join('.');
  rows.sort((a, b) => { let x = a[sk], y = b[sk]; if (sk === 'wbs') { x = wkey(x); y = wkey(y); } if (x == null) return 1; if (y == null) return -1; return (typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'es')) * F.dir; });
  const units = [...new Set(T().map(t => t.unit).filter(Boolean))].sort();
  const phases = T().filter(t => !t.parent);
  const opt = (v, l, cur) => `<option value="${esc(v)}" ${String(cur) === String(v) ? 'selected' : ''}>${esc(l)}</option>`;
  const sel = (k, label, opts, cls = '') => `<div class="fld ${cls}"><label>${label}</label><select class="in" data-rf="${k}">${opts}</select></div>`;
  const sumKeys = K ? ['acn', 'acd', 'acl', 'rcost'] : L ? ['q'] : ['qp', 'qe', 'qpend', 'bac', 'pv', 'ev', 'ac', 'cv', 'sv', 'ib', 'ia'];
  const groupKey = F.group, groups = {};
  if (groupKey) rows.forEach(r => { const g = r[groupKey] || '(sin dato)'; (groups[g] = groups[g] || []).push(r); });
  const tr = r => `<tr data-id="${r.id}"${r.pid ? ` data-pid="${r.pid}"` : ''}>${cols.map(k => `<td class="${NUMC.has(k) ? 'num' : ''}">${K && ['inhl', 'resl', 'tgtl'].includes(k) && r[k] ? `<span class="rk-b" style="background:${(RK_LV.find(l => l[1] === r[k]) || RK_LV[0])[4]}">${esc(r[k])}</span>` : esc(repFmt(k, r[k]))}</td>`).join('')}</tr>`;
  const fi = Math.max(1, cols.findIndex(k => sumKeys.includes(k)));
  const totRow = (rs, label) => `<tr class="tot"><td colspan="${Math.min(fi, cols.length)}">${label} · ${rs.length} ${K ? 'riesgos' : L ? 'registros' : 'tareas'}</td>${cols.slice(fi).map(k => `<td class="num">${sumKeys.includes(k) ? esc(repFmt(k, rs.reduce((s, r) => s + (+r[k] || 0), 0))) : ''}</td>`).join('')}</tr>`;
  let body = '';
  if (groupKey) Object.keys(groups).sort((a, b) => { if (groupKey === 'resl') { const o = n => RK_LV.findIndex(l => l[1] === n); return o(b) - o(a); } if ((groupKey === 'phase' && !ALL()) || groupKey === 'proj') { const pi = n => phases.findIndex(p => p.name === n); return pi(a) - pi(b); } return a.localeCompare(b, 'es'); }).forEach(g => { body += `<tr class="grp"><td colspan="${cols.length}">${esc(g)} <span>${groups[g].length}</span></td></tr>` + groups[g].map(tr).join('') + totRow(groups[g], 'Subtotal'); });
  else body = rows.map(tr).join('');
  // indicadores del resultado filtrado
  const tdy = todayDay(), kpi = (l, v, s = '', c = '') => `<div class="rk ${c}"><b>${v}</b><span>${l}</span>${s ? `<small>${s}</small>` : ''}</div>`;
  let kpis;
  if (K) kpis = rkRepKpis(rows, kpi);
  else if (L) { const us = [...new Set(rows.map(r => r.unit))], tq = rows.reduce((s, r) => s + r.q, 0);
    kpis = kpi('Registros', rows.length) + kpi('Cantidad reportada', us.length === 1 ? fmtQ(tq) + ' ' + esc(us[0] || '') : us.length ? 'Varias unidades' : '—') + kpi('Tareas con registro', new Set(rows.map(r => r.id)).size)
      + kpi('Último registro', rows.length ? fmtD(Math.max(...rows.map(r => r.date))) : '—'); }
  else { const lv = rows.filter(r => !r.t.milestone), n = lv.length, avg = n ? Math.round(lv.reduce((s, r) => s + (+r.prog || 0), 0) / n) : 0;
    const late = rows.filter(r => r.late === 'Sí').length, crit = rows.filter(r => r.crit === 'Sí').length, now = rows.filter(r => r.start <= tdy && r.end >= tdy && r.prog < 100).length, done = rows.filter(r => r.prog >= 100).length;
    kpis = kpi('Tareas', rows.length) + kpi('Avance promedio', avg + '%', `<i class="rbar"><i style="width:${avg}%"></i></i>`) + kpi('Terminadas', done) + kpi('En ejecución hoy', now)
      + kpi('Atrasadas', late, '', late ? 'bad' : '') + kpi('Críticas', crit, '', crit ? 'warn' : ''); }
  const act = repActive(F, L), nAdv = act.filter(a => !['q', 'phase', 'per'].includes(a[0])).length;
  const quick = K ? [['rcond', 'over', 'Fuera del nivel aceptable'], ['rlv', 'EA', 'Extremos y altos'], ['rcond', 'lateA', 'Acciones vencidas'], ['rcond', 'revL', 'Revisión vencida'], ['rst', 'act', 'Solo activos']] : L ? [] : [['cond', 'late', 'Atrasadas'], ['cond', 'now', 'En ejecución hoy'], ['crit', 'y', 'Ruta crítica'], ['cond', 'qty', 'Con cantidad'], ['cond', 'delay', 'Retraso vs. LB']];
  const preset = PRS.find(p => p[1].length === cols.length && p[1].every(k => cols.includes(k)));
  const colGroups = groupsDef.map(([g, ks]) => { const n = ks.filter(k => cols.includes(k)).length;
    return `<div class="rpcg"><label class="rpcg-h"><input type="checkbox" data-rcg="${esc(g)}" ${n === ks.length ? 'checked' : ''} ${n && n < ks.length ? 'data-ind="1"' : ''}> <b>${g}</b><span>${n}/${ks.length}</span></label>
      ${ks.map(k => `<label class="chk"><input type="checkbox" data-rc="${k}" ${cols.includes(k) ? 'checked' : ''}> ${colsDef.find(c => c[0] === k)[1]}</label>`).join('')}</div>`; }).join('');
  $('#main').innerHTML = `<div class="page rep">
    <div class="rhead"><h2>Informes</h2>
      <div class="seg"><button data-kind="tasks" class="${L || K ? '' : 'on'}">Tareas del cronograma</button><button data-kind="log" class="${L ? 'on' : ''}">Registro de ejecución</button><button data-kind="risk" class="${K ? 'on' : ''}">Riesgos (ISO 31000)</button><button data-kind="exec">Informe ejecutivo</button></div>
      <span class="grow"></span><button class="btn" data-rx="print">PDF / Imprimir</button><button class="btn primary" data-rx="csv">Excel (CSV)</button></div>
    <div class="rbox">
      <div class="rrow">
        <div class="fld rq"><label>Buscar</label><input class="in" data-rf="q" value="${esc(F.q)}" placeholder="${K ? 'Riesgo, causa, responsable…' : L ? 'Nombre de la tarea…' : 'Nombre, notas o EDT…'}"></div>
        <div class="fld rproj"><label>Proyecto</label><select class="in" data-rproj>${opt(ALLID, `Todos los proyectos (combinado · ${inAll().length})`, ALL() ? ALLID : '')}${DB.projects.map(p => opt(p.id, p.name, ALL() ? '' : P.id)).join('')}</select></div>
        ${ALL() ? '' : sel('phase', 'Fase', opt('', 'Todas') + phases.map(p => opt(p.id, R[p.id].wbs + ' ' + p.name, F.phase)).join(''))}
        ${sel('group', 'Agrupar por', [['', 'Sin agrupar'], ...(ALL() ? [['proj', 'Proyecto']] : []), ['phase', 'Fase'], ...(K ? [['cat', 'Categoría'], ['resl', 'Nivel residual'], ['st', 'Estado'], ['tr', 'Tratamiento'], ['owner', 'Responsable'], ['rtype', 'Tipo']] : L ? [['name', 'Tarea'], ['unit', 'Unidad']] : [['status', 'Estado'], ['unit', 'Unidad'], ['priority', 'Prioridad'], ['crit', 'Ruta crítica']])].map(([v, l]) => opt(v, l, F.group)).join(''))}
      </div>
      <div class="rrow">
        <div class="fld rper"><label>Período</label><div class="seg">${RPERS.map(([v, l]) => `<button data-rper="${v}" class="${(F.per || '') === v && (v || !(F.from || F.to)) ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        <div class="fld rdt"><label>Desde</label><input class="in" type="date" data-rf="from" value="${esc(F.from)}"></div>
        <div class="fld rdt"><label>Hasta</label><input class="in" type="date" data-rf="to" value="${esc(F.to)}"></div>
        ${L ? sel('unit', 'Unidad', opt('', 'Todas') + units.map(u => opt(u, u, F.unit)).join('')) : ''}
      </div>
      ${L ? '' : `<div class="rrow rquick"><span class="rlbl">Filtros rápidos</span>${quick.map(([k, v, l]) => `<button class="rpill ${F[k] === v ? 'on' : ''}" data-rq="${k}:${v}">${l}</button>`).join('')}
        <span class="grow"></span><button class="btn sm ${UI.repAdv ? 'on' : ''}" data-rx="adv">${UI.repAdv ? '▾' : '▸'} Más filtros${nAdv ? ` <span class="rpcnt">${nAdv}</span>` : ''}</button></div>`}
      <div class="radv" ${L || !UI.repAdv ? 'hidden' : ''}>
        ${K ? `${sel('rtype', 'Tipo', [['', 'Amenazas y oportunidades'], ['a', 'Amenazas'], ['o', 'Oportunidades']].map(([v, l]) => opt(v, l, F.rtype)).join(''))}
        ${sel('rcat', 'Categoría', opt('', 'Todas') + RK_CAT.map(([v, l]) => opt(v, l, F.rcat)).join(''))}
        ${sel('rlv', 'Nivel residual', opt('', 'Todos') + opt('EA', 'Extremos y altos', F.rlv) + RK_LV.slice().reverse().map(l => opt(l[0], l[1], F.rlv)).join(''))}
        ${sel('rst', 'Estado', opt('', 'Todos') + opt('act', 'Activos (no cerrados)', F.rst) + RK_ST.map(([v, l]) => opt(v, l, F.rst)).join(''))}
        ${sel('rcond', 'Condición', KCONDS.map(([v, l]) => opt(v, l, F.rcond)).join(''))}` : `
        ${sel('type', 'Tipo', RTYPES.map(([v, l]) => opt(v, l, F.type)).join(''))}
        ${sel('status', 'Estado', opt('', 'Todos') + STATUS.map(([v, l]) => opt(v, l, F.status)).join(''))}
        ${sel('priority', 'Prioridad', opt('', 'Todas') + PRIORITY.map(([v, l]) => opt(v, l, F.priority)).join(''))}
        ${sel('unit', 'Unidad', opt('', 'Todas') + units.map(u => opt(u, u, F.unit)).join(''))}
        ${sel('crit', 'Ruta crítica', [['', 'Todas'], ['y', 'Solo críticas'], ['n', 'No críticas']].map(([v, l]) => opt(v, l, F.crit)).join(''))}
        ${sel('cond', 'Condición', RCONDS.map(([v, l]) => opt(v, l, F.cond)).join(''))}
        <div class="fld"><label>Avance entre (%)</label><div style="display:flex;gap:4px"><input class="in" type="number" min="0" max="100" data-rf="pmin" value="${F.pmin}"><input class="in" type="number" min="0" max="100" data-rf="pmax" value="${F.pmax}"></div></div>`}
      </div>
      ${act.length ? `<div class="rrow rfchips"><span class="rlbl">Filtros activos</span>${act.map(([k, l]) => `<span class="rfchip">${esc(l)}<button data-rclr="${k}" title="Quitar filtro">×</button></span>`).join('')}<button class="lnk" data-rx="reset">Limpiar todo</button></div>` : ''}
    </div>
    <div class="rkpis">${kpis}</div>
    <div class="rbar2">
      ${L ? '' : `<span class="rlbl">Vista</span><div class="seg rpre">${PRS.map(([n]) => `<button data-rpre="${esc(n)}" class="${preset && preset[0] === n ? 'on' : ''}">${n}</button>`).join('')}</div>`}
      <span class="grow"></span>
      <button class="btn ${UI.repCols ? 'on' : ''}" data-rx="cols">☰ Columnas <span class="rpcnt">${cols.length}/${colsDef.length}</span></button>
    </div>
    <div class="rcols" ${UI.repCols ? '' : 'hidden'}>
      <div class="rcols-h"><b>Columnas del informe</b><span>Marque una sección completa o columnas sueltas. El orden sigue el de las secciones.</span><span class="grow"></span>
        <button class="lnk" data-rca="all">Todas</button><button class="lnk" data-rca="def">Predeterminadas</button><button class="lnk" data-rca="none">Mínimas</button><button class="btn sm" data-rx="cols">Listo</button></div>
      <div class="rpcg-grid">${colGroups}</div>
    </div>
    <div class="wl-wrap" id="repTable"><table class="tbl rtab"><thead><tr>${cols.map(k => `<th data-sort="${k}" class="${NUMC.has(k) ? 'num' : ''}">${colsDef.find(c => c[0] === k)[1]}${sk === k ? (F.dir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead>
      <tbody>${body || `<tr><td colspan="${cols.length}" class="empty">Ningún resultado con estos filtros${act.length ? ' · <button class="lnk" data-rx="reset">Limpiar filtros</button>' : ''}</td></tr>`}</tbody>
      ${rows.length ? `<tfoot>${totRow(rows, 'Total')}</tfoot>` : ''}</table></div>
    <p class="rfoot">${rows.length} ${K ? 'riesgos' : L ? 'registros' : 'tareas'} · Clic en un encabezado para ordenar · Clic en una fila para abrir ${K ? 'el riesgo' : 'la tarea'} ·${K ? ' Período: riesgos con identificación, revisión o acciones en las fechas ·' : ''} Los filtros se guardan con el proyecto.</p></div>`;
  const m = $('#main');
  $$('[data-ind]', m).forEach(x => x.indeterminate = true);
  const setF = (k, v) => { F[k] = v; save(); renderReports(); };
  const allKeys = groupsDef.flatMap(g => g[1]), setCols = cs => { F[ckey] = allKeys.filter(x => cs.includes(x)); if (!F[ckey].length) F[ckey] = ['name']; save(); renderReports(); };
  m.onchange = e => { const el = e.target;
    if (el.hasAttribute('data-rproj')) { if (el.value === ALLID) openAll(); else openProject(el.value); return; }
    if (el.dataset.rf) { if (el.dataset.rf === 'from' || el.dataset.rf === 'to') F.per = ''; setF(el.dataset.rf, el.value); }
    else if (el.dataset.rc) { const k = el.dataset.rc; setCols(el.checked ? [...cols, k] : cols.filter(x => x !== k)); }
    else if (el.dataset.rcg) { const ks = groupsDef.find(g => g[0] === el.dataset.rcg)[1]; setCols(el.checked ? [...cols, ...ks] : cols.filter(x => !ks.includes(x))); } };
  m.oninput = e => { if (e.target.dataset.rf === 'q') { clearTimeout(m._qt); m._qt = setTimeout(() => { setF('q', e.target.value); const n = $('[data-rf="q"]'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); } };
  m.onclick = e => {
    const k = e.target.closest('[data-kind]'); if (k) { if (k.dataset.kind !== F.kind) { F.group = ''; F.sort = ''; } return setF('kind', k.dataset.kind); }
    const s = e.target.closest('[data-sort]'); if (s) { if (F.sort === s.dataset.sort) F.dir = -F.dir; else { F.sort = s.dataset.sort; F.dir = 1; } save(); return renderReports(); }
    const pr = e.target.closest('[data-rper]'); if (pr) { const v = pr.dataset.rper; F.per = v; if (!v) { F.from = ''; F.to = ''; } save(); return renderReports(); }
    const q = e.target.closest('[data-rq]'); if (q) { const [kk, v] = q.dataset.rq.split(':'); return setF(kk, F[kk] === v ? '' : v); }
    const c = e.target.closest('[data-rclr]'); if (c) { const kk = c.dataset.rclr, d = repDefaults();
      if (kk === 'per') { F.per = ''; F.from = ''; F.to = ''; } else if (kk === 'pr') { F.pmin = 0; F.pmax = 100; } else F[kk] = d[kk]; save(); return renderReports(); }
    const p = e.target.closest('[data-rpre]'); if (p) return setCols(PRS.find(x => x[0] === p.dataset.rpre)[1]);
    const ca = e.target.closest('[data-rca]'); if (ca) { const a = ca.dataset.rca; return setCols(a === 'all' ? allKeys : a === 'def' ? (K ? repDefaults().kcols : L ? repDefaults().lcols : repDefaults().cols) : (K ? ['code', 'name', 'resl'] : L ? ['date', 'name', 'q'] : ['wbs', 'name'])); }
    const x = e.target.closest('[data-rx]');
    if (x) { const a = x.dataset.rx;
      if (a === 'reset') { P.report = Object.assign(repDefaults(), { kind: F.kind, cols: F.cols, lcols: F.lcols, kcols: F.kcols, group: F.group, sort: F.sort, dir: F.dir }); save(); return renderReports(); }
      if (a === 'adv') { UI.repAdv = !UI.repAdv; save(); return renderReports(); }
      if (a === 'cols') { UI.repCols = !UI.repCols; return renderReports(); }
      if (a === 'csv') return repCSV(rows, cols, colsDef, K ? 'risk' : L);
      if (a === 'print') return repPrint(F, K ? 'risk' : L); }
    const r = e.target.closest('tr[data-id]'); if (r && K) { const pid = r.dataset.pid; if (ALL() || pid !== P.id) openProject(pid); return rkEdit(r.dataset.id); }
    if (r) openDrawer(r.dataset.id);
  };
}
function repSummary(F, L) { return repActive(F, L).map(a => a[1]).join(' · ') || 'Sin filtros'; }
function repCSV(rows, cols, colsDef, L) {
  const q = v => { v = String(v ?? ''); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const val = (k, v) => v == null ? '' : ['start', 'end', 'bls', 'ble', 'date', 'di', 'dr'].includes(k) ? fmtD(v) : typeof v === 'number' ? String(v).replace('.', ',') : v;
  const lines = [cols.map(k => colsDef.find(c => c[0] === k)[1]), ...rows.map(r => cols.map(k => val(k, r[k])))];
  download(fname('csv').replace(/\.csv$/, ` - informe ${L === 'risk' ? 'riesgos' : L ? 'ejecución' : 'tareas'}.csv`), '﻿' + lines.map(l => l.map(q).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
}
function repPrint(F, L) {
  const tbl = $('#repTable').innerHTML, f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; document.body.appendChild(f);
  const d = f.contentDocument; d.open();
  d.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(P.name)} - Informe</title><style>@page{size:landscape;margin:10mm}body{font:11px "Segoe UI",Arial,sans-serif;color:#1e293b}
    h1{font-size:16px;margin:0 0 2px}p{margin:0 0 10px;color:#64748b}table{border-collapse:collapse;width:100%}th,td{border:1px solid #e2e8f0;padding:4px 6px;text-align:left}th{background:#f1f5f9}
    .num{text-align:right}.grp td{background:#e2e8f0;font-weight:700}.tot td{font-weight:700;background:#f8fafc}</style></head><body>
    <h1>${esc(P.name)} · Informe de ${L === 'risk' ? 'riesgos (ISO 31000)' : L ? 'registro de ejecución' : 'tareas'}</h1><p>${esc(repSummary(F, L))} · Generado ${fmtL(todayDay())}</p>${tbl}</body></html>`); d.close();
  setTimeout(() => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 2000); }, 300);
}


/* ---------- costos por categoría · valor ganado (EVM) ---------- */
const CCATS = [['tra', 'Transporte', '#0ea5e9'], ['per', 'Personal', '#8b5cf6'], ['ins', 'Insumos', '#f59e0b'], ['maq', 'Maquinaria y Equipos', '#f97316'],
  ['cam', 'Campamentos', '#14b8a6'], ['sub', 'Subcontratos', '#ec4899'], ['ing', 'Ingresos', '#10b981']];
const COSTC = CCATS.filter(c => c[0] !== 'ing');
const cutDay = () => toDay(P.cut) ?? todayDay();
const itBAC = it => it.bac != null ? +it.bac || 0 : (+it.qty || 0) * (+it.price || 0);   // compatibilidad con la versión anterior
const fmtM = v => (Math.round((+v || 0) * 100) / 100).toLocaleString('es-CO');
const parseM = s => { s = String(s).replace(/[^\d,.-]/g, ''); if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/[.,]/g, ''); return parseFloat(s) || 0; };
const itAC = it => it.ac != null ? +it.ac || 0 : +it.real || 0;
function planFrac(t, cut) { const r = R[t.id], d = r.ef - r.es; return d > 0 ? clamp((wi(cut + 1) - r.es) / d, 0, 1) : (wi(cut + 1) > r.es ? 1 : 0); }
function itemEVM(t, it, cut) { const bac = itBAC(it); return { bac, pv: bac * planFrac(t, cut), ev: bac * progAt(t, cut) / 100, ac: acAt(t, it.cat, cut) }; }
// historial: % de avance de una tarea hoja en el día D (registros de cantidad o de avance; sin registros, estimación lineal)
function progAt(t, D) {
  const td = todayDay(); if (D >= td) return t.progress || 0;
  if (+t.qp > 0 && (t.log || []).length) return clamp(t.log.reduce((s, x) => s + (x.d <= D ? +x.q : 0), 0) / t.qp, 0, 1) * 100;
  const pl = t.plog || []; if (pl.length) { let p = 0; for (const x of pl) { if (x.d <= D) p = x.p; else break; } return p; }
  if (!t.progress || !R[t.id]) return 0; const a = startDay(R[t.id]), b = Math.min(Math.max(endDay(R[t.id]), a), td); if (D < a) return 0;
  return b > a ? t.progress * clamp((D - a + 1) / (b - a + 1), 0, 1) : t.progress;
}
// historial: costo real (AC) de una categoría en el día D (t.alog = [{d, a:{cat: valor acumulado}}])
function acAt(t, c, D) {
  const td = todayDay(), it = (t.costs || []).find(x => x.cat === c), cur = it ? itAC(it) : 0; if (D >= td || !cur && !(t.alog || []).length) return D >= td ? cur : 0;
  const L = t.alog || []; let v = null; for (const x of L) { if (x.d <= D) v = x.a[c] || 0; else break; } if (v != null) return v;
  const ref = L.length ? { d: L[0].d, v: L[0].a[c] || 0 } : { d: td, v: cur }; if (!ref.v) return 0;
  const p1 = progAt(t, ref.d), p0 = progAt(t, D); return p1 > 0 ? ref.v * clamp(p0 / p1, 0, 1) : 0;
}
function logAC(t) { const d = todayDay(), a = {}; (t.costs || []).forEach(it => { if (it.cat !== 'ing') a[it.cat] = itAC(it); }); t.alog = (t.alog || []).filter(x => x.d !== d); t.alog.push({ d, a }); t.alog.sort((x, y) => x.d - y.d); }
// una sola fila fija por categoría de costo; los ingresos se registran como cobros {d: fecha, v: valor}
function normCosts(t) {
  const cs = t.costs || [];
  if (cs.length === COSTC.length && cs.every((it, i) => it.cat === COSTC[i][0] && it.bac != null && it.ac != null && it.qty == null)) return;
  const m = {}; COSTC.forEach(([k]) => m[k] = { cat: k, bac: 0, ac: 0 });
  for (const it of cs) { if (it.cat === 'ing') { const v = itAC(it); if (v) (t.cobros = t.cobros || []).push({ d: todayDay(), v }); continue; }
    const x = m[it.cat]; if (x) { x.bac += itBAC(it); x.ac += itAC(it); } }
  t.costs = COSTC.map(([k]) => m[k]); t.cobros = t.cobros || [];
}
const facOf = (t, cut) => (t.cobros || []).reduce((s, x) => s + (cut == null || cut >= todayDay() || x.d == null || x.d <= cut ? +x.v || 0 : 0), 0);
function costTot(id, cut = cutDay()) { // PV, EV, AC y BAC por categoría y total de costos; facturación (cobros) y resultado = facturación − AC
  const r = R[id], z = () => ({ bac: 0, pv: 0, ev: 0, ac: 0 }), o = Object.assign(z(), { cat: {}, fac: 0, res: 0 }); CCATS.forEach(([k]) => o.cat[k] = z());
  if (!r) return o;
  const add = t => { (t.costs || []).forEach(it => { const c = o.cat[it.cat]; if (!c || it.cat === 'ing') return; const v = itemEVM(t, it, cut); for (const k in v) { c[k] += v[k]; o[k] += v[k]; } }); o.fac += facOf(t, cut); };
  const walk = x => { const rx = R[x]; if (!rx) return; if (rx.kids.length) rx.kids.forEach(walk); else add(rx.t); };
  walk(id); o.res = o.fac - o.ac; return o;
}
const evmIdx = k => ({ cv: k.ev - k.ac, sv: k.ev - k.pv, cpi: k.ac ? k.ev / k.ac : null, spi: k.pv ? k.ev / k.pv : null });
const fIdx = v => v == null ? '—' : v.toFixed(2);
const cIdx = v => v == null ? '' : v < 1 ? 'var(--crit)' : '#059669';
const cVar = v => v < -0.5 ? 'var(--crit)' : '#059669';
const cresBox = k => `<div class="cres"><span>Facturación <b>${money(k.fac)}</b></span><span>− AC <b>${money(k.ac)}</b></span><span class="grow"></span><span>Resultado <b style="color:${cVar(k.res)}">${money(k.res)}</b></span></div>`;
const cField = (c, f, lbl, hint, val) => `<label class="cf"><span>${lbl}</span><div class="cin"><em>${esc(P.currency || '$')}</em><input class="in ced" inputmode="decimal" data-cc="${c}" data-cf="${f}" value="${fmtM(val)}"></div>${hint ? `<small>${hint}</small>` : ''}</label>`;
const cCalc = (lbl, hint, val) => `<label class="cf"><span>${lbl}</span><div class="cin"><em>${esc(P.currency || '$')}</em><input class="in ccalc" readonly tabindex="-1" value="${fmtM(val)}"></div>${hint ? `<small>${hint}</small>` : ''}</label>`;
const cItem = (t, c) => (t.costs || []).find(x => x.cat === c) || { cat: c, bac: 0, ac: 0 };
function costCfg(t, r) { // presupuesto: BAC por categoría
  if (r.kids.length) { const k = costTot(t.id); return k.bac ? `<div class="info" style="margin-bottom:12px"><span>Presupuesto (BAC)</span><b>${money(k.bac)}</b></div>` : ''; }
  const k = costTot(t.id);
  return `<div class="fld"><label>Presupuesto por categoría (BAC)</label><div class="bgrid">${COSTC.map(([c, l, col]) => `<div class="brow"><span><i class="cdot" style="background:${col}"></i>${l}</span>${cField(c, 'bac', '', '', itBAC(cItem(t, c)))}</div>`).join('')}
    <div class="brow btot"><span>Total BAC</span><b>${money(k.bac)}</b></div></div></div>`;
}
function costCtl(t, r) { // ejecución: AC, PV, EV por categoría, cobros y resultado
  const cut = cutDay(), cur = esc(P.currency || '$');
  if (r.kids.length) { const k = costTot(t.id); return k.bac || k.fac || k.ac ? `<div class="info" style="margin-bottom:6px"><span>PV / EV / AC</span><b>${money(k.pv)} / ${money(k.ev)} / ${money(k.ac)}</b></div>${cresBox(k)}` : ''; }
  const k = costTot(t.id, cut);
  const cats = COSTC.map(([c, l, col]) => { const v = itemEVM(t, cItem(t, c), cut);
    return `<div class="ccat"><div class="ccat-h"><i style="background:${col}"></i>${l}<span class="grow"></span><small>BAC ${money(v.bac)}</small></div>
      <div class="citem"><div class="cgrid">${cCalc('BAC · Costo total', 'ver Configuración inicial', v.bac)}${cField(c, 'ac', 'AC · Costo real', 'acumulado a hoy', itAC(cItem(t, c)))}
        ${cCalc('PV · Valor planificado', `BAC × ${Math.round(planFrac(t, cut) * 100)}% programado`, v.pv)}${cCalc('EV · Valor ganado', `BAC × ${Math.round(progAt(t, cut))}% de avance`, v.ev)}</div>
      <div class="csum"><span>CV <b style="color:${cVar(v.ev - v.ac)}">${money(v.ev - v.ac)}</b></span><span>SV <b style="color:${cVar(v.ev - v.pv)}">${money(v.ev - v.pv)}</b></span></div></div></div>`; }).join('');
  const cb = t.cobros || [];
  const ing = `<div class="ccat"><div class="ccat-h"><i style="background:#10b981"></i>Ingresos · facturación<span class="grow"></span><small>${money(k.fac)}</small></div>
    <div class="citem">${cb.length ? `<div class="cbh"><span>Fecha de cobro</span><span>Valor cobrado</span><span></span></div>` + cb.map((x, i) => `<div class="cbr"><input class="in" type="date" data-bi="${i}" data-bf="d" value="${x.d != null ? iso(x.d) : ''}"><div class="cin"><em>${cur}</em><input class="in ced" inputmode="decimal" data-bi="${i}" data-bf="v" value="${fmtM(x.v)}"></div><button class="x" data-bx="${i}" title="Eliminar cobro">✕</button></div>`).join('') : '<div style="color:var(--muted);font-size:12px">Sin cobros registrados</div>'}
      <div class="cbr cbnew"><input class="in" type="date" id="cbD" value="${iso(todayDay())}"><div class="cin"><em>${cur}</em><input class="in ced" inputmode="decimal" id="cbV" placeholder="Valor"></div><button class="btn primary" data-cbadd>Registrar</button></div>
      ${cresBox(k)}</div></div>`;
  return `<div class="fld"><label>Costos por categoría · valor ganado</label>${cats}${ing}</div>`;
}
function cutInput() { return `<label style="display:flex;align-items:center;gap:6px;color:var(--muted)">Fecha de corte <input class="in" type="date" data-cut value="${iso(cutDay())}" style="width:150px"></label>${P.cut ? '<button class="link" data-cutreset>Hoy</button>' : ''}`; }
function onCutChange(e) { const el = e.target; if (el.dataset && el.dataset.cut != null) { P.cut = el.value || null; if (P.cut && toDay(P.cut) === todayDay()) P.cut = null; save(); render(); return true; } return false; }
/* ---------- módulo Costos: valor ganado (EVM) con tendencias y pronósticos ---------- */
const EACM = [['cpi', 'BAC / CPI', 'Típico: el desempeño de costos actual se mantiene hasta el final'],
  ['cs', 'AC + (BAC − EV) / (CPI × SPI)', 'Costo y plazo: el atraso también encarece el trabajo restante'],
  ['atip', 'AC + (BAC − EV)', 'Atípico: lo restante se ejecuta según el presupuesto']];
const CVWS = [['res', 'Resumen y pronóstico'], ['ten', 'Tendencias'], ['det', 'Categorías y fases']];
const EVC = { pv: '#0d9488', pb: '#94a3b8', ev: '#3b82f6', ac: '#f97316', fc: '#e11d48', fac: '#10b981' };
const CSER = [['pv', 'PV planificado'], ['pb', 'PV línea base'], ['ev', 'EV ganado'], ['ac', 'AC real'], ['fc', 'Pronóstico'], ['fac', 'Facturación']];
function eacOf(k, m) { const cpi = k.ac > 0 ? k.ev / k.ac : null, spi = k.pv > 0 ? k.ev / k.pv : null, rest = Math.max(0, k.bac - k.ev);
  if (m === 'atip') return k.ac + rest;
  if (!cpi) return k.ac + rest;
  if (m === 'cs') return spi ? k.ac + rest / (cpi * spi) : k.bac / cpi;
  return k.bac / cpi; }
const mAx = v => { const a = Math.abs(v), f = (x, n) => (Math.round(x * n) / n).toLocaleString('es-CO');
  return a >= 1e9 ? f(v / 1e9, 10) + ' MM' : a >= 1e6 ? f(v / 1e6, 10) + ' M' : a >= 1e3 ? f(v / 1e3, 1) + ' k' : f(v, 100); };
const fI2 = v => v == null || !isFinite(v) ? '—' : v.toFixed(2);
// índice: verde ≥ 1, ámbar 0,90–1, rojo < 0,90 (TCPI al revés: menor es mejor)
const cI3 = (v, inv) => v == null || !isFinite(v) ? '' : inv ? (v > 1.1 ? 'var(--crit)' : v > 1 ? '#d97706' : '#059669') : (v < 0.9 ? 'var(--crit)' : v < 1 ? '#d97706' : '#059669');

/* --- gráficos SVG --- */
const CH = {}; // datos de cada gráfico para la información al pasar el cursor
function cChart(id, o) { // líneas por fecha · o = { a, b, H, lo, hi, fy, ft, ser:[{l,c,pts:[[d,v]],dash,w,area,dot}], refs:[{v,l,c}], vlines:[{d,l,c}], band:[lo,hi] }
  const W = o.W || 1000, H = o.H || 280, L0 = 74, Rr = 16, Tp = 14, B = 28, w = W - L0 - Rr, h = H - Tp - B;
  const vals = o.ser.flatMap(s => s.pts.map(p => p[1])).concat((o.refs || []).map(r => r.v)).filter(v => v != null && isFinite(v));
  let lo = o.lo ?? Math.min(0, ...vals), hi = o.hi ?? Math.max(1e-9, ...vals);
  if (o.lo == null && lo < 0) lo *= 1.1; if (o.hi == null) hi = hi + (hi - lo) * 0.08; if (hi - lo < 1e-9) hi = lo + 1;
  const a = o.a, b = Math.max(o.b, o.a + 1), X = d => L0 + (d - a) / (b - a) * w, Y = v => Tp + h - (clamp(v, lo, hi) - lo) / (hi - lo) * h, fy = o.fy || mAx;
  let g = '';
  for (let i = 0; i <= 4; i++) { const v = lo + (hi - lo) / 4 * i; g += `<line x1="${L0}" x2="${L0 + w}" y1="${Y(v)}" y2="${Y(v)}" style="stroke:var(--line)"/><text x="${L0 - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="11" style="fill:var(--muted)">${fy(v)}</text>`; }
  const span = b - a, unit = span > 900 ? 'quarter' : span > 100 ? 'month' : 'week'; let n = 0; for (let d = unitNext(a, unit); d <= b; d = unitNext(d, unit)) n++;
  const every = Math.max(1, Math.ceil(n / 12));
  for (let d = unitNext(a, unit), i = 0; d <= b; d = unitNext(d, unit), i++) { if (i % every) continue; const [y, mo, dd] = ymd(d);
    g += `<line x1="${X(d)}" x2="${X(d)}" y1="${Tp + h}" y2="${Tp + h + 4}" style="stroke:var(--muted)"/><text x="${X(d)}" y="${Tp + h + 17}" text-anchor="middle" font-size="11" style="fill:var(--muted)">${unit === 'week' ? dd + ' ' + MONTHS[mo] : MONTHS[mo] + ' ' + String(y).slice(2)}</text>`; }
  if (o.band) g += `<rect x="${L0}" width="${w}" y="${Y(o.band[1])}" height="${Math.max(0, Y(o.band[0]) - Y(o.band[1]))}" fill="#10b981" opacity=".09"/>`;
  (o.refs || []).forEach(r => { g += `<line x1="${L0}" x2="${L0 + w}" y1="${Y(r.v)}" y2="${Y(r.v)}" stroke="${r.c}" stroke-dasharray="${r.dash || '6 4'}"/>${r.l ? `<text x="${r.mid ? L0 + w * 0.45 : L0 + 4}" y="${Y(r.v) - 4}" font-size="11" fill="${r.c}">${r.l}</text>` : ''}`; });
  (o.vlines || []).forEach(r => { if (r.d < a || r.d > b) return; g += `<line x1="${X(r.d)}" x2="${X(r.d)}" y1="${Tp}" y2="${Tp + h}" stroke="${r.c}" stroke-dasharray="4 3"/><text x="${X(r.d) + (r.left || X(r.d) > L0 + w * 0.82 ? -4 : 4)}" y="${Tp + 11 + (r.dy || 0)}" ${r.left || X(r.d) > L0 + w * 0.82 ? 'text-anchor="end"' : ''} font-size="11" fill="${r.c}">${r.l}</text>`; });
  o.ser.forEach(s => { const p = s.pts.filter(q => q[1] != null && isFinite(q[1])); if (!p.length) return; const dd = 'M' + p.map(q => `${X(q[0]).toFixed(1)} ${Y(q[1]).toFixed(1)}`).join('L');
    if (s.area) g += `<path d="${dd}L${X(p[p.length - 1][0]).toFixed(1)} ${Y(Math.max(lo, 0)).toFixed(1)}L${X(p[0][0]).toFixed(1)} ${Y(Math.max(lo, 0)).toFixed(1)}Z" fill="${s.c}" opacity=".08"/>`;
    g += `<path d="${dd}" fill="none" stroke="${s.c}" stroke-width="${s.w || 2.5}" ${s.dash ? `stroke-dasharray="${s.dash}"` : ''} stroke-linejoin="round" stroke-linecap="round"/>`;
    if (s.dot) { const q = p[p.length - 1]; g += `<circle cx="${X(q[0]).toFixed(1)}" cy="${Y(q[1]).toFixed(1)}" r="5" fill="${s.c}" stroke="#fff" stroke-width="1.5"/>`; } });
  g += `<line class="cv-cur" x1="0" x2="0" y1="${Tp}" y2="${Tp + h}" style="stroke:var(--muted);display:none"/>`;
  CH[id] = { W, a, b, L0, w, X, ser: o.ser.filter(s => !s.noTip), ft: o.ft || money };
  return `<svg class="cv-ch" data-ch="${id}" viewBox="0 0 ${W} ${H}">${g}</svg>`;
}
function cvAt(pts, d) { // valor interpolado de una serie en el día d (null fuera de su rango)
  const p = pts.filter(q => q[1] != null && isFinite(q[1])); if (!p.length || d < p[0][0] || d > p[p.length - 1][0]) return null;
  for (let i = 1; i < p.length; i++) if (p[i][0] >= d) { const [d0, v0] = p[i - 1], [d1, v1] = p[i]; return d1 === d0 ? v1 : v0 + (v1 - v0) * (d - d0) / (d1 - d0); }
  return p[p.length - 1][1]; }
function chHover(root) {
  root.querySelectorAll('svg[data-ch]').forEach(svg => { const C = CH[svg.dataset.ch]; if (!C) return; const cur = svg.querySelector('.cv-cur');
    svg.onmousemove = e => { const r = svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * C.W, d = Math.round(C.a + (x - C.L0) / C.w * (C.b - C.a));
      if (d < C.a || d > C.b) { hideTip(); cur.style.display = 'none'; return; }
      const ls = C.ser.map(s => { const v = cvAt(s.pts, d); return v == null ? null : `${s.l}: ${C.ft(v)}`; }).filter(Boolean);
      cur.setAttribute('x1', C.X(d)); cur.setAttribute('x2', C.X(d)); cur.style.display = ''; tip(e, [fmtL(d), ...ls].join('\n')); };
    svg.onmouseleave = () => { hideTip(); cur.style.display = 'none'; }; });
}
function cBars(cats, ser, H) { // barras agrupadas verticales · cats:[etiqueta], ser:[{l,c,v:[...]}]
  const W = 1000, L0 = 74, Rr = 10, Tp = 12, B = 30, w = W - L0 - Rr, h = (H || 250) - Tp - B, all = ser.flatMap(s => s.v).filter(v => v != null);
  let lo = Math.min(0, ...all), hi = Math.max(1e-9, ...all); hi += (hi - lo) * 0.08; if (lo < 0) lo -= (hi - lo) * 0.05;
  const Y = v => Tp + h - (v - lo) / (hi - lo) * h, gw = w / Math.max(1, cats.length), bw = Math.max(2, gw * 0.78 / ser.length), every = Math.max(1, Math.ceil(cats.length / 14));
  let g = ''; for (let i = 0; i <= 4; i++) { const v = lo + (hi - lo) / 4 * i; g += `<line x1="${L0}" x2="${L0 + w}" y1="${Y(v)}" y2="${Y(v)}" style="stroke:var(--line)"/><text x="${L0 - 6}" y="${Y(v) + 4}" text-anchor="end" font-size="11" style="fill:var(--muted)">${mAx(v)}</text>`; }
  cats.forEach((c, i) => { const x0 = L0 + gw * i + gw * 0.11;
    ser.forEach((s, j) => { const v = s.v[i]; if (v == null) return; const y = Y(Math.max(v, 0)), y2 = Y(Math.min(v, 0));
      g += `<rect x="${(x0 + bw * j).toFixed(1)}" y="${y.toFixed(1)}" width="${(bw - 1).toFixed(1)}" height="${Math.max(0.5, y2 - y).toFixed(1)}" rx="2" fill="${s.c}"><title>${esc(c)} · ${s.l}: ${money(v)}</title></rect>`; });
    if (i % every === 0) g += `<text x="${(L0 + gw * i + gw / 2).toFixed(1)}" y="${Tp + h + 18}" text-anchor="middle" font-size="11" style="fill:var(--muted)">${esc(c)}</text>`; });
  g += `<line x1="${L0}" x2="${L0 + w}" y1="${Y(0)}" y2="${Y(0)}" style="stroke:var(--muted)"/>`;
  return `<svg class="cv-ch" viewBox="0 0 ${W} ${H || 250}">${g}</svg>`;
}
function cGauge(lbl, v, sub, inv) { // medidor semicircular de 0,50 a 1,50
  const lo = 0.5, hi = 1.5, cx = 100, cy = 86, r = 66, ang = x => Math.PI * (1 - (clamp(x, lo, hi) - lo) / (hi - lo)), P2 = (x, rr) => [cx + rr * Math.cos(ang(x)), cy - rr * Math.sin(ang(x))];
  const arc = (x0, x1, c) => { const [a0, b0] = P2(x0, r), [a1, b1] = P2(x1, r); return `<path d="M${a0.toFixed(1)} ${b0.toFixed(1)}A${r} ${r} 0 0 1 ${a1.toFixed(1)} ${b1.toFixed(1)}" fill="none" stroke="${c}" stroke-width="13"/>`; };
  const z = inv ? [[0.5, 1, '#10b981'], [1, 1.1, '#f59e0b'], [1.1, 1.5, '#ef4444']] : [[0.5, 0.9, '#ef4444'], [0.9, 1, '#f59e0b'], [1, 1.5, '#10b981']];
  const ok = v != null && isFinite(v), [nx, ny] = P2(ok ? v : 1, r - 16);
  return `<div class="cv-g"><svg viewBox="0 0 200 120">${z.map(q => arc(...q)).join('')}<text x="${cx - r}" y="${cy + 16}" text-anchor="middle" font-size="10" style="fill:var(--muted)">0,5</text><text x="${cx}" y="${cy - r - 8}" text-anchor="middle" font-size="10" style="fill:var(--muted)">1,0</text><text x="${cx + r}" y="${cy + 16}" text-anchor="middle" font-size="10" style="fill:var(--muted)">1,5</text>
    ${ok ? `<line x1="${cx}" y1="${cy}" x2="${nx.toFixed(1)}" y2="${ny.toFixed(1)}" style="stroke:var(--text)" stroke-width="3" stroke-linecap="round"/>` : ''}<circle cx="${cx}" cy="${cy}" r="6" style="fill:var(--text)"/>
    <text x="${cx}" y="${cy + 29}" text-anchor="middle" font-size="22" font-weight="700" fill="${ok ? cI3(v, inv) : '#94a3b8'}">${fI2(v)}</text></svg><b>${lbl}</b><small>${sub || ''}</small></div>`;
}
function cQuad(items) { // matriz SPI (x) vs CPI (y) por fase
  const W = 560, H = 380, L0 = 46, Tp = 12, Rr = 12, B = 34, w = W - L0 - Rr, h = H - Tp - B, sv = items.flatMap(x => [x.spi, x.cpi]).filter(v => v != null);
  const ext = Math.max(0.2, ...sv.map(v => Math.abs(v - 1) * 1.3)), lo = Math.max(0, 1 - ext), hi = 1 + ext, X = v => L0 + (clamp(v, lo, hi) - lo) / (hi - lo) * w, Y = v => Tp + h - (clamp(v, lo, hi) - lo) / (hi - lo) * h;
  const mb = Math.max(1, ...items.map(x => x.bac));
  let g = `<rect x="${X(1)}" y="${Tp}" width="${L0 + w - X(1)}" height="${Y(1) - Tp}" fill="#10b981" opacity=".08"/><rect x="${L0}" y="${Y(1)}" width="${X(1) - L0}" height="${Tp + h - Y(1)}" fill="#ef4444" opacity=".08"/>
    <rect x="${L0}" y="${Tp}" width="${X(1) - L0}" height="${Y(1) - Tp}" fill="#f59e0b" opacity=".07"/><rect x="${X(1)}" y="${Y(1)}" width="${L0 + w - X(1)}" height="${Tp + h - Y(1)}" fill="#f59e0b" opacity=".07"/>
    <rect x="${L0}" y="${Tp}" width="${w}" height="${h}" fill="none" style="stroke:var(--line)"/>
    <line x1="${X(1)}" x2="${X(1)}" y1="${Tp}" y2="${Tp + h}" style="stroke:var(--muted)" stroke-dasharray="4 3"/><line x1="${L0}" x2="${L0 + w}" y1="${Y(1)}" y2="${Y(1)}" style="stroke:var(--muted)" stroke-dasharray="4 3"/>
    <text x="${L0 + w - 6}" y="${Tp + 14}" text-anchor="end" font-size="11" fill="#059669">Adelantado · bajo presupuesto</text><text x="${L0 + 6}" y="${Tp + 14}" font-size="11" fill="#b45309">Atrasado · bajo presupuesto</text>
    <text x="${L0 + w - 6}" y="${Tp + h - 6}" text-anchor="end" font-size="11" fill="#b45309">Adelantado · sobrecosto</text><text x="${L0 + 6}" y="${Tp + h - 6}" font-size="11" fill="#e11d48">Atrasado · sobrecosto</text>
    <text x="${L0 + w / 2}" y="${H - 6}" text-anchor="middle" font-size="11" style="fill:var(--muted)">SPI · cronograma →</text><text x="12" y="${Tp + h / 2}" text-anchor="middle" font-size="11" style="fill:var(--muted)" transform="rotate(-90 12 ${Tp + h / 2})">CPI · costo →</text>`;
  [lo, 1, hi].forEach(v => { g += `<text x="${X(v)}" y="${Tp + h + 14}" text-anchor="middle" font-size="10" style="fill:var(--muted)">${v.toFixed(2)}</text><text x="${L0 - 4}" y="${Y(v) + 3}" text-anchor="end" font-size="10" style="fill:var(--muted)">${v.toFixed(2)}</text>`; });
  items.filter(x => x.spi != null && x.cpi != null).sort((p, q) => q.bac - p.bac).forEach(x => { const rr = 6 + 16 * Math.sqrt(x.bac / mb);
    g += `<g class="cv-pt" data-id="${x.id}"><circle cx="${X(x.spi).toFixed(1)}" cy="${Y(x.cpi).toFixed(1)}" r="${rr.toFixed(1)}" fill="${x.c}" fill-opacity=".75" stroke="#fff" stroke-width="1.5"/><title>${esc(x.l)}\nSPI ${fI2(x.spi)} · CPI ${fI2(x.cpi)}\nBAC ${money(x.bac)}</title></g>
      <text x="${(X(x.spi) + rr + 3).toFixed(1)}" y="${(Y(x.cpi) + 4).toFixed(1)}" font-size="11" font-weight="700" style="fill:var(--text2);pointer-events:none">${esc(x.s)}</text>`; });
  return `<svg class="cv-ch" viewBox="0 0 ${W} ${H}" style="max-width:640px;margin:0 auto">${g}</svg>`;
}

/* --- cálculo EVM del alcance activo (P ya calculado) --- */
function evmCalc(cut, m, gr) {
  const td = todayDay(), ts = T(), roots = ts.filter(t => !t.parent), leaves = ts.filter(t => !R[t.id].kids.length);
  const z = () => ({ bac: 0, pv: 0, ev: 0, ac: 0 }), tot = Object.assign(z(), { cat: {}, fac: 0, res: 0 }); CCATS.forEach(([k]) => tot.cat[k] = z());
  roots.forEach(t => { const k = costTot(t.id, cut); ['bac', 'pv', 'ev', 'ac', 'fac', 'res'].forEach(x => tot[x] += k[x]); CCATS.forEach(([c]) => { for (const f in tot.cat[c]) tot.cat[c][f] += k.cat[c][f]; }); });
  const sum = D => { const k = { bac: 0, pv: 0, ev: 0, ac: 0, fac: 0 }; roots.forEach(t => { const x = costTot(t.id, D); for (const f in k) k[f] += x[f]; }); return k; };
  const LB = leaves.map(t => ({ t, bac: (t.costs || []).reduce((s, it) => s + (it.cat === 'ing' ? 0 : itBAC(it)), 0) })).filter(x => x.bac > 0);
  const BL = P.baseline && P.baseline.tasks && Object.keys(P.baseline.tasks).length ? P.baseline.tasks : null;
  const pvD = D => LB.reduce((s, x) => s + x.bac * planFrac(x.t, D), 0);
  const pbD = BL ? D => LB.reduce((s, x) => { const q = BL[x.t.id]; if (!q) return s + x.bac * planFrac(x.t, D); const es = wi(snap(q.s)), ef = wi(q.e + 1); return s + x.bac * (ef > es ? clamp((wi(D + 1) - es) / (ef - es), 0, 1) : (wi(D + 1) > es ? 1 : 0)); }, 0) : null;
  let { a, b } = projSpan(); const b0 = b;
  ts.forEach(t => { (t.cobros || []).forEach(c => { if (c.d != null && c.d <= cut) a = Math.min(a, c.d); }); });
  // cronograma ganado (Earned Schedule): ES = momento en que el PV alcanzó el EV actual
  const i0 = wi(a), PD = Math.max(1, wi(b0 + 1) - i0), AT = clamp(wi(cut + 1) - i0, 0, 1e6);
  let ES = null; if (tot.bac > 0) { if (tot.ev >= tot.bac - 0.5) ES = PD; else { let prev = 0; ES = 0; for (let k = 1; k <= PD; k++) { const v = pvD(wd(i0 + k - 1)); if (v >= tot.ev) { ES = k - 1 + (v > prev ? (tot.ev - prev) / (v - prev) : 0); break; } prev = v; ES = k; } } }
  const spit = ES != null && AT > 0 ? ES / AT : null, done = tot.bac > 0 && tot.ev >= tot.bac - 0.5;
  const ieac = done ? null : spit && spit > 0.05 ? Math.max(Math.round(PD / spit), AT + 1) : null;
  const fin = done ? null : ieac ? wd(i0 + ieac - 1) : b0, delay = fin != null ? wi(fin) - wi(b0) : null;
  const eacs = {}; EACM.forEach(([k]) => eacs[k] = tot.bac > 0 ? eacOf(tot, k) : 0);
  const eac = eacs[m], X = evmIdx(tot), etc = Math.max(0, eac - tot.ac), vac = tot.bac - eac;
  const tcpi = tot.bac - tot.ac > 0 ? (tot.bac - tot.ev) / (tot.bac - tot.ac) : null, tcpiE = eac - tot.ac > 0 ? (tot.bac - tot.ev) / (eac - tot.ac) : null;
  // curva S: PV completo, EV/AC/facturación hasta el corte y proyección al fin pronosticado
  const end = Math.max(b0, cut, fin || b0), st = Math.max(1, Math.ceil((end - a + 1) / 160)), days = [];
  for (let d = a - 1; d < end; d += st) days.push(d); days.push(end); if (!days.includes(cut) && cut > a - 1 && cut < end) days.push(cut); days.sort((p, q) => p - q);
  const S = days.map(d => { const o = { d, pv: pvD(d), pb: pbD ? pbD(d) : null }; if (d <= cut) { const k = sum(d); o.ev = k.ev; o.ac = k.ac; o.fac = k.fac; } return o; });
  // tendencias: semanal o mensual hasta el corte
  const tp = []; let d0 = gr === 'm' ? dayOf(ymd(a)[0], ymd(a)[1] + 1, 1) - 1 : a + ((7 - dow(a)) % 7);
  for (let d = d0; d < cut; d = gr === 'm' ? dayOf(ymd(d + 1)[0], ymd(d + 1)[1] + 1, 1) - 1 : d + 7) if (d >= a) tp.push(d); tp.push(cut);
  const TR = tp.map(d => { const k = sum(d); k.pv = pvD(d); k.bac = tot.bac; const cpi = k.ac > 0 ? k.ev / k.ac : null, spi = k.pv > 0 ? k.ev / k.pv : null;
    return { d, ...k, cpi, spi, cv: k.ev - k.ac, sv: k.ev - k.pv, eac: k.ac > 0 || k.ev > 0 ? eacOf(k, m) : null }; });
  // períodos mensuales (valores del período y acumulados)
  const PER = []; let prv = { pv: 0, ev: 0, ac: 0, fac: 0 };
  for (let ms = dayOf(ymd(a)[0], ymd(a)[1], 1); ms <= Math.max(b0, cut); ms = unitNext(ms, 'month')) {
    const me = unitNext(ms, 'month') - 1, past = ms <= cut, dd = Math.min(me, cut), k = past ? sum(dd) : null, pv = pvD(me);
    const row = { ms, me, past, part: past && me > cut, pv, ppv: pv - prv.pv, ev: k ? k.ev : null, pev: k ? k.ev - prv.ev : null, ac: k ? k.ac : null, pac: k ? k.ac - prv.ac : null, fac: k ? k.fac : null, pfac: k ? k.fac - prv.fac : null };
    if (k) { row.cpi = k.ac > 0 ? k.ev / k.ac : null; row.spi = pvD(dd) > 0 ? k.ev / pvD(dd) : null; row.eac = k.ac > 0 ? eacOf({ bac: tot.bac, pv: pvD(dd), ev: k.ev, ac: k.ac }, m) : null; prv = { pv, ev: k.ev, ac: k.ac, fac: k.fac }; } else prv.pv = pv;
    PER.push(row); }
  const est = leaves.filter(t => LB.some(x => x.t === t) && (t.progress > 0) && !((+t.qp > 0 && (t.log || []).length) || (t.plog || []).length)).length;
  const noAlog = leaves.filter(t => (t.costs || []).some(it => it.cat !== 'ing' && itAC(it) > 0) && !(t.alog || []).length).length;
  return { cut, td, m, roots, leaves, tot, X, a, b0, end, S, TR, PER, ES, AT, PD, spit, fin, delay, done, eacs, eac, etc, vac, tcpi, tcpiE, est, noAlog, hasBL: !!BL };
}
function cvRead(E) { // lectura automática de los indicadores
  const k = E.tot, X = E.X, out = [], pc = v => dPct(v * 100);
  if (!(k.bac > 0)) return ['Registre el presupuesto (BAC) por categoría en las tareas para calcular el valor ganado.'];
  out.push(`Se ha ganado el <b>${pc(k.ev / k.bac)}</b> del presupuesto, frente a un <b>${pc(k.pv / k.bac)}</b> planificado a la fecha de corte, y se ha gastado el <b>${pc(k.ac / k.bac)}</b>.`);
  if (X.cpi != null) out.push(`Por cada ${esc(P.currency || '$')} 1 gastado se obtienen <b style="color:${cI3(X.cpi)}">${esc(P.currency || '$')} ${X.cpi.toFixed(2)}</b> de valor ganado (CPI): ${X.cpi < 1 ? 'el trabajo está costando más de lo presupuestado.' : 'el trabajo se ejecuta dentro o por debajo del presupuesto.'}`);
  else out.push('Aún no hay costo real (AC) registrado: el CPI y los pronósticos de costo usan el presupuesto.');
  if (X.spi != null) out.push(`Se ha ejecutado el <b style="color:${cI3(X.spi)}">${pc(X.spi)}</b> del trabajo planificado a la fecha (SPI)${E.spit != null ? `; en tiempo, el avance equivale a ${(Math.round(E.ES * 10) / 10).toLocaleString('es-CO')} de ${E.AT} días laborables transcurridos (SPI(t) ${fI2(E.spit)})` : ''}.`);
  if (k.ac > 0) out.push(`Si la tendencia continúa (${EACM.find(x => x[0] === E.m)[1]}), el proyecto costará <b>${money(E.eac)}</b>: ${E.vac < -0.5 ? `un <b style="color:var(--crit)">sobrecosto de ${money(-E.vac)}</b> (${pc(-E.vac / k.bac)} del BAC).` : `un <b style="color:#059669">ahorro de ${money(E.vac)}</b> frente al BAC.`}`);
  if (E.done) out.push('El trabajo presupuestado está completo.');
  else if (E.fin != null) out.push(`Fin pronosticado: <b>${fmtL(E.fin)}</b>${E.delay ? ` · <b style="color:${E.delay > 0 ? 'var(--crit)' : '#059669'}">${Math.abs(E.delay)} días laborables ${E.delay > 0 ? 'después' : 'antes'}</b> del fin programado (${fmtL(E.b0)})` : ', en la fecha programada'}.`);
  if (E.tcpi != null && k.ac > 0) out.push(`Para terminar dentro del BAC, el trabajo restante debe ejecutarse con un CPI de <b style="color:${cI3(E.tcpi, 1)}">${E.tcpi.toFixed(2)}</b> (TCPI)${E.tcpi > 1.1 ? ': es poco probable; conviene revisar el presupuesto o aprobar un nuevo EAC.' : E.tcpi > 1 ? ': exige mejorar la eficiencia actual.' : ': alcanzable con el desempeño actual.'}`);
  const tr = E.TR.filter(x => x.cpi != null); if (tr.length >= 3) { const c1 = tr[tr.length - 1].cpi, c0 = tr[Math.max(0, tr.length - 4)].cpi, dlt = c1 - c0; if (Math.abs(dlt) >= 0.02) out.push(`Tendencia del CPI en los últimos ${Math.min(3, tr.length - 1)} ${UI.cgr === 'm' ? 'meses' : 'cortes semanales'}: <b style="color:${dlt > 0 ? '#059669' : 'var(--crit)'}">${dlt > 0 ? 'mejorando' : 'empeorando'}</b> (${c0.toFixed(2)} → ${c1.toFixed(2)}).`); }
  const wc = COSTC.map(([c, l]) => ({ l, cv: k.cat[c].ev - k.cat[c].ac, ac: k.cat[c].ac })).filter(x => x.ac > 0).sort((p, q) => p.cv - q.cv)[0];
  if (wc && wc.cv < -0.5) out.push(`Mayor sobrecosto por categoría: <b>${esc(wc.l)}</b> (CV ${money(wc.cv)}).`);
  if (E.est || E.noAlog) out.push(`<span style="color:var(--muted)">Precisión del historial: ${E.est ? `${E.est} tarea(s) sin registros de avance (su avance histórico se estima de forma lineal)` : ''}${E.est && E.noAlog ? ' y ' : ''}${E.noAlog ? `${E.noAlog} tarea(s) con AC registrado antes del historial de costos (se distribuye según su avance)` : ''}. Los nuevos registros quedan fechados automáticamente.</span>`);
  return out;
}
function cvKpis(E) {
  const k = E.tot, X = E.X, pc = (v, t) => t > 0 ? dPct(v / t * 100) : '—';
  return `<div class="cv-sec">Desempeño al corte · ${fmtL(E.cut)}</div><div class="kpis">
      ${dK('Presupuesto (BAC)', money(k.bac), 'costo total de las 6 categorías')}
      ${dK('Valor planificado (PV)', money(k.pv), `${pc(k.pv, k.bac)} del BAC programado`)}
      ${dK('Valor ganado (EV)', money(k.ev), `${pc(k.ev, k.bac)} completado`)}
      ${dK('Costo real (AC)', money(k.ac), `${pc(k.ac, k.bac)} del BAC gastado`)}
      ${dK('CV = EV − AC', money(X.cv), X.cv < -0.5 ? 'Sobrecosto' : 'Dentro del presupuesto', cVar(X.cv))}
      ${dK('SV = EV − PV', money(X.sv), X.sv < -0.5 ? 'Retraso frente al plan' : 'A tiempo o adelantado', cVar(X.sv))}
      ${dK('CPI = EV / AC', fI2(X.cpi), X.cpi == null ? 'sin costo real' : X.cpi < 1 ? 'Ineficiencia en costos' : 'Eficiente en costos', cI3(X.cpi))}
      ${dK('SPI = EV / PV', fI2(X.spi), X.spi == null ? 'sin valor planificado' : X.spi < 1 ? 'Avance más lento de lo previsto' : 'Según o mejor que el plan', cI3(X.spi))}
    </div><div class="cv-sec">Pronóstico al cierre · ${esc(EACM.find(x => x[0] === E.m)[1])}</div><div class="kpis">
      ${dK('Estimado al terminar (EAC)', money(E.eac), k.bac ? `${dPct(E.eac / k.bac * 100)} del BAC` : '', E.eac > k.bac + 0.5 ? 'var(--crit)' : '')}
      ${dK('Por gastar (ETC)', money(E.etc), 'EAC − AC')}
      ${dK('Variación al terminar (VAC)', money(E.vac), E.vac < -0.5 ? 'Sobrecosto proyectado' : 'Ahorro o equilibrio', cVar(E.vac))}
      ${dK('TCPI (meta BAC)', fI2(E.tcpi), E.tcpi == null ? 'presupuesto agotado' : E.tcpi > 1.1 ? 'Meta poco realista' : E.tcpi > 1 ? 'Exige mejorar' : 'Alcanzable', cI3(E.tcpi, 1))}
      ${dK('Fin pronosticado', E.done ? 'Terminado' : E.fin != null ? fmtL(E.fin) : '—', E.done ? '' : E.delay ? `${E.delay > 0 ? '+' : ''}${E.delay} d lab. vs. ${fmtD(E.b0)}` : `programado ${fmtD(E.b0)}`, E.delay > 0 ? 'var(--crit)' : E.delay < 0 ? '#059669' : '')}
      ${dK('SPI(t) · cronograma ganado', fI2(E.spit), E.ES != null ? `ES ${(Math.round(E.ES * 10) / 10).toLocaleString('es-CO')} de ${E.AT} d lab. transcurridos` : 'sin valor planificado', cI3(E.spit))}
      ${dK('Facturación', money(k.fac), 'cobros registrados al corte')}
      ${dK('Resultado', money(k.res), k.fac ? `margen ${dPct(k.res / k.fac * 100)} · facturación − AC` : 'facturación − AC', cVar(k.res))}
    </div>`;
}
function cvCurve(E) {
  const on = UI.cser || {}, has = k => on[k] !== 0 && (k !== 'pb' || E.hasBL), k = E.tot, pre = E.S.filter(s => s.ev != null), ser = [];
  if (has('pb')) ser.push({ l: 'PV línea base', c: EVC.pb, w: 2, dash: '5 4', pts: E.S.map(s => [s.d, s.pb]) });
  if (has('pv')) ser.push({ l: 'PV planificado', c: EVC.pv, area: 1, pts: E.S.map(s => [s.d, s.pv]) });
  if (has('fac')) ser.push({ l: 'Facturación', c: EVC.fac, w: 2, pts: pre.map(s => [s.d, s.fac]) });
  if (has('ev')) ser.push({ l: 'EV ganado', c: EVC.ev, w: 3, dot: 1, pts: pre.map(s => [s.d, s.ev]) });
  if (has('ac')) ser.push({ l: 'AC real', c: EVC.ac, w: 3, dot: 1, pts: pre.map(s => [s.d, s.ac]) });
  if (has('fc') && !E.done && E.fin != null && E.fin > E.cut) { ser.push({ l: 'EV pronosticado', c: EVC.ev, w: 2, dash: '3 4', pts: [[E.cut, k.ev], [E.fin, k.bac]] });
    if (k.ac > 0) ser.push({ l: 'AC pronosticado (EAC)', c: EVC.fc, w: 2, dash: '3 4', pts: [[E.cut, k.ac], [E.fin, E.eac]] }); }
  const refs = [{ v: k.bac, l: `BAC ${money(k.bac)}`, c: '#64748b' }]; if (has('fc') && k.ac > 0 && Math.abs(E.eac - k.bac) > 0.5) refs.push({ v: E.eac, l: `EAC ${money(E.eac)}`, c: E.eac > k.bac ? EVC.fc : '#059669', dash: '2 3', mid: 1 });
  const vl = [{ d: E.cut, l: 'Corte', c: '#f97316' }]; if (E.fin != null && E.fin !== E.b0 && has('fc')) vl.push({ d: E.fin, l: 'Fin pronosticado', c: EVC.fc, left: E.fin < E.b0, dy: 14 }); vl.push({ d: E.b0, l: 'Fin programado', c: '#64748b', left: E.fin != null && E.fin > E.b0, dy: 28 });
  const tg = `<div class="cv-tg">${CSER.filter(([s]) => s !== 'pb' || E.hasBL).map(([s, l]) => `<button class="${on[s] !== 0 ? 'on' : ''}" data-cser="${s}"><i style="background:${EVC[s]}"></i>${l}</button>`).join('')}</div>`;
  return dCard(`Curva S de valor ganado <small>PV, EV y AC acumulados; proyección hasta el fin pronosticado</small>`, tg + cChart('cvS', { a: E.a - 1, b: E.end, H: 320, ser, refs, vlines: vl }), 'w2');
}
function cvRes(E) {
  const k = E.tot;
  if (!(k.bac > 0) && !k.ac && !k.fac) return cvKpis(E) + '<div class="empty">Aún no hay costos. Abra una tarea (doble clic en el Gantt) y registre el BAC por categoría, el AC y los cobros.</div>';
  const bars = [['Planificado (PV)', k.pv, EVC.pv], ['Ganado (EV)', k.ev, EVC.ev], ['Gastado (AC)', k.ac, EVC.ac], ['Pronóstico (EAC)', E.eac, EVC.fc]];
  const mx = Math.max(k.bac, E.eac, k.ac, 1);
  const pb = `<div class="db-hb">${bars.map(([l, v, c]) => `<div class="db-hr"><span>${l}</span><div class="db-tr cv-tr"><i style="width:${v / mx * 100}%;background:${c}"></i><em style="left:${k.bac / mx * 100}%"></em></div><b>${k.bac ? dPct(v / k.bac * 100) : '—'}</b></div>`).join('')}</div><div class="db-leg"><span>Porcentaje del BAC · la marca vertical es el BAC (${money(k.bac)})</span></div>`;
  const fc = `<table class="tbl db-t"><thead><tr><th>Método</th><th class="num">EAC</th><th class="num">ETC</th><th class="num">VAC</th><th class="num">TCPI (EAC)</th></tr></thead><tbody>
    ${EACM.map(([c, f, d]) => { const e = E.eacs[c], vac = k.bac - e, t = e - k.ac > 0 ? (k.bac - k.ev) / (e - k.ac) : null; return `<tr class="db-link${c === E.m ? ' cv-on' : ''}" data-ceacm="${c}" title="Usar este método en el pronóstico"><td><b>${f}</b><br><small style="color:var(--muted)">${d}</small></td><td class="num">${money(e)}</td><td class="num">${money(Math.max(0, e - k.ac))}</td><td class="num" style="color:${cVar(vac)}">${money(vac)}</td><td class="num">${fI2(t)}</td></tr>`; }).join('')}
    </tbody></table><div class="db-leg"><span>Clic en un método para usarlo en el tablero · Rango EAC: ${money(Math.min(...Object.values(E.eacs)))} – ${money(Math.max(...Object.values(E.eacs)))}</span></div>`;
  return cvKpis(E) + `<div class="db-grid">${cvCurve(E)}
    ${dCard('Índices de desempeño', `<div class="cv-gs">${cGauge('CPI', E.X.cpi, 'eficiencia en costos')}${cGauge('SPI', E.X.spi, 'eficiencia en cronograma')}${cGauge('SPI(t)', E.spit, 'cronograma ganado')}${cGauge('TCPI', E.tcpi, 'eficiencia requerida', 1)}</div><div class="db-leg"><span><i style="background:#10b981"></i>Favorable</span><span><i style="background:#f59e0b"></i>En observación</span><span><i style="background:#ef4444"></i>Crítico</span></div>`)}
    ${dCard('Lectura del valor ganado', `<ul class="cv-read">${cvRead(E).map(x => `<li>${x}</li>`).join('')}</ul>`)}
    ${dCard('Pronóstico del costo final (EAC)', fc)}
    ${dCard('Planificado, ganado, gastado y pronóstico', pb)}
  </div>`;
}
function cvTen(E) {
  const tr = E.TR, gl = UI.cgr === 'm' ? 'mensual' : 'semanal', a = tr.length ? Math.min(tr[0].d, E.cut) - 1 : E.a, b = E.cut;
  if (!(E.tot.bac > 0)) return '<div class="empty">Registre el presupuesto (BAC) por categoría en las tareas para ver las tendencias.</div>';
  const idx = cChart('cvI', { W: 620, a, b, H: 300, lo: Math.max(0, Math.min(0.5, ...tr.flatMap(x => [x.cpi, x.spi]).filter(v => v != null)) - 0.1), hi: Math.min(2.5, Math.max(1.5, ...tr.flatMap(x => [x.cpi, x.spi]).filter(v => v != null)) + 0.1), fy: v => v.toFixed(2), ft: v => v.toFixed(2), band: [0.9, 1.1],
    refs: [{ v: 1, l: '1,00', c: '#64748b' }], ser: [{ l: 'CPI', c: EVC.ac, dot: 1, pts: tr.map(x => [x.d, x.cpi]) }, { l: 'SPI', c: EVC.ev, dot: 1, pts: tr.map(x => [x.d, x.spi]) }] });
  const vr = cChart('cvV', { W: 620, a, b, H: 300, refs: [{ v: 0, c: '#64748b' }], ser: [{ l: 'CV = EV − AC', c: EVC.ac, dot: 1, pts: tr.map(x => [x.d, x.cv]) }, { l: 'SV = EV − PV', c: EVC.ev, dot: 1, pts: tr.map(x => [x.d, x.sv]) }] });
  const ea = cChart('cvE', { W: 620, a, b, H: 300, refs: [{ v: E.tot.bac, l: 'BAC', c: '#64748b' }], ser: [{ l: 'EAC', c: EVC.fc, dot: 1, pts: tr.map(x => [x.d, x.eac]) }, { l: 'AC', c: EVC.ac, w: 2, pts: tr.map(x => [x.d, x.ac]) }] });
  const cf = cChart('cvF', { W: 620, a, b, H: 300, ser: [{ l: 'Facturación acumulada', c: EVC.fac, area: 1, dot: 1, pts: tr.map(x => [x.d, x.fac]) }, { l: 'AC acumulado', c: EVC.ac, dot: 1, pts: tr.map(x => [x.d, x.ac]) }, { l: 'Resultado', c: '#64748b', w: 2, dash: '4 3', pts: tr.map(x => [x.d, x.fac - x.ac]) }] });
  const lg = (...s) => `<div class="db-leg">${s.map(([l, c, d]) => `<span><i style="background:${c}${d ? ';height:2px' : ''}"></i>${l}</span>`).join('')}</div>`;
  const per = E.PER, lab = r => MONTHS[ymd(r.ms)[1]] + ' ' + String(ymd(r.ms)[0]).slice(2);
  const bars = cBars(per.map(lab), [{ l: 'PV', c: EVC.pv, v: per.map(r => r.ppv) }, { l: 'EV', c: EVC.ev, v: per.map(r => r.pev) }, { l: 'AC', c: EVC.ac, v: per.map(r => r.pac) }, { l: 'Facturación', c: EVC.fac, v: per.map(r => r.pfac) }]);
  const nm = v => v == null ? '' : money(v);
  const tbl = `<div class="wl-wrap"><table class="tbl db-t"><thead><tr><th>Mes</th><th class="num">PV mes</th><th class="num">EV mes</th><th class="num">AC mes</th><th class="num">PV acum.</th><th class="num">EV acum.</th><th class="num">AC acum.</th><th class="num">CPI</th><th class="num">SPI</th><th class="num">EAC</th><th class="num">Facturación mes</th></tr></thead><tbody>
    ${per.map(r => `<tr style="${r.past ? '' : 'color:var(--muted)'}"><td>${MONTHS_L[ymd(r.ms)[1]]} ${ymd(r.ms)[0]}${r.part ? ' <small>(al corte)</small>' : !r.past ? ' <small>(plan)</small>' : ''}</td><td class="num">${nm(r.ppv)}</td><td class="num">${nm(r.pev)}</td><td class="num">${nm(r.pac)}</td><td class="num">${nm(r.pv)}</td><td class="num">${nm(r.ev)}</td><td class="num">${nm(r.ac)}</td>
      <td class="num" style="color:${cI3(r.cpi)}">${r.past ? fI2(r.cpi) : ''}</td><td class="num" style="color:${cI3(r.spi)}">${r.past ? fI2(r.spi) : ''}</td><td class="num">${nm(r.eac)}</td><td class="num">${r.pfac ? money(r.pfac) : ''}</td></tr>`).join('')}</tbody></table></div>`;
  return `<div class="db-grid">
    ${dCard(`Tendencia de los índices CPI y SPI <small>corte ${gl}; franja 0,90–1,10</small>`, idx + lg(['CPI', EVC.ac], ['SPI', EVC.ev], ['Meta 1,00', '#64748b', 1]))}
    ${dCard(`Tendencia de las variaciones CV y SV <small>corte ${gl}</small>`, vr + lg(['CV costo', EVC.ac], ['SV cronograma', EVC.ev]))}
    ${dCard(`Evolución del pronóstico EAC <small>${esc(EACM.find(x => x[0] === E.m)[1])}</small>`, ea + lg(['EAC', EVC.fc], ['AC acumulado', EVC.ac], ['BAC', '#64748b', 1]))}
    ${dCard('Facturación vs. costo real acumulados', cf + lg(['Facturación', EVC.fac], ['AC', EVC.ac], ['Resultado', '#64748b', 1]))}
    ${dCard('Valores por mes <small>PV, EV, AC y facturación de cada período</small>', bars + lg(['PV', EVC.pv], ['EV', EVC.ev], ['AC', EVC.ac], ['Facturación', EVC.fac]), 'w2')}
    ${dCard('Tabla por período', tbl, 'w2')}
  </div>`;
}
function cvDet(E) {
  const tot = E.tot, cut = E.cut, m = E.m, rows = [];
  const walk = (id, lvl) => { const r = R[id], k = costTot(id, cut); if (lvl > 0 || r.kids.length || k.bac || k.fac || k.ac) rows.push([id, lvl, k]); if (!r.t.collapsedCost) r.kids.forEach(x => walk(x, lvl + 1)); };
  E.roots.forEach(t => walk(t.id, 0));
  const evRow = k => { const x = evmIdx(k), e = k.bac ? eacOf(k, m) : 0; return `<td class="num">${money(k.bac)}</td><td class="num">${money(k.pv)}</td><td class="num">${money(k.ev)}</td><td class="num">${money(k.ac)}</td>
    <td class="num" style="color:${cVar(x.cv)}">${money(x.cv)}</td><td class="num" style="color:${cVar(x.sv)}">${money(x.sv)}</td><td class="num" style="color:${cI3(x.cpi)}">${fI2(x.cpi)}</td><td class="num" style="color:${cI3(x.spi)}">${fI2(x.spi)}</td>
    <td class="num">${money(e)}</td><td class="num" style="color:${cVar(k.bac - e)}">${money(k.bac - e)}</td>`; };
  const H = '<th class="num">BAC</th><th class="num">PV</th><th class="num">EV</th><th class="num">AC</th><th class="num">CV</th><th class="num">SV</th><th class="num">CPI</th><th class="num">SPI</th><th class="num">EAC</th><th class="num">VAC</th>';
  const cm = Math.max(1, ...COSTC.map(([c]) => Math.max(tot.cat[c].bac, tot.cat[c].ac, tot.cat[c].bac ? eacOf(tot.cat[c], m) : 0)));
  const catB = `<div class="db-dual">${COSTC.map(([c, l, col]) => { const k = tot.cat[c], x = evmIdx(k);
    return `<div class="db-hr cv-cr"><span><i class="cdot" style="background:${col}"></i>${l}</span><div><div class="db-tr"><i style="width:${k.bac / cm * 100}%;background:#94a3b8"></i></div><div class="db-tr"><i style="width:${k.ev / cm * 100}%;background:${EVC.ev}"></i></div><div class="db-tr"><i style="width:${k.ac / cm * 100}%;background:${EVC.ac}"></i></div></div><b style="color:${cI3(x.cpi)}">CPI ${fI2(x.cpi)}</b></div>`; }).join('')}</div>
    <div class="db-leg"><span><i style="background:#94a3b8"></i>BAC</span><span><i style="background:${EVC.ev}"></i>EV</span><span><i style="background:${EVC.ac}"></i>AC</span></div>`;
  const qi = E.roots.map((t, i) => { const k = costTot(t.id, cut), x = evmIdx(k); return { id: t.id, l: `${R[t.id].wbs} ${t.name}`, s: R[t.id].wbs, spi: x.spi, cpi: x.cpi, bac: k.bac, c: RCOLORS[i % RCOLORS.length] }; }).filter(x => x.bac > 0);
  const quad = qi.some(x => x.spi != null && x.cpi != null) ? cQuad(qi) + `<div class="db-leg">${qi.map(x => `<span class="db-link" data-id="${x.id}"><i style="background:${x.c};border-radius:50%"></i>${esc(x.l)} <b>${fI2(x.spi)} / ${fI2(x.cpi)}</b></span>`).join('')}</div><div class="db-leg"><span>SPI / CPI · tamaño del círculo = BAC de la fase · clic para abrir sus detalles</span></div>` : '<div class="empty">Se requiere PV y AC en las fases para ubicarlas en la matriz.</div>';
  return `<div class="db-grid">
    ${dCard('Costos por categoría <small>presupuesto, valor ganado y costo real</small>', catB)}
    ${dCard('Matriz de desempeño por fase <small>SPI vs. CPI</small>', quad)}
    ${dCard('Por categoría', `<div class="wl-wrap"><table class="tbl db-t"><thead><tr><th>Categoría</th>${H}<th class="num">% gastado</th></tr></thead><tbody>
      ${COSTC.map(([c, l, col]) => `<tr><td><i class="cdot" style="background:${col}"></i>${l}</td>${evRow(tot.cat[c])}<td class="num">${tot.cat[c].bac ? dPct(tot.cat[c].ac / tot.cat[c].bac * 100) : '—'}</td></tr>`).join('')}
      <tr class="tot"><td>Total costos</td>${evRow(tot)}<td class="num">${tot.bac ? dPct(tot.ac / tot.bac * 100) : '—'}</td></tr>
      <tr><td><i class="cdot" style="background:#10b981"></i>Ingresos · facturación</td><td colspan="3"></td><td class="num">${money(tot.fac)}</td><td colspan="7" style="color:var(--muted);font-size:12px">cobros registrados al corte</td></tr>
      <tr class="tot"><td>Resultado (facturación − AC)</td><td colspan="3"></td><td class="num" style="color:${cVar(tot.res)}">${money(tot.res)}</td><td colspan="7"></td></tr></tbody></table></div>`, 'w2')}
    ${dCard('Por fase y tarea <small>clic en una tarea para editar sus costos</small>', rows.length ? `<div class="wl-wrap"><table class="tbl rtab db-t"><thead><tr><th>Tarea</th><th class="num">Avance</th>${H}<th class="num">Facturación</th><th class="num">Resultado</th></tr></thead><tbody>
      ${rows.map(([id, lvl, k]) => { const r = R[id], sm = r.kids.length > 0;
        return `<tr data-id="${id}" style="${sm ? 'font-weight:600;background:var(--hover)' : ''}"><td style="padding-left:${10 + lvl * 16}px">${sm ? `<span class="tog" data-ctog="${id}">${r.t.collapsedCost ? '▶' : '▼'}</span>` : ''}${r.wbs} ${esc(r.t.name)}</td><td class="num">${Math.round(progAtR(id, cut))}%</td>${k.bac || k.ac ? evRow(k) : '<td colspan="10"></td>'}<td class="num">${k.fac ? money(k.fac) : ''}</td><td class="num" style="color:${cVar(k.res)}">${k.fac || k.ac ? money(k.res) : ''}</td></tr>`; }).join('')}
      </tbody></table></div>` : '<div class="empty">Aún no hay costos. Abra una tarea (doble clic en el Gantt) y registre BAC, AC y cobros.</div>', 'w2')}
  </div>`;
}
function progAtR(id, D) { const r = R[id]; if (!r.kids.length) return progAt(r.t, D); let w = 0, pw = 0; const walk = x => { const rx = R[x]; if (rx.kids.length) return rx.kids.forEach(walk); w += rx.w; pw += rx.w * progAt(rx.t, D) / 100; }; walk(id); return w ? pw / w * 100 : r.t.progress || 0; }
function cvScope(fn) { // ejecuta fn con el alcance del área elegida (copia filtrada), y restaura el proyecto
  const real = P, area = UI.carea || ''; try { if (area) { P = dScope(real, area); buildCal(); compute(); } return fn(); } finally { if (P !== real) { P = real; buildCal(); compute(); } } }
function renderCosts() {
  const ids = ALL() ? inAll() : [P.id], areas = dAreas(ids); if (UI.carea && !areas.includes(UI.carea)) UI.carea = '';
  const vw = CVWS.some(x => x[0] === UI.cvw) ? UI.cvw : (UI.cvw = 'res'), m = EACM.some(x => x[0] === UI.ceac) ? UI.ceac : (UI.ceac = 'cpi'), gr = UI.cgr === 'm' ? 'm' : 'w';
  let body; for (const k in CH) delete CH[k];
  try { body = cvScope(() => { const E = evmCalc(cutDay(), m, gr); return vw === 'res' ? cvRes(E) : vw === 'ten' ? cvTen(E) : cvDet(E); }); }
  catch (err) { console.error(err); body = `<div class="empty">No fue posible calcular el módulo de costos: ${esc(err.message)}</div>`; }
  const area = UI.carea || '', scope = ALL() ? `Consolidado de ${ids.length} proyectos` : P.name, main = $('#main'), sy = main.scrollTop, pg = main.querySelector('.page'), py = pg ? pg.scrollTop : 0;
  main.innerHTML = `<div class="page db cv">
    <div class="db-top"><div class="db-sel" role="tablist" aria-label="Vista de costos">${CVWS.map(([k, l]) => `<button data-cvw="${k}" class="${k === vw ? 'on' : ''}" role="tab" aria-selected="${k === vw}">${l}</button>`).join('')}</div>
      <label class="db-f">Proyecto <select class="in" data-cprjsel><option value="${ALLID}" ${ALL() ? 'selected' : ''}>Todos los proyectos</option>${DB.projects.map(p => `<option value="${p.id}" ${!ALL() && p.id === P.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
      <label class="db-f">Área <select class="in" data-careasel><option value="">Todas las áreas</option>${areas.map(a => `<option value="${esc(a)}" ${a === area ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></label>
      <label class="db-f" title="Método de pronóstico del costo final">EAC <select class="in" data-ceac>${EACM.map(([k, f]) => `<option value="${k}" ${k === m ? 'selected' : ''}>${f}</option>`).join('')}</select></label>
      ${vw === 'ten' ? `<label class="db-f">Corte <select class="in" data-cgr><option value="w" ${gr === 'w' ? 'selected' : ''}>Semanal</option><option value="m" ${gr === 'm' ? 'selected' : ''}>Mensual</option></select></label>` : ''}
      <span class="grow"></span>${cutInput()}<button class="btn primary" data-ccsv>Excel (CSV)</button></div>
    <div class="db-hd"><h2>Costos · valor ganado · ${esc(scope)}${area ? ' · ' + esc(area) : ''}</h2><span>Metodología EVM: desempeño al corte, tendencias y pronósticos de costo y plazo</span></div>
    ${body}
    <p class="cv-note">BAC: presupuesto por categoría · PV = BAC × % programado a la fecha (según fechas de las tareas) · EV = BAC × % de avance real a la fecha (historial de cantidades o de avance) · AC = costo real registrado a la fecha · EAC: costo estimado al terminar · ETC = EAC − AC · VAC = BAC − EAC · TCPI = (BAC − EV) / (BAC − AC) · SPI(t) = ES / AT (cronograma ganado) · Resultado = facturación (cobros) − AC.</p></div>`;
  main.scrollTop = sy; const pg2 = main.querySelector('.page'); if (pg2) pg2.scrollTop = py;
  chHover(main);
  main.oninput = null;
  main.onchange = e => { if (onCutChange(e)) return; const el = e.target;
    if (el.dataset.cprjsel != null) { if (el.value === ALLID) { DB.allSel = null; return openAll(); } return openProject(el.value); }
    if (el.dataset.careasel != null) { UI.carea = el.value; save(); return render(); }
    if (el.dataset.ceac != null) { UI.ceac = el.value; save(); return render(); }
    if (el.dataset.cgr != null) { UI.cgr = el.value; save(); return render(); } };
  main.onclick = e => {
    if (e.target.closest('[data-cutreset]')) { P.cut = null; save(); return render(); }
    const v = e.target.closest('[data-cvw]'); if (v) { UI.cvw = v.dataset.cvw; save(); return render(); }
    const s = e.target.closest('[data-cser]'); if (s) { UI.cser = Object.assign({}, UI.cser); UI.cser[s.dataset.cser] = UI.cser[s.dataset.cser] === 0 ? 1 : 0; save(); return render(); }
    const em = e.target.closest('[data-ceacm]'); if (em) { UI.ceac = em.dataset.ceacm; save(); return render(); }
    const tg = e.target.closest('[data-ctog]'); if (tg) { const t = byId(tg.dataset.ctog); t.collapsedCost = !t.collapsedCost; return renderCosts(); }
    if (e.target.closest('[data-ccsv]')) return cvScope(() => costCSV(m));
    const r = e.target.closest('[data-id]'); if (r && byId(r.dataset.id)) openDrawer(r.dataset.id);
  };
}
function costCSV(m) {
  const q = v => { v = String(v ?? ''); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }, n = v => v == null || !isFinite(v) ? '' : String(Math.round(v * 100) / 100).replace('.', ',');
  const cut = cutDay(), E = evmCalc(cut, m || 'cpi', 'm'), k = E.tot, X = E.X;
  const lines = [['Proyecto', P.name], ['Área', UI.carea || 'Todas'], ['Fecha de corte', fmtD(cut)], ['Método EAC', EACM.find(x => x[0] === E.m)[1]], [],
    ['Indicador', 'Valor'], ['BAC', n(k.bac)], ['PV', n(k.pv)], ['EV', n(k.ev)], ['AC', n(k.ac)], ['CV', n(X.cv)], ['SV', n(X.sv)], ['CPI', n(X.cpi)], ['SPI', n(X.spi)],
    ['EAC', n(E.eac)], ['ETC', n(E.etc)], ['VAC', n(E.vac)], ['TCPI (BAC)', n(E.tcpi)], ['SPI(t)', n(E.spit)], ['Fin programado', fmtD(E.b0)], ['Fin pronosticado', E.done ? 'Terminado' : E.fin != null ? fmtD(E.fin) : ''],
    ['Facturación', n(k.fac)], ['Resultado (facturación − AC)', n(k.res)], [],
    ['EDT', 'Tarea', 'Fase', 'Categoría', 'Avance %', 'BAC', 'PV', 'EV', 'AC', 'CV', 'SV', 'CPI', 'SPI', 'EAC', 'VAC']], cbl = [];
  for (const t of T()) { if (R[t.id].kids.length) continue; const ph = phaseOf(t), fase = ph.id === t.id ? '' : ph.name;
    for (const it of t.costs || []) { if (it.cat === 'ing' || !(itBAC(it) || itAC(it))) continue; const v = itemEVM(t, it, cut), x = evmIdx(v), e = v.bac ? eacOf(v, E.m) : 0;
      lines.push([R[t.id].wbs, t.name, fase, (CCATS.find(c => c[0] === it.cat) || [, ''])[1], Math.round(progAt(t, cut)), n(v.bac), n(v.pv), n(v.ev), n(v.ac), n(x.cv), n(x.sv), n(x.cpi), n(x.spi), n(e), n(v.bac - e)]); }
    for (const c of t.cobros || []) cbl.push([R[t.id].wbs, t.name, fase, c.d != null ? fmtD(c.d) : '', n(+c.v || 0)]); }
  lines.push([], ['Períodos mensuales'], ['Mes', 'PV mes', 'EV mes', 'AC mes', 'PV acum.', 'EV acum.', 'AC acum.', 'CPI', 'SPI', 'EAC', 'Facturación mes'],
    ...E.PER.map(r => [`${MONTHS_L[ymd(r.ms)[1]]} ${ymd(r.ms)[0]}`, n(r.ppv), n(r.pev), n(r.pac), n(r.pv), n(r.ev), n(r.ac), n(r.cpi), n(r.spi), n(r.eac), n(r.pfac)]));
  lines.push([], ['Ingresos · cobros'], ['EDT', 'Tarea', 'Fase', 'Fecha de cobro', 'Valor cobrado'], ...cbl);
  download(fname('csv').replace(/\.csv$/, ' - costos EVM.csv'), '﻿' + lines.map(l => l.map(q).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
}
/* ---------- proyectos y configuración ---------- */
function projectsMenu(btn) {
  openMenu(btn, `<div class="mh">Proyectos</div><button data-m="all" style="${ALL() ? 'font-weight:700;background:var(--sel)' : ''}">Todos los proyectos (consolidado)</button>${DB.projects.map(p => `<button data-m="open:${p.id}" style="${p.id === P.id ? 'font-weight:700;background:var(--sel)' : ''}">${esc(p.name)}</button>`).join('')}
    <hr><button data-m="psample">+ Nuevo proyecto con plantilla</button><button data-m="pnew" data-blank="1">+ Nuevo proyecto en blanco</button><button data-m="pdup">Duplicar este proyecto</button><button data-m="pdel" style="color:var(--crit)">Eliminar este proyecto</button>`);
}
function buildAll() {
  const cur = P, ids = inAll(), prjs = DB.projects.filter(p => ids.includes(p.id)), first = prjs[0] || newProject('');
  const A = { id: ALLID, name: 'Todos los proyectos', start: Infinity, workdays: first.workdays.slice(), holidays: [...new Set(prjs.flatMap(p => p.holidays || []))], hpd: first.hpd || 8,
    currency: first.currency || '$', auto: false, tasks: [], resources: [], baseline: null, zoom: DB.allZoom || 'month', report: DB.allReport, created: 0 };
  const resMap = {};
  prjs.forEach((q, qi) => {
    P = q; buildCal(); compute();
    A.start = Math.min(A.start, q.start);
    const rid = 'prj_' + q.id, color = COLORS[qi % COLORS.length];
    const root = { id: rid, name: q.name, parent: null, start: q.start, dur: 1, milestone: false, progress: 0, status: ST_DEF, priority: 'normal', color: '#334155', deps: [], res: [], cost: 0, notes: '', collapsed: false, _src: q.id };
    A.tasks.push(root);
    const rmap = {};
    (q.resources || []).forEach(r => { const k = 'res:' + r.name.trim().toLowerCase(); rmap[r.id] = k; if (!resMap[k]) { resMap[k] = Object.assign({}, r, { id: k }); A.resources.push(resMap[k]); } });
    JSON.parse(JSON.stringify(q.tasks)).forEach(t => { t.parent = t.parent || rid; t._src = q.id; t.res = (t.res || []).map(a => ({ id: rmap[a.id], u: a.u })).filter(a => a.id); A.tasks.push(t); });
    if (q.baseline) { A.baseline = A.baseline || { date: q.baseline.date, tasks: {} }; Object.assign(A.baseline.tasks, q.baseline.tasks); }
  });
  if (!isFinite(A.start)) A.start = todayDay();
  P = cur; return A;
}
function openAll() {
  if (P && !ALL()) DB.lastProject = P.id;
  P = buildAll(); DB.current = ALLID;
  UNDO.length = REDO.length = 0; UI.sel = null; UI.drawer = null; UI.filter = '';
  buildCal(); compute(); DB.allReport = P.report; save(); mountView(); render();
}
function inAll() { return DB.projects.map(p => p.id).filter(id => !DB.allSel || DB.allSel.includes(id)); }
function renderTree() {
  const t = $('#tree'); if (!t) return;
  t.innerHTML = `<div class="tn ${ALL() ? 'on' : ''}" data-scope="${ALLID}" title="Consolidado de todos los proyectos"><span class="tw">▾</span>${ic('fit')}<span>Combinado</span><small>${inAll().length}/${DB.projects.length}</small></div>
    ${DB.projects.map(p => `<div class="tn ch ${P.id === p.id ? 'on' : ''}" data-scope="${p.id}" title="Clic: ver solo este proyecto · Casilla: incluirlo en el reporte combinado"><input type="checkbox" class="tck" data-inc="${p.id}" ${inAll().includes(p.id) ? 'checked' : ''}><span>${esc(p.name)}</span></div>`).join('')}
    <div class="tn ch add" data-scope="+new"><span class="tw"></span><span>+ Nuevo proyecto</span></div>`;
}
function openProject(id) {
  P = DB.projects.find(p => p.id === id) || DB.projects[0]; DB.current = P.id;
  UNDO.length = REDO.length = 0; UI.sel = null; UI.drawer = null; UI.filter = '';
  buildCal(); compute(); save(); mountView(); render();
  requestAnimationFrame(() => { if (UI.view === 'gantt' && T().length) { const { a } = projSpan(); scrollToDay(Math.min(a, todayDay())); } });
}
function settingsModal() {
  const dn = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  modal('Configuración del proyecto', `
    <div class="fld"><label>Nombre del proyecto</label><input class="in" id="sName" value="${esc(P.name)}"></div>
    <div class="two"><div class="fld"><label>Fecha de inicio (nuevas tareas)</label><input class="in" type="date" id="sStart" value="${iso(P.start)}"></div>
    <div class="fld"><label>Moneda</label><input class="in" id="sCur" value="${esc(P.currency)}"></div></div>
    <div class="fld"><label>Días laborables</label><div class="days">${[1, 2, 3, 4, 5, 6, 0].map(d => `<label><input type="checkbox" value="${d}" ${P.workdays.includes(d) ? 'checked' : ''}>${dn[d]}</label>`).join('')}</div></div>
    <div class="two"><div class="fld"><label>Horas por jornada</label><input class="in" type="number" min="1" max="24" id="sHpd" value="${P.hpd || 8}"></div>
    <div class="fld"><label>Duración por defecto (días)</label><input class="in" type="number" min="1" id="sDef" value="${P.defDur || 3}"></div></div>
    <div class="fld"><label>Festivos / días no laborables (uno por línea, AAAA-MM-DD o DD/MM/AAAA)</label><textarea class="in" id="sHol" rows="5">${(P.holidays || []).join('\n')}</textarea></div>
    <div class="fld"><label class="chk" style="padding:0"><input type="checkbox" id="sMove"> Desplazar todo el cronograma a la nueva fecha de inicio</label></div>`,
    () => {
      const wd2 = $$('.days input:checked').map(x => +x.value); if (!wd2.length) { toast('Seleccione al menos un día laborable'); return false; }
      const ns = toDay($('#sStart').value), move = $('#sMove').checked;
      const hol = $('#sHol').value.split(/\n|,/).map(s => s.trim()).filter(Boolean).map(s => { const d = toDay(s); return d == null ? null : iso(d); }).filter(Boolean);
      mutate(() => {
        const { a } = projSpan(), oldWi = T().length ? wi(a) : 0;
        P.name = $('#sName').value.trim() || P.name; P.currency = $('#sCur').value || '$'; P.hpd = +$('#sHpd').value || 8; P.defDur = +$('#sDef').value || 3;
        P.workdays = wd2; P.holidays = hol; buildCal();
        if (ns != null) {
          if (move && T().length) { const shift = wi(snap(ns)) - oldWi; T().forEach(t => { if (!R[t.id].kids.length) t.start = wd(wi(snap(t.start)) + shift); }); }
          P.start = ns;
        }
      });
      return true;
    });
}
function modal(title, body, onOk, okLabel = 'Guardar') {
  const m = $('#modal');
  m.innerHTML = `<div class="modal"><div class="mh2">${title}<span class="grow"></span><button class="x" data-mx>✕</button></div><div class="mb">${body}</div>
    <div class="mf"><button class="btn" data-mx>Cancelar</button>${onOk ? `<button class="btn primary" data-mok>${okLabel}</button>` : ''}</div></div>`;
  m.classList.add('open');
  m.onclick = e => { if (e.target === m || e.target.closest('[data-mx]')) m.classList.remove('open'); if (e.target.closest('[data-mok]') && onOk() !== false) m.classList.remove('open'); };
}

/* ---------- menús ---------- */
function openMenu(btn, html) {
  const m = $('#menu'); m.innerHTML = html; m.classList.remove('bmenu'); m.classList.add('open');
  const r = btn.getBoundingClientRect(); m.style.top = (r.bottom + 6) + 'px';
  m.style.left = Math.min(r.left, innerWidth - m.offsetWidth - 10) + 'px';
}
function closeMenu() { $('#menu').classList.remove('open'); }

/* ---------- temas visuales (globales, se guardan en este navegador) ---------- */
const THEME_KEY = 'cronosplan.theme';
const THEMES = [
  ['system', 'Sistema', 'Sigue el modo claro/oscuro del equipo', ['#f4f6f8', '#0f172a', '#0d9488']],
  ['light', 'Día', 'Claro y neutro', ['#f4f6f8', '#ffffff', '#0d9488']],
  ['dark', 'Noche', 'Oscuro, descansa la vista', ['#0b1120', '#111827', '#14b8a6']],
  ['cronos', 'Cronos', 'Mitología griega: mármol, oro y azul egeo', ['#ede6d6', '#0b2545', '#e3b54a']],
  ['times', 'Times', 'Tonos cálidos de Claude: terracota y crema', ['#f0eee6', '#d97757', '#262624']]
];
const themePref = () => { try { return localStorage.getItem(THEME_KEY) || 'system'; } catch (e) { return 'system'; } };
const sysDark = matchMedia('(prefers-color-scheme: dark)');
function applyTheme(pref) {
  pref = pref || themePref();
  const t = pref === 'system' ? (sysDark.matches ? 'dark' : 'light') : pref;
  document.documentElement.dataset.theme = t;
  const th = THEMES.find(x => x[0] === pref) || THEMES[0], lb = $('#themeLbl'); if (lb) lb.textContent = th[1];
}
function setTheme(pref) { try { localStorage.setItem(THEME_KEY, pref); } catch (e) { } applyTheme(pref); toast('Tema: ' + (THEMES.find(x => x[0] === pref) || THEMES[0])[1]); }
function themeMenu(btn) {
  const cur = themePref();
  openMenu(btn, `<div class="mh">Tema de la interfaz</div>${THEMES.map(([k, l, d, c]) => `<button class="thm ${k === cur ? 'on' : ''}" data-m="theme:${k}" title="${d}"><span class="sw">${c.map(x => `<i style="background:${x}"></i>`).join('')}</span>${l}<small>${k === cur ? '✓' : ''}</small></button>`).join('')}`);
  const m = $('#menu'); m.style.left = Math.min(btn.getBoundingClientRect().left, innerWidth - m.offsetWidth - 10) + 'px';
}
sysDark.addEventListener('change', () => { if (themePref() === 'system') applyTheme('system'); });
/* ---------- vista por dispositivo: PC / Tablet / Celular (se guarda en este navegador) ---------- */
const DEV_KEY = 'cronosplan.device';
const DEVS = [
  ['auto', 'Automática', 'Se adapta sola al tamaño de la pantalla'],
  ['pc', 'PC', 'Escritorio: paneles fijos y redimensionables'],
  ['tab', 'Tablet', 'Menú desplegable, botones táctiles y detalles flotantes'],
  ['cel', 'Celular', 'Una columna, menú y detalles a pantalla completa']
];
const DEVW = { tab: 1024, cel: 430 }; // ancho de la vista previa cuando se fuerza en una pantalla mayor
const devPref = () => { try { return localStorage.getItem(DEV_KEY) || 'auto'; } catch (e) { return 'auto'; } };
const devAuto = () => { const w = innerWidth, touch = matchMedia('(pointer:coarse)').matches; return w < 700 ? 'cel' : (w < 1100 || (touch && w < 1400)) ? 'tab' : 'pc'; };
const DEV = () => document.documentElement.dataset.dev || 'pc';
function applyDev(pref, rerender) {
  pref = pref || devPref();
  const d = pref === 'auto' ? devAuto() : pref, h = document.documentElement, was = h.dataset.dev;
  h.dataset.dev = d;
  if (pref !== 'auto' && DEVW[d] && innerWidth > DEVW[d] + 40) h.dataset.frame = d; else delete h.dataset.frame;
  const it = DEVS.find(x => x[0] === pref) || DEVS[0], lb = $('#devLbl'); if (lb) lb.textContent = pref === 'auto' ? 'Auto · ' + (DEVS.find(x => x[0] === d) || DEVS[1])[1] : it[1];
  if (d === 'pc') navOpen(false);
  if (rerender || (was && was !== d)) { applySide(); if (P) render(); }
}
function setDev(pref) { try { localStorage.setItem(DEV_KEY, pref); } catch (e) { } applyDev(pref, true); toast('Vista: ' + (DEVS.find(x => x[0] === pref) || DEVS[0])[1]); }
function devMenu(btn) {
  const cur = devPref();
  openMenu(btn, `<div class="mh">Visualizar en</div>${DEVS.map(([k, l, d]) => `<button class="thm ${k === cur ? 'on' : ''}" data-m="dev:${k}" title="${d}"><span class="dvi">${{ auto: '⟳', pc: '🖥', tab: '▭', cel: '▯' }[k]}</span><span style="display:flex;flex-direction:column;align-items:flex-start;flex:1"><span>${l}</span><small style="margin:0;color:var(--muted);font-weight:400;font-size:11px;white-space:normal">${d}</small></span><small>${k === cur ? '✓' : ''}</small></button>`).join('')}`);
  const m = $('#menu'); m.style.left = Math.max(6, Math.min(btn.getBoundingClientRect().left, innerWidth - m.offsetWidth - 10)) + 'px';
}
function navOpen(on) { document.body.classList.toggle('nav-open', on === undefined ? !document.body.classList.contains('nav-open') : !!on); }
function onMenu(e) {
  const b = e.target.closest('[data-m]'); if (!b) return; closeMenu();
  const a = b.dataset.m;
  if (a.startsWith('f:')) return fsAct(a.slice(2));
  if (a.startsWith('open:')) return openProject(a.slice(5));
  if (a === 'all') return openAll();
  if (a.startsWith('theme:')) return setTheme(a.slice(6));
  if (a.startsWith('dev:')) return setDev(a.slice(4));
  if (/^(bopen|bgantt|bst|bpr|bvw|bvx|bvsave|bvreset)(:|$)/.test(a)) return bdMenuAct(a);
  const fns = {
    pnew: () => { const p = newProject('Nuevo proyecto'); DB.projects.push(p); openProject(p.id); settingsModal(); },
    psample: () => { const cur = P; const p = sampleProject(); P = cur; p.name = "Nuevo proyecto"; DB.projects.push(p); openProject(p.id); settingsModal(); },
    pdup: () => { if (ALL()) return toast('Elija un proyecto');  const p = JSON.parse(JSON.stringify(P)); p.id = uid(); p.name += ' (copia)'; DB.projects.push(p); openProject(p.id); toast('Proyecto duplicado'); },
    pdel: () => { if (ALL()) return toast('Elija un proyecto');  if (!confirm(`¿Eliminar definitivamente "${P.name}"? Exporte un respaldo JSON antes si lo necesita.`)) return;
      DB.projects = DB.projects.filter(p => p.id !== P.id); if (!DB.projects.length) DB.projects.push(newProject('Nuevo proyecto')); openProject(DB.projects[0].id); },
    bsave: saveBaseline, bclear: () => mutate(() => { P.baseline = null; }),
    xjson: exportJSON, xcsv: exportCSV, xxml: exportXML, xpng: exportPNG, xpdf: exportPDF, imp: () => $('#fileIn').click()
  };
  (fns[a] || (() => { }))();
}
function ioMenu(btn) {
  openMenu(btn, `<div class="mh">Exportar</div>
    <button data-m="xpdf">PDF / Imprimir diagrama</button><button data-m="xpng">Imagen PNG del diagrama</button>
    <button data-m="xcsv">Excel (CSV)</button><button data-m="xxml">MS Project (XML)</button><button data-m="xjson">Respaldo completo (JSON)</button>
    <hr><div class="mh">Importar</div><button data-m="imp">Abrir archivo JSON o MS Project XML…</button>`);
}

/* ---------- exportación ---------- */
function download(name, data, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
const fname = ext => (P.name || 'proyecto').replace(/[\\/:*?"<>|]+/g, '').trim().slice(0, 60) + '.' + ext;
function exportJSON() { // incluye los registros del catálogo usados por el proyecto (para importarlo en otro equipo)
  const used = k => catDB()[k].filter(x => P.tasks.some(t => t.rec && (t.rec[k] || []).some(y => y.c === x.c)));
  download(fname('json'), JSON.stringify({ app: 'Cronos Plan', version: 1, project: P, catalog: { eq: used('eq'), pe: used('pe') } }, null, 1), 'application/json'); }
function exportCSV() {
  const q = v => { v = String(v ?? ''); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const rows = [['EDT', 'Nombre', 'Nivel', 'Tipo', 'Inicio', 'Fin', 'Duración (días)', 'Avance %', 'Estado', 'Prioridad', 'Predecesoras', 'Holgura', 'Crítica', 'Costo total (BAC)', 'Inicio LB', 'Fin LB', 'Unidad', 'Cant. programada', 'Cant. ejecutada', 'Latitud (GMS)', 'Longitud (GMS)', 'Latitud (decimal)', 'Longitud (decimal)', 'Notas']];
  for (const t of T()) {
    const r = R[t.id], bl = P.baseline && P.baseline.tasks[t.id];
    rows.push([r.wbs, t.name, r.lvl + 1, r.kids.length ? 'Fase' : t.milestone ? 'Hito' : 'Tarea', fmtD(startDay(r)), fmtD(endDay(r)), durOf(r), t.progress,
      (STATUS.find(s => s[0] === t.status) || STATUS[0])[1], (PRIORITY.find(s => s[0] === t.priority) || PRIORITY[1])[1],
      predText(t), r.float, r.crit ? 'Sí' : 'No', Math.round(costTot(t.id).bac), bl ? fmtD(bl.s) : '', bl ? fmtD(bl.e) : '', r.unit === '*' ? '' : r.unit, r.qp || '', r.qp || r.qe ? r.qe : '', hasLL(t) ? fmtDMS(t.lat, true) : '', hasLL(t) ? fmtDMS(t.lon, false) : '', hasLL(t) ? String(t.lat).replace('.', ',') : '', hasLL(t) ? String(t.lon).replace('.', ',') : '', t.notes]);
  }
  download(fname('csv'), '﻿' + rows.map(r => r.map(q).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
}
function exportXML() {
  const x = s => esc(s);
  const hpd = +P.hpd || 8, uidMap = {}; T().forEach((t, i) => uidMap[t.id] = i + 1);
  const dt = (d, end) => iso(d) + (end ? 'T17:00:00' : 'T08:00:00');
  const typ = { FF: 0, FS: 1, SF: 2, SS: 3 };
  let tasks = `<Task><UID>0</UID><ID>0</ID><Name>${x(P.name)}</Name><OutlineLevel>0</OutlineLevel><Summary>1</Summary></Task>`;
  T().forEach((t, i) => {
    const r = R[t.id], d = durOf(r);
    tasks += `<Task><UID>${i + 1}</UID><ID>${i + 1}</ID><Name>${x(t.name)}</Name><WBS>${r.wbs}</WBS><OutlineNumber>${r.wbs}</OutlineNumber><OutlineLevel>${r.lvl + 1}</OutlineLevel>
<Start>${dt(startDay(r))}</Start><Finish>${dt(endDay(r), d > 0)}</Finish><Duration>PT${d * hpd}H0M0S</Duration><DurationFormat>7</DurationFormat>
<Milestone>${t.milestone ? 1 : 0}</Milestone><Summary>${r.kids.length ? 1 : 0}</Summary><PercentComplete>${t.progress}</PercentComplete><Manual>0</Manual><Notes>${x(t.notes)}</Notes>
${t.deps.map(dp => `<PredecessorLink><PredecessorUID>${uidMap[dp.id]}</PredecessorUID><Type>${typ[dp.type]}</Type><LinkLag>${(dp.lag || 0) * hpd * 600}</LinkLag><LagFormat>7</LagFormat></PredecessorLink>`).join('')}</Task>\n`;
  });
  const res = P.resources.map((rs, i) => `<Resource><UID>${i + 1}</UID><ID>${i + 1}</ID><Name>${x(rs.name)}</Name><Type>1</Type><StandardRate>${+rs.rate || 0}</StandardRate></Resource>`).join('');
  let asg = '', n = 1;
  T().forEach(t => (t.res || []).forEach(a => { const ri = P.resources.findIndex(s => s.id === a.id); if (ri >= 0) asg += `<Assignment><UID>${n++}</UID><TaskUID>${uidMap[t.id]}</TaskUID><ResourceUID>${ri + 1}</ResourceUID><Units>${(a.u ?? 100) / 100}</Units></Assignment>`; }));
  const { a } = projSpan();
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Project xmlns="http://schemas.microsoft.com/project"><Name>${x(P.name)}</Name><Title>${x(P.name)}</Title><StartDate>${dt(a)}</StartDate><ScheduleFromStart>1</ScheduleFromStart>
<MinutesPerDay>${hpd * 60}</MinutesPerDay><MinutesPerWeek>${hpd * 60 * P.workdays.length}</MinutesPerWeek><DaysPerMonth>20</DaysPerMonth><CurrencySymbol>${x(P.currency)}</CurrencySymbol>
<Tasks>${tasks}</Tasks><Resources>${res}</Resources><Assignments>${asg}</Assignments></Project>`;
  download(fname('xml'), xml, 'application/xml');
}
function diagramSVG() {
  const rows = T(), tdy = todayDay(); const { a: a0, b: b0 } = projSpan();
  const a = a0 - 3, b = b0 + 4, chartW = 1150, ppd = chartW / (b - a), rh = 24, head = 70, top = head + 36;
  const cols = [[40, 'EDT'], [260, 'Tarea'], [70, 'Inicio'], [70, 'Fin'], [44, 'Días'], [44, '%']], tw = cols.reduce((s, c) => s + c[0], 0);
  const W = tw + chartW + 20, H = top + rows.length * rh + 30;
  const tx = (x, y, s, o = '') => `<text x="${x}" y="${y}" ${o}>${esc(s)}</text>`;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Segoe UI, Arial, sans-serif" font-size="11"><rect width="${W}" height="${H}" fill="#fff"/>`;
  s += tx(10, 26, P.name, 'font-size="18" font-weight="700" fill="#0f172a"') + tx(10, 46, `${fmtL(a0)} – ${fmtL(b0)} · Generado ${fmtL(tdy)} · Cronos Plan`, 'fill="#64748b"');
  // encabezado de tabla
  let x = 10; s += `<rect x="0" y="${head}" width="${W}" height="36" fill="#f1f5f9"/>`;
  cols.forEach(([w, l]) => { s += tx(x + 4, head + 22, l, 'font-weight="600" fill="#475569"'); x += w; });
  // escala de tiempo
  const X = d => tw + 10 + (d - a) * ppd;
  const u1 = ppd * 30 > 70 ? 'month' : 'quarter', u2 = ppd * 7 > 26 ? 'week' : ppd * 30 > 34 ? 'month' : null;
  for (let d = a; d < b;) { const n = Math.min(unitNext(d, u1), b); const [y, m] = ymd(d); s += `<line x1="${X(d)}" y1="${head}" x2="${X(d)}" y2="${H - 20}" stroke="#e2e8f0"/>` + tx(X(d) + 3, head + 14, u1 === 'month' ? `${MONTHS[m]} ${y}` : `T${Math.floor(m / 3) + 1} ${y}`, 'font-weight="600" fill="#334155"'); d = n; }
  if (u2) for (let d = a; d < b;) { const n = Math.min(unitNext(d, u2), b); const [, m, dd] = ymd(d); if (X(n) - X(d) > 18) s += tx(X(d) + 2, head + 31, u2 === 'week' ? `${dd}/${m + 1}` : MONTHS[m], 'font-size="9" fill="#94a3b8"'); d = n; }
  if (tdy >= a && tdy <= b) s += `<line x1="${X(tdy)}" y1="${head}" x2="${X(tdy)}" y2="${H - 20}" stroke="#f97316" stroke-width="1.5"/>`;
  const pos = {};
  rows.forEach((t, i) => {
    const r = R[t.id], y = top + i * rh, sd = startDay(r), ed = endDay(r), sum = r.kids.length > 0;
    if (i % 2) s += `<rect x="0" y="${y}" width="${W}" height="${rh}" fill="#f8fafc"/>`;
    let cx = 10; const vals = [r.wbs, t.name, fmtD(sd), fmtD(ed), durOf(r), t.progress + '%'];
    cols.forEach(([w], k) => { let v = String(vals[k]); if (k === 1) { const max = Math.floor((w - 8 - r.lvl * 12) / 6.2); if (v.length > max) v = v.slice(0, max - 1) + '…'; }
      s += tx(cx + 4 + (k === 1 ? r.lvl * 12 : 0), y + 16, v, `fill="#1e293b" ${sum ? 'font-weight="700"' : ''}`); cx += w; });
    const col = t.color || (sum ? '#334155' : '#14b8a6'), crit = UI.showCrit && r.crit;
    if (t.milestone) { const mx = X(sd); s += `<path d="M${mx} ${y + 5}l7 7-7 7-7-7z" fill="${crit ? '#e11d48' : '#7c3aed'}"/>`; pos[t.id] = { l: mx - 7, r: mx + 7, y: y + 12 }; }
    else {
      const bx = X(sd), bw = Math.max(X(ed + 1) - bx, 3);
      if (sum) s += `<rect x="${bx}" y="${y + 8}" width="${bw}" height="8" fill="#cbd5e1"/><rect x="${bx}" y="${y + 8}" width="${bw * t.progress / 100}" height="8" fill="#334155"/>`;
      else s += `<rect x="${bx}" y="${y + 5}" width="${bw}" height="14" rx="3" fill="${col}" fill-opacity=".35" stroke="${crit ? '#e11d48' : col}" stroke-width="${crit ? 1.6 : 1}"/><rect x="${bx}" y="${y + 5}" width="${bw * t.progress / 100}" height="14" rx="3" fill="${col}"/>`;
      pos[t.id] = { l: bx, r: bx + bw, y: y + 12 };
    }
    const bl = UI.showBase && P.baseline && P.baseline.tasks[t.id];
    if (bl && !t.milestone) s += `<rect x="${X(bl.s)}" y="${y + 20}" width="${Math.max(X(bl.e + 1) - X(bl.s), 2)}" height="3" fill="#94a3b8"/>`;
  });
  rows.forEach(t => t.deps.forEach(d => { const A = pos[d.id], B = pos[t.id]; if (!A || !B) return; const x1 = d.type[0] === 'F' ? A.r : A.l, x2 = d.type[1] === 'S' ? B.l : B.r;
    const ex = x1 + (d.type[0] === 'F' ? 6 : -6); s += `<path d="M${x1} ${A.y}H${ex}V${B.y}H${x2}" fill="none" stroke="#94a3b8" stroke-width="1"/><circle cx="${x2}" cy="${B.y}" r="2" fill="#94a3b8"/>`; }));
  s += `<line x1="${tw + 10}" y1="${head}" x2="${tw + 10}" y2="${H - 20}" stroke="#cbd5e1"/></svg>`;
  return { svg: s, W, H };
}
function exportPNG() {
  const { svg, W, H } = diagramSVG(), img = new Image(), sc = 2;
  img.onload = () => { const c = document.createElement('canvas'); c.width = W * sc; c.height = H * sc; const g = c.getContext('2d'); g.scale(sc, sc); g.drawImage(img, 0, 0); c.toBlob(b => download(fname('png'), b), 'image/png'); };
  img.onerror = () => toast('No se pudo generar la imagen');
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
function exportPDF() {
  const { svg } = diagramSVG();
  const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; document.body.appendChild(f);
  const d = f.contentDocument; d.open();
  d.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(P.name)}</title><style>@page{size:landscape;margin:8mm}body{margin:0}svg{width:100%;height:auto}</style></head><body>${svg}</body></html>`); d.close();
  setTimeout(() => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 2000); }, 300);
  toast('Elija "Guardar como PDF" en el diálogo de impresión');
}

/* ---------- importación ---------- */
function importFile(file) {
  const rd = new FileReader();
  rd.onload = () => {
    try {
      const txt = String(rd.result); let p;
      if (/^\s*</.test(txt)) p = importMSP(txt);
      else { const j = JSON.parse(txt); p = j.project || j; if (!p.tasks) throw new Error('Archivo sin tareas'); if (j.catalog) catMigrate([], j.catalog); }
      p.id = uid(); if (DB.projects.some(x => x.name === p.name)) p.name += ' (importado)';
      p.workdays = p.workdays || [1, 2, 3, 4, 5]; p.resources = p.resources || []; p.holidays = p.holidays || []; p.zoom = p.zoom || 'week';
      DB.projects.push(p); openProject(p.id); toast(`Proyecto "${p.name}" importado`);
    } catch (e) { toast('No se pudo importar: ' + e.message); }
  };
  rd.readAsText(file);
}
function importMSP(txt) {
  const doc = new DOMParser().parseFromString(txt, 'application/xml'); if (doc.querySelector('parsererror')) throw new Error('XML inválido');
  const g = (el, n) => { const x = el.getElementsByTagName(n)[0]; return x ? x.textContent : ''; };
  const p = newProject(g(doc.documentElement, 'Name') || g(doc.documentElement, 'Title') || 'Proyecto importado');
  const cur = P; P = p; buildCal();
  const mpd = +g(doc.documentElement, 'MinutesPerDay') || 480; p.hpd = mpd / 60;
  const rmap = {};
  [...doc.getElementsByTagName('Resource')].forEach((el, i) => { const id = g(el, 'UID'), nm = g(el, 'Name'); if (!nm) return; const r = { id: uid(), name: nm, role: '', rate: +g(el, 'StandardRate') || 0, cap: p.hpd, color: RCOLORS[i % RCOLORS.length] }; p.resources.push(r); rmap[id] = r.id; });
  const umap = {}, stack = [], links = [];
  for (const el of doc.getElementsByTagName('Task')) {
    const lvl = +g(el, 'OutlineLevel'); if (!lvl) continue;
    const durH = (g(el, 'Duration').match(/PT(\d+(?:\.\d+)?)H/) || [0, 0])[1];
    const t = newTask({ name: g(el, 'Name') || 'Tarea', start: toDay(g(el, 'Start')) ?? p.start, dur: Math.max(1, Math.round(durH * 60 / mpd)), milestone: g(el, 'Milestone') === '1',
      progress: +g(el, 'PercentComplete') || 0, notes: g(el, 'Notes') });
    if (t.milestone) t.dur = 0; setProgress(t, t.progress);
    while (stack.length && stack[stack.length - 1].lvl >= lvl) stack.pop();
    t.parent = stack.length ? stack[stack.length - 1].t.id : null; stack.push({ lvl, t });
    umap[g(el, 'UID')] = t.id; p.tasks.push(t);
    for (const pl of el.getElementsByTagName('PredecessorLink')) links.push([t, g(pl, 'PredecessorUID'), ['FF', 'FS', 'SF', 'SS'][+g(pl, 'Type')] || 'FS', Math.round((+g(pl, 'LinkLag') || 0) / 600 / p.hpd)]);
  }
  links.forEach(([t, pu, ty, lag]) => { if (umap[pu]) t.deps.push({ id: umap[pu], type: ty, lag }); });
  for (const el of doc.getElementsByTagName('Assignment')) { const t = p.tasks.find(x => x.id === umap[g(el, 'TaskUID')]), r = rmap[g(el, 'ResourceUID')]; if (t && r) t.res.push({ id: r, u: Math.round((+g(el, 'Units') || 1) * 100) }); }
  if (p.tasks.length) p.start = Math.min(...p.tasks.map(t => t.start));
  P = cur; if (cur) buildCal(); return p;
}

/* ---------- recursos: equipos y personal clave por tarea, desde el catálogo global de CONFIGURACIÓN ---------- */
const RC_EQ = [['TAL', 'Taladros', '#f97316'], ['GEO', 'Geofísica', '#8b5cf6'], ['INS', 'In situ', '#0ea5e9']];
const RC_PE = [['ING', 'Ingeniero', '#0d9488'], ['INS', 'Inspector', '#e11d48'], ['OPE', 'Operador', '#64748b']];
const RC_SH = [['D', 'Día', '06:00–18:00'], ['N', 'Noche', '18:00–06:00'], ['DN', 'Día+Noche', '24 h']];
const rcShL = s => (RC_SH.find(x => x[0] === s) || RC_SH[0]);
const rcKind = (kind, a) => (kind === 'eq' ? RC_EQ : RC_PE).find(x => x[0] === a) || ['', '', '#94a3b8'];
const rcKey = (kind, c) => kind + ':' + c; // 'eq:INS-001' (equipo In situ) ≠ 'pe:INS-001' (Inspector)
const rcShs = s => s === 'DN' ? ['D', 'N'] : [s === 'N' ? 'N' : 'D'];
function normRec(t) { t.rec = t.rec || {}; t.rec.eq = t.rec.eq || []; t.rec.pe = t.rec.pe || []; return t.rec; }
function rcCode(pref, raw) { // "5", "005", "TAL5", "tal-005" → "TAL-005"; null si no es válido
  const s = String(raw || '').trim().toUpperCase(), m = s.match(/^([A-Z]{3})?\s*-?\s*(\d{1,3})$/);
  if (!m || (m[1] && m[1] !== pref) || !(+m[2] > 0)) return null;
  return pref + '-' + String(+m[2]).padStart(3, '0');
}
// --- catálogo global (DB.cat), independiente de los proyectos ---
function catDB() { const c = DB.cat = DB.cat || {}; c.eq = c.eq || []; c.pe = c.pe || []; return c; }
const catFind = (kind, c) => catDB()[kind].find(x => x.c === c);
const catName = (kind, c, fb) => { const x = catFind(kind, c); return x ? x.n : (fb || ''); };
const catSort = kind => catDB()[kind].sort((p, q) => p.c.localeCompare(q.c));
function catMigrate(projects, cat) { // incorpora al catálogo los recursos que estén en tareas (o en un catálogo importado) y aún no existan
  const C = catDB(); let n = 0;
  const add = (k, x) => { if (!x || !x.c) return; const o = C[k].find(y => y.c === x.c); if (!o) { C[k].push({ a: x.a || x.c.slice(0, 3), c: x.c, n: x.n || '', d: x.d || '' }); n++; } else if (!o.n && x.n) o.n = x.n; };
  if (cat) ['eq', 'pe'].forEach(k => (cat[k] || []).forEach(x => add(k, x)));
  (projects || DB.projects).forEach(p => (p.tasks || []).forEach(t => { if (t.rec) ['eq', 'pe'].forEach(k => (t.rec[k] || []).forEach(x => add(k, x))); }));
  if (n) { catSort('eq'); catSort('pe'); } return n;
}
function catUses(kind, c) { let n = 0; DB.projects.forEach(p => p.tasks.forEach(t => { if (t.rec && (t.rec[kind] || []).some(x => x.c === c)) n++; })); return n; }
// --- ocupación de todos los proyectos (caché; se invalida en cada guardado) ---
let GOCC = null, GVER = 0;
function rcTaskDays(t) { const r = R[t.id]; if (!r) return []; const a = startDay(r), b = endDay(r), out = []; for (let d = a; d <= b; d++) if (CAL.isWork(d) || (t.milestone && d === a)) out.push(d); return out; }
const rcF = x => Math.min(100, Math.max(5, Math.round(+x.f || 100))); // dedicación % del personal clave (sin dato = 100 %)
const rcSum = v => v.reduce((a, e) => a + (e.f ?? 100), 0);
function gOcc() {
  if (GOCC && GOCC.v === GVER) return GOCC;
  const cur = P, M = {}, prj = {};
  DB.projects.forEach((q, qi) => { P = q; buildCal(); compute(); prj[q.id] = { id: q.id, name: q.name, col: RCOLORS[qi % RCOLORS.length] };
    for (const t of q.tasks) { if (!t.rec || R[t.id].kids.length) continue; const days = rcTaskDays(t), w = R[t.id].wbs;
      ['eq', 'pe'].forEach(kind => (t.rec[kind] || []).forEach(x => { const o = M[rcKey(kind, x.c)] = M[rcKey(kind, x.c)] || {};
        days.forEach(d => rcShs(x.s).forEach(s => (o[d + s] = o[d + s] || []).push({ p: q.id, t: t.id, w, n: t.name, col: t.color, f: kind === 'pe' ? rcF(x) : 100 })));
      })); } });
  P = cur; if (P) { buildCal(); compute(); }
  return GOCC = { v: GVER, M, prj };
}
function rcBusy(kind, c, days, shs, self, add) { // [[día, asignaciones, carga %]]: sin 'add', días con carga; con 'add', días en que carga + add supera 100 %
  const o = gOcc().M[rcKey(kind, c)] || {}, hit = [];
  days.forEach(d => { const per = shs.map(s => (o[d + s] || []).filter(e => !(self && e.p === self.p && e.t === self.t))), ld = Math.max(0, ...per.map(rcSum));
    if (add == null ? ld > 0 : ld + add > 100) hit.push([d, per.flat(), ld]); });
  return hit;
}
const rcBusyTxt = (hit, G) => hit.slice(0, 12).map(([d, v, ld]) => `${fmtD(d)} (${ld}%): ` + [...new Set(v.map(e => `${G.prj[e.p] ? G.prj[e.p].name : ''} › ${e.w} ${e.n}${e.f < 100 ? ` (${e.f}%)` : ''}`))].join(' · ')).join('\n') + (hit.length > 12 ? `\n… y ${hit.length - 12} días más` : '');
const rcPctIn = (attr, v) => `<div class="rcpct" title="Dedicación a esta tarea (% de la jornada del turno)"><input class="in" type="number" min="5" max="100" step="5" ${attr} value="${v}"><i>%</i></div>`;
const rcShSel = (attr, v) => `<select class="in rcsh" ${attr} title="Turno">${RC_SH.map(([k, l, h]) => `<option value="${k}" ${v === k ? 'selected' : ''} title="${h}">${l}</option>`).join('')}</select>`;
function rcRow(t, kind, x, i, days) {
  const [, l, col] = rcKind(kind, x.a), G = gOcc(), PE = kind === 'pe', hit = rcBusy(kind, x.c, days, rcShs(x.s), { p: P.id, t: t.id }, PE ? rcF(x) : 100);
  const it = catFind(kind, x.c), nm = it ? it.n : x.n;
  return `<div class="rcr${PE ? ' pe' : ''}"><code style="--c:${col}" title="${kind === 'eq' ? 'Equipo · ' : 'Categoría · '}${l}">${esc(x.c)}</code><span class="rcnm" title="${esc(nm || '')}${it && it.d ? ' · ' + esc(it.d) : ''}"><span class="rcnt">${esc(nm || '(sin nombre)')}</span>${hit.length ? `<b class="rcbad" title="${esc((PE ? 'Sobreasignación: la dedicación total supera 100 % en el mismo turno:\n' : 'Cruce con otras asignaciones en el mismo turno:\n') + rcBusyTxt(hit, G))}">⚠ ${hit.length} d</b>` : ''}${it && it.off ? '<b class="rcbad off">inactivo</b>' : ''}</span>${PE ? rcPctIn(`data-rcf="${i}"`, rcF(x)) : ''}${rcShSel(`data-rcs="${kind}|${i}"`, x.s)}<button class="x" data-rcx="${kind}|${i}" title="Quitar">✕</button></div>`;
}
function rcPick(t, kind, a, days) { // selector de recursos del catálogo con su disponibilidad en los días de la tarea
  const G = gOcc(), have = new Set(((t.rec || {})[kind] || []).map(x => x.c));
  const its = catDB()[kind].filter(x => !x.off && !have.has(x.c) && (!a || x.a === a));
  const opt = x => { const hit = rcBusy(kind, x.c, days, ['D', 'N'], { p: P.id, t: t.id }), mx = Math.max(0, ...hit.map(h => h[2]));
    const lab = !hit.length ? '— disponible' + (kind === 'pe' ? ' 100%' : '') : kind === 'pe' ? (mx >= 100 ? `— sin disponibilidad (${mx}% asignado)` : `— disponible ${100 - mx}%`) : `— ocupado ${hit.length}/${days.length} d`;
    return `<option value="${esc(x.c)}" data-free="${Math.max(0, 100 - mx)}" title="${esc(hit.length ? rcBusyTxt(hit, G) : 'Libre en todos los días de la tarea')}">${esc(x.c)} · ${esc(x.n || '')} ${lab}</option>`; };
  const body = a ? its.map(opt).join('') : RC_PE.map(([k, l]) => { const g = its.filter(x => x.a === k); return g.length ? `<optgroup label="${k} · ${l}">${g.map(opt).join('')}</optgroup>` : ''; }).join('');
  return `<div class="rcr rcnew${kind === 'pe' ? ' pe' : ''}" data-rck="${kind}"><select class="in rcpick" data-rq="c"><option value="">${its.length ? 'Elegir del catálogo…' : 'Sin recursos disponibles en el catálogo'}</option>${body}</select>${kind === 'pe' ? rcPctIn('data-rq="f"', 100) : ''}${rcShSel('data-rq="s"', 'D')}<button class="btn primary" data-rcadd title="Asignar">+</button></div>`;
}
function rcSec(t, r) {
  if (r.kids.length) { // fase: resumen de los recursos de sus tareas
    const eq = {}, pe = {}; const walk = id => { const rx = R[id]; if (rx.kids.length) return rx.kids.forEach(walk); const rc = rx.t.rec; if (!rc) return; (rc.eq || []).forEach(x => eq[x.c] = catName('eq', x.c, x.n)); (rc.pe || []).forEach(x => pe[x.c] = catName('pe', x.c, x.n)); };
    walk(t.id); const li = o => Object.keys(o).sort().map(c => `<div class="li"><code>${esc(c)}</code><span>${esc(o[c] || '')}</span></div>`).join('');
    return Object.keys(eq).length + Object.keys(pe).length ? `${Object.keys(eq).length ? `<div class="fld"><label>Equipos en sus tareas</label><div class="lst rcl">${li(eq)}</div></div>` : ''}${Object.keys(pe).length ? `<div class="fld"><label>Personal clave en sus tareas</label><div class="lst rcl">${li(pe)}</div></div>` : ''}`
      : '<p style="color:var(--muted);font-size:12px;margin:0 0 10px">Los recursos se registran en cada tarea de la fase.</p>';
  }
  const rc = t.rec || { eq: [], pe: [] }, days = rcTaskDays(t);
  const eq = RC_EQ.map(([a, l, col]) => { const rows = (rc.eq || []).map((x, i) => [x, i]).filter(([x]) => x.a === a);
    return `<div class="rcg"><div class="rcg-h"><i style="background:${col}"></i>${l}<small>${a}-###</small><span class="grow"></span><small>${rows.length || ''}</small></div>
      ${rows.map(([x, i]) => rcRow(t, 'eq', x, i, days)).join('')}${rcPick(t, 'eq', a, days).replace('data-rck="eq"', `data-rck="eq" data-rca="${a}"`)}</div>`; }).join('');
  const pe = `<div class="rcg"><div class="rcg-h"><i style="background:#334155"></i>Personal clave<small>ING · INS · OPE</small><span class="grow"></span><small>${(rc.pe || []).length || ''}</small></div>
    ${(rc.pe || []).map((x, i) => rcRow(t, 'pe', x, i, days)).join('')}${rcPick(t, 'pe', '', days)}</div>`;
  return `<div class="fld"><label>Equipos</label>${eq}</div><div class="fld"><label>Personal clave</label>${pe}</div>
    <p style="color:var(--muted);font-size:11.5px;margin:0 0 10px">Se asignan desde el catálogo de <b>Configuración</b> (<a href="#" data-rcview="cfgpe">Personal</a> · <a href="#" data-rcview="cfgeq">Equipos</a>), compartido por todos los proyectos. Dedicación: % de la jornada del turno que la persona dedica a la tarea (puede repartirse entre varios proyectos). ⚠ = cruce o sobreasignación (más de 100 % en el mismo turno). Turnos: Día 06:00–18:00 · Noche 18:00–06:00.</p>`;
}
function onRecDrawer(e, t) { // devuelve true si atendió el evento
  const el = e.target;
  if (e.type === 'click') {
    const v = el.closest('[data-rcview]'); if (v) { e.preventDefault(); setView(v.dataset.rcview); return true; }
    const x = el.closest('[data-rcx]'); if (x) { const [k, i] = x.dataset.rcx.split('|'); mutate(() => normRec(t)[k].splice(+i, 1)); return true; }
    if (el.closest('[data-rcadd]')) {
      const row = el.closest('.rcnew'), kind = row.dataset.rck, c = $('[data-rq="c"]', row).value, s = $('[data-rq="s"]', row).value, it = catFind(kind, c);
      if (!it) { toast('Elija un recurso del catálogo (Configuración › ' + (kind === 'eq' ? 'Equipos' : 'Personal') + ')'); return true; }
      const f = kind === 'pe' ? rcF({ f: $('[data-rq="f"]', row).value }) : 100, hit = rcBusy(kind, c, rcTaskDays(t), rcShs(s), null, f);
      mutate(() => { const o = { a: it.a, c, n: it.n, s }; if (kind === 'pe') o.f = f; normRec(t)[kind].push(o); t.rec[kind].sort((p, q) => p.c.localeCompare(q.c)); });
      toast(hit.length ? `${c} asignado · ⚠ ${kind === 'pe' ? 'supera 100 % de dedicación' : 'cruce'} en ${hit.length} día(s)` : `${c} asignado${kind === 'pe' ? ` (${f}%)` : ''}`); return true;
    }
    return false;
  }
  if (e.type !== 'change') return false;
  if (el.dataset.rq === 'c' && el.closest('.rcnew.pe')) { const op = el.selectedOptions[0], fr = op ? +op.dataset.free : 0, fi = $('[data-rq="f"]', el.closest('.rcnew')); if (fi && fr > 0) fi.value = Math.max(5, Math.floor(fr / 5) * 5); return true; }
  if (el.dataset.rq && el.closest('.rcnew')) return true;
  if (el.dataset.rcf != null) { const i = +el.dataset.rcf; mutate(() => { normRec(t).pe[i].f = rcF({ f: el.value }); }); return true; }
  if (el.dataset.rcs) { const [k, i] = el.dataset.rcs.split('|'); mutate(() => { normRec(t)[k][+i].s = el.value; }); return true; }
  return false;
}

/* ---------- CONFIGURACIÓN · Personal / Equipos: catálogo, ocupación y disponibilidad entre proyectos ---------- */
const monday = d => d - ((dow(d) + 6) % 7);
const CFG_V = { cfgpe: 'pe', cfgeq: 'eq' };
function cfgOpenTask(pid, tid) { if (P.id !== pid) openProject(pid); if (byId(tid)) _openDrawer(tid); }
function renderCfg(kind) {
  const F = UI.cfF = Object.assign({ a: monday(todayDay()), n: 14, ref: todayDay(), tab: 'cat', prj: '', only: '' }, UI.cfF || {});
  const G = gOcc(), items = catDB()[kind], PE = kind === 'pe', groups = PE ? RC_PE : RC_EQ, tdy = todayDay();
  const PL = { ING: 'Ingenieros', INS: 'Inspectores', OPE: 'Operadores', TAL: 'Taladros', GEO: 'Geofísica' };
  const occ = x => G.M[rcKey(kind, x.c)] || {};
  const ent = (x, d, s) => (occ(x)[d + s] || []).filter(e => !F.prj || e.p === F.prj);
  const at = (x, d) => ['D', 'N'].map(s => [s, ent(x, d, s)]).filter(([, v]) => v.length);
  const ld = (x, d) => Math.max(rcSum(ent(x, d, 'D')), rcSum(ent(x, d, 'N'))); // carga del día (% en el turno más cargado)
  const nextFree = x => { for (let d = F.ref; d < F.ref + 1100; d++) if (ld(x, d) < 100) return d; return null; };
  const prjsOf = x => [...new Set(Object.entries(occ(x)).filter(([k]) => +k.slice(0, -1) >= F.ref).flatMap(([, v]) => v.map(e => e.p)))];
  if (!UI.cfF0) { UI.cfF0 = 1; const ks = items.flatMap(x => Object.keys(occ(x)).map(k => +k.slice(0, -1))), first = ks.length ? Math.min(...ks.filter(d => d >= F.a).concat([Infinity])) : Infinity; // abrir donde hay asignaciones
    if (isFinite(first) && !ks.some(d => d >= F.a && d < F.a + F.n)) F.a = monday(first); }
  const days = Array.from({ length: F.n }, (_, i) => F.a + i), nw = d => dow(d) === 0 || dow(d) === 6;
  const act = items.filter(x => !x.off), busy = act.filter(x => ld(x, F.ref) >= 100), part = act.filter(x => { const l = ld(x, F.ref); return l > 0 && l < 100; });
  const freeAvg = act.length ? Math.round(act.reduce((a, x) => a + Math.max(0, 100 - ld(x, F.ref)), 0) / act.length) : 0;
  const conf = []; items.forEach(x => days.forEach(d => ['D', 'N'].forEach(s => { const v = ent(x, d, s); if (rcSum(v) > 100) conf.push([x, d, s, v]); })));
  const wdays = days.filter(d => !nw(d)), avgL = x => wdays.length ? Math.round(wdays.reduce((a, d) => a + (PE ? ld(x, d) : Math.min(100, ld(x, d))), 0) / wdays.length) : 0;
  const kpi = (l, v, s, col) => `<div class="kpi"><div class="k">${l}</div><div class="v" style="${col ? 'color:' + col : ''}">${v}</div><div class="s">${s || ''}</div></div>`;
  const seg = (k, v, l) => `<button data-cff="${k}" data-v="${v}" class="${F[k] == v ? 'on' : ''}">${l}</button>`;
  const pn = id => G.prj[id] ? G.prj[id].name : '';
  const stateHtml = x => { if (x.off) return '<span class="cst off">Inactivo</span>'; const a = at(x, F.ref);
    const l = ld(x, F.ref), fr = l < 100 && a.length ? `<span class="cst free">Libre ${100 - l}%</span>` : '';
    return a.length ? a.map(([s, v]) => { const sm = rcSum(v); return `<span class="cst ${sm > 100 ? 'busy cf' : sm < 100 ? 'part' : 'busy'}" title="${esc(v.map(e => `${pn(e.p)} › ${e.w} ${e.n}${PE ? ` · ${e.f}%` : ''}`).join('\n'))}">${rcShL(s)[1]}${PE ? ` ${sm}%` : ''} · ${esc([...new Set(v.map(e => pn(e.p)))].join(', '))}${sm > 100 ? ' ⚠' : ''}</span>`; }).join(' ') + ' ' + fr : `<span class="cst free">Disponible${PE ? ' 100%' : ''}</span>`; };
  let body = '';
  if (F.tab === 'cat') {
    body = groups.map(([a, l, col]) => { const rs = items.filter(x => x.a === a), used = new Set(rs.map(x => +x.c.slice(4))); let nx = 1; while (used.has(nx)) nx++;
      return `<div class="cfg-g"><div class="cfg-gh"><i style="background:${col}"></i>${PE ? PL[a] : 'Equipos · ' + l} <small>(${a}-###)</small><span class="grow"></span><small>${rs.length} registrado${rs.length === 1 ? '' : 's'}</small></div>
      <div class="wl-wrap"><table class="tbl cfgt"><thead><tr><th style="width:92px">Código</th><th>Nombre</th><th>${PE ? 'Cargo / especialidad / contacto' : 'Marca / modelo / serie'}</th><th>Estado al ${fmtD(F.ref)}</th><th style="width:110px">Libre desde</th><th>Proyectos (desde ${fmtD(F.ref)})</th><th style="width:56px" title="Disponible para asignar">Activo</th><th style="width:34px"></th></tr></thead><tbody>
      ${rs.map(x => { const nf = x.off ? null : nextFree(x), pj = prjsOf(x);
        return `<tr class="${x.off ? 'cfoff' : ''}"><td><code class="cfc" style="--c:${col}">${esc(x.c)}</code></td><td><input class="in" data-cn="${esc(x.c)}" value="${esc(x.n || '')}" placeholder="Nombre"></td><td><input class="in" data-cd="${esc(x.c)}" value="${esc(x.d || '')}" placeholder="${PE ? 'Ej. Ing. geotecnista · 300 000 0000' : 'Ej. CME-55 · serie 1234'}"></td>
          <td>${stateHtml(x)}</td><td>${x.off ? '—' : nf === F.ref ? '<span style="color:#059669">Ya</span>' : nf != null ? fmtD(nf) : '—'}</td><td class="cfpj">${pj.map(id => `<span class="cpj" style="--c:${G.prj[id].col}">${esc(pn(id))}</span>`).join('') || '<small style="color:var(--muted)">Sin asignaciones</small>'}</td>
          <td style="text-align:center"><input type="checkbox" data-coff="${esc(x.c)}" ${x.off ? '' : 'checked'}></td><td><button class="x" data-cx="${esc(x.c)}" title="Eliminar del catálogo">✕</button></td></tr>`; }).join('')}
      <tr class="cfnew" data-ca="${a}"><td><div class="rcpre"><em>${a}-</em><input class="in" data-cq="c" inputmode="numeric" maxlength="7" value="${String(nx).padStart(3, '0')}" title="Número de 3 dígitos"></div></td><td><input class="in" data-cq="n" placeholder="Nombre ${PE ? 'de la persona' : 'del equipo'}"></td><td><input class="in" data-cq="d" placeholder="${PE ? 'Cargo / especialidad / contacto' : 'Marca / modelo / serie'}"></td><td colspan="5"><button class="btn primary" data-cadd>+ Agregar ${PE ? 'persona' : 'equipo'}</button></td></tr>
      </tbody></table></div></div>`; }).join('');
  } else {
    const list = items.filter(x => { if (x.off && !days.some(d => at(x, d).length)) return false; return !F.only || (F.only === 'busy' ? days.some(d => at(x, d).length) : wdays.some(d => ld(x, d) < 100)); });
    const cell = (x, d, s) => { const v = ent(x, d, s), cls = `c ${s === 'D' ? 'sd' : 'sn'}${nw(d) ? ' nw' : ''}${d === tdy ? ' td' : ''}${d === F.ref ? ' cref' : ''}`;
      if (!v.length) return `<td class="${cls}"></td>`; const e0 = v[0], sm = rcSum(v), col = G.prj[e0.p].col;
      const ttl = `${x.c} · ${rcShL(s)[1]} ${rcShL(s)[2]} · ${fmtL(d)}${PE ? ` · dedicación total ${sm}%` : ''}\n` + v.map(e => `${pn(e.p)} › ${e.w} ${e.n}${PE ? ` (${e.f}%)` : ''}`).join('\n') + (sm > 100 ? (PE ? `\n⚠ Sobreasignado: ${sm}% en el mismo turno` : `\n⚠ Cruce: asignado a ${v.length} tareas en el mismo turno`) : PE && sm < 100 ? `\nDisponible ${100 - sm}%` : '');
      const bg = sm > 100 ? 'var(--crit)' : sm < 100 ? `linear-gradient(to top,${col} ${sm}%,${col}33 ${sm}%)` : col;
      return `<td class="${cls}"><span class="rchip${sm > 100 ? ' cf' : sm < 100 ? ' pt' : ''}" style="background:${bg}" data-cpt="${e0.p}|${e0.t}" title="${esc(ttl)}">${sm > 100 ? (PE ? sm : '!' + v.length) : sm < 100 ? sm : ''}</span></td>`; };
    const rows = groups.map(([a, l, col]) => { const rs = list.filter(x => x.a === a); if (!rs.length) return '';
      return `<tr class="rcgrp"><td class="rc-l" style="border-left:4px solid ${col}">${PE ? PL[a] : l} <small>(${a})</small></td><td colspan="${F.n * 2 + 3}"></td></tr>` + rs.map(x => {
        const n = days.reduce((s, d) => s + (ent(x, d, 'D').length ? 1 : 0) + (ent(x, d, 'N').length ? 1 : 0), 0), av = avgL(x);
        return `<tr><td class="rc-l"><b>${esc(x.c)}</b><span>${esc(x.n || '')}</span></td>${days.map(d => cell(x, d, 'D') + cell(x, d, 'N')).join('')}<td class="num rc-n">${n || ''}</td><td class="num rc-n${av > 100 ? ' ov' : ''}" title="${PE ? 'Dedicación promedio' : 'Ocupación promedio'} en los días hábiles (L–V) del período">${av}%</td><td class="num rc-n fr" title="Disponibilidad promedio en los días hábiles (L–V) del período">${Math.max(0, 100 - av)}%</td></tr>`; }).join(''); }).join('');
    body = `<div class="cfg-bar"><button class="btn" data-cfnav="-1" title="Período anterior">◀</button><button class="btn" data-cfnav="0">Hoy</button><button class="btn" data-cfnav="1" title="Período siguiente">▶</button>
        <b style="min-width:190px;text-align:center">${fmtL(days[0])} – ${fmtL(days[days.length - 1])}</b>
        <div class="seg">${seg('n', 7, '1 sem')}${seg('n', 14, '2 sem')}${seg('n', 28, '4 sem')}</div>
        <div class="seg">${seg('only', '', 'Todos')}${seg('only', 'busy', 'Con asignación')}${seg('only', 'free', 'Con disponibilidad')}</div></div>
      <div class="rclg">${Object.values(G.prj).map(p => `<span><i style="background:${p.col};border-color:${p.col}"></i>${esc(p.name)}</span>`).join('')}${PE ? '<span><i style="background:linear-gradient(to top,#64748b 50%,#64748b33 50%)"></i>Dedicación parcial (el número es el %)</span><span><i style="background:var(--crit)"></i>Sobreasignado (&gt;100 %)</span>' : '<span><i style="background:var(--crit)"></i>Cruce</span>'}<span><i class="sd"></i>D · Día</span><span><i class="sn"></i>N · Noche</span><span>Clic en una celda para abrir la tarea</span></div>
      ${list.length ? `<div class="wl-wrap rcw"><table class="rct"><thead><tr><th rowspan="2" class="rc-l">${PE ? 'Persona' : 'Equipo'}</th>${days.map(d => { const [, m, dd] = ymd(d); return `<th colspan="2" class="dh${nw(d) ? ' nw' : ''}${d === tdy ? ' td' : ''}${dow(d) === 1 ? ' wk' : ''}">${DOWL[dow(d)]}<br>${dd}/${String(m + 1).padStart(2, '0')}</th>`; }).join('')}<th rowspan="2" class="num">Turnos</th><th rowspan="2" class="num" title="Ocupación / dedicación promedio">Ocup.</th><th rowspan="2" class="num" title="Disponibilidad promedio">Disp.</th></tr>
        <tr>${days.map(d => `<th class="sh sd${nw(d) ? ' nw' : ''}">D</th><th class="sh sn${nw(d) ? ' nw' : ''}">N</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`
        : `<div class="empty">${items.length ? 'Ningún registro coincide con el filtro.' : `Aún no hay ${PE ? 'personal' : 'equipos'} en el catálogo. Agréguelos en la pestaña <b>Catálogo</b>.`}</div>`}
      ${conf.length ? `<h3 style="color:var(--crit)">${PE ? 'Sobreasignaciones (más de 100 % en el mismo turno)' : 'Cruces de turno'} en el período</h3><div class="lst rccf">${conf.map(([x, d, s, v]) => `<div class="li"><b>${esc(x.c)}</b><span>${esc(x.n || '')} · ${fmtL(d)} · ${rcShL(s)[1]}${PE ? ` · ${rcSum(v)}%` : ''}</span><span class="grow"></span>${v.map(e => `<button class="link" data-cpt="${e.p}|${e.t}">${esc(pn(e.p))} › ${e.w} ${esc(e.n)}${PE ? ` (${e.f}%)` : ''}</button>`).join(' · ')}</div>`).join('')}</div>` : ''}`;
  }
  $('#main').innerHTML = `<div class="page rcs cfg"><div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><h2 style="margin:4px 0">Configuración · ${PE ? 'Personal' : 'Equipos'}</h2><span class="tag" style="background:#e0f2fe;color:#075985">Compartido por todos los proyectos</span><span class="grow"></span>
      <div class="seg">${seg('tab', 'cat', 'Catálogo')}${seg('tab', 'occ', 'Ocupación')}</div>
      <label class="chk" title="Fecha para ver estado y disponibilidad">Disponibilidad al <input class="in" type="date" data-cfref value="${iso(F.ref)}" style="width:140px"></label>
      <select class="in" data-cfprj style="width:auto;max-width:220px" title="Filtrar ocupación por proyecto"><option value="">Todos los proyectos</option>${DB.projects.map(p => `<option value="${p.id}" ${F.prj === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>
      <button class="btn primary" data-cfcsv>Excel (CSV)</button></div>
    <div class="kpis" style="margin-top:12px">
      ${kpi(PE ? 'Personal registrado' : 'Equipos registrados', act.length, groups.map(([a]) => `${a} ${act.filter(x => x.a === a).length}`).join(' · ') + (items.length > act.length ? ` · ${items.length - act.length} inactivo(s)` : ''))}
      ${kpi('Ocupados al ' + fmtD(F.ref), busy.length, (act.length ? Math.round(busy.length / act.length * 100) + '% del activo' : '') + (PE ? ' · dedicación ≥ 100 %' : ''), '#c2410c')}
      ${kpi('Con disponibilidad al ' + fmtD(F.ref), act.length - busy.length, PE ? `${part.length} con dedicación parcial · libre prom. ${freeAvg}%` : groups.map(([a]) => `${a} ${act.filter(x => x.a === a && ld(x, F.ref) < 100).length}`).join(' · '), '#059669')}
      ${kpi(PE ? 'Sobreasignaciones' : 'Cruces de turno', conf.length, conf.length ? (PE ? 'turnos con más de 100 % en el período' : 'en el período de Ocupación') : 'ninguna en el período', conf.length ? 'var(--crit)' : '#059669')}
    </div>${body}</div>`;
  const m = $('#main'); m.oninput = null;
  m.onclick = e => {
    const f = e.target.closest('[data-cff]'); if (f) { const k = f.dataset.cff; F[k] = k === 'n' ? +f.dataset.v : f.dataset.v; return renderCfg(kind); }
    const nv = e.target.closest('[data-cfnav]'); if (nv) { const k = +nv.dataset.cfnav; F.a = k ? F.a + k * (F.n === 28 ? 28 : 7) : monday(todayDay()); return renderCfg(kind); }
    if (e.target.closest('[data-cfcsv]')) return cfgCSV(kind);
    const pt = e.target.closest('[data-cpt]'); if (pt) { const [p, t] = pt.dataset.cpt.split('|'); return cfgOpenTask(p, t); }
    const x = e.target.closest('[data-cx]'); if (x) { const c = x.dataset.cx, n = catUses(kind, c);
      if (n) return toast(`No se puede eliminar ${c}: está asignado en ${n} tarea(s). Desmarque "Activo" para que no se ofrezca en nuevas asignaciones.`);
      if (!confirm(`¿Eliminar ${c} del catálogo?`)) return; DB.cat[kind] = items.filter(y => y.c !== c); save(); return renderCfg(kind); }
    if (e.target.closest('[data-cadd]')) { const row = e.target.closest('.cfnew'), a = row.dataset.ca, g = q => $(`[data-cq="${q}"]`, row).value.trim();
      const c = rcCode(a, g('c')); if (!c) return toast(`Código no válido: use un número de 3 dígitos (ej. ${a}-001)`);
      if (catFind(kind, c)) return toast(`${c} ya existe en el catálogo`);
      if (!g('n')) return toast('Escriba el nombre');
      items.push({ a, c, n: g('n'), d: g('d') }); catSort(kind); save(); toast(`${c} agregado al catálogo`); return renderCfg(kind); }
  };
  m.onchange = e => { const el = e.target;
    if (el.dataset.cfref != null) { const d = toDay(el.value); if (d != null) { F.ref = d; if (d < F.a || d >= F.a + F.n) F.a = monday(d); } return renderCfg(kind); }
    if (el.dataset.cfprj != null) { F.prj = el.value; return renderCfg(kind); }
    const k = el.dataset.cn || el.dataset.cd || el.dataset.coff; if (!k) return; const it = catFind(kind, k); if (!it) return;
    if (el.dataset.cn) { it.n = el.value.trim(); DB.projects.forEach(p => p.tasks.forEach(t => ((t.rec || {})[kind] || []).forEach(x => { if (x.c === k) x.n = it.n; }))); }
    else if (el.dataset.cd) it.d = el.value.trim(); else it.off = !el.checked;
    save(); if (el.dataset.coff) renderCfg(kind); };
}
function cfgCSV(kind) {
  const q = v => { v = String(v ?? ''); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }, G = gOcc(), F = UI.cfF;
  const lines = [['Fecha', 'Turno', 'Horario', 'Área / Categoría', 'Código', 'Nombre', 'Detalle', 'Proyecto', 'EDT', 'Tarea', 'Dedicación %', 'Carga del turno %', 'Cruce / sobreasignación']], rows = [];
  catDB()[kind].forEach(x => Object.entries(G.M[rcKey(kind, x.c)] || {}).forEach(([ks, v]) => { const d = +ks.slice(0, -1), s = ks.slice(-1);
    v.filter(e => !F.prj || e.p === F.prj).forEach(e => rows.push([d, s, x, e, rcSum(v)])); }));
  if (!rows.length) return toast('No hay asignaciones para exportar');
  rows.sort((p, r) => p[0] - r[0] || p[1].localeCompare(r[1]) || p[2].c.localeCompare(r[2].c));
  rows.forEach(([d, s, x, e, cf]) => lines.push([fmtD(d), rcShL(s)[1], rcShL(s)[2], rcKind(kind, x.a)[1], x.c, x.n, x.d, G.prj[e.p].name, e.w, e.n, e.f, cf, cf > 100 ? 'Sí' : '']));
  download(`Cronos Plan - ocupación de ${kind === 'pe' ? 'personal' : 'equipos'}.csv`, '﻿' + lines.map(l => l.map(q).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
}

/* ---------- localización geográfica (GMS) y módulo GeoEspacial ---------- */
const GEO_CATS = [['tal', 'Taladros', /taladr/i, '#f97316'], ['geo', 'Geofísica', /geof[ií]s/i, '#8b5cf6'], ['ins', 'In situ', /in\s*-?\s*situ/i, '#0ea5e9']];
function geoCat(t) { // categoría geo de la tarea (por su nombre o el de sus fases superiores)
  for (let x = t; x; x = x.parent ? byId(x.parent) : null) { const c = GEO_CATS.find(g => g[2].test(x.name || '')); if (c) return c; }
  return null;
}
const isGeo = t => !!t && !(R[t.id] && R[t.id].kids.length) && !!geoCat(t);
const hasLL = t => t && t.lat != null && t.lon != null && isFinite(t.lat) && isFinite(t.lon);
function toDMS(v, lat) {
  const h = lat ? (v < 0 ? 'S' : 'N') : (v < 0 ? 'O' : 'E'); let a = Math.abs(v), d = Math.floor(a), m = Math.floor((a - d) * 60), s = Math.round(((a - d) * 60 - m) * 60 * 100) / 100;
  if (s >= 60) { s = 0; m++; } if (m >= 60) { m = 0; d++; }
  return { d, m, s, h };
}
const fmtDMS = (v, lat) => { if (v == null || !isFinite(v)) return ''; const g = toDMS(v, lat); return `${g.d}° ${String(g.m).padStart(2, '0')}' ${g.s.toFixed(2).padStart(5, '0')}" ${g.h}`; };
const fromDMS = (d, m, s, h) => { const v = Math.abs(+d || 0) + (+m || 0) / 60 + (+s || 0) / 3600; return /[SOW]/i.test(h) ? -v : v; };
function geoFld(t) { // bloque de entrada de coordenadas en el panel de detalles
  if (!isGeo(t)) return '';
  const row = (k, lat) => { const v = t[k], g = v != null && isFinite(v) ? toDMS(v, lat) : { d: '', m: '', s: '', h: lat ? 'N' : 'O' };
    return `<div class="gms"><span class="gl">${lat ? 'Latitud' : 'Longitud'}</span>
      <input class="in" type="number" min="0" max="${lat ? 90 : 180}" step="1" data-geo="${k}" data-gp="d" value="${g.d}" placeholder="°" title="Grados"><i>°</i>
      <input class="in" type="number" min="0" max="59" step="1" data-geo="${k}" data-gp="m" value="${g.m}" placeholder="'" title="Minutos"><i>'</i>
      <input class="in" type="number" min="0" max="59.999" step="any" data-geo="${k}" data-gp="s" value="${g.s}" placeholder='"' title="Segundos"><i>"</i>
      <select class="in" data-geo="${k}" data-gp="h">${(lat ? ['N', 'S'] : ['E', 'O']).map(x => `<option ${g.h === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>`; };
  return `<div class="fld"><label>Localización · ${geoCat(t)[1]} <small style="color:var(--muted)">(grados, minutos, segundos · WGS84)</small></label>
    ${row('lat', true)}${row('lon', false)}
    <div style="display:flex;gap:6px;margin-top:6px;align-items:center">${hasLL(t) ? `<small style="color:var(--muted);flex:1">${t.lat.toFixed(6)}, ${t.lon.toFixed(6)}</small><button class="btn" data-geomap>Ver en mapa</button><button class="btn" data-geoclr>Borrar</button>` : '<small style="color:var(--muted)">Sin coordenadas. También puede ubicarla con clic en el módulo GeoEspacial.</small>'}</div></div>`;
}
function onGeoInput(t, el) { // lee la fila completa (lat o lon) y guarda en grados decimales
  const k = el.dataset.geo, lat = k === 'lat', p = {}; $$(`[data-geo="${k}"]`, $('#drawer')).forEach(x => p[x.dataset.gp] = x.value);
  if (p.d === '' && p.m === '' && p.s === '') return mutate(() => { t[k] = null; });
  const d = +p.d || 0, m = +p.m || 0, s = +p.s || 0;
  if (d < 0 || m < 0 || s < 0 || m >= 60 || s >= 60) { toast('Minutos y segundos deben estar entre 0 y 59'); return render(); }
  const v = fromDMS(d, m, s, p.h);
  if (Math.abs(v) > (lat ? 90 : 180)) { toast(lat ? 'La latitud no puede superar 90°' : 'La longitud no puede superar 180°'); return render(); }
  mutate(() => { t[k] = Math.round(v * 1e8) / 1e8; });
}

// --- vista GeoEspacial (Leaflet + cartografía libre, carga bajo demanda) ---
const GEO = { map: null, layer: null, mk: {}, pick: null, fit: true };
let leafletP = null;
function loadLeaflet() {
  if (window.L && L.map) return Promise.resolve();
  if (leafletP) return leafletP;
  // primero la copia local (lib/leaflet), si falta se usa el CDN
  const get = (base, ok, ko) => {
    const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = base + 'leaflet.css'; document.head.appendChild(css);
    const s = document.createElement('script'); s.src = base + 'leaflet.js'; s.onload = ok; s.onerror = () => { css.remove(); s.remove(); ko(); }; document.head.appendChild(s);
  };
  leafletP = new Promise((ok, ko) => get('lib/leaflet/', ok, () => get('https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/', ok, () => { leafletP = null; ko(); })));
  return leafletP;
}
function geoBases() { // solo servicios Esri sin clave de API (CARTO exige clave y OpenStreetMap bloquea páginas abiertas como archivo local)
  const E = 'https://server.arcgisonline.com/ArcGIS/rest/services/', tl = (svc, o) => L.tileLayer(E + svc + '/MapServer/tile/{z}/{y}/{x}', Object.assign({ maxZoom: 20, maxNativeZoom: 16 }, o));
  const att = 'Mapa &copy; Esri, HERE, Garmin, &copy; colaboradores de OpenStreetMap', img = 'Imágenes &copy; Esri, Maxar, Earthstar Geographics';
  return {
    'Calles': tl('World_Street_Map', { attribution: att, maxNativeZoom: 17 }),
    'Satélite': L.layerGroup([tl('World_Imagery', { attribution: img, maxNativeZoom: 18 }), tl('Reference/World_Boundaries_and_Places', { maxNativeZoom: 16 })]),
    'Satélite sin etiquetas': tl('World_Imagery', { attribution: img, maxNativeZoom: 18 }),
    'Topográfico': tl('World_Topo_Map', { attribution: att }),
    'Gris claro': L.layerGroup([tl('Canvas/World_Light_Gray_Base', { attribution: att }), tl('Canvas/World_Light_Gray_Reference')])
  };
}
const geoTasks = () => T().filter(isGeo);
function geoFilter() { const F = UI.geoF = UI.geoF || { cats: GEO_CATS.map(g => g[0]), status: '' }; if (F.status) F.status = stKey(F.status); return F; }
function geoShown() { const F = geoFilter(); return geoTasks().filter(t => F.cats.includes(geoCat(t)[0]) && (!F.status || t.status === F.status)); }
function geoPopup(t) {
  const r = R[t.id], c = geoCat(t), st = STATUS.find(s => s[0] === t.status) || STATUS[0], src = ALL() ? DB.projects.find(p => p.id === t._src) : null;
  return `<div class="gpop"><div class="gp-h" style="border-color:${c[3]}"><b>${esc(t.name)}</b><small>${c[1]} · EDT ${r.wbs}${src ? ' · ' + esc(src.name) : ''}</small></div>
    <table><tr><td>Latitud</td><td>${fmtDMS(t.lat, true)}</td></tr><tr><td>Longitud</td><td>${fmtDMS(t.lon, false)}</td></tr>
    <tr><td>Fechas</td><td>${fmtD(startDay(r))} – ${fmtD(endDay(r))} (${durOf(r)} d)</td></tr>
    <tr><td>Estado</td><td><span class="dot" style="background:${st[2]}"></span>${st[1]} · ${t.progress}%</td></tr>
    ${+t.qp > 0 ? `<tr><td>Cantidad</td><td>${fmtQ(qExec(t))} de ${fmtQ(+t.qp)} ${esc(t.unit || '')}</td></tr>` : ''}
    ${t.notes ? `<tr><td>Notas</td><td>${esc(t.notes).slice(0, 160)}</td></tr>` : ''}</table>
    <div class="gp-f"><button class="btn primary" data-gopen="${t.id}">Detalles</button><button class="btn" data-ggantt="${t.id}">Ver en Gantt</button><a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${t.lat},${t.lon}">Google Maps</a></div></div>`;
}
function renderGeo() {
  const m = $('#main');
  if (!$('#geoMap', m)) {
    if (GEO.map) { GEO.map.remove(); GEO.map = null; }
    m.innerHTML = `<div class="geo"><div class="geo-side" id="geoSide"></div><div class="geo-map" id="geoMap"><div class="geo-msg">Cargando cartografía…</div></div></div>`;
    $('#geoSide').addEventListener('click', onGeoSide); $('#geoSide').addEventListener('change', onGeoSide);
    GEO.fit = true;
  }
  renderGeoSide();
  loadLeaflet().then(() => { if (UI.view === 'geo') drawGeo(); }).catch(() => {
    const g = $('#geoMap'); if (g) g.innerHTML = '<div class="geo-msg">No se pudo cargar el mapa. El módulo GeoEspacial necesita conexión a internet para la cartografía; el resto de la app funciona sin ella.</div>'; });
}
function drawGeo() {
  const el = $('#geoMap'); if (!el) return;
  if (!GEO.map) {
    el.innerHTML = '';
    const map = GEO.map = L.map(el, { zoomControl: true, worldCopyJump: true }).setView([4.6, -74.08], 6);
    const B = geoBases(), bk = B[DB.geoBase] ? DB.geoBase : 'Calles'; B[bk].addTo(map);
    L.control.layers(B, null, { position: 'topright' }).addTo(map);
    map.on('baselayerchange', e => { DB.geoBase = e.name; save(); });
    L.control.scale({ imperial: false }).addTo(map);
    const pos = L.control({ position: 'bottomright' }); pos.onAdd = () => { const d = L.DomUtil.create('div', 'geo-pos'); d.id = 'geoPos'; d.textContent = 'Mueva el cursor sobre el mapa'; return d; }; pos.addTo(map);
    map.on('mousemove', e => { const d = $('#geoPos'); if (d) d.textContent = `${fmtDMS(e.latlng.lat, true)}   ${fmtDMS(L.Util.wrapNum(e.latlng.lng, [-180, 180], true), false)}`; });
    map.on('click', e => { if (!GEO.pick) return; const id = GEO.pick, t = byId(id); geoPick(null); if (!t) return;
      const lon = L.Util.wrapNum(e.latlng.lng, [-180, 180], true); mutate(() => { t.lat = Math.round(e.latlng.lat * 1e8) / 1e8; t.lon = Math.round(lon * 1e8) / 1e8; }); toast('Ubicación guardada: ' + t.name); });
    map.on('popupopen', e => { const b = e.popup.getElement().querySelector('[data-gopen]'); if (b) b.onclick = () => openDrawer(b.dataset.gopen); const g = e.popup.getElement().querySelector('[data-ggantt]'); if (g) g.onclick = () => geoToGantt(g.dataset.ggantt); });
    GEO.layer = L.featureGroup().addTo(map);
  }
  GEO.layer.clearLayers(); GEO.mk = {};
  geoShown().filter(hasLL).forEach(t => {
    const c = geoCat(t), sel = UI.sel === t.id, st = STATUS.find(s => s[0] === t.status) || STATUS[0];
    const mk = L.circleMarker([t.lat, t.lon], { radius: sel ? 11 : 8, color: sel ? '#0f172a' : '#fff', weight: sel ? 3 : 2, fillColor: c[3], fillOpacity: .95 })
      .bindPopup(geoPopup(t), { maxWidth: 320, minWidth: 250 }).bindTooltip(`${esc(t.name)} · ${st[1]}`, { direction: 'top', offset: [0, -8] }).addTo(GEO.layer);
    mk.on('click', () => { if (UI.sel !== t.id) { UI.sel = t.id; renderGeoSide(); } });
    GEO.mk[t.id] = mk;
  });
  setTimeout(() => { if (!GEO.map) return; GEO.map.invalidateSize(); if (GEO.fit) { GEO.fit = false; geoFit(); } }, 30);
}
function geoToGantt(id) { // abre la tarea en el módulo Gantt (expande sus fases, la selecciona y la centra)
  const t = byId(id); if (!t) return;
  for (let x = t.parent ? byId(t.parent) : null; x; x = x.parent ? byId(x.parent) : null) x.collapsed = false;
  UI.filter = ''; UI.sel = id; setView('gantt');
  requestAnimationFrame(() => { scrollToRow(id); scrollToDay(startDay(R[id]), true); select(id); });
}
function geoFit() { if (!GEO.map) return; const b = GEO.layer.getBounds(); if (b.isValid()) GEO.map.fitBounds(b.pad(0.25), { maxZoom: 16 }); }
function geoFocus(id) { const t = byId(id); if (!GEO.map || !hasLL(t)) return; UI.sel = id; drawGeo(); renderGeoSide(); GEO.map.setView([t.lat, t.lon], Math.max(GEO.map.getZoom(), 15)); GEO.mk[id] && GEO.mk[id].openPopup(); }
function geoPick(id) { GEO.pick = id; const el = $('#geoMap'); if (el) el.classList.toggle('picking', !!id); renderGeoSide(); if (id) toast('Haga clic en el mapa para ubicar la tarea (Esc para cancelar)'); }
function renderGeoSide() {
  const s = $('#geoSide'); if (!s) return; const F = geoFilter(), all = geoTasks(), shown = geoShown(), n = shown.filter(hasLL).length;
  const anyOpen = GEO_CATS.some(g => F.cats.includes(g[0]) && !(UI.geoCol || {})[g[0]]);
  s.innerHTML = `<div class="gs-h"><div style="display:flex;align-items:center"><b style="flex:1">GeoEspacial</b><button class="link" data-gcolall="${anyOpen ? 1 : 0}">${anyOpen ? 'Contraer todo' : 'Expandir todo'}</button></div><small>${n} de ${shown.length} tareas ubicadas</small></div>
    <div class="gs-f">${GEO_CATS.map(([k, l, , c]) => `<label class="chk"><input type="checkbox" data-gcat="${k}" ${F.cats.includes(k) ? 'checked' : ''}><span class="dot" style="background:${c}"></span>${l}</label>`).join('')}
      <select class="in" data-gst><option value="">Todos los estados</option>${STATUS.map(([k, l]) => `<option value="${k}" ${F.status === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    <div class="gs-l">${!all.length ? '<div class="gs-empty">No hay tareas en fases Taladros, Geofísica o In situ.</div>' : GEO_CATS.filter(g => F.cats.includes(g[0])).map(([k, l, , c]) => {
      const ts = shown.filter(t => geoCat(t)[0] === k); if (!ts.length) return '';
      const col = (UI.geoCol || {})[k];
      return `<div class="gs-g ${col ? 'shut' : ''}" data-gcol="${k}" style="color:${c}" title="Clic para ${col ? 'expandir' : 'contraer'}"><span class="tw">▾</span>${l} <small>${ts.filter(hasLL).length}/${ts.length}</small></div>` + (col ? '' : ts.map(t => `<div class="gs-i ${UI.sel === t.id ? 'on' : ''} ${GEO.pick === t.id ? 'pk' : ''}" data-gid="${t.id}">
        <span class="dot" style="background:${hasLL(t) ? c : 'transparent'};border:2px solid ${c}"></span>
        <div><div class="gs-n">${esc(t.name)}</div><small>${hasLL(t) ? fmtDMS(t.lat, true) + ' · ' + fmtDMS(t.lon, false) : 'Sin ubicación'}</small></div>
        ${ALL() ? '' : `<button class="link" data-gpick="${t.id}" title="Clic en el mapa para ubicar">${GEO.pick === t.id ? 'Cancelar' : hasLL(t) ? 'Mover' : 'Ubicar'}</button>`}</div>`).join('')); }).join('')}</div>`;
}
function onGeoSide(e) {
  const el = e.target, F = geoFilter();
  if (e.type === 'change') {
    if (el.dataset.gcat) { F.cats = el.checked ? [...new Set([...F.cats, el.dataset.gcat])] : F.cats.filter(x => x !== el.dataset.gcat); }
    else if (el.dataset.gst != null) F.status = el.value; else return;
    save(); GEO.fit = true; renderGeoSide(); if (GEO.map) drawGeo(); return;
  }
  const ca = el.closest('[data-gcolall]'); if (ca) { UI.geoCol = {}; if (ca.dataset.gcolall === '1') GEO_CATS.forEach(g => UI.geoCol[g[0]] = true); return renderGeoSide(); }
  const gc = el.closest('[data-gcol]'); if (gc) { const c = UI.geoCol = UI.geoCol || {}; c[gc.dataset.gcol] = !c[gc.dataset.gcol]; return renderGeoSide(); }
  const pk = el.closest('[data-gpick]'); if (pk) { e.stopPropagation(); return geoPick(GEO.pick === pk.dataset.gpick ? null : pk.dataset.gpick); }
  const it = el.closest('[data-gid]'); if (!it) return; const t = byId(it.dataset.gid);
  if (hasLL(t)) geoFocus(t.id); else { UI.sel = t.id; renderGeoSide(); toast('Tarea sin coordenadas: use "Ubicar" o escríbalas en los detalles'); }
  if (e.detail === 2) openDrawer(t.id);
}
function geoKML() {
  const pts = geoShown().filter(hasLL); if (!pts.length) return toast('No hay tareas con coordenadas para exportar');
  const x = s => esc(s);
  const kml = `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${x(P.name)} · GeoEspacial</name>
${GEO_CATS.map(([k, , , c]) => `<Style id="${k}"><IconStyle><color>ff${c.slice(5, 7)}${c.slice(3, 5)}${c.slice(1, 3)}</color><Icon><href>http://maps.google.com/mapfiles/kml/paddle/wht-circle.png</href></Icon></IconStyle></Style>`).join('\n')}
${GEO_CATS.map(([k, l]) => { const ts = pts.filter(t => geoCat(t)[0] === k); return ts.length ? `<Folder><name>${l}</name>${ts.map(t => { const r = R[t.id];
    return `<Placemark><name>${x(t.name)}</name><styleUrl>#${k}</styleUrl><description>${x(`EDT ${r.wbs} · ${fmtD(startDay(r))} – ${fmtD(endDay(r))} · Avance ${t.progress}% · Lat ${fmtDMS(t.lat, true)} · Lon ${fmtDMS(t.lon, false)}`)}</description><Point><coordinates>${t.lon},${t.lat},0</coordinates></Point></Placemark>`; }).join('\n')}</Folder>` : ''; }).join('\n')}
</Document></kml>`;
  download(fname('kml'), kml, 'application/vnd.google-earth.kml+xml');
}
function geoCSV() {
  const pts = geoShown(); if (!pts.length) return toast('No hay tareas GeoEspaciales');
  const q = v => { v = String(v ?? ''); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const rows = [['EDT', 'Tarea', 'Categoría', 'Latitud (GMS)', 'Longitud (GMS)', 'Latitud (decimal)', 'Longitud (decimal)', 'Inicio', 'Fin', 'Avance %', 'Estado']];
  pts.forEach(t => { const r = R[t.id]; rows.push([r.wbs, t.name, geoCat(t)[1], fmtDMS(t.lat, true), fmtDMS(t.lon, false), hasLL(t) ? t.lat : '', hasLL(t) ? t.lon : '', fmtD(startDay(r)), fmtD(endDay(r)), t.progress, (STATUS.find(s => s[0] === t.status) || STATUS[0])[1]]); });
  download(fname('csv').replace(/\.csv$/, ' - geoespacial.csv'), '﻿' + rows.map(r => r.map(q).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
}

/* =====================================================================
   Módulo de RIESGOS · metodología ISO 31000:2018 (gestión del riesgo)
   Proceso: alcance, contexto y criterios → evaluación del riesgo
   (identificación, análisis, valoración) → tratamiento → seguimiento y
   revisión, con registro e informe. Datos por proyecto en P.risk.
   ===================================================================== */
const RK_P = [[1, 'Rara', 'Puede ocurrir solo en circunstancias excepcionales (< 10 %)'], [2, 'Improbable', 'Podría ocurrir alguna vez (10–30 %)'],
  [3, 'Posible', 'Puede ocurrir durante el proyecto (30–50 %)'], [4, 'Probable', 'Ocurrirá en la mayoría de los casos (50–80 %)'], [5, 'Casi cierta', 'Se espera que ocurra (> 80 %)']];
const RK_I = [[1, 'Insignificante', 'Retraso < 1 día · sobrecosto < 1 % · sin lesiones ni daño ambiental'], [2, 'Menor', 'Retraso 1–5 días · sobrecosto 1–3 % · primeros auxilios · daño ambiental puntual'],
  [3, 'Moderado', 'Retraso 5–15 días · sobrecosto 3–10 % · lesión con incapacidad · reproceso de entregables'], [4, 'Mayor', 'Retraso 15–30 días · sobrecosto 10–20 % · lesión grave · daño ambiental reversible · reclamo del cliente'],
  [5, 'Catastrófico', 'Retraso > 30 días · sobrecosto > 20 % · fatalidad · daño irreversible · pérdida del contrato']];
const RK_LV = [['B', 'Bajo', 1, 4, '#16a34a', 'Aceptable: se gestiona con procedimientos rutinarios'], ['M', 'Moderado', 5, 9, '#ca8a04', 'Tolerable: requiere controles y seguimiento periódico'],
  ['A', 'Alto', 10, 14, '#ea580c', 'Requiere tratamiento y atención de la dirección del proyecto'], ['E', 'Extremo', 15, 25, '#dc2626', 'Inaceptable: acción inmediata, puede detener la actividad']];
const RK_CAT = [['geo', 'Geotécnico / geológico'], ['tec', 'Técnico / operativo'], ['sst', 'Seguridad y salud (SST)'], ['amb', 'Ambiental'], ['soc', 'Social / comunidades'],
  ['leg', 'Contractual / legal'], ['fin', 'Financiero'], ['cli', 'Clima / naturaleza'], ['log', 'Logística / suministros'], ['cal', 'Calidad'], ['rec', 'Recursos (personal / equipos)']];
const RK_OBJ = [['pla', 'Plazo'], ['cos', 'Costo'], ['cal', 'Calidad'], ['sst', 'SST'], ['amb', 'Ambiente'], ['rep', 'Reputación']];
const RK_TR = [['', 'Sin definir'], ['evi', 'Evitar el riesgo'], ['opo', 'Asumir o aumentar (oportunidad)'], ['fue', 'Eliminar la fuente'], ['pro', 'Modificar la probabilidad'],
  ['con', 'Modificar las consecuencias'], ['com', 'Compartir (contratos, seguros)'], ['ret', 'Retener (decisión informada)']];
const RK_ST = [['id', 'Identificado', '#64748b'], ['an', 'Analizado', '#0ea5e9'], ['tr', 'En tratamiento', '#f97316'], ['mo', 'En seguimiento', '#8b5cf6'], ['ma', 'Materializado', '#dc2626'], ['ce', 'Cerrado', '#16a34a']];
const RK_CE = [['', 'Sin evaluar'], ['ef', 'Eficaz'], ['pa', 'Parcialmente eficaz'], ['de', 'Débil'], ['no', 'Inexistente']];
const RK_AS = [['p', 'Pendiente'], ['e', 'En curso'], ['h', 'Hecha'], ['x', 'Cancelada']];
const RKV = [['ctx', '1 · Contexto y criterios'], ['reg', '2 · Identificación y análisis'], ['mat', '3 · Valoración (matriz)'], ['tra', '4 · Tratamiento'], ['seg', '5 · Seguimiento e informe']];
const rkLv = s => RK_LV.find(l => s >= l[2] && s <= l[3]) || RK_LV[0];
const rkL = (a, k) => (a.find(x => x[0] === k) || ['', '—'])[1];
const rkBadge = (p, i, sm) => { if (!p || !i) return '<span class="rk-b none">—</span>'; const s = p * i, l = rkLv(s); return `<span class="rk-b" style="background:${l[4]}" title="P${p} × I${i} = ${s} · ${l[1]}">${s}${sm ? '' : ' · ' + l[1]}</span>`; };
function rkDB(p) { p = p || P; const r = p.risk = p.risk || {}; r.ctx = r.ctx || {}; r.items = r.items || []; r.ap = r.ap || 9; r.cp = r.cp || {}; r.ci = r.ci || {}; r.seq = r.seq || r.items.length; return r; }
const rkAct = it => it.st !== 'ce';
const rkSc = (it, w) => w === 'inh' ? (it.p0 || 0) * (it.i0 || 0) : w === 'obj' ? (it.pt || it.p || 0) * (it.it || it.i || 0) : (it.p || it.p0 || 0) * (it.i || it.i0 || 0);
const rkPI = (it, w) => w === 'inh' ? [it.p0, it.i0] : w === 'obj' ? [it.pt || it.p, it.it || it.i] : [it.p || it.p0, it.i || it.i0];
function rkScope() { // [{it, p}] de los proyectos del alcance (uno o el combinado)
  const ps = ALL() ? DB.projects.filter(p => inAll().includes(p.id)) : [DB.projects.find(p => p.id === P.id) || P];
  return ps.flatMap(p => rkDB(p).items.map(it => ({ it, p })));
}
function rkTaskName(it, p) { if (!it.task) return ''; const t = (p.tasks || []).find(x => x.id === it.task); return t ? t.name : ''; }
function rkOver(it, p) { return rkAct(it) && it.type !== 'o' && rkSc(it, 'res') > rkDB(p).ap; }
function rkRevLate(it) { return rkAct(it) && it.dr != null && it.dr < todayDay(); }
function rkF() { const F = UI.rkf = UI.rkf || {}; return F; }
function rkFiltered() {
  const F = rkF(), q = (F.q || '').trim().toLowerCase();
  return rkScope().filter(({ it, p }) => (!q || [it.code, it.name, it.cause, it.cons, it.owner, rkTaskName(it, p)].join(' ').toLowerCase().includes(q))
    && (!F.cat || it.cat === F.cat) && (!F.type || (it.type || 'a') === F.type) && (!F.st || (F.st === 'act' ? rkAct(it) : it.st === F.st))
    && (!F.lv || rkLv(rkSc(it, 'res'))[0] === F.lv) && (!F.ph || rkPhase(it, p) === F.ph));
}
function rkPhase(it, p) { if (!it.task) return ''; let t = (p.tasks || []).find(x => x.id === it.task); if (!t) return ''; while (t.parent) { const u = p.tasks.find(x => x.id === t.parent); if (!u) break; t = u; } return t.name; }

/* --- vista principal --- */
function renderRisk() {
  const vw = RKV.some(x => x[0] === UI.rkv) ? UI.rkv : (UI.rkv = 'reg');
  const main = $('#main'), pg = main.querySelector('.page'), py = pg ? pg.scrollTop : 0;
  const L = rkScope(), act = L.filter(x => rkAct(x.it)), over = act.filter(x => rkOver(x.it, x.p)).length;
  let body = '';
  try { body = vw === 'ctx' ? rkCtx() : vw === 'reg' ? rkReg() : vw === 'mat' ? rkMat() : vw === 'tra' ? rkTra() : rkSeg(); }
  catch (err) { console.error(err); body = `<div class="empty">No fue posible mostrar el módulo de riesgos: ${esc(err.message)}</div>`; }
  main.innerHTML = `<div class="page db rsk">
    <div class="db-top"><div class="db-sel rk-sel" role="tablist" aria-label="Etapas ISO 31000">${RKV.map(([k, l]) => `<button data-rkv="${k}" class="${k === vw ? 'on' : ''}" role="tab" aria-selected="${k === vw}">${l}</button>`).join('')}</div>
      <label class="db-f">Proyecto <select class="in" data-rkprj><option value="${ALLID}" ${ALL() ? 'selected' : ''}>Todos los proyectos</option>${DB.projects.map(p => `<option value="${p.id}" ${!ALL() && p.id === P.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
      <span class="grow"></span>${ALL() ? '' : '<button class="btn" data-rktpl title="Agrega riesgos típicos de un estudio geotécnico para ajustarlos">Riesgos sugeridos</button><button class="btn primary" data-rknew>+ Nuevo riesgo</button>'}<button class="btn" data-rkcsv>Excel (CSV)</button></div>
    <div class="db-hd"><h2>Gestión de riesgos · ${esc(ALL() ? `Consolidado de ${inAll().length} proyectos` : P.name)}</h2><span>ISO 31000:2018 · ${act.length} riesgo${act.length === 1 ? '' : 's'} activo${act.length === 1 ? '' : 's'}${over ? ` · <b style="color:var(--crit)">${over} fuera del nivel aceptable</b>` : ''}</span></div>
    ${rkProc(vw)}
    ${body}</div>`;
  const pg2 = main.querySelector('.page'); if (pg2) pg2.scrollTop = py;
  main.oninput = e => { const el = e.target; if (el.dataset.rkq != null) { rkF().q = el.value; clearTimeout(rkF._t); rkF._t = setTimeout(() => { renderRisk(); const n = $('[data-rkq]'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 250); } };
  main.onchange = rkOnChange; main.onclick = rkOnClick;
}
function rkProc(vw) { // franja del proceso ISO 31000 (cláusula 6)
  const st = [['ctx', 'Alcance, contexto y criterios', '6.3'], ['reg', 'Identificación', '6.4.2'], ['reg', 'Análisis', '6.4.3'], ['mat', 'Valoración', '6.4.4'], ['tra', 'Tratamiento', '6.5'], ['seg', 'Seguimiento y revisión', '6.6']];
  return `<div class="rk-proc"><span class="rk-side">Comunicación y consulta (6.2)</span><div class="rk-steps">${st.map(([k, l, c], i) => `<button data-rkv="${k}" class="${k === vw ? 'on' : ''}"><small>${c}</small>${l}</button>${i < st.length - 1 ? '<i>›</i>' : ''}`).join('')}</div><span class="rk-side">Registro e informe (6.7)</span></div>`;
}

/* 1 · contexto y criterios */
function rkCtx() {
  if (ALL()) return '<div class="empty">El contexto y los criterios se definen por proyecto. Elija un proyecto en el selector.</div>';
  const R0 = rkDB(), c = R0.ctx, ta = (k, l, ph) => `<div class="fld"><label>${l}</label><textarea class="in" rows="3" data-rkc="${k}" placeholder="${ph}">${esc(c[k] || '')}</textarea></div>`;
  const mat = rkGrid(null, 'ref');
  return `<div class="db-grid">
    ${dCard('Alcance y contexto <small>ISO 31000 · 6.3</small>', `${ta('obj', 'Objetivos del proyecto', 'Qué debe lograr el proyecto (plazo, costo, calidad, seguridad)…')}${ta('alc', 'Alcance de la gestión del riesgo', 'Actividades, fases y decisiones cubiertas…')}
      <div class="two">${ta('ext', 'Contexto externo', 'Cliente, normativa, comunidades, clima, mercado…')}${ta('int', 'Contexto interno', 'Capacidades, equipos, personal, procedimientos…')}</div>
      ${ta('par', 'Partes interesadas (comunicación y consulta)', 'Cliente, interventoría, comunidad, autoridades, proveedores…')}`)}
    ${dCard('Criterios del riesgo <small>nivel aceptable y matriz de referencia</small>', `
      <div class="fld"><label>Nivel de riesgo aceptable (apetito)</label><select class="in" data-rkap>${[[4, 'Hasta Bajo (≤ 4)'], [9, 'Hasta Moderado (≤ 9)'], [14, 'Hasta Alto (≤ 14)']].map(([v, l]) => `<option value="${v}" ${R0.ap === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <small style="color:var(--muted)">Los riesgos con nivel residual mayor requieren tratamiento.</small></div>
      <table class="tbl db-t"><thead><tr><th>Nivel</th><th>Rango</th><th>Respuesta</th></tr></thead><tbody>${RK_LV.map(l => `<tr><td><span class="rk-b" style="background:${l[4]}">${l[1]}</span></td><td>${l[2]}–${l[3]}</td><td>${l[5]}${l[3] > R0.ap ? '' : ' <span class="tag" style="background:#dcfce7;color:#166534">aceptable</span>'}</td></tr>`).join('')}</tbody></table>
      <div style="margin-top:12px">${mat}</div>`)}
    ${dCard('Escala de probabilidad <small>editable</small>', `<table class="tbl db-t"><thead><tr><th>Nivel</th><th>Descriptor</th><th>Criterio</th></tr></thead><tbody>${RK_P.map(([n, l, d]) => `<tr><td class="num"><b>${n}</b></td><td>${l}</td><td><input class="in" data-rkcp="${n}" value="${esc(R0.cp[n] ?? d)}"></td></tr>`).join('')}</tbody></table>`)}
    ${dCard('Escala de impacto (consecuencia) <small>editable</small>', `<table class="tbl db-t"><thead><tr><th>Nivel</th><th>Descriptor</th><th>Criterio</th></tr></thead><tbody>${RK_I.map(([n, l, d]) => `<tr><td class="num"><b>${n}</b></td><td>${l}</td><td><input class="in" data-rkci="${n}" value="${esc(R0.ci[n] ?? d)}"></td></tr>`).join('')}</tbody></table>`)}
  </div>`;
}

/* 2 · registro (identificación y análisis) */
function rkReg() {
  const F = rkF(), rows = rkFiltered().sort((a, b) => rkSc(b.it, 'res') - rkSc(a.it, 'res') || String(a.it.code).localeCompare(b.it.code));
  const phs = [...new Set(rkScope().map(x => rkPhase(x.it, x.p)).filter(Boolean))];
  const sel = (k, opts, all) => `<select class="in" data-rkf="${k}"><option value="">${all}</option>${opts.map(([v, l]) => `<option value="${v}" ${F[k] === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const filt = `<div class="rk-filt"><label class="search">${ic('search')}<input data-rkq placeholder="Buscar riesgo, causa, responsable…" value="${esc(F.q || '')}"></label>
    ${sel('type', [['a', 'Amenazas'], ['o', 'Oportunidades']], 'Amenazas y oportunidades')}${sel('cat', RK_CAT, 'Todas las categorías')}${sel('lv', RK_LV.map(l => [l[0], 'Residual ' + l[1]]), 'Todos los niveles')}
    ${sel('st', [['act', 'Activos (no cerrados)'], ...RK_ST.map(s => [s[0], s[1]])], 'Todos los estados')}${phs.length ? sel('ph', phs.map(x => [x, x]), 'Todas las fases') : ''}
    ${Object.keys(F).some(k => k !== '_t' && F[k]) ? '<button class="btn" data-rkclr>Limpiar</button>' : ''}</div>`;
  if (!rkScope().length) return `${filt}<div class="empty">Aún no hay riesgos registrados.${ALL() ? '' : '<br><br><button class="btn primary" data-rknew>+ Nuevo riesgo</button> <button class="btn" data-rktpl>Cargar riesgos sugeridos (estudio geotécnico)</button>'}</div>`;
  const tdy = todayDay();
  return `${filt}<div class="db-card rk-tw"><table class="tbl db-t rk-t"><thead><tr><th>Código</th>${ALL() ? '<th>Proyecto</th>' : ''}<th>Riesgo (evento) · causa → consecuencia</th><th>Categoría</th><th>Tarea / fase</th><th>Responsable</th>
    <th title="Riesgo inherente: sin considerar controles">Inherente</th><th>Controles</th><th title="Riesgo residual actual: con los controles existentes">Residual</th><th>Tratamiento</th><th class="num">Acciones</th><th>Estado</th><th>Próx. revisión</th></tr></thead><tbody>
    ${rows.map(({ it, p }) => { const a = it.acts || [], ah = a.filter(x => x.st === 'h').length, tn = rkTaskName(it, p), ov = rkOver(it, p), st = RK_ST.find(s => s[0] === it.st) || RK_ST[0];
      return `<tr class="db-link ${ov ? 'rk-ov' : ''}" data-rkid="${it.id}" data-rkp="${p.id}"><td><b>${esc(it.code)}</b>${it.type === 'o' ? '<br><span class="tag" style="background:#dbeafe;color:#1e40af">Oportunidad</span>' : ''}</td>${ALL() ? `<td>${esc(p.name)}</td>` : ''}
        <td class="rk-desc"><b>${esc(it.name)}</b>${it.cause || it.cons ? `<small>${it.cause ? 'Causa: ' + esc(it.cause) : ''}${it.cause && it.cons ? ' → ' : ''}${it.cons ? 'Consecuencia: ' + esc(it.cons) : ''}</small>` : ''}</td>
        <td>${rkL(RK_CAT, it.cat)}</td><td>${esc(tn || '—')}</td><td>${esc(it.owner || '—')}</td><td>${rkBadge(it.p0, it.i0)}</td><td>${rkL(RK_CE, it.ce || '')}</td><td>${rkBadge(it.p || it.p0, it.i || it.i0)}${ov ? ' <b class="rk-warn" title="Supera el nivel aceptable: requiere tratamiento">!</b>' : ''}</td>
        <td>${it.tr ? rkL(RK_TR, it.tr) : '—'}</td><td class="num">${a.length ? `${ah}/${a.length}` : '—'}</td><td><span class="tag" style="background:${st[2]}22;color:${st[2]}">${st[1]}</span></td>
        <td class="${it.dr != null && it.dr < tdy && rkAct(it) ? 'due late' : ''}">${it.dr != null ? fmtD(it.dr) : '—'}</td></tr>`; }).join('') || `<tr><td colspan="13" class="empty">Ningún riesgo coincide con los filtros</td></tr>`}</tbody></table></div>
    <p class="cv-note">Nivel = Probabilidad × Impacto (matriz 5 × 5). Inherente: antes de controles · Residual: con los controles existentes · <b>!</b> supera el nivel aceptable definido en los criterios. Clic en un riesgo para editarlo.</p>`;
}

/* 3 · valoración: matriz de calor */
function rkGrid(list, w) { // list: [{it,p}] · w: inh | res | obj | ref
  const cell = {}; (list || []).forEach(x => { const [p, i] = rkPI(x.it, w); if (p && i) (cell[p + '_' + i] = cell[p + '_' + i] || []).push(x); });
  let h = '<div class="rk-mx"><div class="rk-yl">Probabilidad</div><div class="rk-g">';
  for (let p = 5; p >= 1; p--) {
    h += `<div class="rk-ax" title="${esc(RK_P[p - 1][2])}"><b>${p}</b> ${RK_P[p - 1][1]}</div>`;
    for (let i = 1; i <= 5; i++) { const s = p * i, l = rkLv(s), xs = cell[p + '_' + i] || [];
      h += `<div class="rk-c" style="background:${l[4]}${w === 'ref' ? 'cc' : xs.length ? '' : '55'}" title="P${p} × I${i} = ${s} · ${l[1]}">${w === 'ref' ? `<span class="rk-s">${s}</span>` : xs.length ? `<span class="rk-n">${xs.length}</span><div class="rk-cds">${xs.slice(0, 6).map(x => `<button data-rkid="${x.it.id}" data-rkp="${x.p.id}" title="${esc(x.it.name)}">${esc(x.it.code)}</button>`).join('')}${xs.length > 6 ? `<small>+${xs.length - 6}</small>` : ''}</div>` : ''}</div>`; }
  }
  h += `<div></div>${RK_I.map(([n, l, d]) => `<div class="rk-ax x" title="${esc(d)}"><b>${n}</b> ${l}</div>`).join('')}</div></div><div class="rk-xl">Impacto (consecuencia)</div>`;
  return h;
}
function rkMat() {
  const w = ['inh', 'res', 'obj'].includes(UI.rkm) ? UI.rkm : (UI.rkm = 'res');
  const L = rkFiltered().filter(x => rkAct(x.it)), thr = L.filter(x => x.it.type !== 'o'), opp = L.filter(x => x.it.type === 'o');
  const rank = thr.slice().sort((a, b) => rkSc(b.it, w) - rkSc(a.it, w));
  const cnt = k => thr.filter(x => rkLv(rkSc(x.it, w))[0] === k).length;
  const red = (() => { const a = thr.reduce((s, x) => s + rkSc(x.it, 'inh'), 0), b = thr.reduce((s, x) => s + rkSc(x.it, 'res'), 0); return a ? (1 - b / a) * 100 : null; })();
  return `<div class="rk-filt"><div class="db-sel">${[['inh', 'Inherente'], ['res', 'Residual actual'], ['obj', 'Objetivo tras tratamiento']].map(([k, l]) => `<button data-rkm="${k}" class="${k === w ? 'on' : ''}">${l}</button>`).join('')}</div>
    <span style="color:var(--muted);font-size:12px">Riesgos activos · ${thr.length} amenaza${thr.length === 1 ? '' : 's'}${opp.length ? ` · ${opp.length} oportunidad${opp.length === 1 ? '' : 'es'}` : ''}</span></div>
    <div class="kpis rk-k">${RK_LV.slice().reverse().map(l => dK(l[1], cnt(l[0]), `nivel ${l[2]}–${l[3]}`, cnt(l[0]) && l[0] !== 'B' ? l[4] : '')).join('')}
      ${dK('Reducción por controles', red == null ? '—' : dPct(red), 'exposición inherente → residual', red != null && red > 0 ? '#059669' : '')}</div>
    <div class="db-grid">
      ${dCard(`Matriz de calor · amenazas <small>${w === 'inh' ? 'inherente' : w === 'res' ? 'residual actual' : 'objetivo tras tratamiento'}</small>`, rkGrid(thr, w))}
      ${dCard('Priorización <small>valoración frente al nivel aceptable</small>', rank.length ? `<table class="tbl db-t"><thead><tr><th>Código</th><th>Riesgo</th><th>Inh.</th><th>Res.</th><th>Obj.</th><th>Decisión</th></tr></thead><tbody>${rank.map(({ it, p }) => { const ov = rkOver(it, p);
        return `<tr class="db-link" data-rkid="${it.id}" data-rkp="${p.id}"><td><b>${esc(it.code)}</b></td><td>${esc(it.name)}</td><td>${rkBadge(it.p0, it.i0, 1)}</td><td>${rkBadge(it.p || it.p0, it.i || it.i0, 1)}</td><td>${rkBadge(it.pt || it.p, it.it || it.i, 1)}</td>
          <td>${ov ? `<span class="tag" style="background:#ffe4e6;color:#be123c">${it.tr ? 'Tratar · ' + rkL(RK_TR, it.tr) : 'Requiere tratamiento'}</span>` : '<span class="tag" style="background:#dcfce7;color:#166534">Aceptable · seguimiento</span>'}</td></tr>`; }).join('')}</tbody></table>` : '<div class="empty">Sin amenazas activas</div>')}
      ${opp.length ? dCard('Oportunidades <small>riesgos positivos</small>', `<table class="tbl db-t"><thead><tr><th>Código</th><th>Oportunidad</th><th>Nivel</th><th>Tratamiento</th></tr></thead><tbody>${opp.map(({ it, p }) => `<tr class="db-link" data-rkid="${it.id}" data-rkp="${p.id}"><td><b>${esc(it.code)}</b></td><td>${esc(it.name)}</td><td>${rkBadge(...rkPI(it, w), 1)}</td><td>${it.tr ? rkL(RK_TR, it.tr) : '—'}</td></tr>`).join('')}</tbody></table>`, 'w2') : ''}
    </div>`;
}

/* 4 · tratamiento: plan de acciones */
function rkTra() {
  const tdy = todayDay(), A = [];
  rkFiltered().forEach(({ it, p }) => (it.acts || []).forEach((a, k) => A.push({ it, p, a, k })));
  const open = A.filter(x => x.a.st === 'p' || x.a.st === 'e'), late = open.filter(x => x.a.d != null && x.a.d < tdy), done = A.filter(x => x.a.st === 'h').length;
  const cost = A.filter(x => x.a.st !== 'x').reduce((s, x) => s + (+x.a.c || 0), 0), cur = (ALL() ? DB.projects[0] : P).currency || '$';
  const noPlan = rkFiltered().filter(x => rkOver(x.it, x.p) && !(x.it.acts || []).some(a => a.st !== 'x'));
  A.sort((x, y) => (x.a.st === 'h' || x.a.st === 'x') - (y.a.st === 'h' || y.a.st === 'x') || (x.a.d ?? 1e9) - (y.a.d ?? 1e9));
  return `<div class="kpis rk-k">${dK('Acciones de tratamiento', A.length, `${open.length} abiertas`)}${dK('Completadas', A.length ? dPct(done / A.length * 100) : '—', `${done} de ${A.length}`, '#059669')}
    ${dK('Vencidas', late.length, 'fecha compromiso superada', late.length ? 'var(--crit)' : '')}${dK('Costo del tratamiento', cur + ' ' + Math.round(cost).toLocaleString('es-CO'), 'acciones no canceladas')}
    ${dK('Sin plan de tratamiento', noPlan.length, 'riesgos fuera del nivel aceptable', noPlan.length ? 'var(--crit)' : '')}</div>
    ${noPlan.length ? `<div class="rk-alert">Riesgos que superan el nivel aceptable y no tienen acciones: ${noPlan.map(x => `<button class="btn" data-rkid="${x.it.id}" data-rkp="${x.p.id}">${esc(x.it.code)} · ${esc(x.it.name)}</button>`).join(' ')}</div>` : ''}
    <div class="db-card rk-tw" style="margin-top:14px"><h4>Plan de tratamiento <small>ISO 31000 · 6.5.3</small></h4>${A.length ? `<table class="tbl db-t"><thead><tr><th>Riesgo</th>${ALL() ? '<th>Proyecto</th>' : ''}<th>Opción</th><th>Acción</th><th>Responsable</th><th>Fecha</th><th class="num">Costo</th><th>Estado</th></tr></thead><tbody>
      ${A.map(({ it, p, a, k }) => `<tr><td class="db-link" data-rkid="${it.id}" data-rkp="${p.id}"><b>${esc(it.code)}</b> ${esc(it.name)}</td>${ALL() ? `<td>${esc(p.name)}</td>` : ''}<td>${it.tr ? rkL(RK_TR, it.tr) : '—'}</td><td>${esc(a.a)}</td><td>${esc(a.r || '—')}</td>
        <td class="${a.d != null && a.d < tdy && (a.st === 'p' || a.st === 'e') ? 'due late' : ''}">${a.d != null ? fmtD(a.d) : '—'}</td><td class="num">${+a.c ? Math.round(a.c).toLocaleString('es-CO') : '—'}</td>
        <td>${ALL() ? rkL(RK_AS, a.st) : `<select class="in" data-rkas="${it.id}:${k}" style="width:auto">${RK_AS.map(([v, l]) => `<option value="${v}" ${a.st === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Sin acciones de tratamiento. Ábralas desde cada riesgo (sección Tratamiento).</div>'}</div>`;
}

/* 5 · seguimiento, revisión e informe */
function rkSeg() {
  const L = rkFiltered(), act = L.filter(x => rkAct(x.it)), thr = act.filter(x => x.it.type !== 'o'), tdy = todayDay();
  const ext = thr.filter(x => rkLv(rkSc(x.it, 'res'))[0] === 'E').length, hi = thr.filter(x => rkLv(rkSc(x.it, 'res'))[0] === 'A').length;
  const over = thr.filter(x => rkOver(x.it, x.p)).length, revL = act.filter(x => rkRevLate(x.it)), mat = L.filter(x => x.it.st === 'ma');
  const avg = w => thr.length ? thr.reduce((s, x) => s + rkSc(x.it, w), 0) / thr.length : null;
  const byCat = RK_CAT.map(([k, l]) => { const xs = thr.filter(x => x.it.cat === k); return { l, v: xs.length, c: xs.length ? rkLv(Math.max(...xs.map(x => rkSc(x.it, 'res'))))[4] : '' }; }).filter(r => r.v).sort((a, b) => b.v - a.v);
  const byObj = RK_OBJ.map(([k, l]) => ({ l, v: thr.filter(x => (x.it.obj || []).includes(k)).length })).filter(r => r.v).sort((a, b) => b.v - a.v);
  const bySt = RK_ST.map(([k, l, c]) => ({ l, v: L.filter(x => (x.it.st || 'id') === k).length, c })).filter(r => r.v);
  const byPh = {}; thr.forEach(x => { const ph = rkPhase(x.it, x.p) || 'Sin tarea asociada'; byPh[ph] = (byPh[ph] || 0) + rkSc(x.it, 'res'); });
  const next = act.filter(x => x.it.dr != null).sort((a, b) => a.it.dr - b.it.dr).slice(0, 10);
  const hist = L.flatMap(x => (x.it.rv || []).map(r => ({ x, r }))).sort((a, b) => b.r.d - a.r.d).slice(0, 12);
  return `<div class="kpis rk-k">${dK('Riesgos activos', act.length, `${L.length - act.length} cerrados`)}${dK('Extremos / altos', `${ext} / ${hi}`, 'nivel residual', ext + hi ? 'var(--crit)' : '#059669')}
    ${dK('Fuera del nivel aceptable', over, 'requieren tratamiento', over ? 'var(--crit)' : '#059669')}${dK('Exposición media', avg('res') == null ? '—' : (Math.round(avg('res') * 10) / 10).toLocaleString('es-CO'), `inherente ${avg('inh') == null ? '—' : (Math.round(avg('inh') * 10) / 10).toLocaleString('es-CO')} · objetivo ${avg('obj') == null ? '—' : (Math.round(avg('obj') * 10) / 10).toLocaleString('es-CO')}`)}
    ${dK('Revisiones vencidas', revL.length, 'próxima revisión superada', revL.length ? 'var(--crit)' : '')}${dK('Materializados', mat.length, 'se convirtieron en problema', mat.length ? 'var(--crit)' : '')}</div>
    <div class="db-grid">
      ${dCard('Riesgos por categoría <small>color = peor nivel residual</small>', byCat.length ? dHB(byCat) : '<div class="empty">Sin datos</div>')}
      ${dCard('Exposición por fase <small>suma P × I residual</small>', Object.keys(byPh).length ? dHB(Object.entries(byPh).map(([l, v]) => ({ l, v, c: 'var(--accent)' })).sort((a, b) => b.v - a.v)) : '<div class="empty">Sin datos</div>')}
      ${dCard('Objetivos afectados', byObj.length ? dHB(byObj.map(r => Object.assign(r, { c: '#8b5cf6' }))) : '<div class="empty">Sin objetivos asignados</div>')}
      ${dCard('Estado de los riesgos', bySt.length ? dHB(bySt) : '<div class="empty">Sin datos</div>')}
      ${dCard('Agenda de revisión <small>ISO 31000 · 6.6</small>', next.length ? `<table class="tbl db-t"><thead><tr><th>Fecha</th><th>Riesgo</th><th>Responsable</th><th>Residual</th></tr></thead><tbody>${next.map(({ it, p }) => `<tr class="db-link" data-rkid="${it.id}" data-rkp="${p.id}"><td class="${it.dr < tdy ? 'due late' : ''}">${fmtD(it.dr)}</td><td><b>${esc(it.code)}</b> ${esc(it.name)}</td><td>${esc(it.owner || '—')}</td><td>${rkBadge(it.p || it.p0, it.i || it.i0, 1)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Sin fechas de revisión programadas</div>')}
      ${dCard('Historial de revisiones <small>cambios de valoración y estado</small>', hist.length ? `<table class="tbl db-t"><thead><tr><th>Fecha</th><th>Riesgo</th><th>Residual</th><th>Estado</th><th>Nota</th></tr></thead><tbody>${hist.map(({ x, r }) => `<tr class="db-link" data-rkid="${x.it.id}" data-rkp="${x.p.id}"><td>${fmtD(r.d)}</td><td><b>${esc(x.it.code)}</b></td><td>${rkBadge(r.p, r.i, 1)}</td><td>${rkL(RK_ST, r.st)}</td><td>${esc(r.n || '')}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Aún no hay revisiones registradas</div>')}
    </div>
    <p class="cv-note">Registro e informe (6.7): use Excel (CSV) para exportar el registro de riesgos con su valoración, tratamiento y seguimiento. Cada cambio de valoración o de estado queda en el historial del riesgo.</p>`;
}

/* --- eventos --- */
function rkOnChange(e) {
  const el = e.target;
  if (el.dataset.rkprj != null) { if (el.value === ALLID) { DB.allSel = null; return openAll(); } return openProject(el.value); }
  if (el.dataset.rkf != null) { rkF()[el.dataset.rkf] = el.value; save(); return renderRisk(); }
  if (ALL()) return;
  if (el.dataset.rkc != null) return mutate(() => { rkDB().ctx[el.dataset.rkc] = el.value; });
  if (el.dataset.rkap != null) return mutate(() => { rkDB().ap = +el.value; });
  if (el.dataset.rkcp != null) return mutate(() => { rkDB().cp[el.dataset.rkcp] = el.value; });
  if (el.dataset.rkci != null) return mutate(() => { rkDB().ci[el.dataset.rkci] = el.value; });
  if (el.dataset.rkas != null) { const [id, k] = el.dataset.rkas.split(':'); return mutate(() => { const it = rkDB().items.find(x => x.id === id); if (it && it.acts[+k]) it.acts[+k].st = el.value; }); }
}
function rkOnClick(e) {
  const v = e.target.closest('[data-rkv]'); if (v) { UI.rkv = v.dataset.rkv; save(); return renderRisk(); }
  const m = e.target.closest('[data-rkm]'); if (m) { UI.rkm = m.dataset.rkm; save(); return renderRisk(); }
  if (e.target.closest('[data-rkclr]')) { UI.rkf = {}; save(); return renderRisk(); }
  if (e.target.closest('[data-rkcsv]')) return rkCSV();
  if (e.target.closest('[data-rknew]')) return rkEdit(null);
  if (e.target.closest('[data-rktpl]')) return rkTemplate();
  const r = e.target.closest('[data-rkid]'); if (r) { const pid = r.dataset.rkp, id = r.dataset.rkid; if (ALL() || pid !== P.id) { openProject(pid); toast('Proyecto abierto para editar el riesgo'); } return rkEdit(id); }
}

/* --- formulario del riesgo --- */
let RKE = null;
function rkEdit(id) {
  if (ALL()) return toast('Elija un proyecto para editar sus riesgos');
  const D = rkDB(), src = id && D.items.find(x => x.id === id);
  RKE = src ? JSON.parse(JSON.stringify(src)) : { id: uid(), code: 'R-' + String(D.seq + 1).padStart(3, '0'), type: 'a', cat: 'tec', obj: [], name: '', cause: '', cons: '', task: '', owner: '', controls: '', ce: '', p0: 3, i0: 3, p: 3, i: 3, tr: '', acts: [], pt: null, it: null, st: 'id', di: todayDay(), dr: null, rv: [], notes: '' };
  const E = RKE, sel = (k, arr, v) => `<select class="in" data-rf="${k}">${arr.map(([a, l]) => `<option value="${a}" ${String(v ?? '') === String(a) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const pOpt = RK_P.map(([n, l]) => [n, `${n} · ${l}`]), iOpt = RK_I.map(([n, l]) => [n, `${n} · ${l}`]), tasks = T().map(t => [t.id, `${R[t.id].wbs} ${esc(t.name)}`]);
  const ppl = (DB.cat && DB.cat.pe || []).filter(x => !x.off).map(x => x.n || x.c).filter(Boolean);
  const pi = (pk, ik, lbl, opt) => `<div class="fld"><label>${lbl}</label><div class="rk-pi">${sel(pk, opt ? [['', '—'], ...pOpt] : pOpt, E[pk])}<span>×</span>${sel(ik, opt ? [['', '—'], ...iOpt] : iOpt, E[ik])}<span data-rkbg="${pk}">${rkBadge(E[pk], E[ik])}</span></div></div>`;
  const sub = (n, t, c) => `<div class="rk-fs"><div class="rk-fh"><b>${n}</b> ${t} <small>${c}</small></div>`;
  modal(`${src ? 'Riesgo ' + esc(E.code) : 'Nuevo riesgo'}`, `<datalist id="rkPpl">${ppl.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
    ${sub(1, 'Identificación', 'ISO 31000 · 6.4.2 — qué puede pasar, por qué y con qué efecto')}
      <div class="three"><div class="fld"><label>Código</label><input class="in" data-rf="code" value="${esc(E.code)}"></div><div class="fld"><label>Tipo</label>${sel('type', [['a', 'Amenaza (negativo)'], ['o', 'Oportunidad (positivo)']], E.type)}</div><div class="fld"><label>Categoría (fuente)</label>${sel('cat', RK_CAT, E.cat)}</div></div>
      <div class="fld"><label>Evento de riesgo</label><input class="in" data-rf="name" value="${esc(E.name)}" placeholder="Ej.: Nivel freático más alto que el previsto en los sondeos"></div>
      <div class="two"><div class="fld"><label>Causa / fuente</label><textarea class="in" rows="2" data-rf="cause">${esc(E.cause)}</textarea></div><div class="fld"><label>Consecuencia</label><textarea class="in" rows="2" data-rf="cons">${esc(E.cons)}</textarea></div></div>
      <div class="fld"><label>Objetivos afectados</label><div class="days">${RK_OBJ.map(([k, l]) => `<label><input type="checkbox" data-rfo="${k}" ${(E.obj || []).includes(k) ? 'checked' : ''}>${l}</label>`).join('')}</div></div>
      <div class="two"><div class="fld"><label>Tarea o fase asociada</label>${sel('task', [['', 'Todo el proyecto'], ...tasks], E.task)}</div><div class="fld"><label>Responsable (dueño del riesgo)</label><input class="in" list="rkPpl" data-rf="owner" value="${esc(E.owner)}"></div></div></div>
    ${sub(2, 'Análisis', 'ISO 31000 · 6.4.3 — probabilidad, consecuencia y controles existentes')}
      ${pi('p0', 'i0', 'Riesgo inherente (sin controles) · Probabilidad × Impacto')}
      <div class="two"><div class="fld"><label>Controles existentes</label><textarea class="in" rows="2" data-rf="controls">${esc(E.controls)}</textarea></div><div class="fld"><label>Eficacia de los controles</label>${sel('ce', RK_CE, E.ce)}</div></div>
      ${pi('p', 'i', 'Riesgo residual actual (con controles) · Probabilidad × Impacto')}</div>
    ${sub(3, 'Valoración', 'ISO 31000 · 6.4.4 — comparación con el nivel aceptable')}<div id="rkVal">${rkValHtml()}</div></div>
    ${sub(4, 'Tratamiento', 'ISO 31000 · 6.5 — opción y plan de acción')}
      <div class="fld"><label>Opción de tratamiento</label>${sel('tr', RK_TR, E.tr)}</div>
      <div class="fld"><label>Acciones</label><div id="rkActs">${rkActsHtml()}</div><button class="btn" data-rkaadd style="margin-top:6px">+ Agregar acción</button></div>
      ${pi('pt', 'it', 'Riesgo objetivo tras el tratamiento · Probabilidad × Impacto', 1)}</div>
    ${sub(5, 'Seguimiento y revisión', 'ISO 31000 · 6.6')}
      <div class="three"><div class="fld"><label>Estado</label>${sel('st', RK_ST.map(s => [s[0], s[1]]), E.st)}</div><div class="fld"><label>Fecha de identificación</label><input class="in" type="date" data-rf="di" value="${E.di != null ? iso(E.di) : ''}"></div><div class="fld"><label>Próxima revisión</label><input class="in" type="date" data-rf="dr" value="${E.dr != null ? iso(E.dr) : ''}"></div></div>
      <div class="fld"><label>Nota de esta revisión (queda en el historial)</label><input class="in" data-rf="_n" placeholder="Ej.: se confirmó nivel freático a 2,5 m en TAL-002"></div>
      ${(E.rv || []).length ? `<div class="fld"><label>Historial</label><div class="lst">${E.rv.slice().reverse().map(r => `<div class="li"><span style="width:70px">${fmtD(r.d)}</span>${rkBadge(r.p, r.i, 1)}<span style="flex:1">${rkL(RK_ST, r.st)}${r.n ? ' · ' + esc(r.n) : ''}</span></div>`).join('')}</div></div>` : ''}
      <div class="fld"><label>Observaciones</label><textarea class="in" rows="2" data-rf="notes">${esc(E.notes)}</textarea></div></div>
    ${src ? '<button class="btn danger" data-rkdel>Eliminar riesgo</button>' : ''}`, rkSaveForm, src ? 'Guardar' : 'Crear riesgo');
  const box = $('#modal .modal'); box.classList.add('wide');
  box.oninput = box.onchange = rkFormEv; box.addEventListener('click', rkFormClick);
}
function rkValHtml() {
  const E = RKE, s = (E.p || 0) * (E.i || 0), ap = rkDB().ap, l = rkLv(s);
  if (E.type === 'o') return `<div class="rk-val ok">Oportunidad: nivel ${rkBadge(E.p, E.i)}. Considere asumir o aumentar el riesgo para aprovecharla.</div>`;
  return `<div class="rk-val ${s > ap ? 'bad' : 'ok'}">Residual ${rkBadge(E.p, E.i)} · nivel aceptable ≤ ${ap}. ${s > ap ? '<b>Requiere tratamiento.</b> ' + l[5] : 'Aceptable: mantener controles y seguimiento.'}</div>`;
}
function rkActsHtml() {
  const A = RKE.acts || [];
  return A.length ? `<table class="tbl rk-at"><thead><tr><th>Acción</th><th>Responsable</th><th>Fecha</th><th>Costo</th><th>Estado</th><th></th></tr></thead><tbody>${A.map((a, k) => `<tr>
    <td><input class="in" data-ra="${k}" data-rk="a" value="${esc(a.a)}" placeholder="Describa la acción"></td><td><input class="in" list="rkPpl" data-ra="${k}" data-rk="r" value="${esc(a.r || '')}"></td>
    <td><input class="in" type="date" data-ra="${k}" data-rk="d" value="${a.d != null ? iso(a.d) : ''}"></td><td><input class="in" type="number" min="0" data-ra="${k}" data-rk="c" value="${+a.c || ''}" style="width:90px"></td>
    <td><select class="in" data-ra="${k}" data-rk="st">${RK_AS.map(([v, l]) => `<option value="${v}" ${a.st === v ? 'selected' : ''}>${l}</option>`).join('')}</select></td><td><button class="x" data-rkax="${k}" title="Quitar">✕</button></td></tr>`).join('')}</tbody></table>` : '<div class="li" style="color:var(--muted)">Sin acciones</div>';
}
function rkFormEv(e) {
  const el = e.target, E = RKE; if (!E) return;
  if (el.dataset.rf) { const k = el.dataset.rf; let v = el.value;
    if (['p0', 'i0', 'p', 'i', 'pt', 'it'].includes(k)) v = v === '' ? null : +v; else if (k === 'di' || k === 'dr') v = toDay(v);
    E[k] = v;
    const pk = { i0: 'p0', i: 'p', it: 'pt' }[k] || k, ik = { p0: 'i0', p: 'i', pt: 'it' }[pk], bg = $(`[data-rkbg="${pk}"]`); if (bg && ik) bg.innerHTML = rkBadge(E[pk], E[ik]);
    if (['p', 'i', 'type'].includes(k)) $('#rkVal').innerHTML = rkValHtml();
    if ((k === 'p0' || k === 'i0') && !E._ed && !rkDB().items.some(x => x.id === E.id)) { // riesgo nuevo: el residual sigue al inherente hasta que se edite
      E.p = E.p0; E.i = E.i0; $('[data-rf="p"]').value = E.p; $('[data-rf="i"]').value = E.i; $('[data-rkbg="p"]').innerHTML = rkBadge(E.p, E.i); $('#rkVal').innerHTML = rkValHtml(); }
    if (k === 'p' || k === 'i') E._ed = 1;
    return; }
  if (el.dataset.rfo) { E.obj = $$('[data-rfo]:checked').map(x => x.dataset.rfo); return; }
  if (el.dataset.ra != null) { const a = E.acts[+el.dataset.ra], f = el.dataset.rk; if (!a) return; a[f] = f === 'd' ? toDay(el.value) : f === 'c' ? Math.max(0, +el.value || 0) : el.value; }
}
function rkFormClick(e) {
  const E = RKE; if (!E) return;
  if (e.target.closest('[data-rkaadd]')) { E.acts.push({ id: uid(), a: '', r: E.owner || '', d: null, c: 0, st: 'p' }); $('#rkActs').innerHTML = rkActsHtml(); const ins = $$('#rkActs [data-rk="a"]'); ins[ins.length - 1].focus(); if (!E.tr) toast('Elija también la opción de tratamiento'); return; }
  const ax = e.target.closest('[data-rkax]'); if (ax) { E.acts.splice(+ax.dataset.rkax, 1); $('#rkActs').innerHTML = rkActsHtml(); return; }
  if (e.target.closest('[data-rkdel]')) { if (!confirm(`¿Eliminar el riesgo ${E.code}?`)) return; const id = E.id; $('#modal').classList.remove('open'); RKE = null; return mutate(() => { const D = rkDB(); D.items = D.items.filter(x => x.id !== id); }); }
}
function rkSaveForm() {
  const E = RKE; if (!E) return true;
  if (!String(E.name || '').trim()) { toast('Describa el evento de riesgo'); return false; }
  if (!E.p0 || !E.i0) { toast('Valore la probabilidad y el impacto inherentes'); return false; }
  const n = E._n; delete E._n; delete E._ed; delete E._pr; E.acts = (E.acts || []).filter(a => String(a.a || '').trim());
  if (E.p == null) E.p = E.p0; if (E.i == null) E.i = E.i0;
  if (E.st === 'id' && E.p0 && E.i0) E.st = 'an';
  if (E.st === 'an' && E.acts.some(a => a.st === 'p' || a.st === 'e')) E.st = 'tr';
  mutate(() => {
    const D = rkDB(), i = D.items.findIndex(x => x.id === E.id), old = i >= 0 ? D.items[i] : null;
    E.rv = E.rv || []; if (!old || old.p !== E.p || old.i !== E.i || old.st !== E.st || n) { E.rv = E.rv.filter(r => !(r.d === todayDay() && !r.n && !n)); E.rv.push({ d: todayDay(), p: E.p, i: E.i, st: E.st, n: n || (old ? '' : 'Identificación') }); }
    if (i >= 0) D.items[i] = E; else { D.items.push(E); D.seq++; }
  });
  RKE = null; toast('Riesgo guardado'); return true;
}

/* --- riesgos sugeridos para un estudio geotécnico --- */
function rkTemplate() {
  if (ALL()) return;
  const ph = re => { const t = T().find(x => !x.parent && re.test(x.name)); return t ? t.id : ''; };
  const S = [ // [nombre, causa, consecuencia, cat, obj, fase, p0, i0, p, i, controles, ce, tr, acción, pt, it]
    ['Condiciones del subsuelo distintas a las previstas', 'Información previa escasa; rellenos, roca o bloques no esperados', 'Cambio de equipo o método, mayor duración y costo de las perforaciones', 'geo', ['pla', 'cos'], /taladr/i, 3, 4, 3, 3, 'Revisión de información secundaria y visita previa al sitio', 'pa', 'con', 'Prever equipo alterno (rotación) y partida de contingencia', 2, 3],
    ['Nivel freático alto o flujo de agua en los sondeos', 'Temporada de lluvias; acuíferos someros', 'Derrumbe de paredes, pérdida de muestras y menor rendimiento', 'geo', ['pla', 'cal'], /taladr/i, 3, 3, 3, 3, 'Uso de revestimiento y lodos', 'pa', 'pro', 'Disponer de tubería de revestimiento y bomba en campo', 2, 2],
    ['Lluvias intensas impiden el acceso y la perforación', 'Temporada invernal; vías destapadas', 'Días improductivos y reprogramación del frente de campo', 'cli', ['pla', 'cos'], /taladr/i, 4, 3, 4, 3, 'Seguimiento del pronóstico del clima', 'de', 'pro', 'Programar los frentes críticos en ventana seca y prever días de holgura', 3, 2],
    ['Daño a redes de servicios enterradas', 'Planos de redes incompletos o desactualizados', 'Interrupción de servicios, accidente y reclamaciones', 'sst', ['sst', 'cos', 'rep'], /taladr/i, 2, 5, 2, 4, 'Consulta de planos de redes', 'pa', 'pro', 'Detección de redes (georradar) y apique manual de 1,5 m antes de perforar', 1, 4],
    ['Accidente de trabajo en la operación de equipos', 'Partes móviles, cargas suspendidas, trabajo prolongado', 'Lesiones al personal, suspensión de actividades', 'sst', ['sst', 'pla'], /taladr/i, 2, 5, 2, 4, 'Plan SST, EPP, permisos de trabajo', 'pa', 'pro', 'Inspección preoperacional diaria y charla de seguridad', 1, 4],
    ['Falla mecánica del equipo de perforación', 'Desgaste, falta de mantenimiento, repuestos lejanos', 'Parada del frente y retraso del cronograma', 'rec', ['pla', 'cos'], /taladr/i, 3, 3, 3, 3, 'Mantenimiento preventivo', 'pa', 'con', 'Inventario de repuestos críticos y equipo de respaldo identificado', 2, 2],
    ['Demora en permisos de ingreso a predios', 'Propietarios no identificados; trámites con entidades', 'Inicio tardío de los trabajos de campo', 'leg', ['pla'], /prelim|precontr/i, 3, 3, 3, 3, 'Gestión predial con el cliente', 'de', 'com', 'Solicitar los permisos con el cliente desde la etapa precontractual', 2, 2],
    ['Oposición de la comunidad a los trabajos', 'Falta de socialización; experiencias previas negativas', 'Bloqueos, suspensión y daño reputacional', 'soc', ['pla', 'rep'], /prelim|precontr/i, 2, 4, 2, 4, 'Ninguno formal', 'no', 'pro', 'Socializar el proyecto con líderes y comunidad antes de movilizar', 1, 3],
    ['Interferencia en los ensayos geofísicos', 'Ruido, vibraciones, redes eléctricas o tráfico', 'Datos de baja calidad que requieren repetir líneas', 'tec', ['cal', 'pla'], /geof/i, 3, 3, 3, 3, 'Verificación de datos en campo', 'pa', 'pro', 'Programar los registros en horarios de bajo ruido y repetir lecturas dudosas', 2, 2],
    ['Pérdida o alteración de muestras', 'Manejo, embalaje o transporte inadecuados', 'Resultados de laboratorio no representativos y reprocesos', 'cal', ['cal', 'pla'], /laborat/i, 2, 4, 2, 3, 'Procedimiento de rotulado y embalaje', 'pa', 'pro', 'Cadena de custodia y transporte en cajas acolchadas', 1, 3],
    ['Retraso en los ensayos de laboratorio', 'Capacidad limitada del laboratorio; picos de demanda', 'Entrega tardía del informe', 'log', ['pla'], /laborat/i, 3, 3, 3, 3, 'Programación con el laboratorio', 'pa', 'com', 'Acordar tiempos de respuesta y tener un laboratorio alterno', 2, 2],
    ['Derrame de lodos o combustibles', 'Manejo inadecuado de insumos en campo', 'Daño ambiental y sanciones', 'amb', ['amb', 'rep'], /taladr/i, 2, 3, 2, 3, 'Kit antiderrames', 'pa', 'pro', 'Bandejas de contención y disposición de lodos en sitio autorizado', 1, 3],
    ['Aumento de costos de transporte e insumos', 'Inflación, combustible, cambios de mercado', 'Menor margen del proyecto', 'fin', ['cos'], null, 3, 2, 3, 2, 'Cotizaciones vigentes', 'pa', 'ret', 'Monitorear precios mensualmente y negociar tarifas con proveedores', 3, 2],
    ['Errores o inconsistencias en el informe final', 'Presión de plazo; falta de revisión técnica', 'Observaciones del cliente y reprocesos', 'cal', ['cal', 'rep'], /inform/i, 2, 4, 2, 3, 'Revisión por el director del proyecto', 'pa', 'pro', 'Revisión técnica independiente antes de la entrega', 1, 3],
    ['Información geotécnica existente reduce sondeos', 'Estudios previos de la zona disponibles', 'Ahorro de costo y plazo en la exploración', 'geo', ['cos', 'pla'], /prelim|precontr/i, 2, 3, 2, 3, '', '', 'opo', 'Solicitar estudios previos a la entidad y al cliente', 3, 3]];
  const D = rkDB(), have = new Set(D.items.map(x => x.name.toLowerCase()));
  const add = S.filter(s => !have.has(s[0].toLowerCase()));
  if (!add.length) return toast('Los riesgos sugeridos ya están en el registro');
  if (!confirm(`Se agregarán ${add.length} riesgos típicos de un estudio geotécnico para que los revise y ajuste. ¿Continuar?`)) return;
  mutate(() => { const D = rkDB(), d = todayDay();
    add.forEach(s => { D.seq++; const [name, cause, cons, cat, obj, re, p0, i0, p, i, controls, ce, tr, acc, pt, it] = s;
      D.items.push({ id: uid(), code: 'R-' + String(D.seq).padStart(3, '0'), type: tr === 'opo' ? 'o' : 'a', cat, obj, name, cause, cons, task: re ? ph(re) : '', owner: '', controls, ce, p0, i0, p, i, tr,
        acts: [{ id: uid(), a: acc, r: '', d: null, c: 0, st: 'p' }], pt, it, st: 'an', di: d, dr: d + 14, rv: [{ d, p, i, st: 'an', n: 'Riesgo sugerido (plantilla)' }], notes: '' }); }); });
  toast(`${add.length} riesgos agregados: revise su valoración y asigne responsables`);
}

/* --- exportación --- */
function rkCSV() {
  const q = v => { v = String(v ?? ''); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const L = rkFiltered(), lines = [['Registro de riesgos · ISO 31000'], ['Alcance', ALL() ? 'Consolidado' : P.name], ['Fecha', fmtD(todayDay())], [],
    ['Código', 'Proyecto', 'Tipo', 'Categoría', 'Evento de riesgo', 'Causa', 'Consecuencia', 'Objetivos', 'Tarea / fase', 'Responsable', 'P inh.', 'I inh.', 'Nivel inh.', 'Controles', 'Eficacia',
      'P res.', 'I res.', 'Nivel res.', 'Valoración res.', 'Supera nivel aceptable', 'Opción de tratamiento', 'Acciones', 'P obj.', 'I obj.', 'Nivel obj.', 'Estado', 'Identificado', 'Próx. revisión', 'Observaciones']];
  L.forEach(({ it, p }) => { const [pr, ir] = rkPI(it, 'res'), [po, io] = rkPI(it, 'obj');
    lines.push([it.code, p.name, it.type === 'o' ? 'Oportunidad' : 'Amenaza', rkL(RK_CAT, it.cat), it.name, it.cause, it.cons, (it.obj || []).map(k => rkL(RK_OBJ, k)).join(', '), rkTaskName(it, p), it.owner,
      it.p0, it.i0, rkSc(it, 'inh'), it.controls, rkL(RK_CE, it.ce || ''), pr, ir, rkSc(it, 'res'), rkLv(rkSc(it, 'res'))[1], rkOver(it, p) ? 'Sí' : 'No', it.tr ? rkL(RK_TR, it.tr) : '',
      (it.acts || []).map(a => `${a.a} [${rkL(RK_AS, a.st)}${a.r ? ', ' + a.r : ''}${a.d != null ? ', ' + fmtD(a.d) : ''}]`).join(' | '), po, io, rkSc(it, 'obj'), rkL(RK_ST, it.st), it.di != null ? fmtD(it.di) : '', it.dr != null ? fmtD(it.dr) : '', it.notes]); });
  download(fname('csv').replace(/\.csv$/, ' - riesgos ISO 31000.csv'), '﻿' + lines.map(l => l.map(q).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
}

/* --- riesgos en el panel de detalles y en el Dashboard Estratégico --- */
function rkDrawer(t) {
  if (ALL()) return '';
  const ids = new Set([t.id]); const walk = id => (R[id] ? R[id].kids : []).forEach(k => { ids.add(k); walk(k); }); walk(t.id);
  const xs = rkDB().items.filter(x => x.task && ids.has(x.task) && rkAct(x));
  return `<div class="fld" style="margin-top:12px"><label>Riesgos asociados (ISO 31000)</label><div class="lst">${xs.map(x => `<div class="li db-link" data-rkopen="${x.id}"><b style="width:52px">${esc(x.code)}</b><span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(x.name)}">${esc(x.name)}</span>${rkBadge(x.p || x.p0, x.i || x.i0, 1)}</div>`).join('') || '<div class="li" style="color:var(--muted)">Sin riesgos asociados</div>'}</div></div>`;
}
/* --- riesgos en los tableros (Gerencial, Estratégico y Operativo) --- */
function rkDScope() { const a = UI.darea || ''; return rkScope().filter(x => !a || rkPhase(x.it, x.p) === a); }
function rkSum(list, cut) { // resumen de riesgos activos (amenazas) y de su tratamiento
  cut = cut ?? todayDay(); const k = { n: 0, E: 0, A: 0, M: 0, B: 0, over: 0, exp: '—', lateA: 0, weekA: 0, revW: 0, revL: 0, accT: 0, accH: 0, top: null }; let sum = 0;
  list.forEach(({ it, p }) => { if (!rkAct(it)) return;
    (it.acts || []).forEach(a => { if (a.st === 'x') return; k.accT++; if (a.st === 'h') { k.accH++; return; } if (a.d != null && a.d < cut) k.lateA++; else if (a.d != null && a.d <= cut + 7) k.weekA++; });
    if (it.dr != null && it.dr <= cut + 7) { k.revW++; if (it.dr < cut) k.revL++; }
    if (it.type === 'o') return; const s = rkSc(it, 'res'); k.n++; sum += s; k[rkLv(s)[0]]++; if (rkOver(it, p)) k.over++;
    if (!k.top || s > k.top.s) k.top = { s, code: it.code, name: it.name, id: it.id, pid: p.id }; });
  if (k.n) k.exp = (Math.round(sum / k.n * 10) / 10).toLocaleString('es-CO'); return k;
}
function rkPills(k) { return k && k.n ? `<span class="rk-pills">${k.E ? `<b style="background:${RK_LV[3][4]}" title="Extremos">${k.E}</b>` : ''}${k.A ? `<b style="background:${RK_LV[2][4]}" title="Altos">${k.A}</b>` : ''}${!k.E && !k.A ? '<small>sin E/A</small>' : ''}</span>` : '<small style="color:var(--muted)">—</small>'; }
function rkStack(k) { const t = k.E + k.A + k.M + k.B; return t ? `<div class="db-stack rk-stk">${['E', 'A', 'M', 'B'].filter(l => k[l]).map(l => { const L = RK_LV.find(x => x[0] === l); return `<i style="width:${k[l] / t * 100}%;background:${L[4]}" title="${L[1]}: ${k[l]}">${k[l]}</i>`; }).join('')}</div>` : '<small style="color:var(--muted)">Sin riesgos registrados</small>'; }
function rkCeoCard(PF) {
  if (!PF.some(o => o.rk.n)) return `<div class="empty">Ningún proyecto tiene riesgos registrados · <a href="#" data-gorisk>abrir el módulo Riesgos</a></div>`;
  const T0 = { E: 0, A: 0, M: 0, B: 0 }; PF.forEach(o => ['E', 'A', 'M', 'B'].forEach(l => T0[l] += o.rk[l]));
  return `<div class="wl-wrap"><table class="tbl db-t"><thead><tr><th>Proyecto</th><th style="min-width:220px">Riesgos por nivel residual</th><th class="num">Fuera del nivel aceptable</th><th class="num">Exposición media</th><th class="num">Tratamiento</th><th class="num">Acciones vencidas</th><th>Riesgo principal</th></tr></thead><tbody>
    ${PF.slice().sort((a, b) => (b.rk.E - a.rk.E) || (b.rk.A - a.rk.A) || (b.rk.over - a.rk.over)).map(o => { const k = o.rk;
      return `<tr data-dprj="${o.id}" class="db-link"><td><b>${esc(o.name)}</b></td><td>${rkStack(k)}</td><td class="num" style="color:${k.over ? 'var(--crit)' : ''}">${k.n ? k.over : '—'}</td><td class="num">${k.exp}</td>
        <td class="num">${k.accT ? dPct(k.accH / k.accT * 100) : '—'}</td><td class="num" style="color:${k.lateA ? 'var(--crit)' : ''}">${k.n ? k.lateA : '—'}</td><td>${k.top ? `<span data-rkid="${k.top.id}" data-rkp="${k.top.pid}">${rkBadge(...(() => { const it = rkDB(DB.projects.find(p => p.id === k.top.pid)).items.find(x => x.id === k.top.id); return [it.p || it.p0, it.i || it.i0]; })(), 1)} ${esc(k.top.code)} ${esc(k.top.name)}</span>` : '—'}</td></tr>`; }).join('')}
  </tbody></table></div><div class="db-leg">${RK_LV.slice().reverse().map(l => `<span><i style="background:${l[4]}"></i>${l[1]} <b>${T0[l[0]]}</b></span>`).join('')}<span>Clic en el riesgo principal para abrirlo</span></div>`;
}
function rkDash(cut) { // tablero estratégico
  const L = rkDScope(), thr = L.filter(x => rkAct(x.it) && x.it.type !== 'o'), k = rkSum(L, cut);
  if (!L.length) return `<div class="empty">Sin riesgos registrados · <a href="#" data-gorisk>abrir el módulo Riesgos</a></div>`;
  const top = thr.slice().sort((a, b) => rkSc(b.it, 'res') - rkSc(a.it, 'res')).slice(0, 7);
  const inh = thr.reduce((s, x) => s + rkSc(x.it, 'inh'), 0), res = thr.reduce((s, x) => s + rkSc(x.it, 'res'), 0), obj = thr.reduce((s, x) => s + rkSc(x.it, 'obj'), 0);
  const bar = (l, v, c) => `<div class="db-hr"><span>${l}</span><div class="db-tr"><i style="width:${inh ? v / inh * 100 : 0}%;background:${c}"></i></div><b>${v}</b></div>`;
  return `<div class="rk-dsh"><div>${rkGrid(thr, 'res')}</div><div>
    <div class="db-rks">${RK_LV.slice().reverse().map(l => `<div class="db-rk ${k[l[0]] && (l[0] === 'E' || l[0] === 'A') ? 'bad' : ''}"><b style="color:${k[l[0]] ? l[4] : ''}">${k[l[0]]}</b><span>${l[1]}</span><small>nivel residual</small></div>`).join('')}</div>
    <table class="tbl db-t"><thead><tr><th>Principales riesgos</th><th>Residual</th><th>Tratamiento</th><th class="num">Acciones</th></tr></thead><tbody>${top.map(({ it, p }) => { const a = (it.acts || []).filter(x => x.st !== 'x');
      return `<tr class="db-link" data-rkid="${it.id}" data-rkp="${p.id}"><td><b>${esc(it.code)}</b> ${esc(it.name)}${rkOver(it, p) ? ' <b class="rk-warn" title="Supera el nivel aceptable">!</b>' : ''}</td><td>${rkBadge(it.p || it.p0, it.i || it.i0, 1)}</td><td>${it.tr ? rkL(RK_TR, it.tr) : '—'}</td><td class="num">${a.length ? `${a.filter(x => x.st === 'h').length}/${a.length}` : '—'}</td></tr>`; }).join('')}</tbody></table>
    <h5 class="rk-h5">Exposición total (suma P × I) <small>efecto de controles y tratamiento</small></h5>
    <div class="db-hb">${bar('Inherente', inh, '#94a3b8')}${bar('Residual actual', res, '#ea580c')}${bar('Objetivo', obj, '#16a34a')}</div>
    <div class="db-leg"><span>Acciones de tratamiento: <b>${k.accH}/${k.accT}</b> hechas</span>${k.lateA ? `<span style="color:var(--crit)"><b>${k.lateA}</b> vencidas</span>` : ''}<span><b>${k.over}</b> riesgos fuera del nivel aceptable</span>${k.revL ? `<span style="color:var(--crit)"><b>${k.revL}</b> revisiones vencidas</span>` : ''}</div>
  </div></div>`;
}
function rkOpeTasks(tasks) { // riesgos asociados a las tareas en curso o que inician pronto (o a sus fases)
  const L = rkDScope().filter(x => rkAct(x.it) && x.it.task), rows = [], seen = new Set();
  tasks.forEach(t => { const anc = new Set(); let x = t; while (x) { anc.add(x.id); x = x.parent && byId(x.parent); } const pid = t._src || P.id;
    L.forEach(({ it, p }) => { if (p.id !== pid || !anc.has(it.task) || seen.has(t.id + it.id)) return; seen.add(t.id + it.id); rows.push({ t, it, p }); }); });
  rows.sort((a, b) => rkSc(b.it, 'res') - rkSc(a.it, 'res'));
  return rows.length ? `<div class="wl-wrap" style="max-height:340px"><table class="tbl db-t"><thead><tr><th>Tarea</th><th>Riesgo</th><th>Residual</th><th>Control / acción a verificar</th></tr></thead><tbody>${rows.slice(0, 20).map(({ t, it, p }) => { const a = (it.acts || []).find(x => x.st === 'p' || x.st === 'e');
    return `<tr class="db-link" data-rkid="${it.id}" data-rkp="${p.id}"><td>${R[t.id] ? R[t.id].wbs + ' ' : ''}${esc(t.name)}</td><td><b>${esc(it.code)}</b> ${esc(it.name)}</td><td>${rkBadge(it.p || it.p0, it.i || it.i0, 1)}</td><td><small>${esc(a ? a.a : it.controls || '—')}</small></td></tr>`; }).join('')}</tbody></table></div>`
    : '<div class="empty">Las tareas en curso no tienen riesgos asociados</div>';
}
function rkOpeWeek(cut) { // acciones de tratamiento y revisiones vencidas o con fecha en los próximos 7 días
  const out = []; rkDScope().forEach(({ it, p }) => { if (!rkAct(it)) return;
    (it.acts || []).forEach(a => { if ((a.st === 'p' || a.st === 'e') && a.d != null && a.d <= cut + 7) out.push({ d: a.d, k: 'Acción', it, p, det: a.a, r: a.r || it.owner, st: rkL(RK_AS, a.st) }); });
    if (it.dr != null && it.dr <= cut + 7) out.push({ d: it.dr, k: 'Revisión', it, p, det: 'Revisar valoración y controles', r: it.owner, st: rkL(RK_ST, it.st) }); });
  out.sort((a, b) => a.d - b.d);
  return out.length ? `<div class="wl-wrap" style="max-height:340px"><table class="tbl db-t"><thead><tr><th>Fecha</th><th>Tipo</th><th>Riesgo</th><th>Detalle</th><th>Responsable</th><th>Estado</th></tr></thead><tbody>${out.slice(0, 25).map(x => `<tr class="db-link" data-rkid="${x.it.id}" data-rkp="${x.p.id}">
    <td class="${x.d < cut ? 'due late' : ''}">${fmtD(x.d)}${x.d < cut ? ' · vencida' : ''}</td><td><span class="tag" style="${x.k === 'Acción' ? 'background:#ffedd5;color:#9a3412' : 'background:#ede9fe;color:#5b21b6'}">${x.k}</span></td><td><b>${esc(x.it.code)}</b> ${esc(x.it.name)}</td><td>${esc(x.det)}</td><td>${esc(x.r || '—')}</td><td>${x.st}</td></tr>`).join('')}</tbody></table></div>`
    : '<div class="empty" style="color:#059669">Sin acciones ni revisiones de riesgo pendientes esta semana</div>';
}

/* --- riesgos en el módulo Informes --- */
const KCOLS = [['code', 'Código'], ['proj', 'Proyecto'], ['name', 'Riesgo (evento)'], ['rtype', 'Tipo'], ['cat', 'Categoría'], ['cause', 'Causa'], ['cons', 'Consecuencia'], ['obj', 'Objetivos afectados'],
  ['task', 'Tarea / fase'], ['phase', 'Fase'], ['owner', 'Responsable'], ['p0', 'P inh.'], ['i0', 'I inh.'], ['inh', 'Nivel inh.'], ['inhl', 'Valoración inh.'], ['controls', 'Controles existentes'], ['ce', 'Eficacia controles'],
  ['p', 'P res.'], ['i', 'I res.'], ['res', 'Nivel res.'], ['resl', 'Valoración res.'], ['apt', 'Fuera del nivel aceptable'], ['tr', 'Opción de tratamiento'], ['acts', 'Acciones'], ['acn', 'N.º acciones'], ['acd', 'Acciones hechas'],
  ['acl', 'Acciones vencidas'], ['rcost', 'Costo tratamiento'], ['pt', 'P obj.'], ['it', 'I obj.'], ['tgt', 'Nivel obj.'], ['tgtl', 'Valoración obj.'], ['st', 'Estado'], ['di', 'Identificado'], ['dr', 'Próx. revisión'], ['rvl', 'Revisión vencida'], ['notes', 'Observaciones']];
const KGROUPS = [
  ['Identificación (6.4.2)', ['code', 'proj', 'name', 'rtype', 'cat', 'cause', 'cons', 'obj', 'task', 'phase', 'owner']],
  ['Análisis · inherente (6.4.3)', ['p0', 'i0', 'inh', 'inhl', 'controls', 'ce']],
  ['Valoración · residual (6.4.4)', ['p', 'i', 'res', 'resl', 'apt']],
  ['Tratamiento (6.5)', ['tr', 'acts', 'acn', 'acd', 'acl', 'rcost', 'pt', 'it', 'tgt', 'tgtl']],
  ['Seguimiento (6.6)', ['st', 'di', 'dr', 'rvl', 'notes']]];
const KPRESETS = [
  ['Registro', ['code', 'name', 'cat', 'task', 'owner', 'inh', 'res', 'resl', 'tr', 'st']],
  ['Matriz P × I', ['code', 'name', 'p0', 'i0', 'inh', 'inhl', 'p', 'i', 'res', 'resl', 'pt', 'it', 'tgt']],
  ['Causa y efecto', ['code', 'name', 'cause', 'cons', 'obj', 'cat']],
  ['Tratamiento', ['code', 'name', 'resl', 'apt', 'tr', 'acts', 'acn', 'acd', 'acl', 'rcost', 'tgtl']],
  ['Seguimiento', ['code', 'name', 'owner', 'resl', 'st', 'di', 'dr', 'rvl']]];
const KCONDS = [['', 'Cualquiera'], ['over', 'Fuera del nivel aceptable'], ['lateA', 'Con acciones vencidas'], ['revL', 'Revisión vencida'], ['noPlan', 'Sin plan de tratamiento'], ['ma', 'Materializados']];
const KDATE = new Set(['di', 'dr']);
function rkRepRows(F, from, to, q) {
  const tdy = todayDay(), ph = F.phase && byId(F.phase);
  return rkScope().filter(({ it, p }) => {
    if (ph && rkPhase(it, p) !== ph.name) return false;
    if (F.rtype && (it.type || 'a') !== F.rtype) return false; if (F.rcat && it.cat !== F.rcat) return false;
    if (F.rst && (F.rst === 'act' ? !rkAct(it) : (it.st || 'id') !== F.rst)) return false;
    if (F.rlv && !(F.rlv === 'EA' ? ['E', 'A'].includes(rkLv(rkSc(it, 'res'))[0]) : rkLv(rkSc(it, 'res'))[0] === F.rlv)) return false;
    const op = (it.acts || []).filter(a => a.st === 'p' || a.st === 'e');
    if (F.rcond === 'over' && !rkOver(it, p)) return false; if (F.rcond === 'lateA' && !op.some(a => a.d != null && a.d < tdy)) return false;
    if (F.rcond === 'revL' && !rkRevLate(it)) return false; if (F.rcond === 'ma' && it.st !== 'ma') return false;
    if (F.rcond === 'noPlan' && !(rkAct(it) && !(it.acts || []).some(a => a.st !== 'x'))) return false;
    if (from != null || to != null) { const ds = [it.di, it.dr, ...(it.acts || []).map(a => a.d)].filter(d => d != null); if (!ds.some(d => (from == null || d >= from) && (to == null || d <= to))) return false; }
    if (q && ![it.code, it.name, it.cause, it.cons, it.owner, it.controls, it.notes].join(' ').toLowerCase().includes(q)) return false;
    return true;
  }).map(({ it, p }) => { const A = (it.acts || []).filter(a => a.st !== 'x'), [pr, ir] = rkPI(it, 'res'), [po, io] = rkPI(it, 'obj');
    return { id: it.id, pid: p.id, code: it.code, proj: p.name, name: it.name, rtype: it.type === 'o' ? 'Oportunidad' : 'Amenaza', cat: rkL(RK_CAT, it.cat), cause: it.cause || '', cons: it.cons || '',
      obj: (it.obj || []).map(k => rkL(RK_OBJ, k)).join(', '), task: rkTaskName(it, p) || 'Todo el proyecto', phase: rkPhase(it, p), owner: it.owner || '',
      p0: it.p0 || null, i0: it.i0 || null, inh: rkSc(it, 'inh') || null, inhl: rkLv(rkSc(it, 'inh'))[1], controls: it.controls || '', ce: it.ce ? rkL(RK_CE, it.ce) : '',
      p: pr || null, i: ir || null, res: rkSc(it, 'res') || null, resl: rkLv(rkSc(it, 'res'))[1], apt: rkOver(it, p) ? 'Sí' : 'No', tr: it.tr ? rkL(RK_TR, it.tr) : '',
      acts: A.map(a => `${a.a} [${rkL(RK_AS, a.st)}${a.r ? ', ' + a.r : ''}${a.d != null ? ', ' + fmtD(a.d) : ''}]`).join(' | '), acn: A.length, acd: A.filter(a => a.st === 'h').length,
      acl: A.filter(a => (a.st === 'p' || a.st === 'e') && a.d != null && a.d < tdy).length, rcost: A.reduce((s, a) => s + (+a.c || 0), 0) || null,
      pt: po || null, it: io || null, tgt: rkSc(it, 'obj') || null, tgtl: rkLv(rkSc(it, 'obj'))[1], st: rkL(RK_ST, it.st || 'id'), di: it.di ?? null, dr: it.dr ?? null, rvl: rkRevLate(it) ? 'Sí' : 'No', notes: it.notes || '',
      _lv: rkLv(rkSc(it, 'res')), _act: rkAct(it), _type: it.type || 'a' }; });
}
function rkRepKpis(rows, kpi) {
  const act = rows.filter(r => r._act), thr = act.filter(r => r._type !== 'o'), ea = thr.filter(r => r._lv[0] === 'E' || r._lv[0] === 'A').length;
  const over = rows.filter(r => r.apt === 'Sí').length, lateA = rows.reduce((s, r) => s + r.acl, 0), revL = rows.filter(r => r.rvl === 'Sí').length;
  const exp = thr.length ? (Math.round(thr.reduce((s, r) => s + (r.res || 0), 0) / thr.length * 10) / 10).toLocaleString('es-CO') : '—';
  const acn = rows.reduce((s, r) => s + r.acn, 0), acd = rows.reduce((s, r) => s + r.acd, 0);
  return kpi('Riesgos', rows.length, `${act.length} activos`) + kpi('Extremos y altos', ea, 'nivel residual', ea ? 'bad' : '') + kpi('Fuera del nivel aceptable', over, 'requieren tratamiento', over ? 'bad' : '')
    + kpi('Exposición media', exp, 'P × I residual') + kpi('Acciones hechas', acn ? Math.round(acd / acn * 100) + '%' : '—', `${acd} de ${acn}`) + kpi('Acciones vencidas', lateA, revL ? `${revL} revisiones vencidas` : '', lateA ? 'bad' : '');
}
// riesgos que aplican a una tarea (la propia, sus fases superiores y, en una fase, sus tareas)
let RKTM = null;
function rkTaskMap() { const m = {}; rkScope().forEach(({ it, p }) => { if (!it.task || !rkAct(it)) return; (m[p.id + ':' + it.task] = m[p.id + ':' + it.task] || []).push(it); }); return m; }
function rkTaskCols(t) {
  const m = RKTM || (RKTM = rkTaskMap()), pid = t._src || P.id, ids = new Set(); let x = t; while (x) { ids.add(x.id); x = x.parent && byId(x.parent); }
  const walk = id => (R[id] ? R[id].kids : []).forEach(k => { ids.add(k); walk(k); }); walk(t.id);
  const xs = [...ids].flatMap(id => m[pid + ':' + id] || []).filter(it => it.type !== 'o'); if (!xs.length) return { rkn: null, rkmax: '', rkcodes: '' };
  const mx = Math.max(...xs.map(it => rkSc(it, 'res')));
  return { rkn: xs.length, rkmax: `${mx} · ${rkLv(mx)[1]}`, rkcodes: xs.sort((a, b) => rkSc(b, 'res') - rkSc(a, 'res')).map(it => it.code).join(', ') };
}

/* ---------- plantilla por defecto ---------- */
function sampleProject() {
  const p = newProject('Plantilla de proyecto'); const cur = P; P = p; buildCal();
  const n3 = [1, 2, 3];
  const gen = n => n3.map(i => 'Tarea ' + i), cod = k => n3.map(i => `${k}-XXX-${String(i).padStart(3, '0')}`);
  // [fase, subtareas, color]
  const L = [['Preliminares y/o Precontractuales', gen(), '#64748b'], ['Taladros', cod('TAL'), '#f97316'], ['Geofísica', cod('GEO'), '#8b5cf6'],
    ['In situ', cod('INS'), '#0ea5e9'], ['Laboratorio', cod('LAB'), '#10b981'], ['Informes', gen(), '#ec4899']];
  const ph = [], sub = [];
  L.forEach(([name, subs, color]) => {
    const f = newTask({ name, start: p.start, color }); p.tasks.push(f); ph.push(f.id);
    const ids = [];
    subs.forEach((s, i) => { const t = newTask({ name: s, parent: f.id, start: p.start, dur: 5, color, deps: i ? [{ id: ids[i - 1], type: 'FS', lag: 0 }] : [] }); ids.push(t.id); p.tasks.push(t); });
    sub.push(ids);
  });
  // relaciones entre fases (sobre la primera subtarea de cada fase)
  const first = i => p.tasks.find(t => t.id === sub[i][0]);
  first(1).deps.push({ id: ph[0], type: 'FS', lag: 0 });
  first(2).deps.push({ id: sub[1][0], type: 'SS', lag: 0 });
  first(3).deps.push({ id: sub[1][0], type: 'SS', lag: 2 });
  first(4).deps.push({ id: sub[1][0], type: 'SS', lag: 3 });
  const ex = [['TAL', 'Taladro de perforación 1', [['ING', 'Ingeniero residente', 'D'], ['OPE', 'Perforador', 'DN']], 'DN'], ['GEO', 'Sismógrafo 24 canales', [['ING', 'Ingeniero de geofísica', 'D'], ['OPE', 'Técnico de geofísica', 'D']], 'D'], ['INS', 'Equipo de penetración (SPT)', [['INS', 'Inspector de campo', 'D']], 'D']];
  ex.forEach(([a, n, pe, s], i) => { first(i + 1).rec = { eq: [{ a, c: a + '-001', n, s }], pe: pe.map(([pa, pn, ps]) => ({ a: pa, c: pa + (i === 1 ? '-002' : '-001'), n: pn, s: ps })) }; });
  first(5).deps.push({ id: ph[2], type: 'FS', lag: 0 }, { id: ph[3], type: 'FS', lag: 0 }, { id: ph[4], type: 'FS', lag: 0 });
  compute();
  P = cur; if (cur) { buildCal(); compute(); }
  return p;
}

/* ---------- avisos ---------- */
let toastT;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }
function tip(e, m) { const t = $('#tip'); t.textContent = m; t.style.display = 'block'; t.style.left = Math.min(e.clientX + 14, innerWidth - t.offsetWidth - 8) + 'px'; t.style.top = (e.clientY + 18) + 'px'; }
function hideTip() { $('#tip').style.display = 'none'; }

/* ---------- teclado ---------- */
function onKey(e) {
  if (e.key === 'Escape' && GEO.pick) { geoPick(null); return; }
  const tag = (e.target.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) return;
  if ($('#modal').classList.contains('open')) { if (e.key === 'Escape') $('#modal').classList.remove('open'); return; }
  const k = e.key, ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && k.toLowerCase() === 'z') { e.preventDefault(); return e.shiftKey ? redo() : undo(); }
  if (ctrl && k.toLowerCase() === 'y') { e.preventDefault(); return redo(); }
  if (k === 'Escape') { closeMenu(); closePop(); navOpen(false); if (UI.drawer) { UI.drawer = null; renderDrawer(); } return; }
  if (UI.view !== 'gantt') return;
  if (k === 'Insert' || (ctrl && k === 'Enter')) { e.preventDefault(); return addTask(false); }
  if (!UI.sel || !byId(UI.sel)) return;
  if (k === 'Tab') { e.preventDefault(); return e.shiftKey ? outdent() : indent(); }
  if (k === 'Delete') { e.preventDefault(); return delTasks(); }
  if (ALL()) { if (k === 'Enter') openDrawer(UI.sel); else if (k !== 'ArrowUp' && k !== 'ArrowDown') return; }
  if (k === 'Enter' || k === 'F2') { e.preventDefault(); return editCell(UI.sel, 'name'); }
  if (e.altKey && (k === 'ArrowUp' || k === 'ArrowDown')) { e.preventDefault(); return moveRow(k === 'ArrowUp' ? -1 : 1); }
  if (k === 'ArrowUp' || k === 'ArrowDown') {
    e.preventDefault(); const rows = visibleRows(), i = rows.findIndex(t => t.id === UI.sel), n = rows[clamp(i + (k === 'ArrowUp' ? -1 : 1), 0, rows.length - 1)];
    if (n) select(n.id, true);
  }
  if (k === 'ArrowLeft' || k === 'ArrowRight') { const t = byId(UI.sel); if (isSum(t.id)) { t.collapsed = k === 'ArrowLeft'; save(); render(); } }
}

function applySide() { const s = $('#tabs'); if (DEV() !== 'pc') { s.style.width = ''; s.classList.remove('mini'); return; } s.style.width = UI.sideW + '%'; s.classList.toggle('mini', s.getBoundingClientRect().width < 120); }
/* ---------- arranque ---------- */
function init() {
  DB = load(); catMigrate(); Object.assign(UI, DB.ui || {}); if (!(DB.ui || {}).q) UI.gridW = Math.max(UI.gridW, 980);
  $('#tabs').onclick = e => {
    const inc = e.target.closest('[data-inc]'); if (inc && e.type !== 'click') return;
    if (inc) { e.stopPropagation(); let s2 = inAll(); s2 = inc.checked ? [...new Set([...s2, inc.dataset.inc])] : s2.filter(x => x !== inc.dataset.inc);
      if (!s2.length) { inc.checked = true; return toast('Deje al menos un proyecto seleccionado'); }
      DB.allSel = s2.length === DB.projects.length ? null : s2; return openAll(); }
    const s = e.target.closest('[data-scope]');
    if (s) { const id = s.dataset.scope; if (id === ALLID) return openAll(); if (id === '+new') { const cur = P; const p = sampleProject(); P = cur; p.name = 'Nuevo proyecto'; DB.projects.push(p); openProject(p.id); return settingsModal(); } return openProject(id); }
    const b = e.target.closest('[data-view]'); if (b) setView(b.dataset.view); };
  $('#toolbar').addEventListener('click', onToolbar); $('#toolbar').addEventListener('change', onToolbar);
  $('#drawer').addEventListener('toggle', e => { const d = e.target; if (d.dataset && d.dataset.sec) (UI.drSec = UI.drSec || {})[d.dataset.sec] = d.open; }, true); $('#drawer').addEventListener('click', onDrawer); $('#drawer').addEventListener('change', onDrawer); $('#drawer').addEventListener('input', onDrawer); $('#drawer').addEventListener('keydown', e => { if (byId(UI.drawer)) onDrNav(e); });
  $('#menu').addEventListener('click', onMenu);
  $('#projBtn').onclick = e => { e.stopPropagation(); projectsMenu($('#projBtn')); };
  $('#ioBtn').onclick = e => { e.stopPropagation(); ioMenu($('#ioBtn')); };
  $('#themeBtn').onclick = e => { e.stopPropagation(); themeMenu($('#themeBtn')); }; applyTheme();
  $('#devBtn').onclick = e => { e.stopPropagation(); devMenu($('#devBtn')); }; applyDev();
  $('#navBtn').onclick = e => { e.stopPropagation(); navOpen(); };
  $('#navBack').onclick = () => navOpen(false);
  $('#tabs').addEventListener('click', e => { if (DEV() !== 'pc' && !e.target.closest('[data-inc]') && e.target.closest('[data-view],[data-scope]')) navOpen(false); });
  $('#settingsBtn').onclick = () => ALL() ? toast('Elija un proyecto en el árbol para configurarlo') : settingsModal();
  applySide();
  const ss = $('#sideSplit');
  ss.addEventListener('pointerdown', e => { ss.setPointerCapture(e.pointerId); ss.classList.add('drag');
    ss.onpointermove = ev => { UI.sideW = clamp(ev.clientX / innerWidth * 100, 3, 45); applySide(); };
    ss.onpointerup = () => { ss.classList.remove('drag'); ss.onpointermove = ss.onpointerup = null; save(); render(); }; });
  ss.addEventListener('dblclick', () => { UI.sideW = UI.sideW > 6 ? 4 : 15; applySide(); save(); render(); });
  const ds = $('#drSplit');
  ds.addEventListener('pointerdown', e => { ds.setPointerCapture(e.pointerId); ds.classList.add('drag'); const x0 = e.clientX, w0 = UI.drW || 380;
    ds.onpointermove = ev => { UI.drW = clamp(w0 + ev.clientX - x0, 300, Math.max(320, innerWidth * 0.45)); $('#drawer').style.width = UI.drW + 'px'; };
    ds.onpointerup = () => { ds.classList.remove('drag'); ds.onpointermove = ds.onpointerup = null; save(); render(); }; });
  $('#fileIn').onchange = e => { const f = e.target.files[0]; if (f) importFile(f); e.target.value = ''; };
  document.addEventListener('pointerdown', e => {
    if (!e.target.closest('#menu') && !e.target.closest('#fileBtn,#projBtn,#ioBtn,#themeBtn,#devBtn,[data-a="baseline"]')) closeMenu();
    if (!e.target.closest('#pop') && !e.target.closest('path.hit')) closePop();
  });
  document.addEventListener('keydown', onKey);
  window.addEventListener('resize', () => { applyDev(); applySide(); if (UI.view === 'gantt') render(); });
  window.addEventListener('beforeunload', () => { try { localStorage.setItem(STORE, JSON.stringify(DB)); } catch (e) { } });
  if (DB.current === ALLID) { P = DB.projects[0]; openAll(); } else openProject(DB.current);
}
document.addEventListener('DOMContentLoaded', init);
