'use strict';
/* =====================================================================
   Cronos Plan — Informe ejecutivo (módulo Informes)
   Portada, tabla de contenido, secciones de texto con editor enriquecido,
   resultados técnicos y económicos, seguimiento plan vs. ejecución,
   personal clave, riesgos y su seguimiento. Exporta a PDF y a Word (.docx).
   Datos por proyecto en P.exec = { cv:{portada}, tx:{clave: html}, off:{clave: true} }
   ===================================================================== */

// [clave, título, contenido automático, guía para el texto]
const IE_SEC = [
  ['intro', 'Introducción', '', 'Contexto del proyecto: cliente, necesidad que lo origina, ubicación y propósito de este informe.'],
  ['obj', 'Objetivos', '', 'Objetivo general y objetivos específicos del proyecto.'],
  ['alc', 'Alcance', '', 'Actividades, entregables, área de estudio y lo que queda fuera del alcance.'],
  ['met', 'Metodología', '', 'Fases, métodos de exploración y ensayo, normas aplicadas y forma de control del avance.'],
  ['rtec', 'Resultados técnicos', 'tec', 'Hallazgos principales, cantidades ejecutadas y productos entregados.'],
  ['reco', 'Resultados económicos', 'eco', 'Comentario sobre presupuesto, costo real, facturación y pronóstico.'],
  ['seg', 'Seguimiento de la ejecución', 'seg', 'Análisis de la planificación frente a la ejecución: atrasos, causas y medidas.'],
  ['per', 'Personal clave', 'per', 'Equipo de trabajo, roles y responsabilidades.'],
  ['rsk', 'Riesgos identificados', 'rsk', 'Principales riesgos y oportunidades del proyecto.'],
  ['rsg', 'Seguimiento de los riesgos', 'rsg', 'Eficacia del tratamiento, riesgos materializados y lecciones aprendidas.'],
  ['con', 'Conclusiones y recomendaciones', '', 'Conclusiones del proyecto y recomendaciones para la siguiente etapa.']
];
const IE_CV = [['cli', 'Cliente'], ['ctr', 'Contrato / orden'], ['loc', 'Ubicación'], ['org', 'Empresa consultora'], ['aut', 'Elaborado por'], ['apr', 'Revisado y aprobado por'], ['ver', 'Versión']];
const IE_C = { plan: '#94a3b8', base: '#64748b', real: '#0d9488', cut: '#e11d48', bac: '#0d9488', ev: '#3b82f6', ac: '#f97316', late: '#dc2626', grid: '#e2e8f0', txt: '#334155', mut: '#64748b' };
let IE_RANGE = null; // selección guardada del editor (para tabla y enlace)

function ieDB() { const e = P.exec = P.exec || {}; e.cv = e.cv || {}; e.tx = e.tx || {}; e.off = e.off || {}; return e; }
const ieOn = () => { const e = ieDB(); return IE_SEC.filter(s => !e.off[s[0]]); };
const ieNum = k => ieOn().findIndex(s => s[0] === k) + 1;
const ieClrs = s => String(s).replace(/var\(--crit\)/g, '#dc2626').replace(/var\(--muted\)/g, '#64748b').replace(/var\(--[a-z0-9-]+\)/g, '#334155');

/* ---------- limpieza del HTML de los editores ---------- */
const IE_TAGS = new Set(['P', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'STRIKE', 'DEL', 'SUB', 'SUP', 'UL', 'OL', 'LI', 'H3', 'H4', 'BLOCKQUOTE', 'A', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TD', 'TH', 'SPAN', 'FONT', 'DIV']);
const IE_DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META', 'TITLE', 'HEAD', 'SVG', 'MATH', 'FORM', 'INPUT', 'BUTTON', 'SELECT', 'TEXTAREA', 'IMG', 'VIDEO', 'AUDIO', 'CANVAS', 'TEMPLATE', 'NOSCRIPT', 'XML']);
const IE_CSS = ['color', 'background-color', 'text-align', 'font-size', 'font-weight', 'font-style', 'text-decoration', 'text-decoration-line', 'margin-left', 'padding-left', 'vertical-align'];
function ieClean(html) {
  const doc = new DOMParser().parseFromString('<div id="r">' + String(html || '') + '</div>', 'text/html'), root = doc.getElementById('r');
  const walk = el => [...el.childNodes].forEach(n => {
    if (n.nodeType === 8) { n.remove(); return; }
    if (n.nodeType !== 1) return;
    const tg = n.tagName;
    if (IE_DROP.has(tg)) { n.remove(); return; }
    walk(n);
    if (!IE_TAGS.has(tg)) { if (/^(H1|H2|H5|H6)$/.test(tg)) { const h = doc.createElement(tg === 'H1' || tg === 'H2' ? 'h3' : 'h4'); while (n.firstChild) h.appendChild(n.firstChild); n.replaceWith(h); return; }
      const blk = /^(SECTION|ARTICLE|HEADER|FOOTER|MAIN|ASIDE|NAV|PRE|ADDRESS|FIGURE|FIGCAPTION|CENTER|DL|DT|DD)$/.test(tg); const f = doc.createDocumentFragment();
      if (blk) { const p = doc.createElement('div'); while (n.firstChild) p.appendChild(n.firstChild); f.appendChild(p); } else while (n.firstChild) f.appendChild(n.firstChild);
      n.replaceWith(f); return; }
    [...n.attributes].forEach(a => {
      const k = a.name.toLowerCase();
      if (k === 'style') { const st = n.style, keep = []; IE_CSS.forEach(p => { const v = st.getPropertyValue(p); if (v && !/url\(|expression/i.test(v)) keep.push(p + ':' + v); }); if (keep.length) n.setAttribute('style', keep.join(';')); else n.removeAttribute('style'); return; }
      if (tg === 'A' && k === 'href') { if (!/^(https?:|mailto:)/i.test(a.value.trim())) n.removeAttribute('href'); return; }
      if (tg === 'FONT' && (k === 'color' || k === 'size')) return;
      if ((tg === 'TD' || tg === 'TH') && (k === 'colspan' || k === 'rowspan')) return;
      if (k === 'align' && /^(left|right|center|justify)$/i.test(a.value)) return;
      n.removeAttribute(a.name);
    });
    if (tg === 'A') { n.setAttribute('target', '_blank'); n.setAttribute('rel', 'noopener'); }
  });
  walk(root);
  const out = root.innerHTML.trim();
  return /^(<p>)?(<br>)?(<\/p>)?$/.test(out) || !root.textContent.trim() && !root.querySelector('table') ? '' : out;
}

/* ---------- datos del informe ---------- */
function ieLeaves() { return T().filter(t => !R[t.id].kids.length); }
function ieRecDays(t) { const ds = []; (t.log || []).forEach(x => ds.push(x.d)); (t.plog || []).forEach(x => ds.push(x.d)); (t.alog || []).forEach(x => ds.push(x.d)); return ds.filter(d => d != null); }
// fechas reales de una tarea (o fase): primer y último registro; sin registros, el programa actual si hay avance
function ieReal(id, cut) {
  const r = R[id], ls = r.kids.length ? (function f(x) { const rx = R[x]; return rx.kids.length ? rx.kids.flatMap(f) : [rx.t]; })(id) : [r.t];
  let a = Infinity, b = -Infinity, prog = 0, w = 0;
  ls.forEach(t => { const rr = R[t.id], ds = ieRecDays(t).filter(d => d <= cut), p = progAt(t, cut);
    if (p > 0 || ds.length) { a = Math.min(a, ds.length ? Math.min(...ds) : startDay(rr)); b = Math.max(b, ds.length ? Math.max(...ds) : Math.min(endDay(rr), cut)); }
    prog += rr.w * p; w += rr.w; });
  const p = w ? prog / w : (ls.length ? ls.reduce((s, t) => s + progAt(t, cut), 0) / ls.length : 0);
  return { a: isFinite(a) ? a : null, b: isFinite(b) ? b : null, prog: p, done: p >= 99.5 };
}
const ieBL = () => P.baseline && P.baseline.tasks && Object.keys(P.baseline.tasks).length ? P.baseline.tasks : null;
function iePlanDates(id) { // fechas planificadas: línea base si existe, si no el programa vigente
  const BL = ieBL(), r = R[id];
  if (BL) { const walk = x => R[x].kids.length ? R[x].kids.flatMap(walk) : [x]; const qs = walk(id).map(x => BL[x]).filter(Boolean);
    if (qs.length) return { a: Math.min(...qs.map(q => q.s)), b: Math.max(...qs.map(q => q.e)), lb: true }; }
  return { a: startDay(r), b: endDay(r), lb: false };
}
function iePlanPct(id, D) { // % planificado al día D (por duración; con línea base si existe)
  const BL = ieBL(), walk = x => R[x].kids.length ? R[x].kids.flatMap(walk) : [x], ids = id ? walk(id) : ieLeaves().map(t => t.id);
  let s = 0, w = 0;
  ids.forEach(x => { const t = R[x].t; if (t.milestone) return; const ww = R[x].w || 0; w += ww; const q = BL && BL[x];
    if (q) { const es = wi(snap(q.s)), ef = wi(q.e + 1); s += ww * (ef > es ? clamp((wi(D + 1) - es) / (ef - es), 0, 1) : (wi(D + 1) > es ? 1 : 0)); } else s += ww * planFrac(t, D); });
  return w ? s / w * 100 : 0;
}
function ieRealPct(D) { const ls = ieLeaves().filter(t => !t.milestone); const w = ls.reduce((s, t) => s + R[t.id].w, 0); return w ? ls.reduce((s, t) => s + R[t.id].w * progAt(t, D), 0) / w : 0; }
function ieCtx() {
  const cut = cutDay(), o = dProj(cut), E = evmCalc(cut, 'cpi', 'm'), planNow = iePlanPct(null, cut), realNow = ieRealPct(cut);
  return { cut, o, E, planNow, realNow, cur: P.currency || '$' };
}

/* ---------- gráficos SVG (colores fijos para exportar) ---------- */
function ieAxisDates(a, b, x0, x1, y, H) {
  const span = Math.max(1, b - a), px = d => x0 + (d - a) / span * (x1 - x0); let s = '';
  const months = []; for (let m = dayOf(ymd(a)[0], ymd(a)[1], 1); m <= b; m = unitNext(m, 'month')) if (m >= a) months.push(m);
  const step = Math.max(1, Math.ceil(months.length / 10));
  months.forEach((m, i) => { const x = px(m); s += `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + H}" stroke="${IE_C.grid}"/>`;
    if (i % step === 0) s += `<text x="${x + 2}" y="${y + H + 13}" font-size="10" fill="${IE_C.mut}">${MONTHS[ymd(m)[1]]} ${String(ymd(m)[0]).slice(2)}</text>`; });
  return { s, px };
}
function ieSvgS(C) { // curva S: % planificado (línea base o programa) vs. % real
  const W = 680, H = 270, x0 = 44, x1 = W - 14, y0 = 16, h = H - 62;
  const ls = ieLeaves(); if (!ls.length) return null;
  let a = Infinity, b = -Infinity; ls.forEach(t => { const r = R[t.id]; a = Math.min(a, startDay(r)); b = Math.max(b, endDay(r)); ieRecDays(t).forEach(d => { a = Math.min(a, d); b = Math.max(b, d); }); });
  const BL = ieBL(); if (BL) Object.values(BL).forEach(q => { a = Math.min(a, q.s); b = Math.max(b, q.e); });
  a -= 1; b = Math.max(b, Math.min(C.cut, b + 30)); const st = Math.max(1, Math.ceil((b - a) / 140)), days = []; for (let d = a; d < b; d += st) days.push(d); days.push(b);
  if (C.cut > a && C.cut < b && !days.includes(C.cut)) { days.push(C.cut); days.sort((p, q) => p - q); }
  const ax = ieAxisDates(a, b, x0, x1, y0, h), py = v => y0 + h - clamp(v, 0, 100) / 100 * h;
  const line = (f, c, dash, lim) => { const pts = days.filter(d => lim == null || d <= lim).map(d => `${ax.px(d).toFixed(1)},${py(f(d)).toFixed(1)}`); return pts.length > 1 ? `<polyline fill="none" stroke="${c}" stroke-width="2.4" ${dash ? 'stroke-dasharray="6 4"' : ''} points="${pts.join(' ')}"/>` : ''; };
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Arial,Helvetica,sans-serif"><rect width="${W}" height="${H}" fill="#fff"/>`;
  [0, 25, 50, 75, 100].forEach(v => { s += `<line x1="${x0}" y1="${py(v)}" x2="${x1}" y2="${py(v)}" stroke="${IE_C.grid}"/><text x="${x0 - 6}" y="${py(v) + 4}" font-size="10" text-anchor="end" fill="${IE_C.mut}">${v}%</text>`; });
  s += ax.s;
  s += line(d => iePlanPct(null, d), BL ? IE_C.base : IE_C.plan, !!BL);
  if (BL) { const pv = d => { const ls2 = ieLeaves().filter(t => !t.milestone), w = ls2.reduce((q, t) => q + R[t.id].w, 0); return w ? ls2.reduce((q, t) => q + R[t.id].w * planFrac(t, d), 0) / w * 100 : 0; }; s += line(pv, IE_C.plan); }
  s += line(d => ieRealPct(d), IE_C.real, false, C.cut);
  if (C.cut >= a && C.cut <= b) { const x = ax.px(C.cut); s += `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y0 + h}" stroke="${IE_C.cut}" stroke-dasharray="3 3"/><text x="${x + 3}" y="${y0 + 10}" font-size="10" fill="${IE_C.cut}">Corte ${fmtD(C.cut)}</text>`; }
  const leg = [[BL ? 'Planificado (línea base)' : 'Planificado', BL ? IE_C.base : IE_C.plan, BL], ...(BL ? [['Programa vigente', IE_C.plan]] : []), ['Ejecutado (real)', IE_C.real]];
  let lx = x0; leg.forEach(([l, c, d]) => { s += `<line x1="${lx}" y1="${H - 12}" x2="${lx + 22}" y2="${H - 12}" stroke="${c}" stroke-width="2.4" ${d ? 'stroke-dasharray="6 4"' : ''}/><text x="${lx + 27}" y="${H - 8}" font-size="11" fill="${IE_C.txt}">${esc(l)}</text>`; lx += 40 + l.length * 6; });
  return { svg: s + '</svg>', w: W, h: H };
}
function ieSvgGantt(C) { // barras planificado vs. ejecutado por fase (y tareas si son pocas)
  const roots = T().filter(t => !t.parent); if (!roots.length) return null;
  const rows = []; roots.forEach(t => { rows.push([t, 0]); if (T().length <= 32) R[t.id].kids.forEach(k => rows.push([R[k].t, 1])); });
  const W = 680, lw = 190, x0 = lw + 6, x1 = W - 12, rh = 22, y0 = 8, H = y0 + rows.length * rh + 44;
  let a = Infinity, b = -Infinity; const D = rows.map(([t]) => { const p = iePlanDates(t.id), r = R[t.id], re = ieReal(t.id, C.cut); a = Math.min(a, p.a, startDay(r), re.a ?? Infinity); b = Math.max(b, p.b, endDay(r), re.b ?? -Infinity); return { p, r, re }; });
  a -= 2; b += 2; const ax = ieAxisDates(a, b, x0, x1, y0, rows.length * rh);
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Arial,Helvetica,sans-serif"><rect width="${W}" height="${H}" fill="#fff"/>` + ax.s;
  rows.forEach(([t, l], i) => { const y = y0 + i * rh, { p, r, re } = D[i], nm = (R[t.id].wbs + ' ' + t.name).slice(0, 34);
    if (i % 2) s += `<rect x="0" y="${y}" width="${W}" height="${rh}" fill="#f8fafc" opacity=".7"/>`;
    s += `<text x="${4 + l * 12}" y="${y + 15}" font-size="${l ? 10 : 11}" font-weight="${l ? 400 : 700}" fill="${IE_C.txt}">${esc(nm)}</text>`;
    const xa = ax.px(p.a), xb = ax.px(p.b + 1); s += `<rect x="${xa}" y="${y + 4}" width="${Math.max(2, xb - xa)}" height="6" rx="2" fill="${p.lb ? IE_C.base : IE_C.plan}"/>`;
    const ca = ax.px(startDay(r)), cb = ax.px(endDay(r) + 1), late = re.prog < 99.5 && endDay(r) < C.cut, col = late ? IE_C.late : IE_C.real;
    s += `<rect x="${ca}" y="${y + 12}" width="${Math.max(2, cb - ca)}" height="7" rx="2" fill="${col}" opacity=".28"/><rect x="${ca}" y="${y + 12}" width="${Math.max(re.prog > 0 ? 2 : 0, (cb - ca) * re.prog / 100)}" height="7" rx="2" fill="${col}"/>`;
    s += `<text x="${Math.min(cb + 4, x1 - 26)}" y="${y + 19}" font-size="9" fill="${IE_C.mut}">${Math.round(re.prog)}%</text>`; });
  if (C.cut >= a && C.cut <= b) { const x = ax.px(C.cut + 1); s += `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y0 + rows.length * rh}" stroke="${IE_C.cut}" stroke-dasharray="3 3"/>`; }
  const ly = H - 12; s += `<rect x="${x0}" y="${ly - 7}" width="22" height="6" fill="${ieBL() ? IE_C.base : IE_C.plan}"/><text x="${x0 + 27}" y="${ly}" font-size="11" fill="${IE_C.txt}">Planificado${ieBL() ? ' (línea base)' : ''}</text>
    <rect x="${x0 + 180}" y="${ly - 7}" width="22" height="7" fill="${IE_C.real}"/><text x="${x0 + 207}" y="${ly}" font-size="11" fill="${IE_C.txt}">Programa vigente y avance real</text>
    <rect x="${x0 + 400}" y="${ly - 7}" width="22" height="7" fill="${IE_C.late}"/><text x="${x0 + 427}" y="${ly}" font-size="11" fill="${IE_C.txt}">Atrasada al corte</text>`;
  return { svg: s + '</svg>', w: W, h: H };
}
function ieSvgCost(C) { // BAC, EV y AC por categoría
  const k = C.E.tot; if (!(k.bac > 0) && !(k.ac > 0)) return null;
  const cats = COSTC.filter(([c]) => k.cat[c].bac || k.cat[c].ac), W = 680, lw = 150, x0 = lw, x1 = W - 90, rh = 40, y0 = 8, H = y0 + cats.length * rh + 30;
  const mx = Math.max(1, ...cats.flatMap(([c]) => [k.cat[c].bac, k.cat[c].ev, k.cat[c].ac]));
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Arial,Helvetica,sans-serif"><rect width="${W}" height="${H}" fill="#fff"/>`;
  cats.forEach(([c, l], i) => { const y = y0 + i * rh, v = k.cat[c]; s += `<text x="4" y="${y + 22}" font-size="11" fill="${IE_C.txt}">${esc(l)}</text>`;
    [['bac', IE_C.bac], ['ev', IE_C.ev], ['ac', IE_C.ac]].forEach(([f, col], j) => { const w = v[f] / mx * (x1 - x0); s += `<rect x="${x0}" y="${y + 4 + j * 11}" width="${Math.max(v[f] ? 1 : 0, w)}" height="9" fill="${col}"/><text x="${x0 + w + 4}" y="${y + 12 + j * 11}" font-size="9" fill="${IE_C.mut}">${mAx(v[f])}</text>`; }); });
  const ly = H - 10; [['Presupuesto (BAC)', IE_C.bac], ['Valor ganado (EV)', IE_C.ev], ['Costo real (AC)', IE_C.ac]].forEach(([l, c], j) => { const x = x0 + j * 150; s += `<rect x="${x}" y="${ly - 8}" width="12" height="9" fill="${c}"/><text x="${x + 17}" y="${ly}" font-size="11" fill="${IE_C.txt}">${l}</text>`; });
  return { svg: s + '</svg>', w: W, h: H };
}

/* ---------- contenido automático de cada sección (HTML simple, sirve para pantalla, PDF y Word) ---------- */
const ieTbl = (head, rows, opt = {}) => rows.length ? `<table class="ie-t"><thead><tr>${head.map(h => `<th${/^\d/.test(h[1] || '') ? ` data-w="${h[1]}"` : ''}${h[2] ? ' class="num"' : ''}>${esc(h[0])}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr${r.cls ? ` class="${r.cls}"` : ''}>${r.map((c, i) => `<td${head[i] && head[i][2] ? ' class="num"' : ''}>${c ?? ''}</td>`).join('')}</tr>`).join('')}</tbody></table>` : `<p class="ie-mut">${opt.empty || 'Sin datos registrados.'}</p>`;
const ieFig = (k, cap) => `<div class="ie-fig" data-fig="${k}"></div><p class="ie-cap">${esc(cap)}</p>`;
const ieBadge = (s) => { const l = rkLv(s); return s ? `<span style="background-color:${l[4]};color:#ffffff;font-weight:bold">&nbsp;${s} ${l[1]}&nbsp;</span>` : '—'; };
function ieAuto(type, C) {
  const pc = v => dPct(v), m = v => esc(money(v)), dt = d => d == null ? '—' : fmtD(d);
  if (type === 'tec') {
    const roots = T().filter(t => !t.parent), rows = roots.map(t => { const r = R[t.id], re = ieReal(t.id, C.cut), pl = iePlanPct(t.id, C.cut);
      return [esc(r.wbs + ' ' + t.name), r.cnt, r.done, pc(pl), pc(re.prog), r.qp ? fmtQ(r.qp) + ' ' + esc(r.unit === '*' ? '' : r.unit) : '—', r.qp ? fmtQ(r.qe) : '—', r.qp ? pc(r.qe / r.qp * 100) : '—']; });
    const tot = ['Total del proyecto', roots.reduce((s, t) => s + R[t.id].cnt, 0), roots.reduce((s, t) => s + R[t.id].done, 0), pc(C.planNow), pc(C.realNow), '', '', '']; tot.cls = 'tot';
    const ms = T().filter(t => t.milestone);
    return `<p>Al corte del <b>${fmtL(C.cut)}</b> el avance físico del proyecto es de <b>${pc(C.realNow)}</b> frente a un <b>${pc(C.planNow)}</b> planificado${ieBL() ? ' según la línea base' : ''}. Se han terminado ${C.o.leaves.filter(t => t.progress >= 100).length} de ${C.o.leaves.length} actividades.</p>
      <h4>Avance físico y cantidades por fase</h4>${ieTbl([['Fase', '28'], ['Actividades', '', 1], ['Terminadas', '', 1], ['Avance plan', '', 1], ['Avance real', '', 1], ['Cant. programada', '', 1], ['Cant. ejecutada', '', 1], ['% cant.', '', 1]], [...rows, tot])}
      ${ms.length ? `<h4>Hitos</h4>${ieTbl([['Hito', '46'], ['Fecha planificada'], ['Fecha programada'], ['Estado']], ms.map(t => { const p = iePlanDates(t.id); return [esc(t.name), dt(p.a), dt(startDay(R[t.id])), t.progress >= 100 ? 'Cumplido' : startDay(R[t.id]) < C.cut ? '<b style="color:#dc2626">Vencido</b>' : 'Pendiente']; }))}` : ''}`;
  }
  if (type === 'eco') {
    const k = C.E.tot, X = C.E.X;
    if (!(k.bac > 0) && !(k.ac > 0) && !(k.fac > 0)) return '<p class="ie-mut">No hay presupuesto ni costos registrados en el módulo Costos.</p>';
    const ind = [['Presupuesto (BAC)', m(k.bac)], ['Valor planificado al corte (PV)', m(k.pv)], ['Valor ganado (EV)', m(k.ev)], ['Costo real (AC)', m(k.ac)],
      ['Variación de costo (CV = EV − AC)', m(X.cv)], ['Variación de cronograma (SV = EV − PV)', m(X.sv)], ['Índice de desempeño de costo (CPI)', fIdx(X.cpi)], ['Índice de desempeño de cronograma (SPI)', fIdx(X.spi)],
      ['Costo estimado al terminar (EAC)', m(C.E.eac)], ['Costo por ejecutar (ETC)', m(C.E.etc)], ['Variación al terminar (VAC)', m(C.E.vac)], ['Facturación (cobros al corte)', m(k.fac)], ['Resultado (facturación − AC)', m(k.res)]];
    const cats = COSTC.filter(([c]) => k.cat[c].bac || k.cat[c].ac).map(([c, l]) => { const v = k.cat[c]; return [esc(l), m(v.bac), m(v.ev), m(v.ac), m(v.ev - v.ac), fIdx(v.ac ? v.ev / v.ac : null)]; });
    const tot = ['Total', m(k.bac), m(k.ev), m(k.ac), m(k.ev - k.ac), fIdx(X.cpi)]; tot.cls = 'tot';
    return `${cvRead(C.E).map(x => `<p>${ieClrs(x)}</p>`).join('')}
      <h4>Indicadores de valor ganado al ${fmtL(C.cut)}</h4>${ieTbl([['Indicador', '60'], ['Valor', '40', 1]], ind)}
      <h4>Costos por categoría</h4>${ieTbl([['Categoría', '30'], ['BAC', '', 1], ['EV', '', 1], ['AC', '', 1], ['CV', '', 1], ['CPI', '', 1]], [...cats, tot])}
      ${ieFig('cost', 'Presupuesto, valor ganado y costo real por categoría')}`;
  }
  if (type === 'seg') {
    const roots = T().filter(t => !t.parent), BL = ieBL();
    const rows = roots.map(t => { const p = iePlanDates(t.id), r = R[t.id], re = ieReal(t.id, C.cut), pl = iePlanPct(t.id, C.cut), dv = re.prog - pl, vf = wi(endDay(r)) - wi(p.b);
      return [esc(r.wbs + ' ' + t.name), dt(p.a), dt(p.b), dt(re.a), re.done ? dt(re.b) : dt(endDay(r)) + (re.prog < 100 ? '*' : ''), pc(pl), pc(re.prog), `<span style="color:${dv < -0.5 ? '#dc2626' : '#059669'}">${dv > 0 ? '+' : ''}${(Math.round(dv * 10) / 10).toLocaleString('es-CO')}</span>`, vf ? `<span style="color:${vf > 0 ? '#dc2626' : '#059669'}">${vf > 0 ? '+' : ''}${vf}</span>` : '0']; });
    const late = C.o.late.slice().sort((x, y) => endDay(R[x.id]) - endDay(R[y.id])).slice(0, 15).map(t => [esc(R[t.id].wbs), esc(t.name), dt(endDay(R[t.id])), pc(t.progress), wi(C.cut) - wi(endDay(R[t.id]))]);
    const dvT = C.realNow - C.planNow, fin = C.o.fin;
    return `<p>A la fecha de corte la ejecución ${Math.abs(dvT) < 0.5 ? 'va de acuerdo con' : dvT < 0 ? `presenta un <b style="color:#dc2626">atraso de ${(Math.round(-dvT * 10) / 10).toLocaleString('es-CO')} puntos porcentuales</b> respecto a` : `está <b style="color:#059669">adelantada ${(Math.round(dvT * 10) / 10).toLocaleString('es-CO')} puntos porcentuales</b> respecto a`} la planificación${BL ? ' (línea base)' : ''}.
      Fin programado: <b>${fmtL(C.o.b)}</b>${C.o.blEnd != null ? ` · fin de la línea base: <b>${fmtL(C.o.blEnd)}</b>${C.o.varE ? ` (${C.o.varE > 0 ? '+' : ''}${C.o.varE} días laborables)` : ''}` : ''}${fin != null && fin !== C.o.b ? ` · fin pronosticado según el ritmo actual: <b>${fmtL(fin)}</b>` : ''}. Actividades atrasadas: <b>${C.o.late.length}</b>.</p>
      ${ieFig('scurve', 'Curva S: avance planificado frente al avance real acumulado')}
      <h4>Planificación frente a ejecución por fase</h4>${ieTbl([['Fase', '24'], [BL ? 'Inicio LB' : 'Inicio plan'], [BL ? 'Fin LB' : 'Fin plan'], ['Inicio real'], ['Fin real / prog.'], ['Avance plan', '', 1], ['Avance real', '', 1], ['Desv. (pp)', '', 1], ['Var. fin (días)', '', 1]], rows)}
      <p class="ie-note">* Actividad en curso: fecha de fin del programa vigente. Var. fin = días laborables entre el fin programado y el planificado (positivo = después).</p>
      ${ieFig('gantt', 'Cronograma comparativo: planificado frente a programa vigente y avance real')}
      ${late.length ? `<h4>Actividades atrasadas al corte</h4>${ieTbl([['EDT', '8'], ['Actividad', '48'], ['Fin programado'], ['Avance', '', 1], ['Días de atraso', '', 1]], late)}` : ''}`;
  }
  if (type === 'per') {
    const M = {};
    T().forEach(t => { if (R[t.id].kids.length) return; ((t.rec || {}).pe || []).forEach(x => { const k = x.c; if (!k) return; const r = R[t.id];
      const o = M[k] = M[k] || { c: k, a: x.a, n: catName('pe', k, x.n), d: (catFind('pe', k) || {}).d || '', ph: new Set(), n2: 0, a0: Infinity, b0: -Infinity, f: [] };
      o.ph.add(phaseOf(t).name); o.n2++; o.a0 = Math.min(o.a0, startDay(r)); o.b0 = Math.max(o.b0, endDay(r)); o.f.push(+x.f || 100); }); });
    const L = Object.values(M).sort((p, q) => RC_PE.findIndex(g => g[0] === p.a) - RC_PE.findIndex(g => g[0] === q.a) || p.c.localeCompare(q.c));
    return `${ieTbl([['Código', '9'], ['Nombre', '19'], ['Rol', '10'], ['Cargo / especialidad', '17'], ['Fases', '15'], ['Activ.', '7', 1], ['Período', '14'], ['Dedic.', '9', 1]],
      L.map(o => [esc(o.c), esc(o.n), esc(rkL(RC_PE, o.a)), esc(o.d), esc([...o.ph].join(', ')), o.n2, `${fmtD(o.a0)} – ${fmtD(o.b0)}`, Math.round(o.f.reduce((s, x) => s + x, 0) / o.f.length) + '%']),
      { empty: 'No hay personal asignado a las actividades (detalle de la tarea → Recursos).' })}`;
  }
  if (type === 'rsk' || type === 'rsg') {
    const RK = rkDB(), its = RK.items;
    if (!its.length) return '<p class="ie-mut">No hay riesgos registrados en el módulo Riesgos.</p>';
    if (type === 'rsk') {
      const thr = its.filter(it => it.type !== 'o'), cnt = l => thr.filter(it => rkAct(it) && rkLv(rkSc(it, 'res'))[0] === l).length;
      const mat = w => { let h = `<table class="ie-t ie-mat"><tbody>`; for (let p = 5; p >= 1; p--) { h += `<tr><th>${p} · ${esc(rkL(RK_P, p))}</th>`; for (let i = 1; i <= 5; i++) { const n = thr.filter(it => rkAct(it) || w === 'inh').filter(it => { const [pp, ii] = rkPI(it, w); return pp === p && ii === i; }).length; h += `<td style="background-color:${rkLv(p * i)[4]};color:#ffffff;text-align:center;font-weight:bold">${n || ''}</td>`; } h += '</tr>'; }
        return h + `<tr><th>P \\ I</th>${[1, 2, 3, 4, 5].map(i => `<th>${i} · ${esc(rkL(RK_I, i))}</th>`).join('')}</tr></tbody></table>`; };
      const rows = its.slice().sort((x, y) => rkSc(y, 'res') - rkSc(x, 'res')).map(it => [esc(it.code), esc(it.name) + (it.cause ? `<br><span class="ie-mut">Causa: ${esc(it.cause)}</span>` : ''), it.type === 'o' ? 'Oportunidad' : 'Amenaza', esc(rkL(RK_CAT, it.cat)), ieBadge(rkSc(it, 'inh')), ieBadge(rkSc(it, 'res')), esc(rkL(RK_TR, it.tr || '')), esc(it.owner || '—'), esc(rkL(RK_ST, it.st || 'id'))]);
      return `<p>Se han identificado <b>${its.length}</b> riesgos (${thr.length} amenazas y ${its.length - thr.length} oportunidades), valorados con la matriz de probabilidad e impacto 5×5 según ISO 31000. Amenazas activas por nivel residual: <b>${cnt('E')}</b> extremas, <b>${cnt('A')}</b> altas, <b>${cnt('M')}</b> moderadas y <b>${cnt('B')}</b> bajas; nivel aceptable definido: ${RK.ap}.</p>
        <h4>Matriz de riesgo inherente (amenazas)</h4>${mat('inh')}<h4>Matriz de riesgo residual (amenazas activas)</h4>${mat('res')}
        <h4>Registro de riesgos</h4>${ieTbl([['Código', '7'], ['Riesgo', '27'], ['Tipo', '9'], ['Categoría', '11'], ['Inherente', '10'], ['Residual', '10'], ['Tratamiento', '11'], ['Responsable', '8'], ['Estado', '7']], rows)}`;
    }
    const k = rkSum(its.map(it => ({ it, p: P })), C.cut), acts = [], revs = [];
    its.forEach(it => { (it.acts || []).forEach(a => acts.push({ it, a })); (it.rv || []).forEach(v => revs.push({ it, v })); });
    const done = acts.filter(x => x.a.st === 'h').length, mat = its.filter(it => it.st === 'ma').length, closed = its.filter(it => it.st === 'ce').length;
    const ar = acts.sort((x, y) => (x.a.d ?? 1e9) - (y.a.d ?? 1e9)).map(({ it, a }) => [esc(it.code), esc(a.a || ''), esc(a.r || '—'), a.d != null ? fmtD(a.d) : '—', +a.c ? m(+a.c) : '—', a.st !== 'h' && a.st !== 'x' && a.d != null && a.d < C.cut ? '<b style="color:#dc2626">Vencida</b>' : esc(rkL(RK_AS, a.st || 'p'))]);
    const rr = revs.sort((x, y) => (y.v.d || 0) - (x.v.d || 0)).slice(0, 25).map(({ it, v }) => [v.d != null ? fmtD(v.d) : '—', esc(it.code), v.p && v.i ? `${v.p}×${v.i}` : '—', v.p && v.i ? ieBadge(v.p * v.i) : '—', esc(rkL(RK_ST, v.st || '')), esc(v.n || '')]);
    return `<p>Acciones de tratamiento: <b>${acts.length}</b> (${done} hechas, <b style="color:${k.lateA ? '#dc2626' : 'inherit'}">${k.lateA} vencidas</b>). Riesgos fuera del nivel aceptable: <b>${k.over}</b> · materializados: <b>${mat}</b> · cerrados: <b>${closed}</b> · revisiones vencidas: <b>${k.revL}</b>.</p>
      <h4>Acciones de tratamiento</h4>${ieTbl([['Riesgo', '8'], ['Acción', '40'], ['Responsable'], ['Fecha'], ['Costo', '', 1], ['Estado']], ar, { empty: 'No hay acciones de tratamiento registradas.' })}
      <h4>Historial de revisiones</h4>${ieTbl([['Fecha', '10'], ['Riesgo', '8'], ['P×I'], ['Nivel'], ['Estado'], ['Observación', '40']], rr, { empty: 'No hay revisiones registradas.' })}`;
  }
  return '';
}

/* ---------- borradores de texto a partir de los datos ---------- */
function ieDraft(k, C) {
  const roots = T().filter(t => !t.parent), ctx = rkDB().ctx || {}, li = a => `<ul>${a.map(x => `<li>${x}</li>`).join('')}</ul>`, cv = ieDB().cv;
  const para = s => String(s || '').split(/\n+/).filter(Boolean).map(x => `<p>${esc(x)}</p>`).join('');
  if (k === 'intro') return `<p>El presente informe ejecutivo resume el desarrollo del proyecto <b>${esc(cv.tit || P.name)}</b>${cv.cli ? `, ejecutado para <b>${esc(cv.cli)}</b>` : ''}${cv.loc ? ` en ${esc(cv.loc)}` : ''}, con corte al ${fmtL(C.cut)}.</p><p>Se presentan los objetivos, el alcance y la metodología, los resultados técnicos y económicos, el seguimiento de la ejecución frente a lo planificado, el personal clave y la gestión de los riesgos.</p>`;
  if (k === 'obj') return ctx.obj ? para(ctx.obj) : `<h4>Objetivo general</h4><p>[Describa el objetivo general del proyecto]</p><h4>Objetivos específicos</h4>${li(roots.map(t => `Ejecutar la fase de ${esc(t.name.toLowerCase())}.`))}`;
  if (k === 'alc') return (ctx.alc ? para(ctx.alc) : '<p>El alcance del proyecto comprende las siguientes fases y actividades:</p>') + li(roots.map(t => `<b>${esc(t.name)}</b>: ${R[t.id].cnt} actividades${R[t.id].qp && R[t.id].unit !== '*' ? `, ${fmtQ(R[t.id].qp)} ${esc(R[t.id].unit)} programados` : ''}.`));
  if (k === 'met') return `<p>El proyecto se desarrolló en ${roots.length} fases, programadas con método de ruta crítica (CPM) y controladas mediante registros de avance físico, cantidades ejecutadas y valor ganado (EVM):</p>${li(roots.map(t => `<b>${esc(t.name)}</b> (${fmtD(startDay(R[t.id]))} – ${fmtD(endDay(R[t.id]))})`))}<p>La gestión de riesgos se realizó según la norma ISO 31000.</p>`;
  if (k === 'con') { const X = C.E.X; return li([`Avance físico de ${dPct(C.realNow)} frente a ${dPct(C.planNow)} planificado al ${fmtL(C.cut)}.`, ...(X.spi != null ? [`Desempeño de cronograma (SPI) ${fIdx(X.spi)} y de costo (CPI) ${fIdx(X.cpi)}.`] : []), `${C.o.late.length} actividades atrasadas al corte.`, '[Agregue las conclusiones y recomendaciones]']); }
  return '';
}

/* ---------- pantalla ---------- */
const IE_TB = [ // [comando, etiqueta, título, valor]
  ['undo', '↶', 'Deshacer (Ctrl+Z)'], ['redo', '↷', 'Rehacer (Ctrl+Y)'], '|',
  ['bold', '<b>N</b>', 'Negrita (Ctrl+B)'], ['italic', '<i>K</i>', 'Cursiva (Ctrl+I)'], ['underline', '<u>S</u>', 'Subrayado (Ctrl+U)'], ['strikeThrough', '<s>T</s>', 'Tachado'],
  ['superscript', 'x²', 'Superíndice'], ['subscript', 'x₂', 'Subíndice'], '|',
  ['insertUnorderedList', '• ≡', 'Viñetas'], ['insertOrderedList', '1. ≡', 'Numeración'], ['outdent', '⇤', 'Disminuir sangría'], ['indent', '⇥', 'Aumentar sangría'], '|',
  ['justifyLeft', '⯇≡', 'Alinear a la izquierda'], ['justifyCenter', '≡', 'Centrar'], ['justifyRight', '≡⯈', 'Alinear a la derecha'], ['justifyFull', '☰', 'Justificar'], '|',
  ['table', '▦', 'Insertar tabla'], ['link', '🔗', 'Insertar enlace'], ['removeFormat', 'T̸', 'Quitar formato']
];
function ieToolbar() {
  return `<div class="ie-tb" id="ieTb">
    <select class="in ie-blk" data-iecmd="formatBlock" title="Estilo de párrafo"><option value="p">Normal</option><option value="h3">Título</option><option value="h4">Subtítulo</option><option value="blockquote">Cita / sangría</option></select>
    <select class="in ie-sz" data-iecmd="fontSize" title="Tamaño de letra"><option value="">Tamaño</option>${[[1, 8], [2, 10], [3, 12], [4, 14], [5, 18], [6, 24], [7, 32]].map(([v, p]) => `<option value="${v}">${p} pt</option>`).join('')}</select>
    ${IE_TB.map(b => b === '|' ? '<i class="ie-sep"></i>' : `<button class="ie-b" data-iecmd="${b[0]}" title="${b[2]}">${b[1]}</button>`).join('')}
    <i class="ie-sep"></i>
    <label class="ie-b ie-col" title="Color del texto">A<input type="color" data-iecmd="foreColor" value="#dc2626"></label>
    <label class="ie-b ie-col hl" title="Resaltar">ab<input type="color" data-iecmd="hiliteColor" value="#fde047"></label>
  </div>`;
}
const ieEd = (k, ph, cls = '') => `<div class="ie-ed ${cls}" contenteditable="true" spellcheck="true" lang="es" data-iek="${k}" data-ph="${esc(ph)}">${ieDB().tx[k] || ''}</div>`;
function ieRender() {
  const F = P.report;
  const head = `<div class="rhead"><h2>Informes</h2>
      <div class="seg"><button data-kind="tasks">Tareas del cronograma</button><button data-kind="log">Registro de ejecución</button><button data-kind="risk">Riesgos (ISO 31000)</button><button data-kind="exec" class="on">Informe ejecutivo</button></div>
      <span class="grow"></span>${ALL() ? '' : '<button class="btn" data-iex="pdf">Exportar PDF</button><button class="btn primary" data-iex="docx">Exportar Word</button>'}</div>`;
  if (ALL()) {
    $('#main').innerHTML = `<div class="page rep ie">${head}<div class="empty" style="margin-top:20px">El informe ejecutivo se elabora por proyecto. Elija un proyecto: <select class="in" data-rproj style="width:auto;display:inline-block"><option value="">—</option>${DB.projects.map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></div></div>`;
    ieBind(); return;
  }
  const e = ieDB(), cv = e.cv, C = ieCtx(), on = ieOn();
  const side = `<aside class="ie-side"><b>Contenido del informe</b>
      <a data-iego="ie-cover" class="ie-fix">Portada</a><a data-iego="ie-toc" class="ie-fix">Tabla de contenido</a>
      ${IE_SEC.map(([k, l]) => `<label class="ie-si ${e.off[k] ? 'off' : ''}"><input type="checkbox" data-ieon="${k}" ${e.off[k] ? '' : 'checked'} title="Incluir en el informe"><a data-iego="ie-s-${k}">${e.off[k] ? '' : ieNum(k) + '. '}${l}</a>${e.tx[k] ? '<i title="Con texto">●</i>' : ''}</label>`).join('')}
      <div class="ie-cut">${cutInput()}</div>
      <p class="ie-help">Escriba en los recuadros; las tablas y gráficos se calculan con los datos del proyecto a la fecha de corte. Los textos se guardan con el proyecto.</p></aside>`;
  const cover = `<section class="ie-page ie-cover" id="ie-cover"><div class="ie-lbl">Portada</div>
      <div class="ie-logo">${cv.logo ? `<img src="${cv.logo}" alt="Logo"><button class="lnk" data-iex="logox">Quitar logo</button>` : ''}<label class="btn sm">${cv.logo ? 'Cambiar logo' : 'Agregar logo'}<input type="file" accept="image/*" data-ielogo hidden></label></div>
      <input class="ie-ttl" data-iecv="sub" value="${esc(cv.sub ?? 'INFORME EJECUTIVO')}" placeholder="INFORME EJECUTIVO">
      <input class="ie-ttl big" data-iecv="tit" value="${esc(cv.tit || '')}" placeholder="${esc(P.name)}">
      <div class="ie-lbl2">Descripción del proyecto</div>${ieEd('desc', 'Descripción breve del proyecto: objeto, ubicación, cliente y alcance general…', 'desc')}
      <div class="ie-cvg">${IE_CV.map(([k, l]) => `<label><span>${l}</span><input class="in" data-iecv="${k}" value="${esc(cv[k] || '')}"></label>`).join('')}
        <label><span>Fecha del informe</span><input class="in" type="date" data-iecv="fec" value="${esc(cv.fec || iso(todayDay()))}"></label></div></section>`;
  const toc = `<section class="ie-page" id="ie-toc"><div class="ie-lbl">Tabla de contenido</div><ol class="ie-toc">${on.map(([k, l]) => `<li><a data-iego="ie-s-${k}">${l}</a></li>`).join('')}</ol></section>`;
  const secs = on.map(([k, l, auto, ph]) => `<section class="ie-page" id="ie-s-${k}"><div class="ie-sh"><h3>${ieNum(k)}. ${l}</h3><span class="grow"></span>${ieDraft(k, C) ? `<button class="lnk" data-iedraft="${k}" title="Inserta un texto inicial con los datos del proyecto">Insertar borrador</button>` : ''}</div>
      ${ieEd(k, ph)}${auto ? `<div class="ie-auto"><div class="ie-lbl">Datos del proyecto al ${fmtD(C.cut)} · se actualizan solos</div>${ieAuto(auto, C)}</div>` : ''}</section>`).join('');
  $('#main').innerHTML = `<div class="page rep ie">${head}<div class="ie-wrap">${side}<div class="ie-main">${ieToolbar()}<div class="ie-doc" id="ieDoc">${cover}${toc}${secs}</div></div></div></div>`;
  const figs = { scurve: ieSvgS(C), gantt: ieSvgGantt(C), cost: ieSvgCost(C) };
  $$('[data-fig]').forEach(d => { const f = figs[d.dataset.fig]; if (f) d.innerHTML = f.svg; else { d.nextElementSibling?.remove(); d.remove(); } });
  ieBind();
}
function ieSaveEd(el) { const e = ieDB(), k = el.dataset.iek, v = ieClean(el.innerHTML); if ((e.tx[k] || '') === v) return; if (v) e.tx[k] = v; else delete e.tx[k]; P.updated = Date.now(); save(); }
function ieBind() {
  const m = $('#main');
  try { document.execCommand('defaultParagraphSeparator', false, 'p'); document.execCommand('styleWithCSS', false, false); } catch (x) { }
  m.onchange = ev => { const el = ev.target;
    if (el.hasAttribute('data-rproj')) { if (el.value) openProject(el.value); return; }
    if (onCutChange(ev)) return;
    if (el.dataset.iecv) { ieDB().cv[el.dataset.iecv] = el.value; P.updated = Date.now(); save(); return; }
    if (el.dataset.ieon) { const e = ieDB(); if (el.checked) delete e.off[el.dataset.ieon]; else e.off[el.dataset.ieon] = true; save(); return ieRender(); }
    if (el.hasAttribute('data-ielogo') && el.files[0]) return ieLogo(el.files[0]);
    if (el.dataset.iecmd) { ieRestore(); document.execCommand(el.dataset.iecmd, false, el.value); if (el.tagName === 'SELECT' && el.dataset.iecmd === 'fontSize') el.value = ''; ieAfterCmd(); } };
  if (!m._ieFi) m._ieFi = 1, m.addEventListener('focusin', ev => { const el = ev.target.closest && ev.target.closest('[data-iek]'); if (el && !el.innerHTML.trim()) setTimeout(() => { try { document.execCommand('formatBlock', false, 'p'); } catch (x) { } }, 0); });
  m.oninput = ev => { const el = ev.target.closest && ev.target.closest('[data-iek]'); if (el) { clearTimeout(el._t); el._t = setTimeout(() => ieSaveEd(el), 500); } };
  if (!m._ieFo) m._ieFo = 1, m.addEventListener('focusout', ev => { const el = ev.target.closest && ev.target.closest('[data-iek]'); if (el) { clearTimeout(el._t); ieSaveEd(el); } });
  m.onpaste = ev => { const el = ev.target.closest && ev.target.closest('[data-iek]'); if (!el) return; ev.preventDefault();
    const h = ev.clipboardData.getData('text/html'), t = ev.clipboardData.getData('text/plain');
    if (h) document.execCommand('insertHTML', false, ieClean(h.replace(/<!--\[if[\s\S]*?endif\]-->/gi, '').replace(/<o:p>[\s\S]*?<\/o:p>/gi, '')));
    else document.execCommand('insertHTML', false, String(t).split(/\r?\n\r?\n/).map(p => `<p>${esc(p).replace(/\r?\n/g, '<br>')}</p>`).join('')); };
  document.onselectionchange = () => { const s = getSelection(); if (s.rangeCount && s.anchorNode && s.anchorNode.parentElement && s.anchorNode.parentElement.closest('#ieDoc [data-iek]')) IE_RANGE = s.getRangeAt(0).cloneRange(); };
  m.onmousedown = ev => { if (ev.target.closest('.ie-b') && !ev.target.closest('.ie-col')) ev.preventDefault(); };   // no perder la selección del editor
  m.onkeydown = ev => { const el = ev.target.closest && ev.target.closest('[data-iek]'); if (!el) return; ev.stopPropagation();
    if (ev.key === 'Tab') { ev.preventDefault(); document.execCommand(ev.shiftKey ? 'outdent' : 'indent'); } };
  m.onclick = ev => {
    const k = ev.target.closest('[data-kind]'); if (k) { if (k.dataset.kind === 'exec') return; P.report.kind = k.dataset.kind; P.report.group = ''; P.report.sort = ''; save(); return renderReports(); }
    if (ev.target.closest('[data-cutreset]')) { P.cut = null; save(); return render(); }
    const g = ev.target.closest('[data-iego]'); if (g) { ev.preventDefault(); const t = document.getElementById(g.dataset.iego); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    const d = ev.target.closest('[data-iedraft]'); if (d) { const kk = d.dataset.iedraft, ed = $(`[data-iek="${kk}"]`), html = ieDraft(kk, ieCtx());
      ed.focus(); const s = getSelection(); s.selectAllChildren(ed); s.collapseToEnd(); document.execCommand('insertHTML', false, html); ieSaveEd(ed); return; }
    const b = ev.target.closest('button[data-iecmd]'); if (b) { const c = b.dataset.iecmd; ieRestore();
      if (c === 'table') return ieTableDlg(); if (c === 'link') return ieLinkDlg();
      document.execCommand(c, false, null); return ieAfterCmd(); }
    const x = ev.target.closest('[data-iex]'); if (x) { const a = x.dataset.iex;
      if (a === 'logox') { delete ieDB().cv.logo; save(); return ieRender(); }
      if (a === 'pdf') return iePDF(); if (a === 'docx') return ieDOCX(); }
  };
}
function ieRestore() { if (!IE_RANGE) return false; const ed = IE_RANGE.startContainer.parentElement && IE_RANGE.startContainer.parentElement.closest('[data-iek]') || (IE_RANGE.startContainer.closest && IE_RANGE.startContainer.closest('[data-iek]')); if (!ed || !document.body.contains(ed)) return false; ed.focus(); const s = getSelection(); s.removeAllRanges(); s.addRange(IE_RANGE); return true; }
function ieAfterCmd() { const s = getSelection(); const ed = s.anchorNode && (s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement).closest('[data-iek]'); if (ed) { clearTimeout(ed._t); ed._t = setTimeout(() => ieSaveEd(ed), 300); } }
function ieTableDlg() {
  if (!IE_RANGE) return toast('Haga clic primero en el recuadro de texto donde va la tabla');
  const r = IE_RANGE;
  modal('Insertar tabla', `<div class="two"><div class="fld"><label>Filas</label><input class="in" type="number" min="1" max="40" id="ieTr" value="3"></div><div class="fld"><label>Columnas</label><input class="in" type="number" min="1" max="10" id="ieTc" value="3"></div></div>
    <label class="chk"><input type="checkbox" id="ieTh" checked> Primera fila como encabezado</label>`, () => {
    const nr = clamp(+$('#ieTr').value || 3, 1, 40), nc = clamp(+$('#ieTc').value || 3, 1, 10), th = $('#ieTh').checked;
    const html = `<table><tbody>${Array.from({ length: nr }, (_, i) => `<tr>${Array.from({ length: nc }, () => i === 0 && th ? '<th>&nbsp;</th>' : '<td>&nbsp;</td>').join('')}</tr>`).join('')}</tbody></table><p><br></p>`;
    setTimeout(() => { IE_RANGE = r; ieRestore(); document.execCommand('insertHTML', false, html); ieAfterCmd(); }, 0); return true; }, 'Insertar');
}
function ieLinkDlg() {
  if (!IE_RANGE) return toast('Seleccione primero el texto del enlace');
  const r = IE_RANGE, txt = r.toString();
  modal('Insertar enlace', `<div class="fld"><label>Dirección (https://…)</label><input class="in" id="ieLu" placeholder="https://"></div>${txt ? '' : '<div class="fld"><label>Texto</label><input class="in" id="ieLt"></div>'}`, () => {
    let u = $('#ieLu').value.trim(); if (!u) return true; if (!/^(https?:|mailto:)/i.test(u)) u = (/@/.test(u) ? 'mailto:' : 'https://') + u; const t = txt || ($('#ieLt') && $('#ieLt').value) || u;
    setTimeout(() => { IE_RANGE = r; ieRestore(); if (txt) document.execCommand('createLink', false, u); else document.execCommand('insertHTML', false, `<a href="${esc(u)}">${esc(t)}</a>`); ieAfterCmd(); }, 0); return true; }, 'Insertar');
}
function ieLogo(file) {
  const rd = new FileReader(); rd.onload = () => { const im = new Image(); im.onload = () => { const s = Math.min(1, 480 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); ieDB().cv.logo = c.toDataURL('image/png'); P.updated = Date.now(); save(); ieRender(); }; im.onerror = () => toast('No se pudo leer la imagen'); im.src = rd.result; }; rd.readAsDataURL(file);
}

/* ---------- documento para exportar ---------- */
function ieDocHTML(figs) { // figs: {k: html de la figura}
  const e = ieDB(), cv = e.cv, C = ieCtx(), on = ieOn(), tit = cv.tit || P.name;
  const rows = IE_CV.filter(([k]) => cv[k]).map(([k, l]) => `<tr><th>${l}</th><td>${esc(cv[k])}</td></tr>`).join('') + `<tr><th>Fecha</th><td>${fmtL(toDay(cv.fec) ?? todayDay())}</td></tr><tr><th>Fecha de corte de la información</th><td>${fmtL(C.cut)}</td></tr>`;
  let h = `<div class="cover">${cv.logo ? `<p class="c-logo"><img src="${cv.logo}" data-maxw="220"></p>` : ''}<p class="c-sub">${esc(cv.sub ?? 'INFORME EJECUTIVO')}</p><h1 class="c-tit">${esc(tit)}</h1>
    ${e.tx.desc ? `<div class="c-desc">${e.tx.desc}</div>` : ''}<table class="c-tab"><tbody>${rows}</tbody></table></div>`;
  h += `<h2 class="toc-h pb">Tabla de contenido</h2><div class="toc">${on.map(([k, l]) => `<p class="toc1">${ieNum(k)}. ${esc(l)}</p>`).join('')}</div>`;
  on.forEach(([k, l, auto], i) => { h += `<h2 class="${i === 0 ? 'pb' : ''}">${ieNum(k)}. ${esc(l)}</h2>${e.tx[k] || ''}${auto ? ieAuto(auto, C) : ''}`; });
  return h.replace(/<div class="ie-fig" data-fig="(\w+)"><\/div><p class="ie-cap">([^<]*)<\/p>/g, (_, k, cap) => figs[k] ? `<p class="fig">${figs[k]}</p><p class="ie-cap">${cap}</p>` : '');
}
const IE_PCSS = `body{font:10.5pt Arial,Helvetica,sans-serif;color:#1e293b;line-height:1.4}
  h1,h2,h3,h4{color:#0f766e;page-break-after:avoid;break-after:avoid}h2{font-size:15pt;border-bottom:2px solid #0f766e;padding-bottom:3px;margin:22px 0 10px}h3{font-size:12.5pt;margin:16px 0 6px}h4{font-size:11pt;margin:14px 0 6px;color:#334155}
  .pb{page-break-before:always;break-before:page}p{margin:0 0 7px}ul,ol{margin:0 0 8px}blockquote{margin:0 0 0 28px;border:0;padding:0}
  table{border-collapse:collapse;width:100%;margin:4px 0 10px;page-break-inside:auto}tr{page-break-inside:avoid}th,td{border:1px solid #cbd5e1;padding:3px 5px;text-align:left;vertical-align:top;font-size:8.5pt}
  th{background:#e6f4f1;color:#134e4a}.num{text-align:right}tr.tot td{font-weight:bold;background:#f1f5f9}.ie-mut{color:#64748b}.ie-note{font-size:8pt;color:#64748b}
  .ie-cap{text-align:center;font-size:8.5pt;color:#64748b;font-style:italic;margin-bottom:12px}.fig{text-align:center;margin:6px 0 2px;page-break-inside:avoid}.fig svg,.fig img{max-width:100%;height:auto}
  .ie-mat th,.ie-mat td{text-align:center;width:16%}
  .cover{text-align:center;padding-top:30mm;page-break-after:always;break-after:page}.c-logo img{max-width:60mm;max-height:30mm}.c-sub{letter-spacing:3px;color:#0f766e;font-weight:bold;margin-top:18mm}
  .c-tit{font-size:24pt;color:#0f172a;margin:6mm 0 10mm}.c-desc{text-align:justify;margin:0 10mm 12mm}.c-tab{width:78%;margin:0 auto}.c-tab th{width:42%;text-align:right}.c-tab td,.c-tab th{font-size:10pt}
  .toc1{font-size:11.5pt;margin:0 0 8px;border-bottom:1px dotted #cbd5e1}
  @page{size:letter;margin:20mm 20mm 18mm;@bottom-left{content:"${'%P%'}";font:8pt Arial;color:#64748b}@bottom-right{content:"Página " counter(page) " de " counter(pages);font:8pt Arial;color:#64748b}}
  @page:first{@bottom-left{content:none}@bottom-right{content:none}}`;
function iePDF() {
  $$('[data-iek]').forEach(ieSaveEd);
  const figs = {}, C = ieCtx(); [['scurve', ieSvgS], ['gantt', ieSvgGantt], ['cost', ieSvgCost]].forEach(([k, f]) => { const x = f(C); if (x) figs[k] = x.svg; });
  const body = ieDocHTML(figs), tit = ieDB().cv.tit || P.name, f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; document.body.appendChild(f);
  const d = f.contentDocument; d.open();
  d.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(tit)} - Informe ejecutivo</title><style>${IE_PCSS.replace('%P%', esc(tit).replace(/"/g, ''))}</style></head><body>${body}</body></html>`); d.close();
  toast('En el cuadro de impresión elija «Guardar como PDF»');
  setTimeout(() => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 3000); }, 400);
}
function ieSvgPng(f) { // SVG → PNG (data URL) a doble resolución
  return new Promise(res => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = f.w * 2; c.height = f.h * 2; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/png')); };
    im.onerror = () => res(null); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(f.svg); });
}
async function ieDOCX() {
  $$('[data-iek]').forEach(ieSaveEd);
  toast('Generando documento de Word…');
  try {
    const C = ieCtx(), figs = {};
    for (const [k, fn] of [['scurve', ieSvgS], ['gantt', ieSvgGantt], ['cost', ieSvgCost]]) { const x = fn(C); if (!x) continue; const u = await ieSvgPng(x); if (u) figs[k] = `<img src="${u}" width="${x.w}" height="${x.h}">`; }
    const tit = ieDB().cv.tit || P.name, blob = ieDocx(ieDocHTML(figs), { title: tit + ' - Informe ejecutivo', footer: tit });
    download(fname('docx').replace(/\.docx$/, ' - Informe ejecutivo.docx'), blob);
  } catch (x) { console.error(x); toast('No se pudo generar el documento de Word'); }
}

/* ---------- generador .docx (Office Open XML) sin librerías ---------- */
const IE_W = 9360; // ancho útil en twips (Carta, márgenes 2,2 cm)
const xe = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
function ieHex(c) { if (!c) return null; c = String(c).trim().toLowerCase(); let m;
  if ((m = /^#([0-9a-f]{6})$/.exec(c))) return m[1].toUpperCase(); if ((m = /^#([0-9a-f]{3})$/.exec(c))) return m[1].split('').map(x => x + x).join('').toUpperCase();
  if ((m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/.exec(c))) { if (m[4] != null && +m[4] === 0) return null; return [m[1], m[2], m[3]].map(x => (+x).toString(16).padStart(2, '0')).join('').toUpperCase(); }
  const N = { black: '000000', white: 'FFFFFF', red: 'FF0000', green: '008000', blue: '0000FF', yellow: 'FFFF00', gray: '808080', grey: '808080', orange: 'FFA500', purple: '800080' }; return N[c] || null; }
const IE_FSZ = { 1: 16, 2: 20, 3: 24, 4: 28, 5: 36, 6: 48, 7: 64 }; // tamaño de <font size> en medios puntos
function ieDocx(html, meta) {
  const doc = new DOMParser().parseFromString('<body>' + html + '</body>', 'text/html'), rels = [], media = [], nums = [];
  let pid = 0;
  const rel = (type, target, ext) => { const id = 'rId' + (rels.length + 10); rels.push(`<Relationship Id="${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/${type}" Target="${xe(target)}"${ext ? ' TargetMode="External"' : ''}/>`); return id; };
  const newNum = ord => { const id = nums.length + 1; nums.push(ord ? 2 : 1); return id; };
  const rPr = c => { let s = '';
    if (c.b) s += '<w:b/><w:bCs/>'; if (c.i) s += '<w:i/><w:iCs/>'; if (c.s) s += '<w:strike/>'; if (c.color) s += `<w:color w:val="${c.color}"/>`; if (c.sz) s += `<w:sz w:val="${c.sz}"/><w:szCs w:val="${c.sz}"/>`;
    if (c.u) s += '<w:u w:val="single"/>'; if (c.bg) s += `<w:shd w:val="clear" w:color="auto" w:fill="${c.bg}"/>`; if (c.va) s += `<w:vertAlign w:val="${c.va}"/>`;
    return s ? `<w:rPr>${c.link ? '<w:rStyle w:val="Hyperlink"/>' : ''}${s}</w:rPr>` : c.link ? '<w:rPr><w:rStyle w:val="Hyperlink"/></w:rPr>' : ''; };
  const styleCtx = (el, c) => { c = Object.assign({}, c); const tg = el.tagName;
    if (tg === 'B' || tg === 'STRONG' || tg === 'TH') c.b = true; if (tg === 'I' || tg === 'EM') c.i = true; if (tg === 'U') c.u = true; if (tg === 'S' || tg === 'STRIKE' || tg === 'DEL') c.s = true;
    if (tg === 'SUP') c.va = 'superscript'; if (tg === 'SUB') c.va = 'subscript'; if (tg === 'A') c.link = true;
    if (tg === 'FONT') { const co = ieHex(el.getAttribute('color')); if (co) c.color = co; const z = IE_FSZ[el.getAttribute('size')]; if (z) c.sz = z; }
    const st = el.style; if (st) { const co = ieHex(st.color); if (co) c.color = co; const bg = ieHex(st.backgroundColor); if (bg && bg !== 'FFFFFF') c.bg = bg;
      if (/^(bold|[6-9]00)$/.test(st.fontWeight)) c.b = true; else if (/^(normal|[1-4]00)$/.test(st.fontWeight)) c.b = false; if (st.fontStyle === 'italic') c.i = true;
      const td = st.textDecorationLine || st.textDecoration || ''; if (/underline/.test(td)) c.u = true; if (/line-through/.test(td)) c.s = true;
      const fs = st.fontSize; let mm; if ((mm = /^([\d.]+)pt$/.exec(fs))) c.sz = Math.round(+mm[1] * 2); else if ((mm = /^([\d.]+)px$/.exec(fs))) c.sz = Math.round(+mm[1] * 1.5);
      else if (fs) { const kw = { 'x-small': 16, small: 20, medium: 24, large: 28, 'x-large': 36, 'xx-large': 48, 'xxx-large': 64 }[fs]; if (kw) c.sz = kw; } }
    return c; };
  const img = el => { const src = el.getAttribute('src') || '', m = /^data:image\/(png|jpe?g);base64,(.+)$/.exec(src); if (!m) return '';
    const ext = m[1] === 'png' ? 'png' : 'jpeg', n = media.length + 1, name = `image${n}.${ext}`; media.push([name, m[2]]); const id = rel('image', 'media/' + name);
    let w = +el.getAttribute('width') || 600, h = +el.getAttribute('height') || 300; const mx = +el.getAttribute('data-maxw') || 624;
    if (!el.getAttribute('width') && el.naturalWidth) { w = el.naturalWidth; h = el.naturalHeight; }
    if (src.startsWith('data:') && !el.getAttribute('width')) { try { const bin = atob(m[2].slice(0, 64)); if (ext === 'png') { const u = i => bin.charCodeAt(i); w = u(16) << 24 | u(17) << 16 | u(18) << 8 | u(19); h = u(20) << 24 | u(21) << 16 | u(22) << 8 | u(23); } } catch (x) { } }
    const sc = Math.min(1, mx / w), cx = Math.round(w * sc * 9525), cy = Math.round(h * sc * 9525); pid++;
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${pid}" name="Imagen ${pid}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${pid}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`; };
  const inline = (n, c) => { // nodo en línea → runs
    if (n.nodeType === 3) { const t = n.nodeValue.replace(/[\r\n\t]+/g, ' '); if (!t) return ''; return `<w:r>${rPr(c)}<w:t xml:space="preserve">${xe(t)}</w:t></w:r>`; }
    if (n.nodeType !== 1) return ''; const tg = n.tagName;
    if (tg === 'BR') return n.nextSibling || (n.parentElement && !/^(P|DIV|LI|H\d|TD|TH|BLOCKQUOTE)$/.test(n.parentElement.tagName)) ? '<w:r><w:br/></w:r>' : '';
    if (tg === 'IMG') return img(n);
    if (tg === 'svg' || tg === 'SVG') return '';
    const c2 = styleCtx(n, c), inner = [...n.childNodes].map(x => inline(x, c2)).join('');
    if (tg === 'A' && /^(https?:|mailto:)/i.test(n.getAttribute('href') || '')) return `<w:hyperlink r:id="${rel('hyperlink', n.getAttribute('href'), 1)}" w:history="1">${inner}</w:hyperlink>`;
    return inner; };
  const BLK = /^(P|DIV|H1|H2|H3|H4|H5|H6|UL|OL|LI|TABLE|BLOCKQUOTE|SECTION)$/;
  const para = (runs, p) => { let pp = '';
    if (p.style) pp += `<w:pStyle w:val="${p.style}"/>`; if (p.keep) pp += '<w:keepNext/>'; if (p.pb) pp += '<w:pageBreakBefore/>';
    if (p.num) pp += `<w:numPr><w:ilvl w:val="${p.num.lvl}"/><w:numId w:val="${p.num.id}"/></w:numPr>`;
    if (p.tight) pp += '<w:spacing w:before="0" w:after="0"/>'; else if (p.after != null) pp += `<w:spacing w:after="${p.after}"/>`;
    if (p.ind && !p.num) pp += `<w:ind w:left="${p.ind}"/>`; if (p.jc) pp += `<w:jc w:val="${p.jc}"/>`;
    return `<w:p>${pp ? `<w:pPr>${pp}</w:pPr>` : ''}${runs}</w:p>`; };
  const pAlign = (el, p) => { const a = (el.style && el.style.textAlign) || el.getAttribute('align') || ''; const j = { left: 'left', start: 'left', center: 'center', right: 'right', end: 'right', justify: 'both' }[a]; if (j) p.jc = j;
    const ml = el.style && parseFloat(el.style.marginLeft || el.style.paddingLeft); if (ml > 0) p.ind = (p.ind || 0) + Math.round(ml * 15); return p; };
  const blocks = (parent, p, c) => { let out = '', runs = '', first = true;
    const flush = () => { if (runs) { out += para(runs, p); runs = ''; first = false; } };
    [...parent.childNodes].forEach(n => {
      if (n.nodeType === 3) { if (n.nodeValue.trim() || runs) runs += inline(n, c); return; }
      if (n.nodeType !== 1) return; const tg = n.tagName;
      if (!BLK.test(tg)) { runs += inline(n, c); return; }
      flush();
      const cls = n.getAttribute('class') || '', pb = /\bpb\b/.test(cls);
      if (tg === 'TABLE') { out += table(n, c); return; }
      if (tg === 'UL' || tg === 'OL') { const lvl = p.num ? Math.min(8, p.num.lvl + 1) : 0, id = newNum(tg === 'OL');
        [...n.children].forEach(li => { const pl = Object.assign({}, p, { num: { id, lvl }, style: null, after: 40 });
          if (li.tagName === 'LI') out += blocks(li, pAlign(li, pl), styleCtx(li, c)) || para('', pl); else out += blocks({ childNodes: [li] }, li.tagName === 'UL' || li.tagName === 'OL' ? pl : p, c); }); return; }
      let q = Object.assign({}, p, { pb: false }); if (p.num && tg !== 'P' && tg !== 'DIV') q.num = null, q.ind = (p.ind || 0) + 720 * (p.num.lvl + 1);
      if (/^H[1-6]$/.test(tg)) { const lv = { H1: 'Title', H2: 'Heading1', H3: 'Heading2', H4: 'Heading3', H5: 'Heading3', H6: 'Heading3' }[tg]; q.style = /c-tit/.test(cls) ? 'Title' : /toc-h/.test(cls) ? 'TOCHeading' : lv; }
      if (tg === 'BLOCKQUOTE') q.ind = (q.ind || 0) + 720;
      if (/\bc-sub\b/.test(cls)) q.style = 'Subtitle'; if (/\bie-cap\b/.test(cls)) q.style = 'Caption'; if (/\btoc1\b/.test(cls)) q.style = 'TOC1'; if (/\bie-note\b|\bie-mut\b/.test(cls)) q.style = 'Note';
      if (/\b(c-logo|fig|cover|c-sub)\b/.test(cls) || /c-tit/.test(cls)) q.jc = 'center'; if (/\bc-desc\b/.test(cls)) q.jc = 'both';
      if (pb) q.pb = true; pAlign(n, q);
      const c2 = /^H[1-6]$/.test(tg) ? c : styleCtx(n, c), inner = blocks(n, q, c2);
      out += inner || (tg === 'P' || /^H/.test(tg) ? para('', q) : '');
    });
    flush(); return out; };
  const table = (tb, c) => { const trs = [...tb.querySelectorAll(':scope > tr, :scope > thead > tr, :scope > tbody > tr, :scope > tfoot > tr')]; if (!trs.length) return '';
    const ncol = Math.max(1, ...trs.map(tr => [...tr.children].reduce((s, td) => s + (+td.getAttribute('colspan') || 1), 0)));
    const hw = [...trs[0].children].map(th => +th.getAttribute('data-w') || 0), fixed = hw.reduce((s, x) => s + x, 0), free = hw.filter(x => !x).length;
    let ws = hw.length === ncol && fixed ? hw.map(x => x ? x / 100 * IE_W : (IE_W * (1 - Math.min(0.9, fixed / 100))) / Math.max(1, free)) : Array(ncol).fill(IE_W / ncol);
    const cover = /\bc-tab\b/.test(tb.getAttribute('class') || ''), tw = cover ? Math.round(IE_W * 0.8) : IE_W; ws = ws.map(w => Math.round(w * tw / ws.reduce((s, x) => s + x, 0)));
    const mat = /\bie-mat\b/.test(tb.getAttribute('class') || '');
    let x = `<w:tbl><w:tblPr><w:tblStyle w:val="TablaInforme"/><w:tblW w:w="${tw}" w:type="dxa"/>${cover ? '<w:jc w:val="center"/>' : ''}<w:tblLayout w:type="fixed"/><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="0" w:lastColumn="0" w:noHBand="1" w:noVBand="1"/></w:tblPr><w:tblGrid>${ws.map(w => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`;
    trs.forEach((tr, ri) => { const hdr = tr.parentElement.tagName === 'THEAD', tot = /\btot\b/.test(tr.getAttribute('class') || ''); let ci = 0;
      x += `<w:tr>${hdr ? '<w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>' : '<w:trPr><w:cantSplit/></w:trPr>'}`;
      [...tr.children].forEach(td => { const sp = +td.getAttribute('colspan') || 1, w = ws.slice(ci, ci + sp).reduce((s, v) => s + v, 0); ci += sp;
        const th = td.tagName === 'TH', bg = ieHex(td.style.backgroundColor) || (th ? (cover ? 'F1F5F9' : 'E6F4F1') : tot ? 'F1F5F9' : null);
        const c2 = Object.assign(styleCtx(td, c), { sz: mat || cover ? 18 : 16 }); if (tot) c2.b = true; if (th) c2.color = c2.color || '134E4A';
        const jc = /\bnum\b/.test(td.getAttribute('class') || '') ? 'right' : (mat || td.style.textAlign === 'center') ? 'center' : cover && th ? 'right' : null;
        const body = blocks(td, { tight: true, jc }, c2) || para('', { tight: true });
        x += `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${sp > 1 ? `<w:gridSpan w:val="${sp}"/>` : ''}${bg ? `<w:shd w:val="clear" w:color="auto" w:fill="${bg}"/>` : ''}<w:vAlign w:val="center"/></w:tcPr>${body}</w:tc>`; });
      while (ci < ncol) { x += `<w:tc><w:tcPr><w:tcW w:w="${ws[ci]}" w:type="dxa"/></w:tcPr>${para('', { tight: true })}</w:tc>`; ci++; }
      x += '</w:tr>'; });
    return x + '</w:tbl>' + para('', { tight: true }); };
  const body = blocks(doc.body, {}, {});
  const ftr = rel('footer', 'footer1.xml'), sty = rel('styles', 'styles.xml'), num = rel('numbering', 'numbering.xml'), set = rel('settings', 'settings.xml');
  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const document_ = `${X}<w:document ${NS}><w:body>${body}<w:sectPr><w:footerReference w:type="default" r:id="${ftr}"/><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1134" w:right="1247" w:bottom="1134" w:left="1247" w:header="567" w:footer="567" w:gutter="0"/><w:titlePg/></w:sectPr></w:body></w:document>`;
  const fld = code => `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${code} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
  const footer = `${X}<w:ftr ${NS}><w:p><w:pPr><w:pStyle w:val="Footer"/><w:tabs><w:tab w:val="right" w:pos="${IE_W}"/></w:tabs></w:pPr><w:r><w:t xml:space="preserve">${xe(meta.footer)}</w:t></w:r><w:r><w:tab/><w:t xml:space="preserve">Página </w:t></w:r>${fld('PAGE')}<w:r><w:t xml:space="preserve"> de </w:t></w:r>${fld('NUMPAGES')}</w:p></w:ftr>`;
  const sp = (id, name, ppr, rpr, extra = '') => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/>${extra}<w:qFormat/>${ppr ? `<w:pPr>${ppr}</w:pPr>` : ''}${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}</w:style>`;
  const styles = `${X}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="es-CO"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
    <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:rPr><w:color w:val="1E293B"/></w:rPr></w:style>
    ${sp('Title', 'Title', '<w:spacing w:before="240" w:after="480"/><w:jc w:val="center"/>', '<w:b/><w:color w:val="0F172A"/><w:sz w:val="48"/><w:szCs w:val="48"/>')}
    ${sp('Subtitle', 'Subtitle', '<w:spacing w:before="720" w:after="120"/><w:jc w:val="center"/>', '<w:b/><w:spacing w:val="40"/><w:color w:val="0F766E"/><w:sz w:val="24"/>')}
    ${sp('Heading1', 'heading 1', '<w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="12" w:space="2" w:color="0F766E"/></w:pBdr><w:spacing w:before="360" w:after="160"/><w:outlineLvl w:val="0"/>', '<w:b/><w:color w:val="0F766E"/><w:sz w:val="30"/><w:szCs w:val="30"/>')}
    ${sp('Heading2', 'heading 2', '<w:keepNext/><w:spacing w:before="240" w:after="100"/><w:outlineLvl w:val="1"/>', '<w:b/><w:color w:val="0F766E"/><w:sz w:val="25"/><w:szCs w:val="25"/>')}
    ${sp('Heading3', 'heading 3', '<w:keepNext/><w:spacing w:before="200" w:after="80"/><w:outlineLvl w:val="2"/>', '<w:b/><w:color w:val="334155"/><w:sz w:val="22"/><w:szCs w:val="22"/>')}
    ${sp('TOCHeading', 'TOC Heading', '<w:keepNext/><w:spacing w:before="240" w:after="240"/>', '<w:b/><w:color w:val="0F766E"/><w:sz w:val="30"/>')}
    ${sp('TOC1', 'toc 1', '<w:pBdr><w:bottom w:val="dotted" w:sz="4" w:space="1" w:color="CBD5E1"/></w:pBdr><w:spacing w:after="140"/>', '<w:sz w:val="23"/>')}
    ${sp('Caption', 'caption', '<w:spacing w:after="200"/><w:jc w:val="center"/>', '<w:i/><w:color w:val="64748B"/><w:sz w:val="17"/>')}
    ${sp('Note', 'Nota', '', '<w:color w:val="64748B"/><w:sz w:val="16"/>')}
    ${sp('Footer', 'footer', '<w:spacing w:after="0"/>', '<w:color w:val="64748B"/><w:sz w:val="16"/>')}
    <w:style w:type="character" w:styleId="Hyperlink"><w:name w:val="Hyperlink"/><w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr></w:style>
    <w:style w:type="table" w:styleId="TablaInforme"><w:name w:val="Tabla informe"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:left w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:right w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/></w:tblBorders><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style></w:styles>`;
  const lvls = ord => Array.from({ length: 9 }, (_, l) => `<w:lvl w:ilvl="${l}"><w:start w:val="1"/><w:numFmt w:val="${ord ? (l % 3 === 1 ? 'lowerLetter' : l % 3 === 2 ? 'lowerRoman' : 'decimal') : 'bullet'}"/><w:lvlText w:val="${ord ? `%${l + 1}.` : ['•', '◦', '▪'][l % 3]}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${360 * (l + 1) + 360}" w:hanging="360"/></w:pPr>${ord ? '' : '<w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/></w:rPr>'}</w:lvl>`).join('');
  const numbering = `${X}<w:numbering ${NS}><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${lvls(false)}</w:abstractNum><w:abstractNum w:abstractNumId="2"><w:multiLevelType w:val="hybridMultilevel"/>${lvls(true)}</w:abstractNum>${nums.map((a, i) => `<w:num w:numId="${i + 1}"><w:abstractNumId w:val="${a}"/>${a === 2 ? '<w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride>' : ''}</w:num>`).join('')}</w:numbering>`;
  const settings = `${X}<w:settings ${NS}><w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`;
  const ct = `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>
    <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
    <Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>
    <Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;
  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const core = `${X}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xe(meta.title)}</dc:title><dc:creator>Cronos Plan</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`;
  const files = [['[Content_Types].xml', ct],
    ['_rels/.rels', `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`],
    ['docProps/core.xml', core], ['word/document.xml', document_], ['word/styles.xml', styles], ['word/numbering.xml', numbering], ['word/settings.xml', settings], ['word/footer1.xml', footer],
    ['word/_rels/document.xml.rels', `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`],
    ...media.map(([n, b64]) => ['word/media/' + n, Uint8Array.from(atob(b64), ch => ch.charCodeAt(0))])];
  return new Blob([ieZip(files)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
// ZIP sin compresión (método «store»), suficiente para .docx
const IE_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function ieZip(files) {
  const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
  const d = new Date(), dt = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(), tm = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  files.forEach(([name, data]) => {
    const nb = enc.encode(name), db = typeof data === 'string' ? enc.encode(data) : data; let crc = 0xFFFFFFFF; for (let i = 0; i < db.length; i++) crc = IE_CRC[(crc ^ db[i]) & 0xFF] ^ (crc >>> 8); crc = (crc ^ 0xFFFFFFFF) >>> 0;
    const h = new DataView(new ArrayBuffer(30)); h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, tm, true); h.setUint16(12, dt, true);
    h.setUint32(14, crc, true); h.setUint32(18, db.length, true); h.setUint32(22, db.length, true); h.setUint16(26, nb.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), nb, db);
    const c = new DataView(new ArrayBuffer(46)); c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, tm, true); c.setUint16(14, dt, true);
    c.setUint32(16, crc, true); c.setUint32(20, db.length, true); c.setUint32(24, db.length, true); c.setUint16(28, nb.length, true); c.setUint32(42, off, true);
    cen.push(new Uint8Array(c.buffer), nb); off += 30 + nb.length + db.length; });
  const csz = cen.reduce((s, x) => s + x.length, 0), e = new DataView(new ArrayBuffer(22)); e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, csz, true); e.setUint32(16, off, true);
  return new Blob([...parts, ...cen, new Uint8Array(e.buffer)]);
}
