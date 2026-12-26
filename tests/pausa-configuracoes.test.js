import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const menu = readFileSync(new URL('../src/ui/MenuUI.js', import.meta.url), 'utf8');

test('ESC nas configurações retorna à pausa sem retomar a partida', () => {
  assert.match(main, /game\.state === 'paused' && menu\.tab === 'settings'[\s\S]*?menu\.tab = null[\s\S]*?return;/);
});

test('configurações abertas durante a pausa recriam o botão Voltar à pausa', () => {
  assert.match(menu, /this\.paused && this\.tab === 'settings'[\s\S]*?pause-back[\s\S]*?this\.tab = null/);
});

test('abrir configurações não deixa botão de retorno obsoleto no painel', () => {
  assert.match(main, /\$\('pause-settings'\)\.onclick = \(\) => \{\s*menu\.tab = 'settings';\s*menu\.render\(\);\s*\};/);
});
