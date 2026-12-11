/* Component Anatomy — fonctions pures (aucun accès à l'API Penpot) : formatage, rôles,
 * différences entre variantes, sérialisation YAML/JSON. Testées par test/core.test.js. */
'use strict';

const round = (n, d = 2) => (typeof n === 'number' && isFinite(n) ? Math.round(n * 10 ** d) / 10 ** d : n);

function hex(c) {
  if (typeof c !== 'string') return null;
  let h = c.trim().replace(/^#/, '');
  if (h.length === 3) h = h.split('').map(x => x + x).join('');
  if (!/^[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(h)) return null;
  return '#' + h.slice(0, 6).toUpperCase();
}
/** Couleur formatée : 'hex' (#RRGGBB + %), 'hexa' (#RRGGBBAA), 'rgba' (rgba(r, g, b, a)). */
function colorStr(c, opacity, fmt) {
  const h = hex(c); if (!h) return null;
  const o = opacity == null ? 1 : opacity;
  if (fmt === 'hexa') return h + Math.round(o * 255).toString(16).padStart(2, '0').toUpperCase();
  if (fmt === 'rgba') { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${round(o, 2)})`; }
  return o < 1 ? `${h} ${Math.round(o * 100)}%` : h;
}
/** Référence de token formatée : 'name', 'dtcg' ({ $token, $type }) ou 'css' (var(--a-b)). */
function tokenRef(name, type, fmt) {
  if (!name) return null;
  if (fmt === 'css') return `var(--${String(name).replace(/[.\s/]+/g, '-')})`;
  if (fmt === 'dtcg') return `{ $token: ${name}${type ? ', $type: ' + type : ''} }`;
  return name;
}
/** Clé selon la convention choisie : 'camel', 'kebab', 'snake' ou 'asis'. */
function caseKey(str, mode) {
  const s = String(str == null ? '' : str);
  if (!mode || mode === 'asis') return s;
  const words = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/[^A-Za-z0-9]+/).filter(Boolean).map(w => w.toLowerCase());
  if (!words.length) return s;
  if (mode === 'kebab') return words.join('-');
  if (mode === 'snake') return words.join('_');
  return words[0] + words.slice(1).map(w => w[0].toUpperCase() + w.slice(1)).join('');
}
/** Combinaisons de props attendues mais absentes du jeu de variantes. */
function missingCombos(props, variants) {
  if (!props.length) return [];
  const have = new Set(variants.map(v => props.map(p => `${p.name}=${v.props[p.name]}`).join(', ')));
  let combos = [[]];
  for (const p of props) { combos = combos.flatMap(c => p.values.map(v => [...c, `${p.name}=${v}`])); if (combos.length > 500) return []; }
  return combos.map(c => c.join(', ')).filter(k => !have.has(k));
}

/** Rôle lisible d'un nœud (données simplifiées). */
function roleOf(n, o) {
  o = o || {};
  if (n.isInstance && !n.isRoot) return n.isIcon && o.iconGlyphs !== false ? 'icon' : 'instance';
  if (n.type === 'text') return 'text';
  if (n.isIcon) return 'icon';
  if (n.type === 'image' || n.hasImage) return 'image';
  if (n.childCount > 0) return 'container';
  return 'shape';
}

/** Heuristique « icône » : petit, carré-ish, sans texte, fait de vecteurs, ou nommé icon/ico. */
function looksLikeIcon(n) {
  const name = String(n.name || '').toLowerCase();
  if (/(^|[\s/_\-.])(icon|icône|ico|glyph|picto)s?([\s/_\-.]|$)/.test(name)) return true;
  if (n.hasText) return false;
  const w = n.w || 0, h = n.h || 0;
  if (!w || !h || w > 48 || h > 48) return false;
  if (Math.max(w, h) / Math.min(w, h) > 1.6) return false;
  return !!n.vectorOnly;
}

/** Faut-il numéroter ce nœud dans l'anatomie ? */
function isMarked(n, o) {
  o = o || {};
  if (n.hidden) return false;
  if (n.type === 'text') return true;
  if (n.isInstance && !n.isRoot) return true;
  if (n.isIcon) return true;
  if (n.type === 'image' || n.hasImage) return true;
  if (n.childCount === 0) return n.hasPaint;          // forme seule : visible si peinte
  return !!n.hasPaint;
}

/** Différences entre deux instantanés {path: {prop: value}}. */
function diffSnapshots(base, other) {
  const out = [];
  const paths = new Set([...Object.keys(base), ...Object.keys(other)]);
  paths.forEach(p => {
    const a = base[p], b = other[p];
    if (!a) { out.push({ element: p, property: 'element', from: '—', to: 'added' }); return; }
    if (!b) { out.push({ element: p, property: 'element', from: 'present', to: 'removed' }); return; }
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    keys.forEach(k => {
      const va = a[k] == null ? '—' : String(a[k]), vb = b[k] == null ? '—' : String(b[k]);
      if (va !== vb) out.push({ element: p, property: k, from: va, to: vb });
    });
  });
  return out;
}

/** Variante la plus proche du défaut avec prop=value (le plus de props identiques). */
function closestVariant(variants, defaults, prop, value) {
  let best = null, score = -1;
  variants.forEach(v => {
    if (v.props[prop] !== value) return;
    let s = 0; for (const k in defaults) if (k !== prop && v.props[k] === defaults[k]) s++;
    if (s > score) { score = s; best = v; }
  });
  return best;
}

// ------------------------------------------------------------------ sérialisation
function yamlScalar(v) {
  if (v == null) return 'null';
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  const s = String(v);
  if (s === '' || /^[\s]|[\s]$|[:#\[\]{},&*!|>'"%@`\n]|^(true|false|null|yes|no|~|-?\d+(\.\d+)?)$/i.test(s)) return JSON.stringify(s);
  return s;
}
function toYAML(v, ind = '') {
  if (Array.isArray(v)) {
    if (!v.length) return '[]';
    return v.map(x => {
      if (x && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).length) {
        const body = toYAML(x, ind + '  ');
        return `${ind}- ${body.slice(ind.length + 2)}`;
      }
      return `${ind}- ${x && typeof x === 'object' ? toYAML(x, ind + '  ').trim() : yamlScalar(x)}`;
    }).join('\n');
  }
  if (v && typeof v === 'object') {
    const keys = Object.keys(v).filter(k => v[k] !== undefined);
    if (!keys.length) return '{}';
    return keys.map(k => {
      const x = v[k], key = yamlScalar(k);
      if (x && typeof x === 'object' && (Array.isArray(x) ? x.length : Object.keys(x).length)) return `${ind}${key}:\n${toYAML(x, ind + '  ')}`;
      if (x && typeof x === 'object') return `${ind}${key}: ${Array.isArray(x) ? '[]' : '{}'}`;
      return `${ind}${key}: ${yamlScalar(x)}`;
    }).join('\n');
  }
  return ind + yamlScalar(v);
}

/** Valeur d'attribut pour les données : référence de token selon le format choisi, récursif. */
function fmtVal(v, o) {
  o = o || {};
  if (Array.isArray(v)) return v.map(x => fmtVal(x, o));
  if (v && typeof v === 'object') {
    if ('$token' in v) return o.tokenFormat === 'dtcg' ? { $token: v.$token, ...(v.$type ? { $type: v.$type } : {}) } : tokenRef(v.$token, v.$type, o.tokenFormat);
    const out = {}; Object.keys(v).forEach(k => { out[k] = fmtVal(v[k], o); }); return out;
  }
  return v;
}
/** Valeur affichée sur le canvas : « token (valeur) » ou valeur brute ; objets aplatis. */
function displayVal(v, o) {
  o = o || {};
  if (v == null) return '—';
  if (v && typeof v === 'object' && '$token' in v) return `${tokenRef(v.$token, v.$type, o.tokenFormat === 'dtcg' ? 'name' : o.tokenFormat)}${v.value != null && v.value !== '' ? ` (${v.value})` : ''}`;
  if (v && typeof v === 'object') return Object.keys(v).map(k => `${k} ${displayVal(v[k], o)}`).join(' · ');
  if (typeof v === 'boolean') return v ? 'True' : 'False';
  return String(v);
}
/** « backgroundColor » -> « Background color ». */
function humanize(k) { const s = String(k).replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); }

/** Arbre de layout : [{ root: [ 'a', { b: ['c'] } ] }]. */
function layoutTree(elements) {
  const byParent = new Map();
  elements.forEach(e => { const k = e.parent == null ? 0 : e.parent; if (!byParent.has(k)) byParent.set(k, []); byParent.get(k).push(e); });
  const node = e => { const ch = byParent.get(e.n) || []; return ch.length ? { [e.key]: ch.map(node) } : e.key; };
  return (byParent.get(0) || []).map(node);
}

/** Contrat de données (YAML/JSON) — structure inspirée de Spectacular, adaptée à Penpot. */
function toData(spec, o) {
  o = o || {};
  const K = x => caseKey(x, o.keyCase || 'camel');
  const full = o.metadata !== 'minimal';
  const anatomy = {}, elements = {};
  spec.elements.forEach(e => {
    const a = { type: e.role };
    if (e.component) a.component = e.component;
    if (e.variant && Object.keys(e.variant).length) a.variant = e.variant;
    if (full) a.$extensions = { 'app.penpot': { name: e.layerName || e.name, layerType: e.type } };
    anatomy[e.key] = a;
    const st = { ...(e.styles || {}) }; const content = st.content; delete st.content;
    elements[e.key] = { styles: fmtVal(st, o), ...(content ? { content } : {}) };
  });
  const props = {};
  spec.props.forEach(p => { props[K(p.name)] = { type: 'variant', values: p.values, default: p.default }; });
  const out = {
    title: spec.name,
    anatomy,
    ...(spec.props.length ? { props } : {}),
    default: { layout: layoutTree(spec.elements), elements },
  };
  if (spec.propDiffs.length) out.variants = spec.propDiffs.map(d => ({ configuration: d.combo ? d.prop : `${d.prop}=${d.value}`, changes: d.changes.map(c => `${c.element} · ${c.property}: ${c.from} → ${c.to}`) }));
  if (spec.subcomponents.length) out.subcomponents = spec.subcomponents;
  if (spec.assets.length) out.assets = spec.assets;
  out.invalidPropCombinations = spec.missing || [];
  if (full) out.metadata = {
    lastUpdated: (spec.meta && spec.meta.generatedAt) || null,
    generator: { name: 'Component Anatomy', platform: 'penpot' },
    source: spec.meta ? { file: spec.meta.fileName, pageId: spec.meta.pageId, nodeId: spec.meta.nodeId, nodeType: spec.kind } : { nodeType: spec.kind },
    settings: { format: (o.fileFormat || 'yaml').toUpperCase(), keys: (o.keyCase || 'camel').toUpperCase(), tokens: (o.tokenFormat || 'name').toUpperCase(), color: (o.colorFormat || 'hex').toUpperCase(), variantDepth: o.compare === 'all' ? 'ALL' : 'SINGLE', collapsePrimitiveWrapper: o.collapse !== false, iconGlyphs: o.iconGlyphs !== false, invalidCombinations: o.invalidCombos !== false },
  };
  return out;
}

/** Markdown lisible (export fichier). `t` = fonction de traduction. */
function toMarkdown(spec, t, o) {
  o = o || {};
  const L = [];
  const row = cells => '| ' + cells.map(c => String(c == null ? '' : c).replace(/\|/g, '\\|').replace(/\n/g, ' ')).join(' | ') + ' |';
  L.push(`# ${spec.name}`, '', `${t('kind.' + spec.kind)} · ${spec.size.w} × ${spec.size.h}`, '');
  L.push(`## ${t('sec.anatomy')}`, '', row(['#', t('col.element'), t('col.role'), t('col.detail')]), row(['---', '---', '---', '---']));
  spec.elements.forEach(e => L.push(row([e.n, e.name, t('role.' + e.role), [e.component, e.text && `“${e.text}”`].filter(Boolean).join(' · ')])));
  if (spec.props.length) {
    L.push('', `## ${t('sec.props')}`, '', row([t('col.prop'), t('col.values'), t('col.default')]), row(['---', '---', '---']));
    spec.props.forEach(p => L.push(row([p.name, p.values.join(', '), p.default])));
    if (spec.missing && spec.missing.length) { L.push('', `**${t('props.missing')}**`, ''); spec.missing.forEach(m => L.push(`- ${m}`)); }
    spec.propDiffs.forEach(d => {
      L.push('', `**${d.prop} = ${d.value}**`, '');
      if (!d.changes.length) L.push(`- ${t('props.noChange')}`);
      d.changes.slice(0, 40).forEach(c => L.push(`- ${c.element} · ${c.property} : ${c.from} → ${c.to}`));
    });
  }
  L.push('', `## ${t('sec.layout')}`, '', row([t('col.element'), t('col.mode'), t('col.dir'), t('col.gap'), t('col.padding'), t('col.sizing')]), row(['---', '---', '---', '---', '---', '---']));
  spec.layout.forEach(l => L.push(row([l.name, l.absolute ? t('layout.absolute') : t('layout.' + l.mode), l.dir || '', l.mode !== 'none' ? `${l.gap.row} / ${l.gap.column}` : '', l.mode !== 'none' ? `${l.padding.top} ${l.padding.right} ${l.padding.bottom} ${l.padding.left}` : '', `${l.sizing.h} × ${l.sizing.v}`])));
  L.push('', `## ${t('sec.foundations')}`, '', row([t('col.element'), t('col.property'), t('col.token'), t('col.value')]), row(['---', '---', '---', '---']));
  spec.styling.forEach(s => L.push(row([s.element, s.property, tokenRef(s.token, s.tokenType, o.tokenFormat) || s.style || '—', s.value])));
  if (spec.subcomponents.length) { L.push('', `## ${t('sec.parts')}`, ''); spec.subcomponents.forEach(s => L.push(`- ${s.name} ×${s.count}`)); }
  if (spec.assets.length) { L.push('', `## ${t('sec.assets')}`, ''); spec.assets.forEach(s => L.push(`- ${s.name} ×${s.count}`)); }
  return L.join('\n') + '\n';
}

const CORE = { round, hex, colorStr, tokenRef, caseKey, missingCombos, fmtVal, displayVal, humanize, layoutTree, roleOf, looksLikeIcon, isMarked, diffSnapshots, closestVariant, toYAML, toData, toMarkdown };
export default CORE;
