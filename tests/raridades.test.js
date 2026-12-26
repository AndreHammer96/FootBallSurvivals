import test from 'node:test';
import assert from 'node:assert/strict';
import { validate, UPGRADES, RARITIES } from '../src/data/upgrades.js';
import { LevelUpSystem } from '../src/progression/LevelUpSystem.js';
import { CHARACTERS } from '../src/data/characters.js';

const make = random => {
  const stats = structuredClone(CHARACTERS.padrao);
  return new LevelUpSystem(UPGRADES, CHARACTERS.padrao, stats, { hp: 100, maxHp: 100 }, random);
};
test('cadastro JSON válido e erros detectados', () => {
  assert.deepEqual(validate(), []);
  assert.ok(validate({ rarities: [], general: [{ id: 'x' }, { id: 'x' }], spell: [] }).length);
});
test('sorteio de raridade e valores', () => {
  assert.equal(make(() => 0).roll(), 0); assert.equal(make(() => .999).roll(), 5);
  const l = make(() => .999), regen = UPGRADES.find(u => u.id === 'regen');
  l.apply(regen, l.value(regen, 3)); assert.equal(l.stats.regen, 4);
});
test('melhoria própria do poder só aparece para o tipo compatível', () => {
  const l = make(Math.random);
  l.owned = () => [{ id: 'corpo', name: 'Jogo de corpo', kind: 'area' }];
  const ids = l.choices(99).map(o => o.id);
  assert.ok(ids.includes('mod:corpo:size') && !ids.includes('mod:corpo:count'));
});
test('sempre há uma carta de nível de poder, sem repetir', () => {
  const l = make(Math.random); l.extra = () => [{ id: 'skill:chute', max: Infinity }];
  for (let i = 0; i < 50; i++) assert.equal(l.choices().filter(o => o.id === 'skill:chute').length, 1);
});

test('seis raridades oficiais com pesos de sorteio totalizando 100%', () => {
  assert.deepEqual(RARITIES.map(r => r.id), ['common', 'rare', 'epic', 'legendary', 'mythic', 'divine']);
  assert.equal(RARITIES.reduce((sum, rarity) => sum + rarity.weight, 0), 100);
  for (const upgrade of [...UPGRADES]) {
    if (upgrade.values) assert.equal(upgrade.values.length, 6, `${upgrade.id} precisa ter seis valores`);
  }
});

test('carta trancada volta no próximo nível com raridade e bônus superiores', () => {
  const l = make(() => 0);
  l.uses.reserve = 1;
  const upgrade = UPGRADES.find(u => u.id === 'damage');
  let applied = 0;
  const held = l.option(upgrade, upgrade.id, null, value => { applied = value; });
  held.rarity = RARITIES[0];
  held.value = l.value(upgrade, 0);
  held.text = upgrade.text[0].replace('{v}', Math.round(held.value * 100));
  assert.equal(l.reserve(held), true);
  const next = l.choices(3).find(card => card.id === upgrade.id);
  assert.ok(next);
  assert.equal(next.rarity.id, 'rare');
  assert.equal(next.value, l.value(upgrade, 1));
  assert.equal(l.reserved, null, 'a carta retornada deve aparecer destrancada');
  assert.equal(l.uses.reserve, 0, 'a primeira reserva foi consumida');
  assert.equal(l.reserve(next), false, 'não pode guardar novamente sem outra carga');
  l.uses.reserve = 1;
  assert.equal(l.reserve(next), true, 'guardar novamente consome outra carga');
  assert.equal(l.uses.reserve, 0);
  l.choose(next);
  assert.equal(applied, l.value(upgrade, 1));
  assert.equal(l.reserved, null);
});

test('destrancar carta devolve a carga de reserva', () => {
  const l = make(() => 0);
  l.uses.reserve = 1;
  const held = l.option(UPGRADES[0], UPGRADES[0].id, null, () => {});
  assert.equal(l.reserve(held), true);
  assert.equal(l.uses.reserve, 0);
  assert.equal(l.reserve(held), true);
  assert.equal(l.uses.reserve, 1);
  assert.equal(l.reserved, null);
});
