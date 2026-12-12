/* Plugin sandbox — The proof is in the padding for Penpot.
 * Lit le composant sélectionné (anatomie, props/variantes, layout, styling) et dessine
 * la spec sur le canvas, à droite du composant. Construit en script autonome (iife). */
'use strict';
import CORE from './core.js';
import { initLang, setLang, t } from './i18n.js';

// ---------------------------------------------------------------- réglages
function getSetting(k, d) { try { const v = penpot.localStorage.getItem(k); return v == null || v === '' ? d : v; } catch (e) { return d; } }
function setSetting(k, v) { try { penpot.localStorage.setItem(k, v); } catch (e) { /* noop */ } }
initLang({ get: k => getSetting(k, null), set: setSetting });

const PANEL_TITLE = { en: 'The proof is in the padding', fr: 'The proof is in the padding' };
penpot.ui.open(PANEL_TITLE[getSetting('lang', 'en')] || PANEL_TITLE.en, 'index.html', { width: 440, height: 760 });
const FULL = { width: 440, height: 760 }, MINI = { width: 440, height: 56 };
try { penpot.ui.resize(FULL.width, FULL.height); } catch (e) { /* noop */ }
const send = (type, payload) => penpot.ui.sendMessage({ type, payload });

// ---------------------------------------------------------------- accès sûrs (certaines propriétés lèvent selon le type)
const g = (o, k, d) => { try { const v = o[k]; return v === undefined ? d : v; } catch (e) { return d; } };
const tryCall = (o, fn, ...a) => { try { return typeof o[fn] === 'function' ? o[fn](...a) : null; } catch (e) { return null; } };
const kids = s => { const c = g(s, 'children', null); return Array.isArray(c) ? c : []; };
const byId = id => { try { return penpot.currentPage.getShapeById(id); } catch (e) { return null; } };
const isHidden = s => !!(g(s, 'hidden', false) || g(s, 'visible', true) === false);
const VECTOR = new Set(['path', 'svg-raw', 'boolean', 'rectangle', 'ellipse', 'group', 'board']);

function box(s) {
  const b = g(s, 'bounds', null) || { x: g(s, 'x', 0), y: g(s, 'y', 0), width: g(s, 'width', 0), height: g(s, 'height', 0) };
  return { x: b.x, y: b.y, w: b.width, h: b.height };
}
const isNested = (s, root) => s.id !== root.id && !!tryCall(s, 'isComponentRoot') && !!tryCall(s, 'component');
function componentName(s) {
  const c = tryCall(s, 'component'); if (!c) return null;
  const path = g(c, 'path', ''); const name = g(c, 'name', '');
  return path ? `${path} / ${name}` : name;
}
function variantPropsOf(s) {
  const c = tryCall(s, 'component'); if (!c || !tryCall(c, 'isVariant')) return {};
  return { ...(g(c, 'variantProps', null) || {}) };
}

// ---------------------------------------------------------------- bibliothèques et tokens (lecture seule)
function libraryMaps() {
  const colors = new Map();
  const libs = [];
  try { libs.push(penpot.library.local); } catch (e) { /* noop */ }
  try { (penpot.library.connected || []).forEach(l => libs.push(l)); } catch (e) { /* noop */ }
  libs.forEach(lib => {
    try { (lib.colors || []).forEach(c => colors.set(c.id, (c.path ? c.path + ' / ' : '') + c.name)); } catch (e) { /* noop */ }
  });
  return { colors };
}
/** Valeur lisible d'un token composite (ombre, typographie…). */
function tokenValueStr(v) {
  if (v == null) return '';
  if (Array.isArray(v)) return v.map(tokenValueStr).join(', ');
  if (typeof v === 'object') {
    if ('offsetX' in v || 'blur' in v) return `${v.inset ? 'inset ' : ''}${v.offsetX ?? 0} ${v.offsetY ?? 0} ${v.blur ?? 0} ${v.spread ?? 0} ${v.color ?? ''}`.trim();
    return Object.keys(v).map(k => `${k} ${tokenValueStr(v[k])}`).join(' · ');
  }
  return String(v);
}
function tokenValues() {
  const out = new Map();
  try {
    const cat = penpot.library.local.tokens;
    (cat.sets || []).filter(s => s.active).forEach(set => (set.tokens || []).forEach(tk => {
      let v = g(tk, 'resolvedValueString', null);
      if (v == null || /\[object Object\]/.test(String(v))) v = tokenValueStr(g(tk, 'resolvedValue', null) ?? g(tk, 'value', ''));
      out.set(tk.name, { value: String(v), type: g(tk, 'type', null) });
    }));
  } catch (e) { /* tokens indisponibles */ }
  return out;
}
function listThemes() {
  try { return (penpot.library.local.tokens.themes || []).map(th => ({ id: th.id, name: th.name, group: th.group || '' })); } catch (e) { return []; }
}

// ---------------------------------------------------------------- lecture d'un nœud
function paintOf(s) {
  let fills = g(s, 'fills', []);
  if (fills === 'mixed') fills = [{ fillColor: '#000000' }];
  const strokes = g(s, 'strokes', []);
  const visibleFill = Array.isArray(fills) && fills.some(f => f && (f.fillImage || f.fillColorGradient || (f.fillColor && (f.fillOpacity == null || f.fillOpacity > 0))));
  const visibleStroke = Array.isArray(strokes) && strokes.some(st => st && (st.strokeWidth || 0) > 0 && (st.strokeOpacity == null || st.strokeOpacity > 0) && st.strokeStyle !== 'none');
  const hasImage = Array.isArray(fills) && fills.some(f => f && f.fillImage);
  return { has: visibleFill || visibleStroke || (g(s, 'shadows', []) || []).length > 0, hasImage };
}
let BUDGET = 0;
function subtreeInfo(s) {
  let hasText = false, vectorOnly = true, seen = 0;
  const visit = n => { if (++seen > 60 || --BUDGET < 0) return; const ty = g(n, 'type', ''); if (ty === 'text') hasText = true; if (!VECTOR.has(ty)) vectorOnly = false; kids(n).forEach(visit); };
  kids(s).forEach(visit);
  if (!kids(s).length && g(s, 'type', '') !== 'path' && g(s, 'type', '') !== 'svg-raw') vectorOnly = false;
  return { hasText, vectorOnly };
}
function rx(p) { if (!p) return null; try { return new RegExp(p, 'i'); } catch (e) { return null; } }
function nodeInfo(s, root, o) {
  o = o || {};
  const b = box(s), rb = box(root), p = paintOf(s), st = subtreeInfo(s);
  const type = g(s, 'type', '');
  const info = {
    id: s.id, name: g(s, 'name', ''), type, hidden: isHidden(s), isRoot: s.id === root.id,
    childCount: kids(s).filter(k => !isHidden(k)).length, hasPaint: p.has, hasImage: p.hasImage,
    isInstance: isNested(s, root), hasText: st.hasText || type === 'text', vectorOnly: st.vectorOnly || type === 'path' || type === 'svg-raw',
    w: CORE.round(b.w), h: CORE.round(b.h),
    box: { x: CORE.round(b.x - rb.x), y: CORE.round(b.y - rb.y), w: CORE.round(b.w), h: CORE.round(b.h) },
  };
  const iconRx = rx(o.iconPattern), subRx = rx(o.subPattern);
  const cname = info.isInstance ? (componentName(s) || '') : '';
  info.isIcon = !info.isRoot && (type === 'svg-raw' || (iconRx && info.isInstance ? iconRx.test(cname) || iconRx.test(info.name) : CORE.looksLikeIcon(info)));
  info.isSub = info.isInstance && !info.isIcon && !!subRx && (subRx.test(cname) || subRx.test(info.name));
  return info;
}
const readingOrder = (a, b) => { const A = box(a), B = box(b); return Math.abs(A.y - B.y) > 4 ? A.y - B.y : A.x - B.x; };
function orderedKids(s) {
  const k = kids(s).slice();
  const fl = g(s, 'flex', null);
  if (fl) { // ordre du flux flex : du premier au dernier visuellement
    const dir = g(fl, 'dir', 'row');
    const key = dir.startsWith('row') ? (a, b) => box(a).x - box(b).x : (a, b) => box(a).y - box(b).y;
    return k.sort(key);
  }
  return k.sort(readingOrder);
}

// ---------------------------------------------------------------- styling
function stylingRows(s, label, maps) {
  const rows = [];
  const tokens = g(s, 'tokens', {}) || {};
  const tokenized = new Set(Object.keys(tokens));
  Object.entries(tokens).forEach(([prop, name]) => rows.push({ element: label, property: prop, token: name, tokenType: (maps.tokens.get(name) || {}).type || null, value: (maps.tokens.get(name) || {}).value ?? '' }));
  const has = (...props) => props.some(p => tokenized.has(p));

  let fills = g(s, 'fills', []);
  if (Array.isArray(fills) && !has('fill')) fills.forEach(f => {
    if (!f) return;
    if (f.fillImage) rows.push({ element: label, property: 'fill', value: 'image' });
    else if (f.fillColorGradient) rows.push({ element: label, property: 'fill', value: 'gradient' });
    else if (f.fillColor) rows.push({ element: label, property: 'fill', style: f.fillColorRefId ? maps.colors.get(f.fillColorRefId) || null : null, value: CORE.colorStr(f.fillColor, f.fillOpacity, maps.colorFormat) });
  });
  else if (fills === 'mixed') rows.push({ element: label, property: 'fill', value: 'mixed' });
  const strokes = g(s, 'strokes', []);
  if (Array.isArray(strokes)) strokes.forEach(st => {
    if (!st || !(st.strokeWidth > 0)) return;
    if (!has('stroke-color', 'strokeColor')) rows.push({ element: label, property: 'stroke', style: st.strokeColorRefId ? maps.colors.get(st.strokeColorRefId) || null : null, value: `${CORE.colorStr(st.strokeColor, st.strokeOpacity, maps.colorFormat) || '—'} · ${st.strokeWidth}px ${st.strokeAlignment || ''} ${st.strokeStyle && st.strokeStyle !== 'solid' ? st.strokeStyle : ''}`.trim() });
  });
  if (!has('borderRadius', 'border-radius', 'r1', 'r2', 'r3', 'r4', 'borderRadiusTopLeft')) {
    const r = [g(s, 'borderRadiusTopLeft', 0), g(s, 'borderRadiusTopRight', 0), g(s, 'borderRadiusBottomRight', 0), g(s, 'borderRadiusBottomLeft', 0)].map(x => (typeof x === 'number' ? x : 0));
    if (r.some(x => x > 0)) rows.push({ element: label, property: 'radius', value: r.every(x => x === r[0]) ? `${CORE.round(r[0])}` : r.map(x => CORE.round(x)).join(' ') });
  }
  const op = g(s, 'opacity', 1);
  if (typeof op === 'number' && op < 1 && !has('opacity')) rows.push({ element: label, property: 'opacity', value: `${Math.round(op * 100)}%` });
  (g(s, 'shadows', []) || []).forEach(sh => {
    if (!sh || sh.hidden || has('shadow')) return;
    rows.push({ element: label, property: sh.style === 'inner-shadow' ? 'inner shadow' : 'shadow', style: sh.color && sh.color.refId ? maps.colors.get(sh.color.refId) || null : null, value: `${sh.offsetX || 0} ${sh.offsetY || 0} ${sh.blur || 0} ${sh.spread || 0} ${CORE.colorStr(sh.color && sh.color.color, sh.color && sh.color.opacity, maps.colorFormat) || ''}`.trim() });
  });
  const blur = g(s, 'blur', null);
  if (blur && !blur.hidden && blur.value) rows.push({ element: label, property: 'blur', value: `${blur.value}` });
  if (g(s, 'type', '') === 'text' && !has('typography')) {
    const parts = [];
    const fam = g(s, 'fontFamily', ''); if (fam && !has('fontFamilies', 'font-family')) parts.push(fam);
    const fs = g(s, 'fontSize', ''); if (fs && !has('fontSize', 'font-size')) parts.push(fs + 'px');
    const fw = g(s, 'fontWeight', ''); if (fw && !has('fontWeight', 'font-weight')) parts.push(fw);
    const lh = g(s, 'lineHeight', ''); if (lh) parts.push('lh ' + lh);
    const ls = g(s, 'letterSpacing', ''); if (ls && ls !== '0' && !has('letterSpacing', 'letter-spacing')) parts.push('ls ' + ls);
    const tt = g(s, 'textTransform', null); if (tt && !has('textCase')) parts.push(tt);
    if (parts.length) rows.push({ element: label, property: 'typography', value: parts.join(' · ') });
  }
  return rows;
}

// ---------------------------------------------------------------- layout
function layoutOf(s, label, depth) {
  const fl = g(s, 'flex', null), gr = g(s, 'grid', null), lay = fl || gr;
  const lc = g(s, 'layoutChild', null);
  const out = {
    id: s.id, name: label, depth, mode: fl ? 'flex' : gr ? 'grid' : 'none',
    sizing: { h: lc ? lc.horizontalSizing : 'fix', v: lc ? lc.verticalSizing : 'fix' },
    absolute: !!(lc && lc.absolute),
    size: { w: CORE.round(box(s).w), h: CORE.round(box(s).h) },
  };
  if (lay) {
    out.dir = fl ? g(fl, 'dir', 'row') : `${(g(gr, 'columns', []) || []).length} col × ${(g(gr, 'rows', []) || []).length} row`;
    out.wrap = fl ? g(fl, 'wrap', null) : null;
    out.gap = { row: CORE.round(g(lay, 'rowGap', 0)), column: CORE.round(g(lay, 'columnGap', 0)) };
    out.padding = { top: CORE.round(g(lay, 'topPadding', 0)), right: CORE.round(g(lay, 'rightPadding', 0)), bottom: CORE.round(g(lay, 'bottomPadding', 0)), left: CORE.round(g(lay, 'leftPadding', 0)) };
    out.align = g(lay, 'alignItems', null); out.justify = g(lay, 'justifyContent', null);
  }
  // si le parent n'est pas en layout, l'élément est positionné librement
  const parentLay = s.parent && (g(s.parent, 'flex', null) || g(s.parent, 'grid', null));
  if (!parentLay) out.sizing = { h: g(s, 'type', '') === 'text' ? g(s, 'growType', 'fixed') : 'fix', v: out.sizing.v };
  return out;
}

// ---------------------------------------------------------------- cible : quel composant documenter ?
function variantMainsOf(container) {
  return kids(container).filter(k => tryCall(k, 'isComponentMainInstance')).sort(readingOrder);
}
function resolveTarget() {
  const sel = penpot.selection || [];
  if (!sel.length) return null;
  let s = sel[0];
  // une spec déjà générée (ou l'un de ses calques) renvoie vers son composant source
  for (let n = s; n; n = n.parent) { const src = tryCall(n, 'getPluginData', 'anatomy.source'); if (src && byId(src)) { s = byId(src); break; } }
  if (tryCall(s, 'isVariantContainer')) {
    const mains = variantMainsOf(s);
    return { kind: 'variant-set', root: mains[0] || s, container: s };
  }
  const comp = tryCall(s, 'component');
  const isRootComp = !!tryCall(s, 'isComponentRoot') && !!comp;
  if (isRootComp && tryCall(s, 'isComponentMainInstance')) {
    if (tryCall(comp, 'isVariant')) return { kind: 'variant', root: s, container: s.parent };
    return { kind: 'main', root: s };
  }
  if (isRootComp) {
    let container = null;
    if (tryCall(comp, 'isVariant')) { const m = tryCall(comp, 'mainInstance'); container = m && m.parent; }
    return { kind: 'copy', root: s, container };
  }
  return { kind: 'plain', root: s };
}
function describeSelection() {
  const tg = resolveTarget();
  if (!tg) return { count: 0 };
  const b = box(tg.root);
  return { count: (penpot.selection || []).length, kind: tg.kind, name: tg.kind === 'variant-set' ? g(tg.container, 'name', '') : (componentName(tg.root) || g(tg.root, 'name', '')), w: CORE.round(b.w), h: CORE.round(b.h) };
}

// ---------------------------------------------------------------- analyse complète
function snapshot(root) {
  const out = {};
  let count = 0;
  const visit = (n, path) => {
    if (++count > 250) return;
    const fills = g(n, 'fills', []);
    const f0 = Array.isArray(fills) && fills.find(f => f && f.fillColor);
    const s0 = (g(n, 'strokes', []) || []).find(st => st && st.strokeWidth > 0);
    const b = box(n), fl = g(n, 'flex', null);
    const tokens = g(n, 'tokens', {}) || {};
    const o = {
      visible: !isHidden(n), size: `${CORE.round(b.w, 1)}×${CORE.round(b.h, 1)}`,
      fill: tokens.fill || (f0 ? CORE.colorStr(f0.fillColor, f0.fillOpacity) : null),
      stroke: s0 ? `${CORE.colorStr(s0.strokeColor, s0.strokeOpacity)} ${s0.strokeWidth}px` : null,
    };
    if (g(n, 'type', '') === 'text') { o.text = String(g(n, 'characters', '')).slice(0, 60); o.fontSize = g(n, 'fontSize', null); o.fontWeight = g(n, 'fontWeight', null); }
    if (n.id !== root.id && isNested(n, root)) { o.component = componentName(n); const vp = variantPropsOf(n); if (Object.keys(vp).length) o.variant = Object.entries(vp).map(([k, v]) => `${k}=${v}`).join(', '); }
    if (fl) { o.direction = g(fl, 'dir', null); o.gap = `${g(fl, 'rowGap', 0)}/${g(fl, 'columnGap', 0)}`; o.padding = `${g(fl, 'topPadding', 0)} ${g(fl, 'rightPadding', 0)} ${g(fl, 'bottomPadding', 0)} ${g(fl, 'leftPadding', 0)}`; }
    out[path] = o;
    if (n.id !== root.id && isNested(n, root)) return;
    const seen = {};
    kids(n).forEach(k => { let nm = g(k, 'name', '?'); seen[nm] = (seen[nm] || 0) + 1; if (seen[nm] > 1) nm += ` #${seen[nm]}`; visit(k, path === '(root)' ? nm : `${path} / ${nm}`); });
  };
  visit(root, '(root)');
  return out;
}

// ---------------------------------------------------------------- attributs d'un élément (anatomie + données)
const SIZING = { auto: 'HUG', fill: 'FILL', fix: 'FIXED' };
const ALIGN = { start: 'START', center: 'CENTER', end: 'END', stretch: 'STRETCH', 'space-between': 'SPACE_BETWEEN', 'space-around': 'SPACE_AROUND', 'space-evenly': 'SPACE_EVENLY' };
function stylesOf(s, root, maps, opts) {
  const tk = g(s, 'tokens', {}) || {};
  const T = prop => tk[prop] ? { $token: tk[prop], $type: (maps.tokens.get(tk[prop]) || {}).type || null, value: (maps.tokens.get(tk[prop]) || {}).value ?? null } : null;
  const v = (prop, raw) => T(prop) || raw;
  const o = {};
  const b = box(s), type = g(s, 'type', '');
  o.width = v('width', CORE.round(b.w)); o.height = v('height', CORE.round(b.h));
  const rot = g(s, 'rotation', 0); if (rot) o.rotation = v('rotation', CORE.round(rot));
  const parent = s.id === root.id ? null : s.parent;
  const pLay = parent && (g(parent, 'flex', null) || g(parent, 'grid', null));
  const lc = g(s, 'layoutChild', null);
  if (parent && (!pLay || (lc && lc.absolute))) { const pb = box(parent); o.position = 'ABSOLUTE'; o.top = CORE.round(b.y - pb.y); o.start = CORE.round(b.x - pb.x); }
  if (type === 'board' && g(s, 'clipContent', false)) o.clipsContent = true;
  const r = [g(s, 'borderRadiusTopLeft', 0), g(s, 'borderRadiusTopRight', 0), g(s, 'borderRadiusBottomRight', 0), g(s, 'borderRadiusBottomLeft', 0)].map(x => (typeof x === 'number' ? CORE.round(x) : 0));
  const rt = T('borderRadiusTopLeft');
  if (rt || r.some(x => x > 0)) o.cornerRadius = rt || (r.every(x => x === r[0]) ? r[0] : { topStart: r[0], topEnd: r[1], bottomEnd: r[2], bottomStart: r[3] });
  const fills = g(s, 'fills', []);
  const colorKey = type === 'text' ? 'textColor' : 'backgroundColor';
  if (fills === 'mixed') o[colorKey] = 'mixed';
  else if (Array.isArray(fills) && fills.length) {
    const f = fills[0];
    if (T('fill')) o[colorKey] = T('fill');
    else if (f.fillImage) o[colorKey] = 'image';
    else if (f.fillColorGradient) o[colorKey] = 'gradient';
    else if (f.fillColor) { o[colorKey] = CORE.colorStr(f.fillColor, f.fillOpacity, maps.colorFormat || 'hexa'); const st = f.fillColorRefId && maps.colors.get(f.fillColorRefId); if (st) o[colorKey + 'Style'] = st; }
  }
  const st = (g(s, 'strokes', []) || []).find(x => x && x.strokeWidth > 0);
  if (st) {
    o.borderColor = T('strokeColor') || CORE.colorStr(st.strokeColor, st.strokeOpacity, maps.colorFormat || 'hexa');
    o.borderWidth = T('strokeWidth') || st.strokeWidth;
    if (st.strokeAlignment && st.strokeAlignment !== 'center') o.borderAlign = st.strokeAlignment.toUpperCase();
    if (st.strokeStyle && st.strokeStyle !== 'solid') o.borderStyle = st.strokeStyle.toUpperCase();
  }
  const op = g(s, 'opacity', 1); if (T('opacity') || (typeof op === 'number' && op < 1)) o.opacity = T('opacity') || CORE.round(op);
  const sh = (g(s, 'shadows', []) || []).filter(x => x && !x.hidden);
  if (T('shadow')) o.shadow = T('shadow');
  else if (sh.length) o.shadow = sh.map(x => `${x.style === 'inner-shadow' ? 'inset ' : ''}${x.offsetX || 0} ${x.offsetY || 0} ${x.blur || 0} ${x.spread || 0} ${CORE.colorStr(x.color && x.color.color, x.color && x.color.opacity, maps.colorFormat || 'hexa') || ''}`.trim()).join(', ');
  const fl = g(s, 'flex', null), gr = g(s, 'grid', null), lay = fl || gr;
  if (lay) {
    const dir = fl ? g(fl, 'dir', 'row') : 'grid';
    o.layoutMode = gr ? 'GRID' : dir.startsWith('row') ? 'HORIZONTAL' : 'VERTICAL';
    if (dir.endsWith('reverse')) o.layoutReverse = true;
    const main = o.layoutMode === 'HORIZONTAL' ? 'columnGap' : 'rowGap', cross = main === 'columnGap' ? 'rowGap' : 'columnGap';
    o.itemSpacing = T(main) || CORE.round(g(lay, main, 0));
    if ((fl && g(fl, 'wrap', null) === 'wrap') || gr) o.counterAxisSpacing = T(cross) || CORE.round(g(lay, cross, 0));
    o.padding = { top: T('paddingTop') || CORE.round(g(lay, 'topPadding', 0)), bottom: T('paddingBottom') || CORE.round(g(lay, 'bottomPadding', 0)), start: T('paddingLeft') || CORE.round(g(lay, 'leftPadding', 0)), end: T('paddingRight') || CORE.round(g(lay, 'rightPadding', 0)) };
    const jc = g(lay, 'justifyContent', null), ai = g(lay, 'alignItems', null);
    if (jc) o.primaryAxisAlignment = ALIGN[jc] || jc;
    if (ai) o.crossAxisAlignment = ALIGN[ai] || ai;
    if (fl && g(fl, 'wrap', null) === 'wrap') o.wrap = true;
    if (gr) o.grid = `${(g(gr, 'columns', []) || []).length} × ${(g(gr, 'rows', []) || []).length}`;
  }
  if (lc && (pLay || lay)) { o.layoutSizingHorizontal = SIZING[lc.horizontalSizing] || lc.horizontalSizing; o.layoutSizingVertical = SIZING[lc.verticalSizing] || lc.verticalSizing; }
  else if (lay && s.id === root.id) { /* racine : pas de parent en layout */ }
  if (type === 'text') {
    if (!lc || !pLay) { const gt = g(s, 'growType', null); if (gt) o.textResizing = { 'auto-width': 'WIDTH_AND_HEIGHT', 'auto-height': 'HEIGHT', fixed: 'FIXED' }[gt] || gt; }
    const ty = T('typography') ? { $token: tk.typography, $type: 'typography' } : {
      fontSize: v('fontSize', num(g(s, 'fontSize', null))), fontFamily: v('fontFamilies', g(s, 'fontFamily', null)), fontWeight: v('fontWeight', num(g(s, 'fontWeight', null))),
      lineHeight: num(g(s, 'lineHeight', null)), letterSpacing: v('letterSpacing', num(g(s, 'letterSpacing', null))),
    };
    const tt = g(s, 'textTransform', null); if (tt && !T('typography')) ty.textCase = String(tt).toUpperCase();
    Object.keys(ty).forEach(k => { if (ty[k] == null || ty[k] === 0 && k === 'letterSpacing') delete ty[k]; });
    o.typography = ty;
    const al = g(s, 'align', null); if (al) o.textAlignHorizontal = String(al).toUpperCase();
    o.content = String(g(s, 'characters', '')).replace(/\s+/g, ' ').trim().slice(0, 120);
  }
  return o;
}
function num(x) { if (x == null || x === 'mixed') return x; const n = Number(x); return isFinite(n) ? CORE.round(n) : x; }

function analyze(opts) {
  opts = { depth: 3, collapse: true, iconGlyphs: true, expandInstances: false, hidden: false, colorFormat: 'hex', compare: 'single', ...(opts || {}) };
  const tg = resolveTarget(); if (!tg) throw new Error('NO_SELECTION');
  const root = tg.root;
  const maps = { ...libraryMaps(), tokens: tokenValues(), colorFormat: opts.colorFormat };
  const elements = [], layout = [], styling = [], subs = new Map(), assets = new Map();

  BUDGET = 4000;
  let visited = 0;
  const visit = (node, depth, layoutDepth, parentN) => {
    if (++visited > 600) return;
    let info = nodeInfo(node, root, opts);
    if (info.hidden && !opts.hidden && !info.isRoot) return;
    // conteneur « enveloppe » sans peinture ni layout, avec un seul enfant : on le traverse
    if (opts.collapse && !info.isRoot && !info.isInstance && info.childCount === 1 && !info.hasPaint && !g(node, 'flex', null) && !g(node, 'grid', null) && (info.type === 'group' || info.type === 'board') && !info.isIcon) {
      return visit(kids(node).find(k => !isHidden(k)), depth, layoutDepth, parentN);
    }
    const role = info.isSub ? 'subcomponent' : CORE.roleOf(info, opts);
    const marked = (info.isRoot || CORE.isMarked(info, opts)) && elements.length < 40;
    let label = info.name;
    if (marked) {
      const el = { n: elements.length + 1, id: info.id, name: info.isRoot ? 'root' : info.name, layerName: info.name, role: info.isRoot ? 'container' : role, type: info.type, depth: layoutDepth, parent: info.isRoot ? null : parentN, box: info.box, styles: stylesOf(node, root, maps, opts) };
      if (info.isInstance) { el.component = componentName(node); el.variant = variantPropsOf(node); }
      if (info.type === 'text') el.text = String(g(node, 'characters', '')).replace(/\s+/g, ' ').trim().slice(0, 80);
      elements.push(el);
      label = `${el.n}. ${info.name}`;
    }
    styling.push(...stylingRows(node, label, maps));
    const container = info.childCount > 0 && !info.isInstance && !(info.isIcon && opts.iconGlyphs);
    if (info.isRoot || container || marked) layout.push(layoutOf(node, label, layoutDepth));

    if (info.isInstance) {
      const nm = componentName(node) || info.name;
      const map = info.isIcon && opts.iconGlyphs ? assets : subs;
      if (map === assets || !opts.subPattern || info.isSub) { const cur = map.get(nm) || { name: nm, count: 0 }; cur.count++; map.set(nm, cur); }
      if (!opts.expandInstances) return;
    }
    if (info.isIcon && opts.iconGlyphs && !info.isInstance) { const cur = assets.get(info.name) || { name: info.name, count: 0 }; cur.count++; assets.set(info.name, cur); return; }
    if (depth >= opts.depth && !info.isRoot) return;
    const myN = marked ? elements[elements.length - 1].n : parentN;
    orderedKids(node).forEach(k => visit(k, depth + 1, layoutDepth + 1, myN));
  };
  visit(root, 0, 0, null);
  { const used = {}; elements.forEach(e => { let k = e.n === 1 ? 'root' : CORE.caseKey(e.layerName, opts.keyCase || 'camel') || 'element'; if (used[k]) k += ++used[k]; else used[k] = 1; e.key = k; }); }

  // props & variantes
  let props = [], variants = [], propDiffs = [];
  const container = tg.container;
  if (container && tryCall(container, 'isVariantContainer')) {
    const mains = variantMainsOf(container);
    variants = mains.map(m => ({ id: m.id, name: g(m, 'name', ''), props: variantPropsOf(m) }));
    const vobj = g(container, 'variants', null);
    const names = (vobj && g(vobj, 'properties', null)) || Object.keys((variants[0] || {}).props || {});
    const defaults = tg.kind === 'copy' || tg.kind === 'variant' ? variantPropsOf(root) : ((variants[0] || {}).props || {});
    props = names.map(nm => {
      let values = vobj ? tryCall(vobj, 'currentValues', nm) : null;
      if (!values || !values.length) values = [...new Set(variants.map(v => v.props[nm]).filter(Boolean))];
      return { name: nm, values, default: defaults[nm] };
    });
    const baseV = variants.find(v => names.every(nm => v.props[nm] === defaults[nm])) || variants[0];
    const baseShape = baseV && byId(baseV.id);
    if (baseShape) {
      const base = snapshot(baseShape);
      props.forEach(p => p.values.forEach(val => {
        if (val === p.default) return;
        const v = CORE.closestVariant(variants, defaults, p.name, val);
        const sh = v && byId(v.id);
        propDiffs.push({ prop: p.name, value: val, variantId: v ? v.id : null, changes: sh ? CORE.diffSnapshots(base, snapshot(sh)) : [] });
      }));
      if (opts.compare === 'all') variants.forEach(v => {
        if (v.id === baseV.id) return;
        const sh = byId(v.id); if (!sh) return;
        const label = Object.entries(v.props).map(([k, x]) => `${k}=${x}`).join(', ');
        if (propDiffs.some(d => d.variantId === v.id)) return;
        propDiffs.push({ prop: label, value: '', variantId: v.id, combo: true, changes: CORE.diffSnapshots(base, snapshot(sh)) });
      });
    }
  }

  const b = box(root);
  return {
    id: root.id, containerId: container ? container.id : null, kind: tg.kind,
    name: tg.kind === 'variant-set' ? g(container, 'name', '') : (componentName(root) || g(root, 'name', '')),
    size: { w: CORE.round(b.w), h: CORE.round(b.h) },
    elements, layout, styling, props, variants, propDiffs,
    missing: opts.invalidCombos === false ? [] : CORE.missingCombos(props, variants),
    subcomponents: [...subs.values()], assets: [...assets.values()],
    meta: { pageId: g(penpot.currentPage, 'id', null), nodeId: root.id, nodeType: tg.kind, fileName: g(penpot.currentFile, 'name', null), generatedAt: new Date().toISOString() },
  };
}

// ================================================================ dessin sur le canvas
// Rendu calqué sur le modèle fourni : page blanche, grand titre, panneau gris avec l'artwork,
// repères orange qui rayonnent vers l'extérieur, liste des attributs à droite.
const C = { paper: '#181C28', card: '#FFFFFF', ink: '#111111', dim: '#7A7A7A', line: '#E2E2E2', panel: '#F0F0F0', pin: '#E04F27', pad: '#16A34A', gap: '#2563EB' };
const W = 1000, IN = 12, CARD_W = W + 2 * IN, M = 0, PANEL_MIN = 340, RADIUS = 24;
/** Fond gris arrondi placé derrière le contenu d'une liste. */
function listPanel(board, x, y, w, h) { const r = rect(board, x, y, w, Math.max(40, h), C.panel, { radius: RADIUS, name: 'panel list' }); tryCall(r, 'sendToBack'); return r; }
/** Ajoute un calque au premier plan de son parent (Penpot insère sinon sous les calques existants). */
function put(parent, shape) {
  parent.appendChild(shape);
  if (tryCall(shape, 'bringToFront') === null && typeof shape.setParentIndex === 'function') { try { shape.setParentIndex(kids(parent).length - 1); } catch (e) { /* noop */ } }
  return shape;
}

function text(parent, str, x, y, o) {
  o = o || {};
  const tx = penpot.createText(String(str == null || str === '' ? ' ' : str));
  if (!tx) return null;
  put(parent, tx);
  if (o.mono) { try { tx.fontId = 'gfont-roboto-mono'; tx.fontFamily = 'Roboto Mono'; tx.fontVariantId = 'regular'; } catch (e) { /* police par défaut */ } }
  try { tx.fontSize = String(o.size || 14); } catch (e) { /* noop */ }
  try { tx.fontWeight = String(o.weight || '400'); } catch (e) { /* noop */ }
  try { tx.fills = [{ fillColor: o.color || C.ink, fillOpacity: 1 }]; } catch (e) { /* noop */ }
  if (o.lh) { try { tx.lineHeight = String(o.lh); } catch (e) { /* noop */ } }
  if (o.w) { try { tx.growType = 'auto-height'; tx.resize(o.w, tx.height || 20); } catch (e) { /* noop */ } }
  else { try { tx.growType = 'auto-width'; } catch (e) { /* noop */ } }
  if (o.align) { try { tx.align = o.align; } catch (e) { /* noop */ } }
  if (o.labelLen) { try { const r = tx.getRange(0, o.labelLen); r.fills = [{ fillColor: C.ink, fillOpacity: 1 }]; } catch (e) { /* noop */ } }
  tx.x = x; tx.y = y;
  if (o.name) tx.name = o.name;
  return tx;
}
function rect(parent, x, y, w, h, fill, o) {
  o = o || {};
  const r = penpot.createRectangle();
  put(parent, r);
  r.resize(Math.max(0.01, w), Math.max(0.01, h)); r.x = x; r.y = y;
  r.fills = fill ? [{ fillColor: fill, fillOpacity: o.opacity == null ? 1 : o.opacity }] : [];
  if (o.radius) r.borderRadius = o.radius;
  if (o.stroke) r.strokes = [{ strokeColor: o.stroke, strokeOpacity: 1, strokeWidth: o.strokeWidth || 1, strokeAlignment: 'inner', strokeStyle: o.dashed ? 'dashed' : 'solid' }];
  if (o.name) r.name = o.name;
  return r;
}
function line(parent, pts, color) {
  const p = penpot.createPath(); if (!p) return null;
  const d = pts.map((pt, i) => `${i ? 'L' : 'M'}${CORE.round(pt[0])} ${CORE.round(pt[1])}`).join(' ');
  try { p.content = d; } catch (e) { try { p.d = d; } catch (e2) { /* noop */ } }
  put(parent, p);
  p.fills = [];
  p.strokes = [{ strokeColor: color || C.pin, strokeOpacity: 1, strokeWidth: 1, strokeAlignment: 'center', strokeStyle: 'solid' }];
  p.name = 'line';
  return p;
}
/** Repère numéroté : un board rond (le remplissage fait le disque), le numéro au-dessus. */
function chip(parent, label, x, y, w, h, color, radius, size, name) {
  const bd = penpot.createBoard();
  put(parent, bd);
  bd.resize(w, h); bd.x = x; bd.y = y;
  bd.fills = [{ fillColor: color, fillOpacity: 1 }];
  bd.borderRadius = radius;
  try { bd.clipContent = false; } catch (e) { /* noop */ }
  bd.name = name;
  const tx = text(bd, label, x, y + (h - size * 1.25) / 2, { size, weight: '700', color: '#FFFFFF', w, align: 'center', name: 'label' });
  if (tx) { try { tx.verticalAlign = 'center'; } catch (e) { /* noop */ } }
  return bd;
}
function pin(parent, n, cx, cy, r) {
  r = r || 10;
  return chip(parent, n, cx - r, cy - r, r * 2, r * 2, C.pin, r, r > 9 ? 11 : 9, `Marker ${n}`);
}
function badge(parent, label, cx, cy, color) {
  const w = Math.max(16, String(label).length * 6 + 8);
  return chip(parent, label, cx - w / 2, cy - 7, w, 14, color, 3, 9, `${label}`);
}
const estH = (str, size, w) => Math.max(1, Math.ceil(String(str).length * size * 0.52 / w)) * size * 1.35;
const GLYPH = { container: '⌗', text: 'T', instance: '◇', subcomponent: '◈', icon: '✦', image: '▣', shape: '▭' };

function artworkOf(root) {
  let copy = null;
  if (tryCall(root, 'isComponentMainInstance')) { const c = tryCall(root, 'component'); copy = c ? tryCall(c, 'instance') : null; }
  if (!copy) copy = tryCall(root, 'clone');
  return copy;
}
function instanceOfVariant(id) {
  const m = byId(id); if (!m) return null;
  const c = tryCall(m, 'component'); return c ? tryCall(c, 'instance') : tryCall(m, 'clone');
}
/** Panneau gris + copie centrée. Renvoie la géométrie. */
function panelWith(board, x, y, shape, pad) {
  pad = pad || 80;
  const b = box(shape);
  const pw = Math.max(PANEL_MIN, b.w + 2 * pad), ph = Math.max(200, b.h + 2 * pad);
  rect(board, x, y, pw, ph, C.panel, { radius: RADIUS, name: 'panel' });
  put(board, shape);
  const ax = CORE.round(x + (pw - b.w) / 2), ay = CORE.round(y + (ph - b.h) / 2);
  shape.x = ax; shape.y = ay;
  return { x, y, w: pw, h: ph, ax, ay, aw: b.w, ah: b.h };
}
function sectionTitle(board, y, title) {
  rect(board, board.x, y, W, 66, C.panel, { radius: 20, name: 'title bar' });
  text(board, title, board.x + 16, y + 11, { size: 32, weight: '700', name: title });
  return y + 66 + 24;
}
/** Liste « Label: valeur » d'attributs ; renvoie le y final. */
function attrList(board, x, y, styles, opts, w) {
  Object.keys(styles || {}).forEach(k => {
    if (/Style$/.test(k)) return;
    const label = t('attr.' + k) !== 'attr.' + k ? t('attr.' + k) : CORE.humanize(k);
    let val = CORE.displayVal(styles[k], opts);
    if (styles[k + 'Style']) val += ` · ${styles[k + 'Style']}`;
    const str = `${label}: ${val}`;
    text(board, str, x, y, { size: 11, color: C.dim, w, labelLen: label.length + 1 });
    y += estH(str, 11, w) + 5;
  });
  return y;
}

function drawAnatomy(board, spec, root, y, opts) {
  y = sectionTitle(board, y, t('sec.anatomy'));
  const art = artworkOf(root); if (!art) return y;
  art.name = 'Artwork · anatomy';
  const P = panelWith(board, board.x, y, art, 90);
  const cw = P.aw, ch = P.ah, cx0 = P.ax + cw / 2, cy0 = P.ay + ch / 2;
  const sides = { L: [], R: [], T: [], B: [] };
  spec.elements.forEach(e => {
    const ex = P.ax + e.box.x, ey = P.ay + e.box.y, ecx = ex + e.box.w / 2, ecy = ey + e.box.h / 2;
    let side;
    if (e.n === 1) side = 'L';
    else if (e.box.w >= cw * 0.9 && e.box.h >= ch * 0.9) side = sides.T.length <= sides.B.length ? 'T' : 'B';
    else { const dx = (ecx - cx0) / Math.max(1, cw / 2), dy = (ecy - cy0) / Math.max(1, ch / 2); side = Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? 'L' : 'R') : (dy < 0 ? 'T' : 'B'); }
    sides[side].push({ e, ex, ey, ecx, ecy });
  });
  const OFF = 34, STEP = 24;
  const lay = (list, side) => {
    const horiz = side === 'T' || side === 'B';
    list.sort((a, b) => horiz ? a.ecx - b.ecx : a.ecy - b.ecy);
    let last = -Infinity;
    list.forEach(it => {
      const want = horiz ? it.ecx : it.ecy;
      const pos = Math.max(want, last + STEP); last = pos;
      let px, py, ax, ay;
      if (side === 'L') { px = P.ax - OFF; py = pos; ax = it.ex; ay = it.ecy; }
      if (side === 'R') { px = P.ax + cw + OFF; py = pos; ax = it.ex + it.e.box.w; ay = it.ecy; }
      if (side === 'T') { px = pos; py = P.ay - OFF; ax = it.ecx; ay = it.ey; }
      if (side === 'B') { px = pos; py = P.ay + ch + OFF; ax = it.ecx; ay = it.ey + it.e.box.h; }
      line(board, [[px, py], [ax, ay]]);
      pin(board, it.e.n, px, py);
    });
  };
  Object.keys(sides).forEach(k => lay(sides[k], k));
  // liste des éléments
  const lx = board.x + P.w + 32 + 20, lw = Math.min(W - (P.w + 32), 460) - 40;
  let ly = y + 20;
  spec.elements.forEach(e => {
    pin(board, e.n, lx + 9, ly + 9);
    text(board, GLYPH[e.role] || '▭', lx + 26, ly + 1, { size: 12, color: C.dim });
    text(board, e.name, lx + 42, ly, { size: 14, weight: '700', w: lw - 42 });
    ly += 28;
    const extra = {};
    if (e.component) extra.component = e.component;
    if (e.variant && Object.keys(e.variant).length) extra.variant = Object.entries(e.variant).map(([k, v]) => `${k}=${v}`).join(', ');
    ly = attrList(board, lx + 26, ly, { ...extra, ...e.styles }, opts, lw - 26) + 18;
  });
  listPanel(board, lx - 20, y, lw + 40, ly - y);
  return Math.max(P.y + P.h, ly) + 24;
}

function containerLines(st, opts) {
  const o = {};
  const dirWord = { HORIZONTAL: t('val.dir.h'), VERTICAL: t('val.dir.v'), GRID: t('val.dir.grid') };
  const vert = { START: t('val.al.top'), CENTER: t('val.al.middle'), END: t('val.al.bottom'), STRETCH: 'Stretch' };
  const horz = { START: t('val.al.left'), CENTER: t('val.al.center'), END: t('val.al.right'), STRETCH: 'Stretch' };
  if (st.layoutMode) {
    const h = st.layoutMode === 'HORIZONTAL', jc = st.primaryAxisAlignment || 'START', ai = st.crossAxisAlignment || 'START';
    const V = h ? ai : jc, H = h ? jc : ai;
    o.alignment = `${vert[V] || V} ${(horz[H] || H).toLowerCase()}`;
    o.direction = dirWord[st.layoutMode] || st.layoutMode;
  }
  if (st.layoutSizingVertical) o.verticalResizing = CORE.humanize(String(st.layoutSizingVertical).toLowerCase());
  if (st.layoutSizingHorizontal) o.horizontalResizing = CORE.humanize(String(st.layoutSizingHorizontal).toLowerCase());
  if (st.padding) { o.paddingTop = st.padding.top; o.paddingBottom = st.padding.bottom; o.paddingStart = st.padding.start; o.paddingEnd = st.padding.end; }
  if (st.itemSpacing != null) o.itemSpacing = st.itemSpacing;
  if (st.counterAxisSpacing != null) o.counterAxisSpacing = st.counterAxisSpacing;
  if (st.wrap) o.wrap = true;
  return o;
}

const ORANGE = '#E8590C';
/** Pointe de flèche dont la pointe est en (x, y) ; dir = direction vers laquelle elle pointe. */
function arrowHead(parent, x, y, dir, color) {
  const P = { r: [[x - 5, y - 3], [x, y], [x - 5, y + 3]], l: [[x + 5, y - 3], [x, y], [x + 5, y + 3]], d: [[x - 3, y - 5], [x, y], [x + 3, y - 5]], u: [[x - 3, y + 5], [x, y], [x + 3, y + 5]] }[dir];
  return line(parent, P, color);
}
/** Cote : trait + extrémités selon le dimensionnement (Fixed : barres, Hug : flèches vers l'intérieur, Fill : flèches vers l'extérieur), valeur au milieu. */
function dimension(parent, hor, pos, a, b, sizing, label, color) {
  const pt = (u, v) => hor ? [u, v] : [v, u];
  line(parent, [pt(a, pos), pt(b, pos)], color);
  const sz = String(sizing || 'FIXED').toUpperCase();
  const ends = [[a, hor ? 'r' : 'd', hor ? 'l' : 'u'], [b, hor ? 'l' : 'u', hor ? 'r' : 'd']];
  ends.forEach(([u, inward, outward], i) => {
    if (sz.indexOf('HUG') >= 0) arrowHead(parent, ...pt(i ? u - 10 : u + 10, pos), inward, color);
    else if (sz.indexOf('FILL') >= 0) arrowHead(parent, ...pt(u, pos), outward, color);
    else line(parent, [pt(u, pos - 5), pt(u, pos + 5)], color);
  });
  const mid = (a + b) / 2;
  badge(parent, label, ...pt(mid, pos), color);
}
const numOf2 = v => (v && typeof v === 'object' && '$token' in v ? Number(v.value) || 0 : Number(v) || 0);

/** Un panneau par conteneur : copie estompée, contour bleu, bandes de padding (vert) et d'espacement (orange) avec valeurs numériques, cotes, liste à droite. */
function layoutPanel(board, spec, root, e, y, opts) {
  const src = byId(e.id); if (!src) return y;
  const isRoot = e.id === root.id;
  const art = isRoot ? artworkOf(root) : tryCall(src, 'clone');
  if (!art) return y;
  art.name = `Artwork · layout · ${e.name}`;
  const sb = box(src);
  const pad = Math.max(64, Math.min(96, (W - 32 - 280 - sb.w) / 2));
  const P = panelWith(board, board.x, y, art, pad);
  try { art.opacity = 0.45; } catch (err) { /* noop */ }
  const ox = P.ax, oy = P.ay, w = P.aw, h = P.ah;
  const st = e.styles || {}, pd = st.padding || {};
  const pt = numOf2(pd.top), pb = numOf2(pd.bottom), ps = numOf2(pd.start), pe = numOf2(pd.end);
  rect(board, ox, oy, w, h, null, { stroke: C.gap, name: 'node outline' });
  const band = (x, yy, bw, bh, c, nm) => rect(board, x, yy, bw, bh, c, { opacity: 0.38, stroke: c, name: nm });
  if (pt) { band(ox, oy, w, pt, C.pad, `padding-top ${pt}`); badge(board, CORE.round(pt), ox - 16, oy + pt / 2, C.pad); }
  if (pb) { band(ox, oy + h - pb, w, pb, C.pad, `padding-bottom ${pb}`); badge(board, CORE.round(pb), ox - 16, oy + h - pb / 2, C.pad); }
  if (ps) { band(ox, oy, ps, h, C.pad, `padding-start ${ps}`); badge(board, CORE.round(ps), ox + ps / 2, oy - 16, C.pad); }
  if (pe) { band(ox + w - pe, oy, pe, h, C.pad, `padding-end ${pe}`); badge(board, CORE.round(pe), ox + w - pe / 2, oy - 16, C.pad); }
  const row = st.layoutMode === 'HORIZONTAL';
  if (st.layoutMode && st.layoutMode !== 'GRID') {
    const ch = orderedKids(src).filter(k => !isHidden(k) && !(g(k, 'layoutChild', {}) || {}).absolute);
    for (let i = 0; i < ch.length - 1; i++) {
      const A = box(ch[i]), B = box(ch[i + 1]);
      if (row && B.x - (A.x + A.w) > 0.5) { const gx = ox + (A.x + A.w - sb.x), gw = B.x - (A.x + A.w); band(gx, oy + pt, gw, h - pt - pb, ORANGE, `gap ${CORE.round(gw)}`); badge(board, CORE.round(gw), gx + gw / 2, oy + h + 16, ORANGE); }
      if (!row && B.y - (A.y + A.h) > 0.5) { const gy = oy + (A.y + A.h - sb.y), gh = B.y - (A.y + A.h); band(ox + ps, gy, w - ps - pe, gh, ORANGE, `gap ${CORE.round(gh)}`); badge(board, CORE.round(gh), ox + w + 16, gy + gh / 2, ORANGE); }
    }
  }
  // cotes (largeur au-dessus, hauteur à gauche)
  dimension(board, true, oy - 38, ox, ox + w, st.layoutSizingHorizontal || 'FIXED', CORE.round(w), C.gap);
  dimension(board, false, ox - 40, oy, oy + h, st.layoutSizingVertical || 'FIXED', CORE.round(h), C.gap);
  // direction du layout
  if (st.layoutMode) {
    rect(board, P.x + 18, P.y + 18, 30, 30, '#FFFFFF', { radius: 8, name: 'direction' });
    text(board, st.layoutMode === 'HORIZONTAL' ? '→' : st.layoutMode === 'VERTICAL' ? '↓' : '▦', P.x + 26, P.y + 22, { size: 20, weight: '700', color: C.dim, name: 'direction glyph' });
  }
  // liste à droite
  const lx = board.x + P.w + 32 + 20, lw = Math.max(160, Math.min(W - (P.w + 32), 460) - 40);
  let ly = y + 20;
  text(board, GLYPH[e.role] || '⌗', lx, ly + 1, { size: 12, color: C.dim });
  text(board, e.name, lx + 18, ly, { size: 14, weight: '700', w: lw - 18 }); ly += 26;
  ly = attrList(board, lx, ly, st.layoutMode ? containerLines(st, opts) : { width: st.width, height: st.height, layout: t('layout.none') }, opts, lw) + 18;
  listPanel(board, lx - 20, y, lw + 40, ly - y);
  return Math.max(P.y + P.h, ly) + 24;
}

function drawLayout(board, spec, root, y, opts) {
  y = sectionTitle(board, y, t('sec.layoutSpacing'));
  const flexEls = spec.elements.filter(e => e.styles && e.styles.layoutMode && e.styles.layoutMode !== 'GRID');
  const list = (flexEls.length ? flexEls : spec.elements.slice(0, 1)).slice(0, 6);
  list.forEach(e => { y = layoutPanel(board, spec, root, e, y, opts); });
  return y;
}

function drawProps(board, spec, root, y, opts) {
  if (!spec.props.length) return y;
  y = sectionTitle(board, y, t('sec.props'));
  const lw = W - 400;
  // tableau des props
  spec.props.forEach(p => {
    const str = `${p.name}: ${p.values.join(' · ')}  —  ${t('col.default')} ${p.default ?? '—'}`;
    text(board, str, board.x, y, { size: 13, color: C.dim, w: W, labelLen: p.name.length + 1 });
    y += 24;
  });
  y += 24;
  const defV = spec.variants.find(v => spec.props.every(p => v.props[p.name] === p.default));
  const rows = [{ title: t('props.defaultRow'), id: defV && defV.id, changes: null }]
    .concat(spec.propDiffs.map(d => ({ title: d.combo ? d.prop : `${d.prop}: ${d.value}`, id: d.variantId, changes: d.changes })));
  rows.forEach(r => {
    const inst = r.id ? instanceOfVariant(r.id) : null; if (!inst) return;
    inst.name = `Exhibit · ${r.title}`;
    const P = panelWith(board, board.x, y, inst, 48);
    const lx = board.x + P.w + 32 + 20, w = Math.min(W - (P.w + 32), 460) - 40;
    let ly = y + 20;
    text(board, r.title, lx, ly, { size: 14, weight: '700', w }); ly += 26;
    if (r.changes) {
      const list = r.changes.length ? r.changes.slice(0, 14).map(c => `${c.element} · ${CORE.humanize(c.property)}: ${c.from} → ${c.to}`) : [t('props.noChange')];
      if (r.changes.length > 14) list.push(t('draw.truncated', { n: r.changes.length - 14 }));
      list.forEach(l => { text(board, l, lx, ly, { size: 11, color: C.dim, w }); ly += estH(l, 11, w) + 5; });
    } else { text(board, t('props.defaultHint'), lx, ly, { size: 11, color: C.dim, w }); ly += 20; }
    listPanel(board, lx - 20, y, w + 40, ly - y);
    y = Math.max(P.y + P.h, ly) + 24;
  });
  if (spec.missing.length) {
    text(board, t('props.missing'), board.x, y, { size: 14, weight: '700' }); y += 26;
    spec.missing.slice(0, 40).forEach(m => { text(board, m, board.x, y, { size: 11, color: C.dim, w: lw }); y += 18; });
    y += 12;
  }
  return y + 48;
}

/** Modes : capture du composant sous chaque thème de tokens choisi (images), état des sets restauré. */
async function drawModes(board, root, themeIds, y) {
  const cat = penpot.library.local.tokens;
  if (!cat || !themeIds || !themeIds.length) return y;
  y = sectionTitle(board, y, t('sec.modes'));
  const snap = cat.sets.map(s => ({ id: s.id, active: s.active }));
  const activate = th => { const ids = new Set(th.activeSets.map(s => s.id)); cat.sets.forEach(s => { if (s.active !== ids.has(s.id)) s.active = ids.has(s.id); }); };
  const shots = [];
  try {
    for (const id of themeIds) {
      const th = cat.getThemeById(id); if (!th) continue;
      activate(th); await new Promise(r => setTimeout(r, 150));
      const bytes = await root.export({ type: 'png', scale: 2 });
      const img = await penpot.uploadMediaData(`mode-${th.name}`, bytes, 'image/png');
      shots.push({ name: (th.group ? th.group + ' / ' : '') + th.name, img });
    }
  } finally {
    snap.forEach(s => { const set = cat.getSetById(s.id); if (set && set.active !== s.active) set.active = s.active; });
  }
  const b = box(root);
  let x = board.x;
  const pw = Math.max(240, b.w + 96), ph = Math.max(160, b.h + 96);
  shots.forEach(sh => {
    if (x + pw > board.x + W && x > board.x) { x = board.x; y += ph + 56; }
    rect(board, x, y, pw, ph, C.panel, { name: `panel ${sh.name}` });
    const r = rect(board, x + (pw - b.w) / 2, y + (ph - b.h) / 2, b.w, b.h, null, { name: `Mode · ${sh.name}` });
    r.fills = [{ fillOpacity: 1, fillImage: sh.img }];
    text(board, sh.name, x, y + ph + 10, { size: 13, weight: '700' });
    x += pw + 32;
  });
  return y + ph + 104;
}

function drawFoundations(board, spec, y, opts) {
  y = sectionTitle(board, y, t('sec.foundations'));
  const cols = [0, 260, 420, 720], widths = [250, 150, 290, W - 720];
  [t('col.element'), t('col.property'), t('col.token'), t('col.value')].forEach((h, i) => text(board, h.toUpperCase(), board.x + cols[i], y, { size: 10, weight: '700', color: C.dim }));
  y += 20; rect(board, board.x, y, W, 1, C.line, { name: 'rule' }); y += 8;
  spec.styling.slice(0, 200).forEach(r => {
    const tok = CORE.tokenRef(r.token, r.tokenType, opts.tokenFormat === 'dtcg' ? 'name' : opts.tokenFormat);
    const cells = [r.element, r.property, tok || r.style || '—', r.value];
    let h = 0;
    cells.forEach((c, i) => { text(board, c, board.x + cols[i], y, { size: 11, color: i === 2 && (tok || r.style) ? C.pin : i === 0 ? C.ink : C.dim, weight: i === 2 && tok ? '700' : '400', w: widths[i] }); h = Math.max(h, estH(c, 11, widths[i])); });
    y += h + 8; rect(board, board.x, y - 4, W, 1, C.line, { name: 'rule' });
  });
  if (spec.styling.length > 200) { text(board, t('draw.truncated', { n: spec.styling.length - 200 }), board.x, y + 4, { size: 11, color: C.dim }); y += 24; }
  y += 24;
  const list = (title, arr) => {
    if (!arr.length) return;
    text(board, title, board.x, y, { size: 14, weight: '700' }); y += 26;
    arr.forEach(s => { text(board, `${s.name}  ×${s.count}`, board.x, y, { size: 11, color: C.dim, w: W }); y += 18; });
    y += 14;
  };
  list(t('sec.subcomponents'), spec.subcomponents); list(t('sec.assets'), spec.assets);
  return y + 56;
}

function drawData(board, spec, y, opts) {
  y = sectionTitle(board, y, t('sec.data'));
  const data = CORE.toData(spec, opts);
  let str = opts.fileFormat === 'json' ? JSON.stringify(data, null, 2) : CORE.toYAML(data);
  const lines = str.split('\n');
  if (lines.length > 600) str = lines.slice(0, 600).join('\n') + '\n…';
  const n = Math.min(lines.length, 601);
  text(board, str, board.x, y, { size: 10, color: C.ink, w: W, mono: true, lh: '1.3', name: 'Data' });
  return y + n * 13 + 80;
}

/** Sortie précédente mémorisée sur l'ancre (composant ou jeu de variantes). */
const PD = 'anatomy.specBoard';
async function generate(opts) {
  opts = { columns: 1, overwrite: true, ...(opts || {}) };
  const spec = analyze(opts);
  const root = byId(spec.id);
  const anchor = (spec.kind === 'variant-set' || spec.kind === 'variant') ? (byId(spec.containerId) || root) : root;
  const rb = box(anchor);
  let at = { x: rb.x + rb.w + 200, y: rb.y };
  if (opts.overwrite) {
    const prevId = tryCall(anchor, 'getPluginData', PD);
    const prev = prevId ? byId(prevId) : null;
    if (prev) { at = { x: prev.x, y: prev.y }; tryCall(prev, 'remove'); }
  }
  const cols = Math.max(1, Math.min(4, Number(opts.columns) || 1)), GAP = 40, PADO = 96;
  const outer = penpot.createBoard();
  outer.name = `Spec · ${spec.name}`;
  outer.x = at.x; outer.y = at.y;
  outer.resize(cols * CARD_W + (cols - 1) * GAP + 2 * PADO, 400);
  outer.fills = [{ fillColor: C.paper, fillOpacity: 1 }];
  let top = outer.y + PADO;
  text(outer, spec.name, outer.x + PADO, top, { size: 64, weight: '700', color: '#FFFFFF', w: cols * CARD_W, name: 'Title' });
  top += estH(spec.name, 64, cols * CARD_W) + 8;
  text(outer, `${t('kind.' + spec.kind)} · ${spec.size.w} × ${spec.size.h}${spec.variants.length ? ' · ' + t('draw.variants', { n: spec.variants.length }) : ''}`, outer.x + PADO, top, { size: 15, color: '#FFFFFF' });
  top += 80;

  const colH = Array(cols).fill(top);
  const section = async (name, fn) => {
    let c = 0; for (let i = 1; i < cols; i++) if (colH[i] < colH[c]) c = i;
    const sb = penpot.createBoard();
    put(outer, sb);
    sb.name = name; sb.x = outer.x + PADO + c * (CARD_W + GAP); sb.y = colH[c];
    sb.resize(CARD_W, 200); sb.fills = [{ fillColor: C.card, fillOpacity: 1 }]; sb.borderRadius = RADIUS + 4;
    try { sb.clipContent = false; } catch (e) { /* noop */ }
    const cb = penpot.createBoard();
    put(sb, cb);
    cb.name = 'content'; cb.x = sb.x + IN; cb.y = sb.y + IN; cb.resize(W, 200); cb.fills = [];
    try { cb.clipContent = false; } catch (e) { /* noop */ }
    let y = cb.y;
    try { y = await fn(cb, y); } catch (e) { text(cb, `⚠ ${String((e && e.message) || e)}`, cb.x, y, { size: 13, color: C.pin, w: W }); y += 60; }
    const h = Math.max(80, y - cb.y - 16);
    cb.resize(W, h); sb.resize(CARD_W, h + 2 * IN);
    colH[c] = sb.y + sb.height + GAP;
  };
  const S = opts.sections || {};
  if (S.anatomy !== false) await section(t('sec.anatomy'), (b, y) => drawAnatomy(b, spec, root, y, opts));
  if (S.props !== false && spec.props.length) await section(t('sec.props'), (b, y) => drawProps(b, spec, root, y, opts));
  if (S.layout !== false) await section(t('sec.layoutSpacing'), (b, y) => drawLayout(b, spec, root, y, opts));
  if (S.modes && opts.themes && opts.themes.length) await section(t('sec.modes'), (b, y) => drawModes(b, root, opts.themes, y));
  if (S.foundations) await section(t('sec.foundations'), (b, y) => drawFoundations(b, spec, y, opts));
  if (S.data) await section(t('sec.data'), (b, y) => drawData(b, spec, y, opts));
  outer.resize(outer.width, Math.max(...colH) - outer.y - GAP + PADO);
  try { outer.clipContent = true; } catch (e) { /* noop */ }
  tryCall(anchor, 'setPluginData', PD, outer.id);
  tryCall(outer, 'setPluginData', 'anatomy.source', spec.id);
  try { penpot.viewport.zoomIntoView([anchor, outer]); } catch (e) { /* noop */ }
  return { id: outer.id, elements: spec.elements.length };
}

// ---------------------------------------------------------------- messages
const handlers = {
  init: () => ({ selection: describeSelection(), lang: getSetting('lang', null), opts: JSON.parse(getSetting('opts', '{}')), themes: listThemes() }),
  setSetting: ({ key, value }) => { setSetting(key, typeof value === 'string' ? value : JSON.stringify(value)); if (key === 'lang') setLang(value); return true; },
  analyze: ({ opts }) => analyze(opts),
  generate: ({ opts }) => generate(opts),
  select: ({ id }) => { const s = byId(id); if (s) { penpot.selection = [s]; penpot.viewport.zoomIntoView([s]); } return true; },
  themes: () => listThemes(),
  collapse: ({ on }) => { try { penpot.ui.resize(on ? MINI.width : FULL.width, on ? MINI.height : FULL.height); } catch (e) { /* noop */ } return true; },
};

penpot.ui.onMessage(async msg => {
  if (!msg || !msg.type) return;
  if (!handlers[msg.type]) { penpot.ui.sendMessage({ type: 'reply', reqId: msg.reqId, error: `UNKNOWN_ACTION:${msg.type}` }); return; }
  try {
    const result = await handlers[msg.type](msg.payload || {});
    penpot.ui.sendMessage({ type: 'reply', reqId: msg.reqId, result });
  } catch (e) {
    penpot.ui.sendMessage({ type: 'reply', reqId: msg.reqId, error: String((e && e.message) || e) });
  }
});

let selTimer = null;
penpot.on('selectionchange', () => {
  const run = () => { try { send('selection', describeSelection()); } catch (e) { /* noop */ } };
  if (typeof setTimeout !== 'function') return run();
  clearTimeout(selTimer); selTimer = setTimeout(run, 300);
});
