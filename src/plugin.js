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

// ================================================================ dessin sur le canvas — planche en mosaïque
// Une grille de 12 colonnes de tuiles de tailles variables : composant agrandi avec repères (traits droits),
// éléments, variantes, espacements, fondations, modes, données. Texte : 13 px minimum.
const THEMES = {
  dark: { paper: '#181C28', tile: '#222839', tile2: '#2B3247', ink: '#F2F3F8', dim: '#9AA3BA', line: '#38405A', pin: '#E04F27', pad: '#3DD68C', blue: '#6C9BFF', orange: '#FF9E5C', accent: '#FFF487' },
  paper: { paper: '#181C28', tile: '#FFFFFF', tile2: '#F0F0F0', ink: '#111111', dim: '#6F6F6F', line: '#E2E2E2', pin: '#E04F27', pad: '#16A34A', blue: '#2563EB', orange: '#E8590C', accent: '#E04F27' },
};
const C = Object.assign({}, THEMES.dark);
const BW = 1100, OP = 20, TG = 14, TP = 18, RADIUS = 22, MONO_W = 7.8;
const COLW = (BW - 2 * OP - 11 * TG) / 12;
const spanW = n => n * COLW + (n - 1) * TG;
const spanFor = (need, choices) => choices.find(n => spanW(n) >= need) || 12;

/** Ajoute un calque au premier plan de son parent (Penpot insère sinon sous les calques existants). */
function put(parent, shape) {
  parent.appendChild(shape);
  if (tryCall(shape, 'bringToFront') === null && typeof shape.setParentIndex === 'function') { try { shape.setParentIndex(kids(parent).length - 1); } catch (e) { /* noop */ } }
  return shape;
}
const lum = h => { const m = /^#?([0-9a-f]{6})/i.exec(h || ''); if (!m) return 0; const n = parseInt(m[1], 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };

function text(parent, str, x, y, o) {
  o = o || {};
  const tx = penpot.createText(String(str == null || str === '' ? ' ' : str));
  if (!tx) return null;
  put(parent, tx);
  if (o.mono) { try { tx.fontId = 'gfont-roboto-mono'; tx.fontFamily = 'Roboto Mono'; tx.fontVariantId = 'regular'; } catch (e) { /* police par défaut */ } }
  try { tx.fontSize = String(Math.max(13, o.size || 14)); } catch (e) { /* noop */ }
  try { tx.fontWeight = String(o.weight || '400'); } catch (e) { /* noop */ }
  try { tx.fills = [{ fillColor: o.color || C.ink, fillOpacity: 1 }]; } catch (e) { /* noop */ }
  if (o.lh) { try { tx.lineHeight = String(o.lh); } catch (e) { /* noop */ } }
  if (o.ls) { try { tx.letterSpacing = String(o.ls); } catch (e) { /* noop */ } }
  if (o.w) { try { tx.growType = 'auto-height'; tx.resize(o.w, tx.height || 20); } catch (e) { /* noop */ } }
  else { try { tx.growType = 'auto-width'; } catch (e) { /* noop */ } }
  if (o.align) { try { tx.align = o.align; } catch (e) { /* noop */ } }
  if (o.labelLen) { try { const r = tx.getRange(0, o.labelLen); r.fills = [{ fillColor: C.ink, fillOpacity: 1 }]; } catch (e) { /* noop */ } }
  if (o.dimLen) { try { const r = tx.getRange(0, o.dimLen); r.fills = [{ fillColor: C.dim, fillOpacity: 1 }]; } catch (e) { /* noop */ } }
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
function line(parent, pts, color, width) {
  const p = penpot.createPath(); if (!p) return null;
  const d = pts.map((pt, i) => `${i ? 'L' : 'M'}${CORE.round(pt[0])} ${CORE.round(pt[1])}`).join(' ');
  try { p.content = d; } catch (e) { try { p.d = d; } catch (e2) { /* noop */ } }
  put(parent, p);
  p.fills = [];
  p.strokes = [{ strokeColor: color || C.pin, strokeOpacity: 1, strokeWidth: width || 1.5, strokeAlignment: 'center', strokeStyle: 'solid' }];
  p.name = 'line';
  return p;
}
/** Pastille : un board (le remplissage fait la forme), le texte au-dessus. */
function chip(parent, label, x, y, w, h, color, radius, size, name) {
  const bd = penpot.createBoard();
  put(parent, bd);
  bd.resize(w, h); bd.x = x; bd.y = y;
  bd.fills = [{ fillColor: color, fillOpacity: 1 }];
  bd.borderRadius = radius;
  try { bd.clipContent = false; } catch (e) { /* noop */ }
  bd.name = name;
  const tx = text(bd, label, x, y + (h - size * 1.25) / 2, { size, weight: '700', color: lum(color) > 0.6 ? '#111111' : '#FFFFFF', w, align: 'center', name: 'label' });
  if (tx) { try { tx.verticalAlign = 'center'; } catch (e) { /* noop */ } }
  return bd;
}
const pin = (parent, n, cx, cy, r) => { r = r || 12; return chip(parent, n, cx - r, cy - r, r * 2, r * 2, C.pin, r, 13, `Marker ${n}`); };
function badge(parent, label, cx, cy, color) {
  const s = String(label), w = Math.max(26, s.length * 8 + 12);
  return chip(parent, s, cx - w / 2, cy - 10, w, 20, color, 5, 13, s);
}
const estH = (str, size, w) => Math.max(1, Math.ceil(String(str).length * size * 0.52 / w)) * size * 1.35;
/** Hauteur d'un texte : la lecture de tx.height est peu fiable juste après création, on prend le max avec une estimation par ligne. */
const textH = (tx, str, size, w, mono) => {
  const cw = size * (mono ? 0.62 : 0.56);
  const est = String(str).split('\n').reduce((a, l) => a + Math.max(1, Math.ceil(l.length * cw / Math.max(20, w))), 0) * size * 1.45;
  const h = tx && Number(tx.height);
  return Math.max(est, h > 0 ? h : 0);
};
/** Dimensions (px) d'un PNG lues dans son en-tête. */
const pngSize = b => { try { if (!b || b.length < 24) return null; const r = i => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0; const w = r(16), h = r(20); return w > 0 && h > 0 ? { w, h } : null; } catch (e) { return null; } };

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

// ---- auto-layout : chaque tuile et chaque contenu est un board flex ; seules les zones « dessin » (composant + repères,
// panneau d'espacement) sont des boards fixes à coordonnées absolues, construits à part puis insérés dans la tuile.
const ORG = { x: 0, y: 0 };
const FLEXES = [], FILLTX = [];
let REV = false; // Penpot peut empiler les enfants flex dans l'ordre inverse : détecté au lancement (probe)
function flexOn(b, o) {
  let f = null;
  try { f = b.addFlexLayout(); } catch (e) { f = null; }
  if (!f) return null;
  const p = Array.isArray(o.pad) ? o.pad : [o.pad || 0, o.pad || 0, o.pad || 0, o.pad || 0];
  const set = (k, v) => { try { f[k] = v; } catch (e) { /* noop */ } };
  set('dir', o.dir || 'column'); set('wrap', o.wrap ? 'wrap' : 'nowrap');
  set('rowGap', o.gapY != null ? o.gapY : (o.gap || 0)); set('columnGap', o.gap || 0);
  set('topPadding', p[0]); set('rightPadding', p[1]); set('bottomPadding', p[2]); set('leftPadding', p[3]);
  set('alignItems', o.ai || 'start'); set('justifyContent', o.jc || 'start');
  return f;
}
/** Réglage de la taille d'un enfant dans un parent flex : 'fill' | 'auto' | 'fix'. */
function applyChild(s, h, v) {
  try { const lc = s.layoutChild; if (!lc) return; if (h) lc.horizontalSizing = h; if (v) lc.verticalSizing = v; } catch (e) { /* noop */ }
}
// Construction en deux temps : on crée d'abord tous les calques (sans layout), puis on active les auto-layouts du plus profond au plus haut,
// puis les tailles des enfants. Penpot ne recalcule ainsi chaque niveau qu'une fois, au lieu de recalculer à chaque calque ajouté.
const OPS = { flex: [], child: [] };
let DEFER = false;
function setChild(s, h, v) { if (DEFER) OPS.child.push(() => applyChild(s, h, v)); else applyChild(s, h, v); }
/** Les textes « fill » ont été créés avant que leur largeur soit connue : on force Penpot à recalculer leur hauteur une fois les layouts posés. */
async function settleText() {
  await new Promise(r => setTimeout(r, 200));
  FILLTX.forEach(tx => { try { tx.growType = 'fixed'; tx.growType = 'auto-height'; } catch (e) { /* noop */ } });
  FILLTX.length = 0;
  await new Promise(r => setTimeout(r, 120));
}
function flushOps() {
  DEFER = false;
  OPS.flex.reverse().forEach(fn => { try { fn(); } catch (e) { /* noop */ } });
  OPS.child.forEach(fn => { try { fn(); } catch (e) { /* noop */ } });
  OPS.flex.length = 0; OPS.child.length = 0;
}
/** Board flex. o : dir, gap, gapY, pad, ai, jc, wrap, fill, radius, stroke, w, h, hs/vs (taille propre : 'fix'|'auto'), cw/ch (comme enfant : 'fill'|'auto'|'fix'). */
function frame(parent, name, o) {
  o = o || {};
  const b = penpot.createBoard();
  b.name = name;
  if (o.w || o.h) b.resize(o.w || b.width, o.h || b.height);
  b.fills = o.fill ? [{ fillColor: o.fill, fillOpacity: 1 }] : [];
  if (o.radius) b.borderRadius = o.radius;
  if (o.stroke) b.strokes = [{ strokeColor: o.stroke, strokeOpacity: 1, strokeWidth: o.strokeWidth || 1, strokeAlignment: 'inner', strokeStyle: 'solid' }];
  try { b.clipContent = !!o.clip; } catch (e) { /* noop */ }
  if (parent) put(parent, b);
  const lay = () => {
    if (flexOn(b, o)) FLEXES.push(b);
    try { b.horizontalSizing = o.hs || 'auto'; b.verticalSizing = o.vs || 'auto'; } catch (e) { /* noop */ }
  };
  if (DEFER) OPS.flex.push(lay); else lay();
  if (parent && (o.cw || o.ch)) setChild(b, o.cw, o.ch);
  return b;
}
/** Zone de dessin à coordonnées absolues (non flex), créée hors de tout parent. */
function canvas(name, w, h, o) {
  o = o || {};
  const b = penpot.createBoard();
  b.name = name; b.resize(w, h); b.x = ORG.x; b.y = ORG.y;
  b.fills = o.fill ? [{ fillColor: o.fill, fillOpacity: 1 }] : [];
  if (o.radius) b.borderRadius = o.radius;
  try { b.clipContent = false; } catch (e) { /* noop */ }
  return b;
}
/** Texte dans un parent flex : largeur du parent (fill, retour à la ligne) ou largeur du contenu. */
function txt(parent, str, o) {
  o = o || {};
  const s = o.mono ? String(str).replace(/→/g, '->') : String(str);
  const tx = penpot.createText(s === '' ? ' ' : s);
  if (!tx) return null;
  put(parent, tx);
  if (o.mono) { try { tx.fontId = 'gfont-roboto-mono'; tx.fontFamily = 'Roboto Mono'; tx.fontVariantId = 'regular'; } catch (e) { /* police par défaut */ } }
  try { tx.fontSize = String(Math.max(13, o.size || 14)); } catch (e) { /* noop */ }
  try { tx.fontWeight = String(o.weight || '400'); } catch (e) { /* noop */ }
  try { tx.fills = [{ fillColor: o.color || C.ink, fillOpacity: 1 }]; } catch (e) { /* noop */ }
  if (o.lh) { try { tx.lineHeight = String(o.lh); } catch (e) { /* noop */ } }
  if (o.ls) { try { tx.letterSpacing = String(o.ls); } catch (e) { /* noop */ } }
  if (o.w) { try { tx.growType = 'auto-height'; tx.resize(o.w, tx.height || 20); } catch (e) { /* noop */ } }
  else { try { tx.growType = o.fill ? 'auto-height' : 'auto-width'; } catch (e) { /* noop */ } }
  if (o.fill) FILLTX.push(tx);
  if (o.align) { try { tx.align = o.align; } catch (e) { /* noop */ } }
  if (o.labelLen) { try { tx.getRange(0, o.labelLen).fills = [{ fillColor: C.ink, fillOpacity: 1 }]; } catch (e) { /* noop */ } }
  if (o.dimLen) { try { tx.getRange(0, o.dimLen).fills = [{ fillColor: C.dim, fillOpacity: 1 }]; } catch (e) { /* noop */ } }
  if (o.name) tx.name = o.name;
  if (o.w) setChild(tx, 'fix', 'auto'); else if (o.fill) setChild(tx, 'fill', 'auto'); else setChild(tx, 'auto', 'auto');
  return tx;
}
/** Texte unique multi-couleurs : ranges = [[début, fin, couleur], …]. Un seul calque au lieu d'un par fragment (la création de texte est le poste le plus lent). */
function rich(parent, str, o, ranges) {
  const tx = txt(parent, str, o);
  if (tx) (ranges || []).forEach(([a, b, c]) => { if (b > a) { try { tx.getRange(a, b).fills = [{ fillColor: c, fillOpacity: 1 }]; } catch (e) { /* noop */ } } });
  return tx;
}
/** Teste l'ordre réel des enfants d'un board flex (le dernier ajouté doit se retrouver en dernier). */
async function probeOrder() {
  REV = false;
  try {
    const p = frame(null, 'probe', { dir: 'column', w: 40, h: 40, hs: 'fix', vs: 'fix' });
    const a = rect(p, 0, 0, 10, 10, '#000000'), b = rect(p, 0, 0, 10, 10, '#000000');
    await new Promise(r => setTimeout(r, 120));
    REV = Number(b.y) < Number(a.y) - 0.5;
    p.remove();
  } catch (e) { REV = false; }
}
/** Marqueur numéroté (flex centré). */
function pinFlex(parent, n) {
  const b = frame(parent, `Marker ${n}`, { w: 24, h: 24, fill: C.pin, radius: 12, dir: 'row', ai: 'center', jc: 'center', hs: 'fix', vs: 'fix', cw: 'fix', ch: 'fix' });
  txt(b, n, { size: 13, weight: '700', color: '#FFFFFF', name: 'label' });
  return b;
}

// ---- tuiles
function tile(parent, w, name) {
  return frame(parent, name, { dir: 'column', gap: 14, pad: TP, fill: C.tile, radius: RADIUS, w, hs: 'fix', vs: 'auto', cw: 'fill' });
}
function tileTitle(tb, label) {
  const r = frame(tb, 'Tile title', { dir: 'row', gap: 10, ai: 'center' });
  const d = rect(r, 0, 0, 8, 8, C.accent, { radius: 2, name: 'dot' }); setChild(d, 'fix', 'fix');
  txt(r, String(label).toUpperCase(), { size: 13, weight: '700', color: C.dim, ls: '1.5', name: 'Tile title' });
  return r;
}
const isTok = v => !!(v && typeof v === 'object' && '$token' in v);
const tokName = (v, opts) => CORE.tokenRef(v.$token, v.$type, opts.tokenFormat === 'dtcg' ? 'name' : opts.tokenFormat);
const valStr = (v, opts) => (isTok(v) ? tokName(v, opts) : CORE.displayVal(v, opts));

/** Tags « clé valeur » d'un élément ; les valeurs liées à un token ont un contour. */
function chipsOf(e, opts) {
  const s = e.styles || {}, out = [];
  const add = (k, v) => { if (v == null || v === '') return; out.push([k, valStr(v, opts), isTok(v)]); };
  if (isTok(s.width) || isTok(s.height)) { add('w', s.width); add('h', s.height); } else add('size', `${s.width} × ${s.height}`);
  if (s.rotation) add('rotation', `${s.rotation}°`);
  add('fill', s.backgroundColor); add('color', s.textColor);
  add('radius', s.cornerRadius);
  if (s.layoutMode) {
    add('gap', s.itemSpacing);
    const p = s.padding || {}, vs = [p.top, p.end, p.bottom, p.start];
    if (vs.some(v => v != null)) { const tk = vs.find(isTok); out.push(['pad', tk ? tokName(tk, opts) : vs.map(v => numOf2(v)).join(' '), !!tk]); }
  }
  const ty = s.typography;
  if (ty) { if (ty.$token) out.push(['type', tokName(ty, opts), true]); else add('font', `${valStr(ty.fontFamily, opts) === '—' ? '' : valStr(ty.fontFamily, opts)} ${valStr(ty.fontSize, opts) === '—' ? '' : valStr(ty.fontSize, opts)}`.trim()); }
  if (s.borderColor) add('stroke', s.borderColor);
  return out.slice(0, 8);
}
/** Tags d'un élément en un seul texte : clés en gris, valeurs liées à un token en couleur d'accent. */
function tagLines(items) {
  let str = '', ranges = [];
  items.forEach(([k, v, tok], i) => {
    if (i) str += '    ';
    ranges.push([str.length, str.length + k.length, C.dim]);
    str += k + ' ';
    if (tok) ranges.push([str.length, str.length + v.length, C.accent]);
    str += v;
  });
  return { str, ranges };
}

// ---- tuile Anatomy (composant agrandi, repères à traits droits)
async function buildHero(tb, w, ctx) {
  const { spec, root } = ctx;
  tileTitle(tb, t('sec.anatomy'));
  const b = box(root);
  let k = Math.min(4, (w - 110) / Math.max(1, b.w), 300 / Math.max(1, b.h));
  k = k >= 1.5 ? Math.floor(k * 2) / 2 : 1;
  const topPad = 84;
  let art = null, img = null, isz = null;
  if (k > 1) {
    try { const bytes = await root.export({ type: 'png', scale: k }); isz = pngSize(bytes); img = await penpot.uploadMediaData('anatomy', bytes, 'image/png'); } catch (e) { img = null; }
    if (!img) k = 1;
  }
  const aw = b.w * k, ah = b.h * k;
  const stage = canvas('Anatomy stage', w, ah + 2 * topPad, { fill: C.tile2, radius: 16 });
  const sx = stage.x, sy = stage.y;
  const ax = CORE.round(sx + (w - aw) / 2), ay = CORE.round(sy + topPad);
  if (k > 1) {
    const iw = isz ? isz.w : aw, ih = isz ? isz.h : ah;
    const r = rect(stage, ax + (aw - iw) / 2, ay + (ah - ih) / 2, iw, ih, null, { name: `Artwork · anatomy ×${k}` }); r.fills = [{ fillOpacity: 1, fillImage: img }];
  } else { art = artworkOf(root); if (art) { art.name = 'Artwork · anatomy'; put(stage, art); art.x = ax; art.y = ay; } }
  const sides = { T: [], B: [] };
  const cy0 = ay + ah / 2;
  spec.elements.forEach(e => {
    const ex = ax + e.box.x * k, ey = ay + e.box.y * k, ew = Math.max(1, e.box.w * k), eh = Math.max(1, e.box.h * k);
    const full = e.box.w >= b.w * 0.9 && e.box.h >= b.h * 0.9;
    let side;
    if (e.n === 1) side = 'T';
    else if (full) side = sides.T.length <= sides.B.length ? 'T' : 'B';
    else side = ey + eh / 2 < cy0 ? 'T' : 'B';
    sides[side].push({ e, ex, ey, ew, eh, ecx: ex + ew / 2 });
  });
  const STEP = 30;
  Object.keys(sides).forEach(side => {
    const used = [];
    sides[side].sort((a, c) => a.ecx - c.ecx).forEach(it => {
      const lo = it.ex + 6, hi = it.ex + it.ew - 6;
      const ok = p => p >= lo && p <= Math.max(lo, hi) && !used.some(u => Math.abs(u - p) < STEP);
      let pos = null;
      for (let i = 0; i < 12 && pos === null; i++) { const d = Math.ceil(i / 2) * STEP * (i % 2 ? 1 : -1); const p = it.ecx + d; if (ok(p)) pos = p; }
      if (pos === null) pos = Math.min(Math.max(it.ecx, lo), Math.max(lo, hi));
      used.push(pos);
      pos = CORE.round(pos);
      const py = side === 'T' ? ay - 46 : ay + ah + 46;
      const endY = side === 'T' ? it.ey : it.ey + it.eh;
      line(stage, [[pos, side === 'T' ? py + 12 : py - 12], [pos, endY]], C.pin);
      rect(stage, pos - 3, endY - 3, 6, 6, C.pin, { radius: 3, name: 'anchor' });
      pin(stage, it.e.n, pos, py);
    });
  });
  put(tb, stage); setChild(stage, 'fix', 'fix');
}

// ---- tuile Éléments
async function buildElements(tb, w, ctx) {
  const { spec, opts } = ctx;
  tileTitle(tb, t('sec.elements'));
  const grid = frame(tb, 'Elements', { dir: 'row', wrap: true, gap: 24, gapY: 18, cw: 'fill' });
  const ew = Math.floor((w - 24) / 2);
  spec.elements.forEach((e, i) => {
    const row = frame(grid, `Element ${e.n}`, { dir: 'row', gap: 10, ai: 'start', w: ew, hs: 'fix', vs: 'auto' });
    pinFlex(row, e.n);
    const col = frame(row, 'Element body', { dir: 'column', gap: 4, cw: 'fill' });
    txt(col, e.name, { size: 14, weight: '700', fill: true, name: e.name });
    let sub = `${t('role.' + e.role) !== 'role.' + e.role ? t('role.' + e.role) : e.role} · ${e.box.w} × ${e.box.h}`;
    if (e.text) sub = `“${e.text.slice(0, 28)}” · ${sub}`;
    else if (e.component) sub = `${e.component} · ${sub}`;
    const tg = tagLines(chipsOf(e, opts));
    const off = sub.length + 1;
    rich(col, sub + '\n' + tg.str, { size: 13, color: C.ink, fill: true, lh: '1.5' }, [[0, sub.length, C.dim]].concat(tg.ranges.map(([x, y, c]) => [x + off, y + off, c])));
  });
}

// ---- tuile Props (matrice de variantes)
async function buildProps(tb, w, ctx) {
  const { spec } = ctx;
  tileTitle(tb, t('sec.props'));
  const defV = spec.variants.find(v => spec.props.every(p => v.props[p.name] === p.default));
  for (const p of spec.props.slice(0, 3)) {
    const head = frame(tb, `Prop ${p.name}`, { dir: 'row', gap: 10, ai: 'center', cw: 'fill' });
    txt(head, p.name, { size: 15, weight: '700' });
    txt(head, `${t('draw.values', { n: p.values.length })} · ${t('col.default')} ${p.default ?? '—'}`, { size: 13, color: C.dim });
    const cells = p.values.map(val => {
      const isDef = val === p.default;
      const id = isDef ? (defV && defV.id) : ((spec.propDiffs.find(d => d.prop === p.name && d.value === val) || {}).variantId);
      return { val, isDef, inst: id ? instanceOfVariant(id) : null };
    });
    const shown = cells.filter(c => c.inst);
    const mw = Math.max(40, ...shown.map(c => box(c.inst).w));
    const cw = Math.max(120, Math.ceil(mw) + 32);
    const grid = frame(tb, 'Variants', { dir: 'row', wrap: true, gap: 8, gapY: 8, cw: 'fill' });
    cells.forEach(c => {
      const cell = frame(grid, `cell ${c.val}`, { dir: 'column', gap: 12, pad: [16, 8, 12, 8], ai: 'center', fill: C.tile2, radius: 14, stroke: c.isDef ? C.accent : null, strokeWidth: 2, w: cw, hs: 'fix', vs: 'auto' });
      if (c.inst) { c.inst.name = `Exhibit · ${p.name}=${c.val}`; put(cell, c.inst); setChild(c.inst, 'fix', 'fix'); }
      txt(cell, c.isDef ? `${c.val} · ${t('col.default')}` : String(c.val), { size: 13, color: c.isDef ? C.accent : C.dim, align: 'center' });
    });
  }
  const lines = [];
  spec.propDiffs.forEach(d => {
    if (lines.length >= 8) return;
    const c = (d.changes || [])[0];
    lines.push(`${d.combo ? d.prop : d.value} → ${c ? `${c.element} · ${CORE.humanize(c.property)} ${c.from} → ${c.to}` : t('props.noChange')}`);
  });
  if (lines.length) {
    const col = frame(tb, 'Differences', { dir: 'column', gap: 4, cw: 'fill' });
    lines.forEach(l => txt(col, l, { size: 13, color: C.dim, fill: true }));
  }
  if (spec.missing.length) txt(tb, `${t('props.missing')}: ${spec.missing.slice(0, 6).join(' · ')}${spec.missing.length > 6 ? ' …' : ''}`, { size: 13, color: C.pin, fill: true, name: 'Missing combinations' });
}

// ---- tuile Layout & spacing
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
/** Liste « Label: valeur » d'attributs : un seul texte, libellés en couleur d'encre. */
function attrList(parent, styles, opts) {
  let str = '', ranges = [];
  Object.keys(styles || {}).forEach(k => {
    if (/Style$/.test(k)) return;
    const label = t('attr.' + k) !== 'attr.' + k ? t('attr.' + k) : CORE.humanize(k);
    let val = CORE.displayVal(styles[k], opts);
    if (styles[k + 'Style']) val += ` · ${styles[k + 'Style']}`;
    if (str) str += '\n';
    ranges.push([str.length, str.length + label.length + 1, C.ink]);
    str += `${label}: ${val}`;
  });
  return rich(parent, str || ' ', { size: 13, color: C.dim, fill: true, lh: '1.55', name: 'Attributes' }, ranges);
}

/** Pointe de flèche dont la pointe est en (x, y) ; dir = direction vers laquelle elle pointe. */
function arrowHead(parent, x, y, dir, color) {
  const P = { r: [[x - 5, y - 3], [x, y], [x - 5, y + 3]], l: [[x + 5, y - 3], [x, y], [x + 5, y + 3]], d: [[x - 3, y - 5], [x, y], [x + 3, y - 5]], u: [[x - 3, y + 5], [x, y], [x + 3, y + 5]] }[dir];
  return line(parent, P, color, 1);
}
/** Cote : trait + extrémités selon le dimensionnement (Fixed : barres, Hug : flèches vers l'intérieur, Fill : flèches vers l'extérieur), valeur au milieu. */
function dimension(parent, hor, pos, a, b, sizing, label, color) {
  const pt = (u, v) => hor ? [u, v] : [v, u];
  line(parent, [pt(a, pos), pt(b, pos)], color, 1);
  const sz = String(sizing || 'FIXED').toUpperCase();
  const ends = [[a, hor ? 'r' : 'd', hor ? 'l' : 'u'], [b, hor ? 'l' : 'u', hor ? 'r' : 'd']];
  ends.forEach(([u, inward, outward], i) => {
    if (sz.indexOf('HUG') >= 0) arrowHead(parent, ...pt(i ? u - 10 : u + 10, pos), inward, color);
    else if (sz.indexOf('FILL') >= 0) arrowHead(parent, ...pt(u, pos), outward, color);
    else line(parent, [pt(u, pos - 5), pt(u, pos + 5)], color, 1);
  });
  badge(parent, label, ...pt((a + b) / 2, pos), color);
}
const numOf2 = v => (v && typeof v === 'object' && '$token' in v ? Number(v.value) || 0 : Number(v) || 0);

/** Zone de dessin d'un conteneur : copie estompée, contour bleu, bandes de padding (vert) et d'espacement (orange) avec valeurs, cotes. */
function layoutCanvas(spec, root, e, w, opts) {
  const src = byId(e.id); if (!src) return null;
  const art = e.id === root.id ? artworkOf(root) : tryCall(src, 'clone');
  if (!art) return null;
  art.name = `Artwork · layout · ${e.name}`;
  const sb = box(src), PAD = 64;
  const cv = canvas(`Layout · ${e.name}`, w, sb.h + 2 * PAD, { fill: C.tile2, radius: 16 });
  const x = cv.x, y = cv.y;
  put(cv, art);
  const ox = CORE.round(x + (w - sb.w) / 2), oy = CORE.round(y + PAD);
  art.x = ox; art.y = oy;
  try { art.opacity = 0.45; } catch (err) { /* noop */ }
  const bw = sb.w, bh = sb.h;
  const st = e.styles || {}, pd = st.padding || {};
  const pt = numOf2(pd.top), pb = numOf2(pd.bottom), ps = numOf2(pd.start), pe = numOf2(pd.end);
  rect(cv, ox, oy, bw, bh, null, { stroke: C.blue, name: 'node outline' });
  const band = (bx, by, bbw, bbh, c, nm) => rect(cv, bx, by, bbw, bbh, c, { opacity: 0.4, stroke: c, name: nm });
  if (pt) { band(ox, oy, bw, pt, C.pad, `padding-top ${pt}`); badge(cv, CORE.round(pt), ox - 18, oy + pt / 2, C.pad); }
  if (pb) { band(ox, oy + bh - pb, bw, pb, C.pad, `padding-bottom ${pb}`); badge(cv, CORE.round(pb), ox - 18, oy + bh - pb / 2, C.pad); }
  if (ps) { band(ox, oy, ps, bh, C.pad, `padding-start ${ps}`); badge(cv, CORE.round(ps), ox + ps / 2, oy - 18, C.pad); }
  if (pe) { band(ox + bw - pe, oy, pe, bh, C.pad, `padding-end ${pe}`); badge(cv, CORE.round(pe), ox + bw - pe / 2, oy - 18, C.pad); }
  const row = st.layoutMode === 'HORIZONTAL';
  if (st.layoutMode && st.layoutMode !== 'GRID') {
    const ch = orderedKids(src).filter(k => !isHidden(k) && !(g(k, 'layoutChild', {}) || {}).absolute);
    for (let i = 0; i < ch.length - 1; i++) {
      const A = box(ch[i]), B = box(ch[i + 1]);
      if (row && B.x - (A.x + A.w) > 0.5) { const gx = ox + (A.x + A.w - sb.x), gw = B.x - (A.x + A.w); band(gx, oy + pt, gw, bh - pt - pb, C.orange, `gap ${CORE.round(gw)}`); badge(cv, CORE.round(gw), gx + gw / 2, oy + bh + 18, C.orange); }
      if (!row && B.y - (A.y + A.h) > 0.5) { const gy = oy + (A.y + A.h - sb.y), gh = B.y - (A.y + A.h); band(ox + ps, gy, bw - ps - pe, gh, C.orange, `gap ${CORE.round(gh)}`); badge(cv, CORE.round(gh), ox + bw + 18, gy + gh / 2, C.orange); }
    }
  }
  dimension(cv, true, oy - 40, ox, ox + bw, st.layoutSizingHorizontal || 'FIXED', CORE.round(bw), C.blue);
  dimension(cv, false, ox - 44, oy, oy + bh, st.layoutSizingVertical || 'FIXED', CORE.round(bh), C.blue);
  if (st.layoutMode) {
    rect(cv, x + 12, y + 12, 34, 34, C.tile, { radius: 8, name: 'direction' });
    dirIcon(cv, st.layoutMode, x + 17, y + 17, 24);
  }
  return cv;
}
// Icônes Material Symbols (viewBox 0 -960 960 960) : flèche droite, flèche bas, grille
const DIR_ICONS = {
  HORIZONTAL: 'M686-450H160v-60h526L438-758l42-42 320 320-320 320-42-42 248-248Z',
  VERTICAL: 'M450-800v526L202-522l-42 42 320 320 320-320-42-42-248 248v-526h-60Z',
  GRID: 'M120-510v-330h330v330H120Zm0 390v-330h330v330H120Zm390-390v-330h330v330H510Zm0 390v-330h330v330H510ZM180-570h210v-210H180v210Zm390 0h210v-210H570v210Zm0 390h210v-210H570v210Zm-390 0h210v-210H180v210Zm390-390Zm0 180Zm-180 0Zm0-180Z',
};
function dirIcon(parent, mode, x, y, size) {
  const d = DIR_ICONS[mode] || DIR_ICONS.GRID;
  const color = C.dim;
  try {
    const sh = penpot.createShapeFromSvg(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 -960 960 960"><path d="${d}" fill="${color}"/></svg>`);
    if (!sh) return null;
    put(parent, sh); sh.name = 'direction icon';
    try { sh.resize(size, size); } catch (e) { /* noop */ }
    sh.x = x; sh.y = y;
    return sh;
  } catch (e) { return null; }
}
const layoutList = (spec, root) => {
  const flexEls = spec.elements.filter(e => e.styles && e.styles.layoutMode && e.styles.layoutMode !== 'GRID');
  return (flexEls.length ? flexEls : spec.elements.slice(0, 1)).slice(0, 4);
};
async function buildLayout(tb, w, ctx) {
  const { spec, root, opts } = ctx;
  tileTitle(tb, t('sec.layoutSpacing'));
  layoutList(spec, root).forEach(e => {
    const sbw = box(byId(e.id) || root).w;
    const cvw = Math.min(w, Math.max(320, sbw + 2 * 64));
    const sideBySide = cvw <= w * 0.62;
    const blk = frame(tb, `Layout ${e.name}`, { dir: sideBySide ? 'row' : 'column', gap: 24, cw: 'fill' });
    const cv = layoutCanvas(spec, root, e, cvw, opts);
    if (cv) { put(blk, cv); setChild(cv, 'fix', 'fix'); }
    const info = frame(blk, 'Container info', { dir: 'column', gap: 10, cw: 'fill' });
    txt(info, e.name, { size: 14, weight: '700', fill: true, name: e.name });
    const st = e.styles || {};
    attrList(info, st.layoutMode ? containerLines(st, opts) : { width: st.width, height: st.height, layout: t('layout.none') }, opts);
  });
  const leg = frame(tb, 'Legend', { dir: 'row', gap: 18, wrap: true, cw: 'fill' });
  [[C.pad, t('col.padding')], [C.orange, t('col.gap')], [C.blue, t('legend.size')]].forEach(([c, l]) => {
    const it = frame(leg, `legend ${l}`, { dir: 'row', gap: 6, ai: 'center' });
    const sw = rect(it, 0, 0, 10, 10, c, { radius: 3, name: 'swatch' }); setChild(sw, 'fix', 'fix');
    txt(it, l, { size: 13, color: C.dim });
  });
}

// ---- tuile Foundations
async function buildFoundations(tb, w, ctx) {
  const { spec, opts } = ctx;
  tileTitle(tb, t('sec.foundations'));
  const seen = new Set(), rows = [];
  spec.styling.forEach(r => {
    const tok = CORE.tokenRef(r.token, r.tokenType, opts.tokenFormat === 'dtcg' ? 'name' : opts.tokenFormat);
    const name = tok || r.style || null;
    const key = (name || r.property) + '|' + r.value;
    if (seen.has(key)) return; seen.add(key);
    rows.push({ name, prop: r.property, value: String(r.value == null ? '' : r.value), raw: !name });
  });
  const vgrid = frame(tb, 'Values', { dir: 'row', wrap: true, gap: 20, gapY: 14, cw: 'fill' });
  const vw = Math.floor((w - 2 * 20) / 3);
  rows.slice(0, 18).forEach(r => {
    const col = /^#([0-9a-f]{6})/i.exec(r.value);
    const row = frame(vgrid, `Value ${r.name || r.prop}`, { dir: 'row', gap: 10, ai: 'start', w: vw, hs: 'fix', vs: 'auto' });
    if (col) { const sw = rect(row, 0, 0, 22, 22, '#' + col[1], { radius: 6, stroke: C.line, name: 'swatch' }); setChild(sw, 'fix', 'fix'); }
    const l1 = r.raw ? `${r.prop} · raw` : r.name;
    rich(row, `${l1}\n${r.value}`, { size: 13, color: C.dim, fill: true, lh: '1.45', name: l1 }, [[0, l1.length, r.raw ? C.orange : C.ink]]);
  });
  if (rows.length > 18) txt(tb, t('draw.truncated', { n: rows.length - 18 }), { size: 13, color: C.dim });
  const all = spec.styling.length, tk = spec.styling.filter(r => r.token || r.style).length;
  if (all) {
    const bar = frame(tb, 'Ratio', { dir: 'row', w, h: 8, fill: C.tile2, radius: 4, clip: true, hs: 'fix', vs: 'fix', cw: 'fill', ch: 'fix' });
    if (tk) { const a = rect(bar, 0, 0, Math.max(4, w * tk / all), 8, C.accent, { name: 'tokens' }); setChild(a, 'fix', 'fix'); }
    if (tk < all) { const r2 = rect(bar, 0, 0, w * (all - tk) / all, 8, C.pin, { name: 'raw' }); setChild(r2, 'fix', 'fix'); }
    txt(tb, t('found.ratio', { a: tk, b: all }), { size: 13, color: C.dim, fill: true });
  }
}

// ---- tuile Modes
async function buildModes(tb, w, ctx) {
  const { root, opts } = ctx;
  tileTitle(tb, t('sec.modes'));
  const cat = penpot.library.local.tokens;
  const themeIds = opts.themes;
  if (!cat || !themeIds || !themeIds.length) return;
  const snap = cat.sets.map(s => ({ id: s.id, active: s.active }));
  const activate = th => { const ids = new Set(th.activeSets.map(s => s.id)); cat.sets.forEach(s => { if (s.active !== ids.has(s.id)) s.active = ids.has(s.id); }); };
  const shots = [];
  try {
    for (const id of themeIds) {
      const th = cat.getThemeById(id); if (!th) continue;
      activate(th); await new Promise(r => setTimeout(r, 150));
      const bytes = await root.export({ type: 'png', scale: 2 });
      const sz = pngSize(bytes) || { w: box(root).w * 2, h: box(root).h * 2 };
      const img = await penpot.uploadMediaData(`mode-${th.name}`, bytes, 'image/png');
      shots.push({ name: (th.group ? th.group + ' / ' : '') + th.name, img, nw: sz.w / 2, nh: sz.h / 2 });
    }
  } finally {
    snap.forEach(s => { const set = cat.getSetById(s.id); if (set && set.active !== s.active) set.active = s.active; });
  }
  const mw = Math.max(1, ...shots.map(s => s.nw));
  const sc = Math.min(1, (w / 2 - 40) / mw), cw = Math.ceil(mw * sc) + 40;
  const grid = frame(tb, 'Modes', { dir: 'row', wrap: true, gap: 8, gapY: 8, cw: 'fill' });
  shots.forEach(sh => {
    const cell = frame(grid, `panel ${sh.name}`, { dir: 'column', gap: 12, pad: [16, 8, 12, 8], ai: 'center', fill: C.tile2, radius: 14, w: cw, hs: 'fix', vs: 'auto' });
    const r = rect(cell, 0, 0, sh.nw * sc, sh.nh * sc, null, { name: `Mode · ${sh.name}` });
    r.fills = [{ fillOpacity: 1, fillImage: sh.img }]; setChild(r, 'fix', 'fix');
    txt(cell, sh.name, { size: 13, color: C.dim, align: 'center' });
  });
}

// ---- tuile Data contract
async function buildData(tb, w, ctx) {
  const { spec, opts } = ctx;
  tileTitle(tb, t('sec.data'));
  const data = CORE.toData(spec, opts);
  let str = opts.fileFormat === 'json' ? JSON.stringify(data, null, 2) : CORE.toYAML(data);
  const lines = str.split('\n');
  if (lines.length > 600) str = lines.slice(0, 600).join('\n') + '\n…';
  const panel = frame(tb, 'Code', { dir: 'column', pad: 14, fill: C.tile2, radius: 14, cw: 'fill' });
  txt(panel, str, { size: 13, color: C.ink, fill: true, mono: true, lh: '1.45', name: 'Data' });
}

/** Sortie précédente mémorisée sur l'ancre (composant ou jeu de variantes). */
const PD = 'anatomy.specBoard';
function pill(parent, label, warn) {
  const p = frame(parent, `chip ${label}`, { dir: 'row', pad: [5, 14, 5, 14], radius: 15, stroke: warn ? C.pin : '#4A5373' });
  txt(p, label, { size: 13, color: warn ? '#FF9A7A' : '#C8CEE0', name: label });
}
async function generate(opts) {
  opts = { tiles: 'dark', overwrite: true, ...(opts || {}) };
  Object.assign(C, THEMES[opts.tiles === 'paper' ? 'paper' : 'dark']);
  const T0 = Date.now(), TM = [];
  const lap = n => TM.push(`${n} ${((Date.now() - T0) / 1000).toFixed(1)}s`);
  const spec = analyze(opts); lap('analyse');
  const root = byId(spec.id);
  const anchor = (spec.kind === 'variant-set' || spec.kind === 'variant') ? (byId(spec.containerId) || root) : root;
  const rb = box(anchor);
  let at = { x: rb.x + rb.w + 200, y: rb.y };
  if (opts.overwrite) {
    const prevId = tryCall(anchor, 'getPluginData', PD);
    const prev = prevId ? byId(prevId) : null;
    if (prev) { at = { x: prev.x, y: prev.y }; tryCall(prev, 'remove'); }
  }
  ORG.x = at.x; ORG.y = at.y;
  DEFER = false; FILLTX.length = 0; FLEXES.length = 0; OPS.flex.length = 0; OPS.child.length = 0;
  await probeOrder(); lap('probe');
  DEFER = true;
  const outer = frame(null, `Spec · ${spec.name}`, { dir: 'column', gap: TG, pad: OP, fill: C.paper, radius: 28, w: BW, hs: 'fix', vs: 'auto' });
  outer.x = at.x; outer.y = at.y;
  // en-tête : titre + pastilles
  const titleW = BW - 2 * OP - 16;
  const titleLines = Math.max(1, Math.ceil(String(spec.name).length * 64 * 0.6 / titleW));
  const titleH = titleLines * 78;
  const head = frame(outer, 'Header', { dir: 'column', gap: 14, pad: [8, 8, 6, 8], w: BW - 2 * OP, h: titleH + 14 + 26 + 14, hs: 'fix', vs: 'fix', cw: 'fill', ch: 'fix' });
  const title = txt(head, spec.name, { size: 64, weight: '700', color: '#FFFFFF', name: 'Title' });
  if (title) { try { title.growType = 'fixed'; title.resize(titleW, titleH); } catch (e) { /* noop */ } setChild(title, 'fix', 'fix'); }
  const tokN = spec.styling.filter(r => r.token || r.style).length, rawN = spec.styling.length - tokN;
  const parts = [t('kind.' + spec.kind), `${spec.size.w} × ${spec.size.h}`, spec.variants.length ? t('draw.variants', { n: spec.variants.length }) : null,
    t('draw.elements', { n: spec.elements.length }), t('draw.tokens', { n: tokN })].filter(Boolean);
  let meta = parts.join('   ·   '), mr = [];
  if (rawN) { const raw = t('draw.raw', { n: rawN }); mr.push([meta.length + 7, meta.length + 7 + raw.length, '#FF9A7A']); meta += '   ·   ' + raw; }
  rich(head, meta, { size: 14, color: '#C8CEE0', name: 'Meta' }, mr);

  const S = opts.sections || {};
  const ctx = { spec, root, opts };
  const tiles = [];
  if (S.anatomy !== false) { tiles.push({ name: t('sec.anatomy'), build: buildHero }); tiles.push({ name: t('sec.elements'), build: buildElements }); }
  if (S.props !== false && spec.props.length) tiles.push({ name: t('sec.props'), build: buildProps });
  if (S.layout !== false) tiles.push({ name: t('sec.layoutSpacing'), build: buildLayout });
  if (S.foundations) tiles.push({ name: t('sec.foundations'), build: buildFoundations });
  if (S.modes && opts.themes && opts.themes.length) tiles.push({ name: t('sec.modes'), build: buildModes });
  if (S.data) tiles.push({ name: t('sec.data'), build: buildData });
  // mode vertical : une tuile pleine largeur par section, empilées
  const FULLW = BW - 2 * OP;
  for (const tl of tiles) {
    const tb = tile(outer, FULLW, tl.name);
    try { await tl.build(tb, FULLW - 2 * TP, ctx); lap(tl.name); } catch (e) { txt(tb, `⚠ ${String((e && e.message) || e)}`, { size: 13, color: C.pin, fill: true }); }
  }
  flushOps(); lap('layouts');
  await settleText(); lap('textes');
  // si Penpot empile les enfants flex à l'envers, on inverse l'ordre des calques de chaque board flex
  if (REV) FLEXES.forEach(fb => { const ch = kids(fb).slice(); for (let i = ch.length - 1; i >= 0; i--) tryCall(ch[i], 'bringToFront'); });
  try { outer.clipContent = true; } catch (e) { /* noop */ }
  tryCall(anchor, 'setPluginData', PD, outer.id);
  tryCall(outer, 'setPluginData', 'anatomy.source', spec.id);
  try { penpot.viewport.zoomIntoView([anchor, outer]); } catch (e) { /* noop */ }
  try { console.log('[anatomy] ' + TM.join(' | ')); } catch (e) { /* noop */ }
  return { id: outer.id, elements: spec.elements.length, ms: Date.now() - T0, timings: TM };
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
