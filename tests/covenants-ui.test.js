import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const menu = readFileSync(new URL('../src/ui/MenuUI.js', import.meta.url), 'utf8');
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
test('navegação principal mantém apenas as abas solicitadas', () => {
  const nav = html.match(/<div id="nav">([\s\S]*?)<\/div>/)?.[1] || '';
  for (const id of ['tab-lobby','tab-maps','tab-characters','tab-upgrades','tab-covenants','tab-quests','tab-settings']) assert.match(nav, new RegExp(id));
  for (const id of ['tab-skills','tab-collection','tab-stats']) assert.doesNotMatch(nav, new RegExp(id));
  assert.match(main, /\['maps', 'characters', 'upgrades', 'covenants', 'quests', 'settings'\]/);
  assert.match(main, /\['maps', 'characters', 'upgrades', 'covenants', 'quests'\]\) \$\(`tab-\$\{tab\}`\)\.hidden/);
});
test('Covenants renderiza painel visual e mantém os toggles funcionais', () => {
  assert.match(menu, /covenants-screen/);
  assert.match(menu, /covenant-item/);
  assert.match(menu, /aria-pressed/);
  assert.match(menu, /this\.save\.write\(\); this\.onChange\(\); this\.render\(\)/);
});
