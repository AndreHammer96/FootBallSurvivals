import test from 'node:test';
import assert from 'node:assert/strict';
import { ObjectiveManager } from '../src/objectives/ObjectiveManager.js';
import { EventBus } from '../src/core/EventBus.js';
import { MAPS } from '../src/data/maps.js';

test('primeiro evento inicia aos 2 minutos e o próximo 2 minutos após o encerramento', () => {
  const bus = new EventBus(), m = new ObjectiveManager(bus, () => .01), starts = [];
  const game = { player: { x: 1700, y: 1000, radius: 20 }, map: MAPS.terrao, health: { lives: 5 },
    enemies: { spawn() {}, pool: { each() {}, items: [] } }, combat: { balls: { each() {} } } };
  bus.on('objectiveStart', () => starts.push(Math.round(m.clock)));
  for (let s = 0; s < 119; s++) m.update(1, game);
  assert.equal(starts.length, 0);
  m.update(1, game);
  assert.deepEqual(starts, [120]);
  m.finish(false, game.enemies);
  for (let s = 0; s < 119; s++) m.update(1, game);
  assert.equal(starts.length, 1);
  m.update(1, game);
  assert.deepEqual(starts, [120, 240]);
});
