/* Cronos Plan · Nube: abrir y guardar el archivo del proyecto (.cronos / .json) en Google Drive y OneDrive.
   Dos formas de conexión por servicio (Archivo › Nube › Configurar):
   1) En línea con la cuenta: la app lee y escribe directo en la nube (API de Google Drive / Microsoft Graph).
      Requiere abrir la app desde una dirección https (p. ej. GitHub Pages) y registrar un ID de cliente OAuth.
   2) Carpeta sincronizada del PC: usa la carpeta de Google Drive para escritorio u OneDrive; la app guarda sobre el
      archivo y el programa de sincronización lo sube. Funciona también abriendo index.html desde el disco (Chrome y Edge).
   Prefijo nb*. Un proyecto abierto o guardado en línea queda vinculado: DB.files[pid].c = { p:'g'|'o', id, v, f }. */
'use strict';
const NB_KEY = 'cronosplan.cloud', NB_TOKK = 'cronosplan.cloud.tok', NB_AUTHK = 'cronosplan.auth';
const NB_PROV = { g: { n: 'Google Drive', root: 'Mi unidad', dir: 'G:\\Mi unidad' }, o: { n: 'OneDrive', root: 'OneDrive', dir: 'C:\\Users\\<usuario>\\OneDrive' } };
const NB_WEB = window.isSecureContext && /^https?:$/.test(location.protocol);
const NB_GD = 'https://www.googleapis.com/drive/v3', NB_GU = 'https://www.googleapis.com/upload/drive/v3', NB_MG = 'https://graph.microsoft.com/v1.0/me/drive';
const NB_GSCOPE = 'https://www.googleapis.com/auth/drive', NB_MSCOPE = 'Files.ReadWrite offline_access';
const NB = { tok: {}, gis: null };

/* ---------- configuración (por navegador, no va en el archivo del proyecto) ---------- */
function nbCfg() {
  let c = {}; try { c = JSON.parse(localStorage.getItem(NB_KEY) || '{}') || {}; } catch (e) { }
  return { g: Object.assign({ cid: '' }, c.g), o: Object.assign({ cid: '', ten: 'common' }, c.o), m: Object.assign({ g: 'auto', o: 'auto' }, c.m) };
}
function nbSetCfg(c) { try { localStorage.setItem(NB_KEY, JSON.stringify(c)); } catch (e) { } }
const nbCid = pv => (nbCfg()[pv].cid || '').trim();
function nbMode(pv) { // 'api' en línea · 'dir' carpeta sincronizada · 'none' sin configurar
  const m = nbCfg().m[pv], api = NB_WEB && !!nbCid(pv);
  if (m === 'api') return api ? 'api' : 'none';
  if (m === 'auto' && api) return 'api';
  return FS_API ? 'dir' : 'none';
}
const nbRedirect = () => new URL('auth.html', location.href).href;

/* ---------- sesiones (tokens) ---------- */
function nbTok(pv) { if (NB.tok[pv] === undefined) { try { NB.tok[pv] = (JSON.parse(localStorage.getItem(NB_TOKK) || '{}') || {})[pv] || null; } catch (e) { NB.tok[pv] = null; } } return NB.tok[pv]; }
function nbSetTok(pv, t) {
  NB.tok[pv] = t || null;
  try { const a = JSON.parse(localStorage.getItem(NB_TOKK) || '{}') || {}; if (t) a[pv] = t; else delete a[pv]; localStorage.setItem(NB_TOKK, JSON.stringify(a)); } catch (e) { }
}
const nbAbort = m => Object.assign(new Error(m || 'inicio de sesión cancelado'), { name: 'AbortError' });

function nbLoadGIS() { // biblioteca de inicio de sesión de Google (Google Identity Services)
  if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
  return NB.gis || (NB.gis = new Promise((ok, ko) => {
    const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = ok; s.onerror = () => { NB.gis = null; ko(new Error('no se pudo cargar el inicio de sesión de Google (¿sin internet?)')); };
    document.head.appendChild(s);
  }));
}
function nbPreload() { if (nbMode('g') === 'api') nbLoadGIS().catch(() => { }); }
async function nbGToken(quiet) {
  const t = nbTok('g'); if (t && t.at && t.exp > Date.now() + 60000) return t.at;
  if (quiet) return null;
  await nbLoadGIS();
  return new Promise((ok, ko) => {
    const c = google.accounts.oauth2.initTokenClient({
      client_id: nbCid('g'), scope: NB_GSCOPE,
      callback: r => { if (r.error) return ko(new Error(r.error_description || r.error)); nbSetTok('g', { at: r.access_token, exp: Date.now() + (+r.expires_in || 3600) * 1000 }); ok(r.access_token); },
      error_callback: e => ko(e && /popup_closed|popup_failed/.test(e.type) ? (e.type === 'popup_failed' ? new Error('el navegador bloqueó la ventana de inicio de sesión: permita ventanas emergentes') : nbAbort()) : new Error((e && (e.message || e.type)) || 'error de inicio de sesión'))
    });
    c.requestAccessToken({ prompt: '' });
  });
}

const nbB64u = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const nbMsUrl = p => `https://login.microsoftonline.com/${encodeURIComponent((nbCfg().o.ten || 'common').trim() || 'common')}/oauth2/v2.0/${p}`;
async function nbMsToken(body) {
  const r = await fetch(nbMsUrl('token'), { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(Object.assign({ client_id: nbCid('o'), scope: NB_MSCOPE }, body)) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) throw new Error(j.error_description ? j.error_description.split(/\r?\n/)[0] : 'Microsoft respondió ' + r.status);
  nbSetTok('o', { at: j.access_token, exp: Date.now() + (+j.expires_in || 3600) * 1000, rt: j.refresh_token || body.refresh_token });
  return j.access_token;
}
async function nbOToken(quiet) {
  const t = nbTok('o'); if (t && t.at && t.exp > Date.now() + 60000) return t.at;
  if (t && t.rt) { try { return await nbMsToken({ grant_type: 'refresh_token', refresh_token: t.rt }); } catch (e) { nbSetTok('o', null); } }
  if (quiet) return null;
  const w = window.open('about:blank', 'cronosplan-ms', 'width=520,height=680');
  if (!w) throw new Error('el navegador bloqueó la ventana de inicio de sesión: permita ventanas emergentes para esta página');
  const ver = nbB64u(crypto.getRandomValues(new Uint8Array(32))), st = nbB64u(crypto.getRandomValues(new Uint8Array(12)));
  const ch = nbB64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ver)));
  w.location.href = nbMsUrl('authorize') + '?' + new URLSearchParams({ client_id: nbCid('o'), response_type: 'code', redirect_uri: nbRedirect(), response_mode: 'query', scope: NB_MSCOPE, state: st, code_challenge: ch, code_challenge_method: 'S256' });
  const q = await nbWaitAuth(w, st);
  if (q.get('error')) throw new Error(q.get('error_description') || q.get('error'));
  return nbMsToken({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: nbRedirect(), code_verifier: ver });
}
function nbWaitAuth(w, st) { // espera la respuesta de auth.html (BroadcastChannel, localStorage o lectura directa de la ventana)
  return new Promise((ok, ko) => {
    let done = false, bc = null;
    const mc = e => { if (e.target === $('#modal') || e.target.closest('[data-mx]')) fin(nbAbort()); };
    const fin = (err, q) => {
      if (done) return; done = true; clearInterval(iv); clearTimeout(to); window.removeEventListener('storage', onSt); $('#modal').removeEventListener('click', mc); if (bc) bc.close();
      try { w.close(); } catch (e) { } $('#nbWait') && $('#modal').classList.remove('open'); err ? ko(err) : ok(q);
    };
    const take = href => { if (!href || !href.startsWith(nbRedirect().split('?')[0])) return; const q = new URL(href).searchParams; if (q.get('state') === st) fin(null, q); };
    const onSt = e => { if (e.key === NB_AUTHK && e.newValue) try { take(JSON.parse(e.newValue).href); } catch (er) { } };
    window.addEventListener('storage', onSt);
    if ('BroadcastChannel' in window) { bc = new BroadcastChannel('cronosplan-auth'); bc.onmessage = e => take(e.data && e.data.href); }
    const iv = setInterval(() => { try { take(w.location.href); } catch (e) { } }, 400);
    const to = setTimeout(() => fin(nbAbort('el inicio de sesión tardó demasiado')), 300000);
    modal('Iniciar sesión en Microsoft', '<p id="nbWait" style="margin:0">Complete el inicio de sesión en la ventana emergente. Esta ventana se cierra sola al terminar.</p>', null);
    $('#modal').addEventListener('click', mc);
  });
}
const nbToken = (pv, quiet) => pv === 'g' ? nbGToken(quiet) : nbOToken(quiet);
function nbLogout(pv) {
  const t = nbTok(pv);
  if (pv === 'g' && t && t.at && window.google && google.accounts) try { google.accounts.oauth2.revoke(t.at, () => { }); } catch (e) { }
  nbSetTok(pv, null);
}

/* ---------- llamadas a las API ---------- */
async function nbFetch(pv, url, opt, quiet, retry) {
  const tk = await nbToken(pv, quiet);
  if (!tk) throw Object.assign(new Error('sesión vencida: guarde manualmente para volver a iniciar sesión'), { name: 'NoToken' });
  const r = await fetch(url, Object.assign({}, opt, { headers: Object.assign({ Authorization: 'Bearer ' + tk }, (opt || {}).headers) }));
  if (r.status === 401 && !retry) { const t = nbTok(pv); nbSetTok(pv, t && t.rt ? { rt: t.rt, exp: 0 } : null); return nbFetch(pv, url, opt, quiet, true); }
  if (!r.ok) {
    const j = await r.json().catch(() => null), m = j && j.error && (j.error.message || j.error_description) || r.statusText || '';
    throw Object.assign(new Error(r.status === 404 ? 'el archivo ya no existe en la nube' : r.status === 403 ? 'sin permiso (' + m + ')' : m + ' (' + r.status + ')'), { status: r.status });
  }
  return r;
}
const nbJ = async (pv, url, opt, quiet) => (await nbFetch(pv, url, opt, quiet)).json();
const nbIsFile = n => /\.(cronos|json)$/i.test(n || '');
const nbQ = s => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

async function nbList(pv, folder, q) { // carpetas y archivos .cronos/.json → [{ id, name, dir, mod }]
  let a;
  if (pv === 'g') {
    const qs = (q ? `name contains '${nbQ(q)}'` : `'${nbQ(folder)}' in parents`) + ' and trashed=false';
    const j = await nbJ('g', NB_GD + '/files?' + new URLSearchParams({ q: qs, fields: 'files(id,name,mimeType,modifiedTime)', pageSize: 500, orderBy: 'folder,name', spaces: 'drive' }));
    a = (j.files || []).map(f => ({ id: f.id, name: f.name, dir: f.mimeType === 'application/vnd.google-apps.folder', mod: f.modifiedTime }));
  } else {
    const u = q ? NB_MG + `/root/search(q='${encodeURIComponent(q.replace(/'/g, "''"))}')?$top=200` : NB_MG + (folder === 'root' ? '/root' : '/items/' + encodeURIComponent(folder)) + '/children?$top=500';
    const j = await nbJ('o', u);
    a = (j.value || []).map(f => ({ id: f.id, name: f.name, dir: !!f.folder, mod: f.lastModifiedDateTime }));
  }
  return a.filter(x => x.dir ? !q : nbIsFile(x.name)).sort((x, y) => (y.dir - x.dir) || x.name.localeCompare(y.name, 'es'));
}
async function nbVer(pv, id, quiet) { // versión actual en la nube (para detectar cambios hechos por otro)
  if (pv === 'g') { const j = await nbJ('g', `${NB_GD}/files/${encodeURIComponent(id)}?fields=modifiedTime,trashed`, null, quiet); if (j.trashed) throw new Error('el archivo está en la papelera de Google Drive'); return j.modifiedTime; }
  return (await nbJ('o', `${NB_MG}/items/${encodeURIComponent(id)}?$select=eTag`, null, quiet)).eTag;
}
async function nbRead(pv, id) { // → { id, name, v, txt }
  if (pv === 'g') {
    const m = await nbJ('g', `${NB_GD}/files/${encodeURIComponent(id)}?fields=id,name,modifiedTime,parents`);
    const txt = await (await nbFetch('g', `${NB_GD}/files/${encodeURIComponent(id)}?alt=media`)).text();
    return { id: m.id, name: m.name, v: m.modifiedTime, f: (m.parents || [])[0], txt };
  }
  const m = await nbJ('o', `${NB_MG}/items/${encodeURIComponent(id)}?$select=id,name,eTag,parentReference`);
  const txt = await (await nbFetch('o', `${NB_MG}/items/${encodeURIComponent(id)}/content`)).text();
  return { id: m.id, name: m.name, v: m.eTag, f: m.parentReference && m.parentReference.id, txt };
}
async function nbWrite(pv, dst, data, quiet) { // dst = { id } (reemplaza) o { folder, name } (nuevo) → { id, name, v, f }
  const body = new Blob([data], { type: 'application/json' });
  if (pv === 'g') {
    let j;
    if (dst.id) j = await nbJ('g', `${NB_GU}/files/${encodeURIComponent(dst.id)}?uploadType=media&fields=id,name,modifiedTime,parents`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body }, quiet);
    else {
      const b = 'cronos' + Date.now().toString(36), meta = JSON.stringify({ name: dst.name, parents: [dst.folder || 'root'], mimeType: 'application/json' });
      const mp = new Blob([`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${b}\r\nContent-Type: application/json\r\n\r\n`, data, `\r\n--${b}--`]);
      j = await nbJ('g', `${NB_GU}/files?uploadType=multipart&fields=id,name,modifiedTime,parents`, { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + b }, body: mp }, quiet);
    }
    return { id: j.id, name: j.name, v: j.modifiedTime, f: (j.parents || [])[0] };
  }
  const u = dst.id ? `${NB_MG}/items/${encodeURIComponent(dst.id)}/content`
    : NB_MG + (!dst.folder || dst.folder === 'root' ? '/root' : '/items/' + encodeURIComponent(dst.folder)) + ':/' + encodeURIComponent(dst.name) + ':/content';
  const j = await nbJ('o', u, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body }, quiet);
  return { id: j.id, name: j.name, v: j.eTag, f: j.parentReference && j.parentReference.id };
}

/* ---------- vínculo del proyecto con su archivo en la nube ---------- */
async function nbAddRecent(pv, r, pname) {
  try {
    for (const x of await fsRecent()) if (x.c && x.c.id === r.id) await fsIdb('rec', 'readwrite', s => s.delete(x.k));
    const k = 'c' + pv + ':' + Date.now();
    await fsIdb('rec', 'readwrite', s => s.put({ k, h: null, kind: 'p', c: { p: pv, id: r.id }, n: r.name, p: (pname || '') + ' · ' + NB_PROV[pv].n, t: Date.now() }, k));
    for (const x of (await fsRecent()).slice(12)) await fsIdb('rec', 'readwrite', s => s.delete(x.k));
  } catch (e) { }
}
function nbLink(p, pv, r, data) { // tras guardar en la nube: huella, versión local, recientes
  DB.files[p.id] = { n: r.name, h: fsHash(fsPJSON(p)), t: Date.now(), c: { p: pv, id: r.id, v: r.v, f: r.f } };
  fsDelH(p.id); fsAddVersion(p.id, r.name, data); nbAddRecent(pv, r, p.name);
  FS.dirty.delete(p.id); save(); fsUI();
}
async function nbSaveProject(p, quiet) { // Guardar (Ctrl+S / autoguardado) de un proyecto vinculado a la nube
  const f = fsInfo(p.id), c = f.c, pn = NB_PROV[c.p].n;
  if (nbMode(c.p) !== 'api') { if (!quiet) toast(`La conexión en línea con ${pn} no está disponible aquí: use Archivo › Nube › Configurar, o Guardar como…`); return false; }
  try {
    const cur = await nbVer(c.p, c.id, quiet);
    if (c.v && cur && cur !== c.v) {
      if (quiet) { toast(`Autoguardado omitido: ${f.n} cambió en ${pn}. Guarde manualmente.`); return false; }
      if (!confirm(`"${f.n}" fue modificado en ${pn} después de que usted lo abrió o guardó (otro equipo o persona).\n\nAceptar: reemplazarlo con su versión.\nCancelar: no guardar (puede usar Guardar como… para conservar ambas).`)) return false;
    }
    const data = fsBuild(p), r = await nbWrite(c.p, { id: c.id }, data, quiet);
    nbLink(p, c.p, r, data);
    if (!quiet) toast(`Guardado en ${pn}: ${r.name}`);
    return true;
  } catch (e) {
    if (e.name === 'AbortError' || (quiet && e.name === 'NoToken')) return false;
    toast(`No se pudo guardar en ${pn}: ${e.message || e}`); return false;
  }
}
async function nbOpenFile(pv, id) {
  if (nbMode(pv) !== 'api') { toast(`Para abrir archivos de ${NB_PROV[pv].n} en línea configure la conexión (Archivo › Nube › Configurar)`); return nbConfig(); }
  try { toast(`Descargando de ${NB_PROV[pv].n}…`); const r = await nbRead(pv, id); await fsOpenText(r.txt, null, r.name, { p: pv, id: r.id, v: r.v, f: r.f }); }
  catch (e) { if (e.name !== 'AbortError') toast(`No se pudo abrir de ${NB_PROV[pv].n}: ${e.message || e}`); }
}

/* ---------- explorador de archivos en la nube (abrir / guardar en) ---------- */
function nbBrowse(pv, p) { // p = proyecto a guardar; sin p = abrir
  const pn = NB_PROV[pv].n, S = { path: [{ id: 'root', n: NB_PROV[pv].root }], q: '', list: [] };
  const c0 = p && fsInfo(p.id) && fsInfo(p.id).c; // si ya estaba en esta nube, empieza en su carpeta
  if (c0 && c0.p === pv && c0.f) S.path.push({ id: c0.f, n: '…' });
  const base = p ? ((fsInfo(p.id) || {}).n || ((p.name || 'proyecto').replace(/[\\/:*?"<>|]+/g, '').trim().slice(0, 60) || 'proyecto') + FS_EXT) : '';
  modal((p ? 'Guardar en ' : 'Abrir desde ') + pn, `<div class="nbx">
      <div class="nbbar"><div class="nbpath"></div><input class="in nbq" placeholder="Buscar archivos…" value=""></div>
      <div class="nblist"><div class="muted nbmsg">Conectando con ${pn}…</div></div>
      ${p ? `<label class="nbname">Nombre del archivo <input class="in" id="nbName" value="${esc(base)}"></label>` : ''}
      <div class="muted nbhint">${p ? 'Elija la carpeta y el nombre. Clic en un archivo existente para reemplazarlo.' : 'Se muestran carpetas y archivos .cronos / .json. Clic en un archivo para abrirlo.'}</div></div>`,
    p ? () => { nbDoSave(pv, p, S); return false; } : null, 'Guardar aquí');
  const box = $('#modal .nbx');
  const draw = () => {
    box.querySelector('.nbpath').innerHTML = S.q ? `<span>Resultados de «${esc(S.q)}»</span>` : S.path.map((x, i) => `<button class="lnk" data-nbp="${i}">${esc(x.n)}</button>`).join('<span class="muted"> › </span>');
    const L = box.querySelector('.nblist');
    L.innerHTML = S.list.length ? S.list.map((x, i) => `<button class="nbit${x.dir ? ' dir' : ''}" data-nbi="${i}"><span class="nbic">${x.dir ? '📁' : '📄'}</span><span class="nbn">${esc(x.name)}</span><span class="muted nbd">${x.mod && !isNaN(new Date(x.mod)) ? new Date(x.mod).toLocaleString('es', { dateStyle: 'short', timeStyle: 'short' }) : ''}</span></button>`).join('')
      : `<div class="muted nbmsg">${S.q ? 'Sin resultados.' : 'Esta carpeta no tiene archivos .cronos ni .json.'}</div>`;
  };
  const load = async () => {
    box.querySelector('.nblist').innerHTML = '<div class="muted nbmsg">Cargando…</div>';
    try { S.list = await nbList(pv, S.path[S.path.length - 1].id, S.q); draw(); }
    catch (e) { box.querySelector('.nblist').innerHTML = `<div class="nbmsg" style="color:var(--danger,#dc2626)">${e.name === 'AbortError' ? 'Inicio de sesión cancelado.' : 'Error: ' + esc(e.message || String(e))}</div><div class="nbmsg"><button class="btn" data-nbre>Reintentar</button></div>`; }
  };
  S.draw = draw; S.load = load;
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-nbp],[data-nbi],[data-nbre]'); if (!b) return;
    if (b.dataset.nbre !== undefined) return load();
    if (b.dataset.nbp) { S.path = S.path.slice(0, +b.dataset.nbp + 1); S.q = ''; box.querySelector('.nbq').value = ''; return load(); }
    const x = S.list[+b.dataset.nbi]; if (!x) return;
    if (x.dir) { S.path.push({ id: x.id, n: x.name }); S.q = ''; box.querySelector('.nbq').value = ''; return load(); }
    if (p) { $('#nbName').value = x.name; return; }
    $('#modal').classList.remove('open'); nbOpenFile(pv, x.id);
  });
  let tq; box.querySelector('.nbq').addEventListener('input', e => { clearTimeout(tq); tq = setTimeout(() => { S.q = e.target.value.trim(); load(); }, 450); });
  load();
}
async function nbDoSave(pv, p, S) {
  let name = ($('#nbName').value || '').replace(/[\\/:*?"<>|]+/g, '').trim(); if (!name) return toast('Escriba el nombre del archivo');
  if (!nbIsFile(name)) name += FS_EXT;
  const ex = S.q ? null : S.list.find(x => !x.dir && x.name.toLowerCase() === name.toLowerCase());
  if (ex && !confirm(`Ya existe "${ex.name}" en esta carpeta de ${NB_PROV[pv].n}.\n\n¿Reemplazarlo?`)) return;
  const folder = S.path[S.path.length - 1].id;
  try {
    toast(`Guardando en ${NB_PROV[pv].n}…`);
    const data = fsBuild(p), r = await nbWrite(pv, ex ? { id: ex.id } : { folder, name }, data);
    if (!r.f) r.f = folder;
    $('#modal').classList.remove('open'); nbLink(p, pv, r, data);
    toast(`Guardado en ${NB_PROV[pv].n}: ${r.name}. Ctrl+S actualiza este archivo.`);
  } catch (e) { if (e.name !== 'AbortError') toast(`No se pudo guardar en ${NB_PROV[pv].n}: ${e.message || e}`); }
}

/* ---------- carpeta sincronizada del PC (Google Drive para escritorio / OneDrive) ---------- */
async function nbDir(pv, change) {
  let d = change ? null : await fsGetH('dir:' + pv);
  if (d) return d;
  const pn = NB_PROV[pv].n;
  if (!change) {
    const k = await fsAsk(pn + ' · carpeta del PC', `Elija una vez la carpeta de <b>${pn}</b> en este PC (por ejemplo <code>${esc(NB_PROV[pv].dir)}</code> o una subcarpeta de proyectos).<br><br>Cronos Plan abrirá y guardará ahí, y ${pn} sincroniza el archivo con la nube. Para conectar directo con la cuenta, vea <i>Configurar nube</i>.`,
      [['', 'Cancelar'], ['cfg', 'Configurar nube…'], ['ok', 'Elegir carpeta…', 'primary']]);
    if (k === 'cfg') { nbConfig(); return null; }
    if (k !== 'ok') return null;
  }
  try { d = await showDirectoryPicker({ id: 'cronos-' + pv, mode: 'read' }); } catch (e) { return null; }
  await fsPutH('dir:' + pv, d); toast(`Carpeta de ${pn}: ${d.name}`);
  return d;
}

/* ---------- menú y configuración ---------- */
function nbMenu() {
  const row = pv => { const m = nbMode(pv); return `<div class="mrow nbrow"><span title="${m === 'api' ? 'En línea con la cuenta' : m === 'dir' ? 'Carpeta sincronizada del PC' : 'Sin configurar'}">${NB_PROV[pv].n}<small>${m === 'api' ? ' ☁' : m === 'dir' ? ' 📁' : ''}</small></span><button data-m="f:nb:open:${pv}">Abrir…</button><button data-m="f:nb:save:${pv}">Guardar…</button></div>`; };
  return `<hr><div class="mh">Nube</div>${row('g')}${row('o')}<button data-m="f:nb:cfg">Configurar nube…</button>`;
}
async function nbAct(a) {
  const [op, pv] = a.split(':');
  if (op === 'cfg') return nbConfig();
  if (op === 'save' && ALL()) return toast('Elija un proyecto en el árbol para guardarlo');
  const m = nbMode(pv);
  if (m === 'none') { toast(FS_API ? `Configure la conexión con ${NB_PROV[pv].n}` : `Este navegador no permite usar la carpeta de ${NB_PROV[pv].n}: abra la app en Chrome o Edge, o configure la conexión en línea`); return nbConfig(); }
  if (m === 'api') { // inicia sesión antes de abrir el explorador
    try { await nbToken(pv); } catch (e) { if (e.name !== 'AbortError') toast(`No se pudo iniciar sesión en ${NB_PROV[pv].n}: ${e.message || e}`); return; }
    return nbBrowse(pv, op === 'save' ? P : null);
  }
  const d = await nbDir(pv); if (!d) return;
  if (op === 'open') return fsOpenPick(d);
  return fsSaveProject(P, true, false, d);
}
async function nbConfig() {
  const c = nbCfg(), dirs = { g: await fsGetH('dir:g'), o: await fsGetH('dir:o') };
  const ses = pv => nbTok(pv) ? '<span class="ok">Sesión iniciada</span>' : '<span class="muted">Sin sesión</span>';
  const sel = pv => `<select class="in" data-nbm="${pv}">${[['auto', 'Automática'], ['api', 'En línea con la cuenta'], ['dir', 'Carpeta sincronizada del PC']].map(([k, l]) => `<option value="${k}" ${c.m[pv] === k ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const blk = pv => `<fieldset class="nbcf"><legend>${NB_PROV[pv].n}</legend>
    <label>Forma de conexión ${sel(pv)}</label>
    <div class="nbrw"><span>Carpeta del PC: <b>${dirs[pv] ? esc(dirs[pv].name) : '—'}</b></span><button class="btn" data-nbdir="${pv}" ${FS_API ? '' : 'disabled'}>Elegir…</button></div>
    <label>ID de cliente ${pv === 'g' ? 'OAuth (Google Cloud)' : '(Aplicación de Microsoft Entra)'} <input class="in" data-nbcid="${pv}" value="${esc(c[pv].cid)}" placeholder="${pv === 'g' ? '1234…apps.googleusercontent.com' : '00000000-0000-0000-0000-000000000000'}"></label>
    ${pv === 'o' ? `<label>Inquilino <input class="in" data-nbten value="${esc(c.o.ten)}" placeholder="common"></label>` : ''}
    <div class="nbrw"><span>${ses(pv)}</span><button class="btn" data-nbout="${pv}">Cerrar sesión</button></div></fieldset>`;
  modal('Configurar nube', `<div class="nbcfg">
    <p style="margin:0 0 8px">Abra y guarde sus proyectos en <b>Google Drive</b> u <b>OneDrive</b> de dos formas:</p>
    <ul style="margin:0 0 8px;padding-left:18px"><li><b>Carpeta sincronizada del PC</b>: sin configuración. Use la carpeta de Google Drive para escritorio u OneDrive; el archivo se sube solo. Requiere Chrome o Edge.</li>
    <li><b>En línea con la cuenta</b>: abre y guarda directo en la nube desde cualquier equipo. Requiere abrir la app desde una dirección <b>https</b> y un ID de cliente.</li></ul>
    <p class="muted" style="margin:0 0 8px">«Automática» usa la conexión en línea si hay ID de cliente y la app está en https; si no, la carpeta del PC.</p>
    ${NB_WEB ? '' : '<p class="nbwarn">La app está abierta desde el disco (file://): aquí solo funciona la carpeta sincronizada. Para la conexión en línea publíquela en https (por ejemplo GitHub Pages).</p>'}
    ${blk('g')}${blk('o')}
    <details class="nbhelp"><summary>Cómo obtener los ID de cliente</summary>
      <p><b>Dirección de esta app</b> (para registrar): origen <code>${esc(location.origin)}</code> · URI de redirección (OneDrive) <code>${esc(nbRedirect())}</code></p>
      <p><b>Google Drive</b>: en console.cloud.google.com cree un proyecto → <i>APIs y servicios</i> → habilite <i>Google Drive API</i> → <i>Pantalla de consentimiento OAuth</i> (tipo Externo; agregue su correo como usuario de prueba) → <i>Credenciales</i> → <i>Crear ID de cliente OAuth</i> tipo <i>Aplicación web</i>, con el origen de arriba en <i>Orígenes de JavaScript autorizados</i>. Copie el ID de cliente.</p>
      <p><b>OneDrive</b>: en entra.microsoft.com → <i>Registros de aplicaciones</i> → <i>Nuevo registro</i>, tipos de cuenta «cuentas de cualquier organización y cuentas personales de Microsoft», plataforma <i>Aplicación de página única (SPA)</i> con la URI de redirección de arriba. En <i>Permisos de API</i> agregue Microsoft Graph delegado <i>Files.ReadWrite</i>. Copie el <i>Id. de aplicación (cliente)</i>. Inquilino: <code>common</code> (o <code>consumers</code> solo para cuentas personales).</p>
    </details></div>`, () => {
    const n = nbCfg();
    $$('#modal [data-nbm]').forEach(s => { n.m[s.dataset.nbm] = s.value; });
    $$('#modal [data-nbcid]').forEach(i => { const pv = i.dataset.nbcid, v = i.value.trim(); if (v !== n[pv].cid) nbSetTok(pv, null); n[pv].cid = v; });
    const t = $('#modal [data-nbten]'); if (t) { const v = t.value.trim() || 'common'; if (v !== n.o.ten) nbSetTok('o', null); n.o.ten = v; }
    nbSetCfg(n); nbPreload(); toast('Configuración de nube guardada');
  });
  $('#modal .nbcfg').addEventListener('click', async e => {
    const b = e.target.closest('[data-nbdir],[data-nbout]'); if (!b) return;
    if (b.dataset.nbout) { nbLogout(b.dataset.nbout); b.previousElementSibling.innerHTML = '<span class="muted">Sin sesión</span>'; return toast('Sesión cerrada'); }
    const d = await nbDir(b.dataset.nbdir, true); if (d) b.previousElementSibling.innerHTML = `Carpeta del PC: <b>${esc(d.name)}</b>`;
  });
}
