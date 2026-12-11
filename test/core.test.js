/* Tests des fonctions pures : node test/core.test.js */
import assert from 'node:assert/strict';
import CORE from '../src/core.js';

let n = 0; const ok = (name, fn) => { fn(); n++; console.log('✓', name); };

ok('colorStr formats', () => {
  assert.equal(CORE.colorStr('#092c4c', 1), '#092C4C');
  assert.equal(CORE.colorStr('#092c4c', 1, 'hexa'), '#092C4CFF');
  assert.equal(CORE.colorStr('#ff6600', 0.5, 'rgba'), 'rgba(255, 102, 0, 0.5)');
  assert.equal(CORE.colorStr('#fff', 0.5), '#FFFFFF 50%');
});
ok('tokenRef', () => {
  assert.equal(CORE.tokenRef('color.bg.default', 'color', 'name'), 'color.bg.default');
  assert.equal(CORE.tokenRef('color.bg.default', 'color', 'css'), 'var(--color-bg-default)');
  assert.equal(CORE.tokenRef('space.m', 'spacing', 'dtcg'), '{ $token: space.m, $type: spacing }');
});
ok('caseKey', () => {
  assert.equal(CORE.caseKey('Small tooltip', 'camel'), 'smallTooltip');
  assert.equal(CORE.caseKey('Example Tooltip', 'kebab'), 'example-tooltip');
  assert.equal(CORE.caseKey('Icône gauche', 'snake'), 'icone_gauche');
  assert.equal(CORE.caseKey('startVisual', 'kebab'), 'start-visual');
});
ok('missingCombos', () => {
  const props = [{ name: 'size', values: ['s', 'm'] }, { name: 'state', values: ['default', 'hover'] }];
  const variants = [{ props: { size: 's', state: 'default' } }, { props: { size: 's', state: 'hover' } }, { props: { size: 'm', state: 'default' } }];
  assert.deepEqual(CORE.missingCombos(props, variants), ['size=m, state=hover']);
});
ok('closestVariant', () => {
  const vs = [{ id: 'a', props: { size: 'm', state: 'default' } }, { id: 'b', props: { size: 'm', state: 'hover' } }, { id: 'c', props: { size: 's', state: 'hover' } }];
  assert.equal(CORE.closestVariant(vs, { size: 'm', state: 'default' }, 'state', 'hover').id, 'b');
});
ok('diffSnapshots', () => {
  const d = CORE.diffSnapshots({ '(root)': { fill: '#000' }, a: { visible: true } }, { '(root)': { fill: '#FFF' }, b: { visible: true } });
  assert.equal(d.length, 3);
});
ok('looksLikeIcon', () => {
  assert.ok(CORE.looksLikeIcon({ name: 'icon/close', w: 24, h: 24 }));
  assert.ok(CORE.looksLikeIcon({ name: 'x', w: 16, h: 16, vectorOnly: true }));
  assert.ok(!CORE.looksLikeIcon({ name: 'Label', w: 16, h: 16, hasText: true }));
  assert.ok(!CORE.looksLikeIcon({ name: 'bg', w: 200, h: 40, vectorOnly: true }));
});
ok('layoutTree', () => {
  const tree = CORE.layoutTree([{ n: 1, key: 'root', parent: null }, { n: 2, key: 'pointer', parent: 1 }, { n: 3, key: 'smallTooltip', parent: 1 }, { n: 4, key: 'exampleTooltip', parent: 3 }]);
  assert.deepEqual(tree, [{ root: ['pointer', { smallTooltip: ['exampleTooltip'] }] }]);
});
ok('toData + YAML', () => {
  const spec = {
    name: 'Small tooltip-Left', kind: 'main', size: { w: 149, h: 36 },
    elements: [
      { n: 1, key: 'root', name: 'root', layerName: 'Small tooltip-Left', role: 'container', type: 'board', parent: null, styles: { width: 149, height: 36 } },
      { n: 2, key: 'label', name: 'Label', layerName: 'Label', role: 'text', type: 'text', parent: 1, styles: { textColor: { $token: 'color.fg', $type: 'color', value: '#FFFFFF' }, content: 'Example' } },
    ],
    props: [], variants: [], propDiffs: [], missing: [], styling: [], layout: [], subcomponents: [], assets: [],
    meta: { generatedAt: '2026-12-11T14:00:00Z', pageId: 'p', nodeId: 'n', fileName: 'f' },
  };
  const d = CORE.toData(spec, { tokenFormat: 'dtcg' });
  assert.deepEqual(d.default.elements.label.styles.textColor, { $token: 'color.fg', $type: 'color' });
  assert.equal(d.default.elements.label.content, 'Example');
  assert.deepEqual(d.default.layout, [{ root: ['label'] }]);
  const y = CORE.toYAML(d);
  assert.match(y, /^title: Small tooltip-Left/m);
  assert.match(y, /\$token: color\.fg/);
  assert.equal(CORE.displayVal({ $token: 'color.fg', value: '#FFFFFF' }, { tokenFormat: 'name' }), 'color.fg (#FFFFFF)');
  assert.ok(CORE.toMarkdown(spec, k => k).includes('# Small tooltip-Left'));
});
ok('humanize', () => assert.equal(CORE.humanize('backgroundColor'), 'Background color'));
console.log(`\n${n} tests OK`);
