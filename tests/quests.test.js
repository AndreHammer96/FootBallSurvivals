import test from 'node:test';
import assert from 'node:assert/strict';
import { QuestManager, QUESTS } from '../src/quests/QuestManager.js';
import { SaveSystem } from '../src/save/SaveSystem.js';

test('estados, recompensa única e persistência', () => {
  const m = new Map(), st = { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  const save = new SaveSystem(st), q = new QuestManager(save), precisao = QUESTS.find(x => x.id === 'precisao');
  assert.equal(q.state(precisao), 'locked');
  q.add('kills', 100); assert.equal(q.state(precisao), 'available'); assert.equal(save.data.coins, 90);
  q.add('kills', 1); assert.equal(save.data.coins, 90);
  q.best('time', 600);
  const again = new QuestManager(new SaveSystem(st));
  assert.ok(again.done('artilheiro') && again.save.data.owned.includes('zagueiro'));
});

test('catálogo: ids únicos, textos nos dois idiomas e recompensas válidas', () => {
  assert.equal(new Set(QUESTS.map(q => q.id)).size, QUESTS.length);
  for (const q of QUESTS) assert.ok(q.target > 0 && q.name.length === 2 && q.text.length === 2 && Object.keys(q.reward).length, q.id);
  assert.ok(QUESTS.filter(q => q.stat !== 'main').length >= 60);
});
