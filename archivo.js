/* Cronos Plan · Archivo de proyecto nativo (.cronos)
   Abrir / Guardar / Guardar como / Cerrar / Recientes / Versiones / Autoguardado / Catálogo en archivo aparte.
   Usa la API File System Access (Chrome y Edge) para guardar sobre el mismo archivo; en otros navegadores
   abre con el selector de archivos y guarda descargando. El navegador (localStorage) queda como copia de trabajo
   y recuperación: si se cierra sin guardar, los cambios siguen ahí al volver a abrir la app. */
'use strict';
const FS_EXT = '.cronos', FS_FMT = 'cronos', FS_CAT_FMT = 'cronos-catalogo', FS_VER = 1, FS_CAT = '__cat';
const FS_API = typeof window.showOpenFilePicker === 'function' && typeof window.showSaveFilePicker === 'function';
const FS_TYPES = [{ description: 'Proyecto Cronos Plan', accept: { 'application/json': [FS_EXT, '.json'] } }];
const FS_CTYPES = [{ description: 'Catálogo Cronos Plan', accept: { 'application/json': [FS_EXT, '.json'] } }];
const FS_AUTO_KEY = 'cronosplan.autosave', FS_VKEEP = 10;
const FS = { dirty: new Set(), lastAuto: Date.now() };

/* ---------- IndexedDB: manejadores de archivo, recientes y versiones ---------- */
let fsDBp;
function fsDB() {
  if (!fsDBp) fsDBp = new Promise((ok, ko) => {
    if (!window.indexedDB) return ko(new Error('Sin IndexedDB'));
    const rq = indexedDB.open('cronosplan.files', 1);
    rq.onupgradeneeded = () => { const d = rq.result; d.createObjectStore('h'); d.createObjectStore('rec'); const v = d.createObjectStore('ver', { keyPath: 'k', autoIncrement: true }); v.createIndex('pid', 'pid'); };
    rq.onsuccess = () => ok(rq.result); rq.onerror = () => ko(rq.error);
  });
  return fsDBp;
}
async function fsIdb(store, mode, fn) {
  const d = await fsDB();
  return new Promise((ok, ko) => { const tx = d.transaction(store, mode), s = tx.objectStore(store); let out; const r = fn(s); if (r) r.onsuccess = () => { out = r.result; }; tx.oncomplete = () => ok(out); tx.onerror = () => ko(tx.error); });
}
const fsGetH = k => fsIdb('h', 'readonly', s => s.get(k)).catch(() => null);
const fsPutH = (k, h) => fsIdb('h', 'readwrite', s => s.put(h, k)).catch(() => null);
const fsDelH = k => fsIdb('h', 'readwrite', s => s.delete(k)).catch(() => null);
const fsRecent = () => fsIdb('rec', 'readonly', s => s.getAll()).then(a => (a || []).sort((x, y) => y.t - x.t)).catch(() => []);
async function fsAddRecent(h, kind, name) {
  try {
    const all = await fsRecent();
    for (const r of all) if (r.h && h && await r.h.isSameEntry(h).catch(() => false)) await fsIdb('rec', 'readwrite', s => s.delete(r.k));
    const k = kind + ':' + Date.now();
    await fsIdb('rec', 'readwrite', s => s.put({ k, h, kind, n: h ? h.name : name, p: name, t: Date.now() }, k));
    const rest = (await fsRecent()).slice(12); for (const r of rest) await fsIdb('rec', 'readwrite', s => s.delete(r.k));
  } catch (e) { }
}
async function fsAddVersion(pid, name, data) {
  try {
    await fsIdb('ver', 'readwrite', s => s.add({ pid, n: name, t: Date.now(), data }));
    const old = await fsVersions(pid); for (const v of old.slice(FS_VKEEP)) await fsIdb('ver', 'readwrite', s => s.delete(v.k));
  } catch (e) { }
}
const fsVersions = pid => fsIdb('ver', 'readonly', s => s.index('pid').getAll(pid)).then(a => (a || []).sort((x, y) => y.t - x.t)).catch(() => []);

/* ---------- estado de archivo y cambios sin guardar ---------- */
function fsHash(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36) + ':' + s.length; }
const fsInfo = id => (DB.files = DB.files || {})[id];
const fsCatJSON = () => JSON.stringify(catDB());
const FS_VIEWK = new Set(['report', 'zoom']); // estado de vista: se guarda en el archivo pero no cuenta como cambio
const fsPJSON = p => JSON.stringify(p, function (k, v) { return this === p && FS_VIEWK.has(k) ? undefined : v; });
function fsMark(p) { // recalcula si un proyecto (o el catálogo) tiene cambios sin guardar en su archivo
  if (!p) return;
  if (p === FS_CAT) { const f = fsInfo(FS_CAT); if (f && f.h !== fsHash(fsCatJSON())) FS.dirty.add(FS_CAT); else FS.dirty.delete(FS_CAT); return; }
  if (p.id === ALLID) return;
  const f = fsInfo(p.id); if (f && f.h !== fsHash(fsPJSON(p))) FS.dirty.add(p.id); else FS.dirty.delete(p.id);
}
function fsAfterSave() { if (P && !ALL()) fsMark(P); fsMark(FS_CAT); fsUI(); }
function fsUI() {
  const tag = $('#fileTag'); if (!P) return;
  const f = !ALL() && fsInfo(P.id), d = f && FS.dirty.has(P.id);
  if (tag) {
    tag.className = 'ftag' + (d ? ' dirty' : '') + (f ? '' : ' none');
    tag.textContent = ALL() ? '' : f ? (d ? '● ' : '') + (f.c ? '☁ ' : '') + f.n : 'sin archivo';
    tag.title = ALL() ? '' : f ? (d ? 'Cambios sin guardar en ' : 'Guardado en ') + f.n + (f.c && typeof NB_PROV !== 'undefined' ? ' (' + NB_PROV[f.c.p].n + ')' : '') + (f.t ? ' · ' + new Date(f.t).toLocaleString('es') : '') + ' (Ctrl+S)' : 'Este proyecto aún no tiene archivo: use Archivo › Guardar como (Ctrl+S)';
  }
  const fb = $('#fileBtn'); if (fb) fb.classList.toggle('dirty', !!d);
  document.title = (ALL() ? 'Todos los proyectos' : (d ? '● ' : '') + (f ? f.n : P.name)) + ' — Cronos Plan';
}

/* ---------- formato .cronos ---------- */
function fsUsedCat(p) {
  const c = catDB(), used = k => c[k].filter(x => p.tasks.some(t => t.rec && (t.rec[k] || []).some(y => y.c === x.c)));
  return { eq: used('eq'), pe: used('pe') };
}
function fsBuild(p) {
  return JSON.stringify({ format: FS_FMT, version: FS_VER, app: 'Cronos Plan', saved: new Date().toISOString(), name: p.name, project: p, catalog: fsUsedCat(p) }, null, 1);
}
function fsParse(txt) { // valida el contenido y devuelve { kind:'project'|'catalog', ... }
  let j; try { j = JSON.parse(txt); } catch (e) { throw new Error('el archivo no es un JSON válido'); }
  if (!j || typeof j !== 'object') throw new Error('contenido vacío');
  if (j.format === FS_CAT_FMT || (j.cat && !j.project && !j.tasks)) {
    const c = j.cat || {}; if (!Array.isArray(c.eq || []) || !Array.isArray(c.pe || [])) throw new Error('catálogo inválido');
    return { kind: 'catalog', cat: { eq: c.eq || [], pe: c.pe || [] } };
  }
  if (j.format && j.format !== FS_FMT) throw new Error('formato desconocido "' + j.format + '"');
  if (j.version > FS_VER) throw new Error('el archivo es de una versión más nueva de Cronos Plan (v' + j.version + ')');
  const p = j.project || j;
  if (!Array.isArray(p.tasks)) throw new Error('el archivo no tiene tareas');
  p.id = p.id || uid(); p.name = p.name || 'Proyecto';
  p.workdays = p.workdays && p.workdays.length ? p.workdays : [1, 2, 3, 4, 5]; p.resources = p.resources || []; p.holidays = p.holidays || []; p.zoom = p.zoom || 'week';
  if (p.start == null || !isFinite(p.start)) p.start = todayDay();
  const ids = new Set(); p.tasks = p.tasks.filter(t => t && typeof t === 'object').map(t => { if (!t.id || ids.has(t.id)) t.id = uid(); ids.add(t.id); t.deps = Array.isArray(t.deps) ? t.deps : []; t.name = t.name ?? 'Tarea'; return t; });
  return { kind: 'project', p, catalog: j.catalog };
}

/* ---------- escribir ---------- */
async function fsPerm(h, write) {
  const o = { mode: write ? 'readwrite' : 'read' };
  if (!h.queryPermission) return true;
  if (await h.queryPermission(o) === 'granted') return true;
  return (await h.requestPermission(o)) === 'granted';
}
async function fsWrite(h, data) { const w = await h.createWritable(); await w.write(data); await w.close(); }
async function fsSaveProject(p, as, quiet, startIn) {
  if (!p || p.id === ALLID) { toast('Elija un proyecto en el árbol para guardarlo'); return false; }
  const f0 = fsInfo(p.id); if (!as && f0 && f0.c && typeof nbSaveProject === 'function') return nbSaveProject(p, quiet); // vinculado a Google Drive / OneDrive
  const data = fsBuild(p), base = (p.name || 'proyecto').replace(/[\\/:*?"<>|]+/g, '').trim().slice(0, 60) || 'proyecto';
  let h = null;
  try {
    if (FS_API) {
      if (!as) h = await fsGetH(p.id);
      if (h && !(await fsPerm(h, true))) h = null;
      if (!h) { if (quiet) return false; h = await showSaveFilePicker(Object.assign({ suggestedName: (fsInfo(p.id) || {}).n || base + FS_EXT, types: FS_TYPES }, startIn ? { startIn } : {})); }
      await fsWrite(h, data); await fsPutH(p.id, h); fsAddRecent(h, 'p', p.name);
    } else { if (quiet) return false; download(base + FS_EXT, data, 'application/json'); }
  } catch (e) { if (e && e.name === 'AbortError') return false; toast('No se pudo guardar: ' + (e.message || e)); return false; }
  const name = h ? h.name : base + FS_EXT;
  DB.files[p.id] = { n: name, h: fsHash(fsPJSON(p)), t: Date.now() };
  fsAddVersion(p.id, name, data);
  FS.dirty.delete(p.id); save(); fsUI();
  if (!quiet) toast(h ? `Guardado en ${name}` : `Descargado ${name} (este navegador no permite guardar sobre el archivo)`);
  return true;
}
async function fsSaveAll(quiet) {
  let n = 0; for (const p of DB.projects) if (FS.dirty.has(p.id) || (!quiet && !fsInfo(p.id))) { if (await fsSaveProject(p, false, quiet)) n++; }
  if (FS.dirty.has(FS_CAT)) { if (await fsSaveCatalog(false, quiet)) n++; }
  if (!quiet) toast(n ? `${n} archivo(s) guardado(s)` : 'No hay cambios por guardar');
  return n;
}
async function fsSaveCatalog(as, quiet) {
  const data = JSON.stringify({ format: FS_CAT_FMT, version: FS_VER, app: 'Cronos Plan', saved: new Date().toISOString(), cat: catDB() }, null, 1);
  let h = null;
  try {
    if (FS_API) {
      if (!as) h = await fsGetH(FS_CAT);
      if (h && !(await fsPerm(h, true))) h = null;
      if (!h) { if (quiet) return false; h = await showSaveFilePicker({ suggestedName: (fsInfo(FS_CAT) || {}).n || 'catalogo' + FS_EXT, types: FS_CTYPES }); }
      await fsWrite(h, data); await fsPutH(FS_CAT, h); fsAddRecent(h, 'c', 'Catálogo');
    } else { if (quiet) return false; download('catalogo' + FS_EXT, data, 'application/json'); }
  } catch (e) { if (e && e.name === 'AbortError') return false; toast('No se pudo guardar el catálogo: ' + (e.message || e)); return false; }
  DB.files[FS_CAT] = { n: h ? h.name : 'catalogo' + FS_EXT, h: fsHash(fsCatJSON()), t: Date.now() };
  FS.dirty.delete(FS_CAT); save();
  if (!quiet) toast('Catálogo guardado en ' + DB.files[FS_CAT].n);
  return true;
}

/* ---------- abrir ---------- */
async function fsOpenPick(startIn) {
  if (!FS_API) return fsInput(false);
  let hs; try { hs = await showOpenFilePicker(Object.assign({ types: FS_TYPES, multiple: true }, startIn && startIn.kind ? { startIn } : {})); } catch (e) { return; }
  for (const h of hs) await fsOpenHandle(h);
}
function fsInput(cat) {
  const i = document.createElement('input'); i.type = 'file'; i.accept = FS_EXT + ',.json'; i.multiple = !cat;
  i.onchange = async () => { for (const f of i.files) await fsOpenText(await f.text(), null, f.name); };
  i.click();
}
async function fsOpenHandle(h) {
  try { if (!(await fsPerm(h, false))) return toast('Sin permiso para leer ' + h.name); await fsOpenText(await (await h.getFile()).text(), h, h.name); }
  catch (e) { toast('No se pudo abrir ' + (h.name || '') + ': ' + (e.message || e)); }
}
async function fsOpenText(txt, h, name, cloud) { // cloud = { p, id, v, f } si viene de Google Drive / OneDrive
  let r; try { r = fsParse(txt); } catch (e) { return toast(`No se pudo abrir ${name}: ${e.message}`); }
  if (r.kind === 'catalog') return fsLoadCatalog(r.cat, h, name);
  const p = r.p, cur = DB.projects.find(x => x.id === p.id);
  if (cur) {
    const fi = fsInfo(p.id), ch = await fsGetH(p.id), same = cloud ? !!(fi && fi.c && fi.c.id === cloud.id) : h ? !!(ch && await ch.isSameEntry(h).catch(() => false)) : !!(fi && !fi.c && fi.n === name);
    if (same) {
      if (FS.dirty.has(p.id) && !confirm(`"${p.name}" ya está abierto y tiene cambios sin guardar.\n\n¿Descartarlos y cargar la versión del archivo?`)) { openProject(p.id); return; }
      DB.projects[DB.projects.indexOf(cur)] = p;
    } else { p.id = uid(); DB.projects.push(p); }
  } else DB.projects.push(p);
  if (r.catalog) catMigrate([], r.catalog);
  if (h) { await fsPutH(p.id, h); fsAddRecent(h, 'p', p.name); } else fsDelH(p.id);
  if (cloud) nbAddRecent(cloud.p, { id: cloud.id, name }, p.name);
  openProject(p.id); // calcula y normaliza; la huella se toma después para no marcar cambios falsos
  DB.files[p.id] = { n: h ? h.name : name, h: fsHash(fsPJSON(P)), t: Date.now() }; if (cloud) DB.files[p.id].c = cloud;
  FS.dirty.delete(p.id); save(); fsUI();
  toast(`Abierto ${h ? h.name : name}${cloud ? ' desde ' + NB_PROV[cloud.p].n : ''}`);
  return p.id;
}
async function fsLoadCatalog(cat, h, name) {
  const n = cat.eq.length + cat.pe.length;
  if (!confirm(`Cargar el catálogo "${name}" (${cat.pe.length} personas, ${cat.eq.length} equipos)?\n\nReemplaza el catálogo actual de Personal y Equipos. Los recursos asignados en los proyectos abiertos se conservan.`)) return;
  DB.cat = { eq: cat.eq, pe: cat.pe }; catMigrate();
  if (h) { await fsPutH(FS_CAT, h); fsAddRecent(h, 'c', 'Catálogo'); }
  DB.files[FS_CAT] = { n: h ? h.name : name, h: fsHash(fsCatJSON()), t: Date.now() }; FS.dirty.delete(FS_CAT);
  save(); render(); toast(`Catálogo cargado: ${n} registros`);
}
async function fsOpenCatalog() {
  if (!FS_API) return fsInput(true);
  let hs; try { hs = await showOpenFilePicker({ types: FS_CTYPES }); } catch (e) { return; }
  await fsOpenHandle(hs[0]);
}
async function fsOpenRecent(k) {
  const r = (await fsRecent()).find(x => x.k === k); if (r && r.c) return nbOpenFile(r.c.p, r.c.id);
  if (!r || !r.h) return toast('El archivo ya no está disponible');
  await fsOpenHandle(r.h);
}

/* ---------- cerrar ---------- */
function fsAsk(title, msg, btns) { // diálogo con varios botones; devuelve la clave elegida
  return new Promise(ok => {
    const m = $('#modal');
    m.innerHTML = `<div class="modal" style="max-width:460px"><div class="mh2">${esc(title)}<span class="grow"></span><button class="x" data-k="">✕</button></div><div class="mb"><p style="margin:0">${msg}</p></div>
      <div class="mf">${btns.map(([k, l, c]) => `<button class="btn ${c || ''}" data-k="${k}">${l}</button>`).join('')}</div></div>`;
    m.classList.add('open');
    m.onclick = e => { const b = e.target.closest('[data-k]'); if (!b && e.target !== m) return; m.classList.remove('open'); m.onclick = null; ok(b ? b.dataset.k : ''); };
  });
}
async function fsClose() {
  if (ALL()) return toast('Elija un proyecto en el árbol para cerrarlo');
  const p = P, f = fsInfo(p.id);
  if (FS.dirty.has(p.id) || !f) {
    const k = await fsAsk('Cerrar proyecto', f ? `<b>${esc(p.name)}</b> tiene cambios sin guardar en <b>${esc(f.n)}</b>.` : `<b>${esc(p.name)}</b> no está guardado en ningún archivo. Si lo cierra sin guardar se pierde.`,
      [['', 'Cancelar'], ['no', 'Cerrar sin guardar'], ['si', f ? 'Guardar y cerrar' : 'Guardar como…', 'primary']]);
    if (!k) return; if (k === 'si' && !(await fsSaveProject(p))) return;
  }
  DB.projects = DB.projects.filter(x => x.id !== p.id); delete DB.files[p.id]; FS.dirty.delete(p.id); fsDelH(p.id);
  if (DB.allSel) DB.allSel = DB.allSel.filter(x => x !== p.id);
  if (!DB.projects.length) { const s = sampleProject(); s.name = 'Nuevo proyecto'; DB.projects.push(s); }
  openProject(DB.projects[0].id); toast(`Proyecto "${p.name}" cerrado`);
}
function fsNew() { const cur = P; const p = sampleProject(); P = cur; p.name = 'Nuevo proyecto'; DB.projects.push(p); openProject(p.id); settingsModal(); }

/* ---------- versiones guardadas (copias locales de cada guardado) ---------- */
async function fsVersionsModal() {
  if (ALL()) return toast('Elija un proyecto en el árbol');
  const vs = await fsVersions(P.id);
  modal('Versiones guardadas · ' + esc(P.name), vs.length ? `<p class="muted" style="margin:0 0 8px">Cada vez que guarda, Cronos Plan conserva una copia en este navegador (las ${FS_VKEEP} más recientes).</p>
    <table class="vtab"><thead><tr><th>Fecha</th><th>Archivo</th><th>Tamaño</th><th></th></tr></thead><tbody>${vs.map(v => `<tr><td>${new Date(v.t).toLocaleString('es')}</td><td>${esc(v.n)}</td><td>${Math.ceil(v.data.length / 1024)} KB</td>
    <td style="white-space:nowrap"><button class="btn" data-vr="${v.k}">Restaurar</button> <button class="btn" data-vc="${v.k}">Abrir copia</button></td></tr>`).join('')}</tbody></table>`
    : '<p style="margin:0">Aún no hay versiones: se crean cada vez que guarda el proyecto en su archivo.</p>', null);
  const tb = $('#modal .vtab'); if (tb) tb.addEventListener('click', e => {
    const b = e.target.closest('[data-vr],[data-vc]'); if (!b) return;
    const v = vs.find(x => x.k === +(b.dataset.vr || b.dataset.vc)); if (!v) return;
    let r; try { r = fsParse(v.data); } catch (er) { return toast('Versión dañada: ' + er.message); }
    $('#modal').classList.remove('open');
    if (b.dataset.vr) { r.p.id = P.id; UNDO.push(JSON.stringify(P)); REDO.length = 0; swapP(JSON.stringify(r.p)); toast('Versión restaurada (Ctrl+Z para deshacer)'); }
    else { r.p.id = uid(); r.p.name += ' (versión ' + new Date(v.t).toLocaleDateString('es') + ')'; DB.projects.push(r.p); openProject(r.p.id); toast('Versión abierta como copia (sin archivo)'); }
  });
}

/* ---------- autoguardado ---------- */
const fsAutoMin = () => { try { return +localStorage.getItem(FS_AUTO_KEY) || 0; } catch (e) { return 0; } };
function fsSetAuto(m) { try { localStorage.setItem(FS_AUTO_KEY, m); } catch (e) { } FS.lastAuto = Date.now(); toast(m ? `Autoguardado cada ${m} min (solo proyectos que ya tienen archivo)` : 'Autoguardado desactivado'); }
setInterval(() => {
  const m = fsAutoMin(); if (!m || (!FS_API && !DB.projects.some(p => (fsInfo(p.id) || {}).c)) || Date.now() - FS.lastAuto < m * 60000) return;
  FS.lastAuto = Date.now(); if (FS.dirty.size) fsSaveAll(true).then(n => { if (n) toast(`Autoguardado: ${n} archivo(s)`); });
}, 20000);

/* ---------- menú Archivo ---------- */
async function fileMenu(btn) {
  const rec = (await fsRecent()).filter(r => FS_API || r.c).slice(0, 8), am = fsAutoMin(), sc = navigator.platform && /Mac/.test(navigator.platform) ? '⌘' : 'Ctrl+';
  const k = s => `<small class="mk">${s}</small>`, cf = fsInfo(FS_CAT);
  if (typeof nbPreload === 'function') nbPreload();
  openMenu(btn, `<div class="mh">Archivo</div>
    <button data-m="f:new">Nuevo proyecto</button>
    <button data-m="f:open">Abrir…${k(sc + 'O')}</button>
    ${rec.length ? `<div class="mh">Recientes</div>${rec.map(r => `<button data-m="f:rec:${esc(r.k)}" title="${esc(r.p || '')}">${r.kind === 'c' ? '⚙ ' : r.c ? '☁ ' : ''}${esc(r.n)}</button>`).join('')}` : ''}
    <hr><button data-m="f:save">Guardar${k(sc + 'S')}</button>
    <button data-m="f:saveas">Guardar como…${k(sc + 'Mayús+S')}</button>
    <button data-m="f:saveall">Guardar todos</button>
    <button data-m="f:close">Cerrar proyecto</button>
    ${typeof nbMenu === 'function' ? nbMenu() : ''}
    <hr><button data-m="f:vers">Versiones guardadas…</button>
    <div class="mh">Autoguardado${FS_API ? '' : ' (solo Chrome y Edge)'}</div>
    <div class="mrow">${[0, 2, 5, 10].map(m => `<button data-m="f:auto:${m}" class="${m === am ? 'on' : ''}" ${FS_API ? '' : 'disabled'}>${m ? m + ' min' : 'No'}</button>`).join('')}</div>
    <hr><div class="mh">Catálogo de Personal y Equipos${cf ? ` · ${esc(cf.n)}${FS.dirty.has(FS_CAT) ? ' ●' : ''}` : ''}</div>
    <button data-m="f:copen">Abrir catálogo…</button><button data-m="f:csave">Guardar catálogo</button><button data-m="f:csaveas">Guardar catálogo como…</button>
    ${FS_API ? '' : '<hr><div class="mh" style="white-space:normal;max-width:260px">Este navegador no permite guardar sobre el archivo: Guardar descarga una copia. Use Chrome o Edge para trabajar directo sobre el archivo.</div>'}`);
}
function fsAct(a) {
  if (a.startsWith('nb:')) return nbAct(a.slice(3));
  if (a.startsWith('rec:')) return fsOpenRecent(a.slice(4));
  if (a.startsWith('auto:')) return fsSetAuto(+a.slice(5));
  ({ new: fsNew, open: fsOpenPick, save: () => fsSaveProject(P), saveas: () => fsSaveProject(P, true), saveall: () => fsSaveAll(), close: fsClose, vers: fsVersionsModal,
    copen: fsOpenCatalog, csave: () => fsSaveCatalog(), csaveas: () => fsSaveCatalog(true) }[a] || (() => { }))();
}
function fsKey(e) { // atajos globales (también dentro de campos de texto)
  const ctrl = e.ctrlKey || e.metaKey, k = (e.key || '').toLowerCase(); if (!ctrl || e.altKey) return false;
  if (k !== 's' && k !== 'o') return false;
  e.preventDefault(); const ae = document.activeElement; if (ae && ae.blur && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName)) ae.blur(); // confirma la edición en curso
  setTimeout(() => { if (k === 'o') fsOpenPick(); else fsSaveProject(P, e.shiftKey); }, 30);
  return true;
}

/* ---------- arranque: botón, atajos, arrastrar y soltar, apertura desde el sistema ---------- */
function fsInit() {
  DB.files = DB.files || {};
  DB.projects.forEach(fsMark); fsMark(FS_CAT); fsUI();
  const rec = DB.projects.filter(p => FS.dirty.has(p.id)).map(p => p.name);
  if (rec.length) setTimeout(() => toast(`Cambios sin guardar recuperados: ${rec.join(', ')}`), 900);
  $('#fileBtn').onclick = e => { e.stopPropagation(); fileMenu($('#fileBtn')); };
  $('#fileTag').onclick = e => { e.stopPropagation(); fsSaveProject(P); };
  document.addEventListener('keydown', e => { if (fsKey(e)) e.stopImmediatePropagation(); }, true);
  window.addEventListener('beforeunload', e => { if (DB.projects.some(p => FS.dirty.has(p.id)) || FS.dirty.has(FS_CAT)) { e.preventDefault(); e.returnValue = ''; } });
  window.addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); document.body.classList.add('fs-drop'); } });
  window.addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('fs-drop'); });
  window.addEventListener('drop', async e => {
    if (!e.dataTransfer || ![...e.dataTransfer.types].includes('Files')) return; e.preventDefault(); document.body.classList.remove('fs-drop');
    const items = [...e.dataTransfer.items].filter(i => i.kind === 'file'), hs = await Promise.all(items.map(i => i.getAsFileSystemHandle ? i.getAsFileSystemHandle().catch(() => null) : null)), fl = [...e.dataTransfer.files];
    for (let i = 0; i < fl.length; i++) { if (!/\.(cronos|json)$/i.test(fl[i].name)) { toast('Solo se abren archivos .cronos o .json'); continue; } const h = hs[i] && hs[i].kind === 'file' ? hs[i] : null; h ? await fsOpenHandle(h) : await fsOpenText(await fl[i].text(), null, fl[i].name); }
  });
  if ('launchQueue' in window) launchQueue.setConsumer(async lp => { for (const h of lp.files || []) await fsOpenHandle(h); }); // doble clic en un .cronos (app instalada)
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => { });
}
document.addEventListener('DOMContentLoaded', fsInit);
