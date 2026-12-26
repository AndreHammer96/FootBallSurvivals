import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');

test('tela de resultados reúne estatísticas, feitiços, pergaminhos e ações', () => {
  for (const id of ['results-screen', 'results-attributes-list', 'results-spells', 'results-scrolls', 'results-time', 'results-kills', 'results-level', 'results-continue', 'results-lobby']) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
  assert.match(main, /function renderResults\(state\)/);
  assert.match(main, /Object\.entries\(skills\.levels\)/);
  assert.match(main, /Object\.entries\(scrolls\.owned\)/);
});

test('vitória e derrota abrem resultados; só vitória permite modo infinito', () => {
  assert.match(main, /\$\('results-screen'\)\.hidden = state !== 'won' && state !== 'over'/);
  assert.match(main, /\$\('results-continue'\)\.hidden = defeated/);
  assert.match(main, /if \(game\.state !== 'won'\) return;[\s\S]*?nextCycle\(\);[\s\S]*?game\.resume\(\);/);
});

test('chefão não avança o ciclo automaticamente antes de exibir resultados', () => {
  const victoryHandler = main.slice(main.indexOf("bus.on('victory'"), main.indexOf("bus.on('stage'"));
  assert.match(victoryHandler, /Toda vitória contra chefão passa pela tela de resultados/);
  assert.doesNotMatch(victoryHandler, /if \(infinite\.active\) \{ nextCycle\(\)/);
});
