/* The proof is in the padding — interface « Lanterne ». Communique avec plugin.js par messages. */
'use strict';
import CORE from './core.js';
import { ic, LOGO } from './icons.js';
import { initLang, getLang, setLang, t } from './i18n.js';
import './ui.css';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function trErr(msg) { if (typeof msg !== 'string') return msg; const k = 'err.' + msg; const v = t(k); return v === k ? msg : v; }
$('#logo').innerHTML = LOGO;

// ================================================================ RPC
let reqSeq = 0; const pending = new Map();
function call(type, payload, timeout = 30000) {
  return new Promise((resolve, reject) => {
    const reqId = ++reqSeq;
    const timer = setTimeout(() => { if (pending.has(reqId)) { pending.delete(reqId); reject(new Error(t('rpc.timeout'))); } }, timeout);
    pending.set(reqId, { resolve: v => { clearTimeout(timer); resolve(v); }, reject: e => { clearTimeout(timer); reject(e); } });
    parent.postMessage({ type, reqId, payload }, '*');
  });
}
window.addEventListener('message', ev => {
  if (ev.source !== parent) return;
  const m = ev.data; if (!m || !m.type) return;
  if (m.type === 'reply') { const p = pending.get(m.reqId); if (!p) return; pending.delete(m.reqId); m.error ? p.reject(new Error(m.error)) : p.resolve(m.result); }
  else if (m.type === 'selection') onSelection(m.payload);
});
function toast(msg) { const el = $('#toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2600); }

// ================================================================ langue
initLang({
  get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* noop */ } },
});
function applyStaticI18n() {
  document.documentElement.lang = getLang();
  document.title = t('app.title');
  $('.name').textContent = t('app.title');
  $('#menu').setAttribute('aria-label', t('nav.tools'));
  { const cb = $('#b-collapse'); if (cb) cb.title = t(S.collapsed ? 'menu.expand' : 'menu.collapse'); }
  $$('#menu [data-go]').forEach(b => { const l = t('menu.' + b.dataset.go); b.title = l; b.querySelector('.lbl').textContent = l; });
  $('#lang').setAttribute('aria-label', t('lang.label'));
  $$('#lang button').forEach(b => { b.setAttribute('aria-pressed', b.dataset.l === getLang()); b.title = t('lang.' + b.dataset.l + '.title'); });
}
$$('#lang button').forEach(b => b.onclick = () => {
  setLang(b.dataset.l); call('setSetting', { key: 'lang', value: b.dataset.l }).catch(() => {});
  applyStaticI18n(); render();
});

// ================================================================ état
const DEFAULT_OPTS = {
  sections: { anatomy: true, props: true, layout: true, modes: false, foundations: false, data: false },
  tiles: 'dark', overwrite: true, hidden: false, themes: [],
  tokenFormat: 'name', colorFormat: 'hex', iconGlyphs: true, iconPattern: '',
  compare: 'single', invalidCombos: true,
  subPattern: '', collapse: true, expandInstances: false, depth: 3,
  fileFormat: 'yaml', keyCase: 'camel', metadata: 'full',
};
const S = { collapsed: false, view: 'output', sel: null, spec: null, themes: [], opts: structuredClone(DEFAULT_OPTS), fmt: null, busy: false };
function saveOpts() { call('setSetting', { key: 'opts', value: JSON.stringify(S.opts) }).catch(() => {}); }

const TOOLS = [['output', 'edit_note'], ['settings', 'tune'], ['data', 'fact_check']];
$('#menu').innerHTML = TOOLS.map(([k, icn]) => `<button data-go="${k}"><span class="stp">${ic(icn, 's')}</span><span class="lbl"></span></button>`).join('');
document.querySelector('.top').insertAdjacentHTML('beforeend', `<button id="b-collapse" class="collapse">${ic('keyboard_double_arrow_up', 's')}</button>`);
$('#b-collapse').onclick = () => setCollapsed(!S.collapsed);
function setCollapsed(on) {
  S.collapsed = on; document.body.classList.toggle('mini', on);
  const b = $('#b-collapse'); b.innerHTML = ic(on ? 'keyboard_double_arrow_down' : 'keyboard_double_arrow_up', 's'); b.setAttribute('aria-pressed', on); b.title = t(on ? 'menu.expand' : 'menu.collapse');
  call('collapse', { on }).catch(() => {});
}
$$('#menu [data-go]').forEach(b => b.onclick = () => go(b.dataset.go));
function go(v) {
  S.view = v;
  $$('#menu [data-go]').forEach(b => b.dataset.go === v ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'));
  $$('.view').forEach(s => s.classList.toggle('on', s.id === 'v-' + v));
  $('#main').scrollTop = 0; render();
  if (v === 'data' && S.sel && S.sel.count && !S.spec && !S.loading) analyze();
}

// ================================================================ analyse
let anTimer = null, anSeq = 0;
function onSelection(sel) { S.sel = sel; S.spec = null; S.loading = false; render(); }
async function analyze() {
  if (!(S.sel && S.sel.count)) { render(); return; }
  const seq = ++anSeq;
  S.loading = true; render();
  await new Promise(r => setTimeout(r, 30));
  try { const spec = await call('analyze', { opts: S.opts }, 90000); if (seq === anSeq) { S.spec = spec; S.loading = false; render(); } }
  catch (e) { if (seq === anSeq) { S.spec = { error: trErr(e.message) }; S.loading = false; render(); } }
}
function setOpt(k, v, reanalyze) { S.opts[k] = v; saveOpts(); if (reanalyze && S.spec) { S.spec = null; if (S.view === 'data') analyze(); else render(); } else render(); }

// ================================================================ rendu
function render() { renderBar(); renderOutput(); renderSettings(); renderData(); renderFoot(); }

function renderBar() {
  const s = S.sel;
  $('#bar').innerHTML = s && s.count
    ? `<span class="th">${ic('account_tree', 's')}</span><span class="sm trunc" title="${esc(s.name)}"><b>${esc(s.name)}</b><br>${esc(t('kind.' + s.kind))} · ${s.w} × ${s.h}</span>`
    : `<span class="sm">${esc(t('bar.empty'))}</span>`;
}
async function generate() {
  if (S.busy || !(S.sel && S.sel.count)) return;
  S.busy = true; renderFoot();
  try { const r = await call('generate', { opts: S.opts }, 180000); toast(t('gen.done', { n: r.elements }) + (r.ms ? ` · ${(r.ms / 1000).toFixed(1)} s` : '')); if (r.timings) console.log(r.timings.join(' | ')); }
  catch (e) { toast('⚠ ' + trErr(e.message)); console.error(e); }
  finally { S.busy = false; renderFoot(); }
}

const SEC_IC = { anatomy: 'account_tree', props: 'tune', layout: 'space_dashboard', modes: 'contrast', foundations: 'token', data: 'data_object' };
function renderOutput() {
  const v = $('#v-output'); const O = S.opts;
  const secs = ['anatomy', 'props', 'layout', 'modes', 'foundations', 'data'];
  v.innerHTML = `<div class="card"><h2>${esc(t('out.sections'))}</h2><span class="sm">${esc(t('out.sectionsSub'))}</span>
      <div class="cards">${secs.map(k => `<button class="scard" data-sec="${k}" aria-pressed="${!!O.sections[k]}"><span class="si">${ic(SEC_IC[k], 's')}</span><b>${esc(t('sec.' + k))}</b><span>${esc(t('secd.' + k))}</span></button>`).join('')}</div>
      ${O.sections.modes ? (S.themes.length
        ? `<span class="sm">${esc(t('spec.modesPick'))}</span><div class="pills">${S.themes.map(th => `<button class="pill" data-theme="${th.id}" aria-pressed="${O.themes.includes(th.id)}">${esc((th.group ? th.group + ' / ' : '') + th.name)}</button>`).join('')}</div>`
        : `<span class="sm">${esc(t('spec.noThemes'))}</span>`) : ''}
    </div>
    <div class="card">
      <label class="chk"><input type="checkbox" data-b="hidden" data-re="1" ${O.hidden ? 'checked' : ''}><span>${esc(t('opt.hidden'))}</span></label>
    </div>`;
  v.querySelectorAll('[data-sec]').forEach(b => b.onclick = () => {
    const k = b.dataset.sec; O.sections[k] = !O.sections[k]; saveOpts();
    if (k === 'modes' && O.sections.modes) call('themes').then(th => { S.themes = th || []; renderOutput(); }).catch(() => renderOutput()); else renderOutput();
  });
  v.querySelectorAll('[data-theme]').forEach(b => b.onclick = () => { const id = b.dataset.theme; O.themes = O.themes.includes(id) ? O.themes.filter(x => x !== id) : [...O.themes, id]; saveOpts(); renderOutput(); });
  bindInputs(v);
}

function sel(k, values, re) {
  return `<select class="input" data-s="${k}"${re ? ' data-re="1"' : ''}>${values.map(v => `<option value="${v}" ${String(S.opts[k]) === String(v) ? 'selected' : ''}>${esc(t('val.' + k + '.' + v))}</option>`).join('')}</select>`;
}
const chk = (k, re) => `<label class="chk"><input type="checkbox" data-b="${k}"${re ? ' data-re="1"' : ''} ${S.opts[k] ? 'checked' : ''}><span>${esc(t('opt.' + k))}<span class="sm">${esc(t('optd.' + k))}</span></span></label>`;
const fld = (k, control, hint) => `<div class="fld">${esc(t('opt.' + k))}${control}${hint ? `<span class="sm">${esc(hint)}</span>` : ''}</div>`;
const pat = (k) => `<input class="input" data-tx="${k}" data-re="1" placeholder="${esc(t('ph.' + k))}" value="${esc(S.opts[k] || '')}">`;

function renderSettings() {
  const v = $('#v-settings'); const O = S.opts;
  v.innerHTML = `<div class="card"><h2>${esc(t('out.board'))}</h2>
      <div class="row"><div class="seg" role="group">${['dark', 'paper'].map(f => `<button data-tiles="${f}" aria-pressed="${O.tiles === f}">${esc(t('val.tiles.' + f))}</button>`).join('')}</div></div>
      <label class="chk"><input type="checkbox" data-b="overwrite" ${O.overwrite ? 'checked' : ''}><span>${esc(t('opt.overwrite'))}</span></label>
    </div>
  <div class="card">
    <div class="grp"><h2>${esc(t('set.foundations'))}</h2><div class="fields">
      ${fld('tokenFormat', sel('tokenFormat', ['name', 'dtcg', 'css'], true))}
      ${fld('colorFormat', sel('colorFormat', ['hex', 'hexa', 'rgba'], true))}
      ${chk('iconGlyphs', true)}${O.iconGlyphs ? pat('iconPattern') : ''}
    </div></div>
    <div class="grp"><h2>${esc(t('set.variants'))}</h2><div class="fields">
      ${fld('compare', sel('compare', ['single', 'all'], true))}
      ${chk('invalidCombos', true)}
    </div></div>
    <div class="grp"><h2>${esc(t('set.elements'))}</h2><div class="fields">
      ${fld('subPattern', pat('subPattern'), t('optd.subPattern'))}
      ${chk('collapse', true)}${chk('expandInstances', true)}
      ${fld('depth', sel('depth', [1, 2, 3, 4, 5, 8], true))}
    </div></div>
    <div class="grp"><h2>${esc(t('set.format'))}</h2><div class="fields">
      ${fld('fileFormat', sel('fileFormat', ['yaml', 'json']))}
      ${fld('keyCase', sel('keyCase', ['camel', 'kebab', 'snake', 'asis']))}
      ${fld('metadata', sel('metadata', ['full', 'minimal']))}
    </div></div>
  </div>`;
  v.querySelectorAll('[data-tiles]').forEach(b => b.onclick = () => setOpt('tiles', b.dataset.tiles));
  bindInputs(v);
}

function bindInputs(v) {
  v.querySelectorAll('[data-b]').forEach(i => i.onchange = () => setOpt(i.dataset.b, i.checked, !!i.dataset.re));
  v.querySelectorAll('[data-s]').forEach(i => i.onchange = () => { const k = i.dataset.s; setOpt(k, k === 'depth' ? Number(i.value) : i.value, !!i.dataset.re); });
  v.querySelectorAll('[data-tx]').forEach(i => i.onchange = () => setOpt(i.dataset.tx, i.value.trim(), true));
}

function dataFmt() { return S.fmt || S.opts.fileFormat; }
function dataText() {
  const sp = S.spec; if (!sp || sp.error) return '';
  const f = dataFmt();
  if (f === 'json') return JSON.stringify(CORE.toData(sp, S.opts), null, 2);
  if (f === 'md') return CORE.toMarkdown(sp, t, S.opts);
  return CORE.toYAML(CORE.toData(sp, S.opts)) + '\n';
}
function summaryRows() {
  const O = S.opts;
  const secs = Object.keys(O.sections).filter(k => O.sections[k]).map(k => t('sec.' + k)).join(', ') || t('sum.none');
  return [
    [t('sum.sections'), secs],
    [t('opt.compare'), t('val.compare.' + O.compare)],
    [t('opt.tokenFormat'), t('val.tokenFormat.' + O.tokenFormat)],
    [t('opt.colorFormat'), t('val.colorFormat.' + O.colorFormat)],
    [t('sum.board'), t('val.tiles.' + (O.tiles || 'dark')) + ' · ' + t(O.overwrite ? 'sum.replace' : 'sum.keep')],
  ];
}
function renderData() {
  const v = $('#v-data'); const sp = S.spec;
  const rows = `<div class="card"><h2>${esc(t('sum.title'))}</h2><dl class="sum">${summaryRows().map(([k, x]) => `<dt>${esc(k)}</dt><dd>${esc(x)}</dd>`).join('')}</dl></div>`;
  if (!(sp && !sp.error)) { v.innerHTML = rows + `<div class="empty">${esc(S.loading ? t('spec.loading') : sp && sp.error ? sp.error : t('bar.empty'))}</div>`; return; }
  v.innerHTML = rows + `<div class="stats">
      <div class="stat"><b>${sp.elements.length}</b>${esc(t('stat.elements'))}</div>
      <div class="stat"><b>${sp.props.length}</b>${esc(t('stat.props'))}</div>
      <div class="stat"><b>${sp.styling.filter(r => r.token).length}</b>${esc(t('stat.tokens'))}</div>
      <div class="stat"><b>${sp.styling.filter(r => !r.token && !r.style).length}</b>${esc(t('stat.raw'))}</div>
    </div>
    <div class="card"><h2>${esc(t('rev.data'))}</h2><span class="sm">${esc(t('data.hint'))}</span>
    <div class="row"><div class="seg" role="group">${['yaml', 'json', 'md'].map(f => `<button data-f="${f}" aria-pressed="${dataFmt() === f}">${t('fmt.' + f)}</button>`).join('')}</div>
      <button class="icb" id="b-dl" title="${esc(t('data.download'))}" aria-label="${esc(t('data.download'))}">${ic('download', 's')}</button><button class="icb" id="b-copy" title="${esc(t('data.copy'))}" aria-label="${esc(t('data.copy'))}">${ic('content_copy', 's')}</button></div>
    <pre class="code">${esc(dataText())}</pre></div>`;
  v.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { S.fmt = b.dataset.f; renderData(); });
  $('#b-copy').onclick = async () => toast(await copyText(dataText()) ? t('data.copied') : t('err.COPY_FAILED'));
  $('#b-dl').onclick = () => download(dataText());
}

function slug(s) { return String(s || 'component').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'component'; }
async function copyText(txt) {
  try { await navigator.clipboard.writeText(txt); return true; } catch (e) {
    const ta = document.createElement('textarea'); ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e2) { ok = false; } ta.remove(); return ok;
  }
}
function download(txt) {
  const f = dataFmt();
  const mime = { yaml: 'text/yaml', json: 'application/json', md: 'text/markdown' }[f];
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: mime + ';charset=utf-8' }));
  a.download = `${slug(S.spec.name)}-spec.${f}`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
const ORDER = ['output', 'settings', 'data'];
function renderFoot() {
  const f = $('#foot'); const i = ORDER.indexOf(S.view); const ready = !!(S.sel && S.sel.count);
  f.innerHTML = `${i > 0 ? `<button class="btn ghost sq" id="b-back" title="${esc(t('nav.back'))}" aria-label="${esc(t('nav.back'))}">${ic('arrow_back', 's')}</button>` : ''}`
    + `${i < ORDER.length - 1 ? `<button class="btn ghost next" id="b-next">${esc(t('nav.next'))}${ic('arrow_forward', 's')}</button>` : ''}`
    + `<button class="btn go${S.busy ? ' busy' : ''}" id="b-gen" ${ready && !S.busy ? '' : 'disabled'}>${ic(S.busy ? 'sync' : 'play_arrow', 's')}${esc(S.busy ? t('gen.busy') : t('gen.button'))}</button>`;
  const bk = $('#b-back'); if (bk) bk.onclick = () => go(ORDER[i - 1]);
  const nx = $('#b-next'); if (nx) nx.onclick = () => go(ORDER[i + 1]);
  $('#b-gen').onclick = generate;
}

// ================================================================ démarrage
applyStaticI18n(); go('output');
call('init').then(r => {
  if (r.lang && r.lang !== getLang()) { setLang(r.lang); applyStaticI18n(); }
  S.opts = { ...structuredClone(DEFAULT_OPTS), ...(r.opts || {}), sections: { ...DEFAULT_OPTS.sections, ...((r.opts || {}).sections || {}) } };
  S.themes = r.themes || [];
  onSelection(r.selection);
}).catch(e => toast('⚠ ' + trErr(e.message)));
