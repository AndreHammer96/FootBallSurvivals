import { drawHeroAvatar } from './ui/HeroArt.js';
import { EventBus } from './core/EventBus.js';
import { GameManager } from './core/GameManager.js';
import { InputManager, JOY_RADIUS } from './input/InputManager.js';
import { PlayerController } from './player/PlayerController.js';
import { CameraController } from './camera/CameraController.js';
import { MapManager } from './maps/MapManager.js';
import { HealthSystem } from './combat/HealthSystem.js';
import { CombatSystem } from './combat/CombatSystem.js';
import { EnemyController } from './enemies/EnemyController.js';
import { EnemySpawner } from './enemies/EnemySpawner.js';
import { ENEMIES } from './data/enemies.js';
import { ExperienceSystem } from './progression/ExperienceSystem.js';
import { LevelUpSystem } from './progression/LevelUpSystem.js';
import { UPGRADES } from './data/upgrades.js';
import { SkillSystem } from './skills/SkillSystem.js';
import { SKILLS, SKILL_ICONS, MAX_SLOTS } from './data/skills.js';
import { WaveManager } from './waves/WaveManager.js';
import { WAVES } from './data/waves.js';
import { BossSystem } from './boss/BossSystem.js';
import { SaveSystem } from './save/SaveSystem.js';
import { buildRun } from './data/run.js';
import { DIFFICULTIES } from './data/difficulties.js';
import { InfiniteModeManager } from './infinite/InfiniteModeManager.js';
import { MenuUI } from './ui/MenuUI.js';
import { buildStats } from './data/meta.js';
import { AudioManager } from './audio/AudioManager.js';
import { ItemSystem, ITEMS } from './items/ItemSystem.js';
import { Pool } from './core/Pool.js';
import { t, isEnglish, setLanguage, translatePage } from './ui/i18n.js';
import { ElementManager } from './elements/ElementManager.js';
import { ObjectiveManager } from './objectives/ObjectiveManager.js';
import { Crowd } from './maps/Crowd.js';
import { ScrollManager } from './scrolls/ScrollManager.js';
import { RARITIES } from './data/upgrades.js';
import { QuestManager } from './quests/QuestManager.js';
import { SKINS } from './data/skins.js';
import { combine } from './data/covenants.js';
import { MAPS } from './data/maps.js';
import scrollData from './data/scrolls.json' with { type: 'json' };
import { CHARACTERS } from './data/characters.js';

const $ = id => document.getElementById(id);
const canvas = $('game'), ctx = canvas.getContext('2d');
const bus = new EventBus(), game = new GameManager(bus);
const input = new InputManager(bus, canvas, window);
const map = new MapManager(MAPS.terrao), camera = new CameraController();
const stats = structuredClone(CHARACTERS.padrao); // atributos da partida
const player = new PlayerController(stats, MAPS.terrao.width / 2, MAPS.terrao.height / 2);
let dpr = 1, dying = 0;
const health = new HealthSystem(stats, bus), combat = new CombatSystem(bus, stats);
const experience = new ExperienceSystem(bus, stats);
const levels = new LevelUpSystem(UPGRADES, CHARACTERS.padrao, stats, health, Math.random, () => skills.options(experience.level));
levels.owned = () => Object.keys(skills.levels).map(id => ({ id, name: t(SKILLS[id].name), kind: SKILLS[id].kind }));
levels.addMod = (id, stat, value) => skills.addMod(id, stat, value);
levels.lang = () => isEnglish() ? 1 : 0;
const elements = new ElementManager();
const objectives = new ObjectiveManager(bus), crowd = new Crowd(), scrolls = new ScrollManager(bus, stats, health);
bus.on('objectiveEnd', ({ success, objective }) => {
  if (!success) return;
  scrolls.goals++;
  if (objective.chest) scrolls.chests.push({ x: player.x + 110, y: player.y });
});

function card({ color, icon, title, text, tag, rarityId = '', level = 0, max = 0 }, onClick) {
  const b = document.createElement('button');
  const label = document.createElement('span'), orb = document.createElement('span');
  const name = document.createElement('b'), small = document.createElement('small');
  b.className = `card ${rarityId ? `rarity-${rarityId}` : ''}`.trim();
  b.style.setProperty('--rarity-color', color || '#7fd8ff');
  label.className = 'card-rarity'; label.textContent = tag;
  orb.className = 'orb'; orb.textContent = icon;
  name.className = 'card-title'; name.textContent = title;
  small.className = 'card-description'; small.textContent = text;
  b.append(label, orb, name);
  if (Number.isFinite(max) && max > 1) {
    const progress = document.createElement('span'); progress.className = 'card-levels';
    progress.setAttribute('aria-label', `Nível ${level} de ${max}`);
    for (let i = 0; i < Math.min(max, 8); i++) {
      const pip = document.createElement('i'); if (i < level) pip.className = 'filled'; progress.append(pip);
    }
    b.append(progress);
  }
  b.append(small);
  if (rarityId === 'mythic' || rarityId === 'divine') {
    const mark = document.createElement('span'); mark.className = 'card-special';
    mark.textContent = rarityId === 'divine' ? '✦ ✧ ✦' : '♛'; b.append(mark);
  }
  b.onclick = onClick;
  return b;
}

function openChest() {
  const lang = isEnglish() ? 1 : 0;
  const found = scrolls.options(RARITIES, () => levels.roll(), Object.keys(skills.levels).map(id => SKILLS[id].kind), lang);
  if (!found.length) return;
  game.levelUp();
  audio.play('item');
  $('tools').hidden = true;
  $('leveltitle').textContent = lang ? '🎁 Chest opened! Pick a Scroll' : '🎁 Baú aberto! Escolha um Scroll';
  $('choices').replaceChildren(...found.map(s => card({ color: s.rarity.color, rarityId: s.rarity.id, icon: s.icon, title: s.name, text: s.text, tag: s.rarity.name[lang].toUpperCase() },
    () => { scrolls.take(s); recordRunCard(s.name, s.rarity?.name?.[lang] || '', s.text || ''); quests.add('scrolls'); afterChoice(); })));
}
bus.on('objectiveStart', o => { banner = 2.5; $('banner').textContent = o.name[isEnglish() ? 1 : 0]; audio.play('boss'); });
bus.on('objectiveEnd', ({ success, levels: won }) => {
  experience.bonus += won; banner = 2.5;
  $('banner').textContent = isEnglish() ? (success ? 'Objective complete! +3 levels' : 'Objective failed')
    : (success ? 'Objetivo concluído! +3 níveis' : 'Objetivo perdido');
  if (success) audio.play('victory');
});

/** Depois de uma escolha, abre a infusão pendente ou volta ao jogo. */
function afterChoice() {
  $('tools').hidden = true;
  const spell = elements.pending(skills.levels, SKILLS);
  if (!spell) { game.play(); return; }
  const lang = isEnglish() ? 1 : 0;
  $('leveltitle').textContent = `${lang ? 'Infusion' : 'Infusão'}: ${t(SKILLS[spell].name)}`;
  $('choices').replaceChildren(...elements.options(spell, lang).map(o => card({ color: o.color, icon: o.icon, title: o.name, text: o.text, tag: o.tag },
    () => { elements.choose(spell, o.id); recordRunCard(o.name, '', o.text || ''); quests.element(o.id); skillKey = ''; afterChoice(); })));
}
const capsules = Array.from({ length: 20 }, () => document.createElement('i'));

$('xpbar').replaceChildren?.(...capsules);

let statsVisible = false;
const runCardHistory = [];
function recordRunCard(name, rarity, detail = '') {
  runCardHistory.push({ name, rarity: rarity || '', detail });
}
const statsPanel = $('runstats');
const statsContent = $('runstats-content');
const baseStats = CHARACTERS.padrao;
const percentIncrease = (current, base) => `${Math.round(((current / (base || 1)) - 1) * 100)}%`;
const statRows = [
  ['❤️', 'Vida máxima', () => Math.round(health.maxHp), ''],
  ['✚', 'Regeneração', s => Number(s.regen || 0).toFixed(1), '/s'],
  ['🛡️', 'Armadura', s => `${Math.round((s.reduce || 0) * 100)}%`, ''],
  ['🏃', 'Esquiva', s => `${Math.round((s.dodge || 0) * 100)}%`, ''],
  ['👟', 'Velocidade de movimento', s => percentIncrease(s.speed, baseStats.speed), ''],
  ['💥', 'Dano', s => percentIncrease(s.damage, baseStats.damage), ''],
  ['🎯', 'Tamanho dos ataques', s => `${Math.round((s.area || 0) * 100)}%`, ''],
  ['⚡', 'Velocidade de ataque', s => `${Math.max(0, Math.round((1 - s.attack.cooldown / baseStats.attack.cooldown) * 100))}%`, ''],
  ['✥', 'Chance crítica', s => `${Math.round((s.crit || 0) * 100)}%`, ''],
  ['🌟', 'Dano crítico', s => `${Math.round((s.critDamage || 1.5) * 100)}%`, ''],
  ['🧲', 'Coleta', s => percentIncrease(s.pickup, baseStats.pickup), ''],
  ['◇', 'Ganho de experiência', s => `${Math.round((s.xpGain || 0) * 100)}%`, ''],
  ['🍀', 'Sorte', s => `${Math.round((s.luck || 0) * 100)}%`, '']
];
function statRow(icon, label, value, highlight = false) {
  const row = document.createElement('div');
  row.className = 'runstats-row';
  const name = document.createElement('span');
  name.className = 'runstats-label';
  name.innerHTML = `<i>${icon}</i><b>${label}</b>`;
  const result = document.createElement('strong');
  result.className = highlight ? 'highlight' : '';
  result.textContent = value;
  row.append(name, result);
  return row;
}
function updateRunStats() {
  if (!statsVisible || !statsContent) return;
  const english = isEnglish();
  const currentName = CHARACTERS[save.data.character]?.name || 'Jogador';
  const matchLabels = english
    ? ['Match time', 'Enemies defeated', 'Player level', 'Current HP']
    : ['Tempo de partida', 'Inimigos derrotados', 'Nível do jogador', 'Vida atual'];
  const playerLabels = english
    ? ['Maximum health', 'Regeneration', 'Armor', 'Dodge', 'Movement speed', 'Damage', 'Attack size', 'Attack speed', 'Critical chance', 'Critical damage', 'Pickup range', 'Experience gain', 'Luck']
    : ['Vida máxima', 'Regeneração', 'Armadura', 'Esquiva', 'Velocidade de movimento', 'Dano', 'Tamanho dos ataques', 'Velocidade de ataque', 'Chance crítica', 'Dano crítico', 'Coleta', 'Ganho de experiência', 'Sorte'];
  statsContent.replaceChildren();
  {
    const summary = document.createElement('div');
    summary.className = 'runstats-summary';
    const values = [
      `${String(Math.floor(game.time / 60)).padStart(2, '0')}:${String(Math.floor(game.time % 60)).padStart(2, '0')}`,
      String(combat.kills), String(experience.level), `${Math.ceil(health.hp)} / ${health.maxHp}`
    ];
    values.forEach((v, i) => summary.append(statRow(['⏱️','💀','⭐','❤️'][i], matchLabels[i], v, i === 1)));
    statsContent.append(summary);
    const title = document.createElement('h3');
    title.className = 'runstats-subtitle';
    title.textContent = english ? 'CURRENT CHARACTER BUILD' : 'ATRIBUTOS ATUAIS DO PERSONAGEM';
    statsContent.append(title);
    statRows.forEach(([icon, , get, suffix], i) => {
      const label = playerLabels[i];
      statsContent.append(statRow(icon, label, `${get(stats)}${suffix}`, i === 5));
    });
  }

  const skillTitle = document.createElement('h3');
  skillTitle.className = 'runstats-subtitle';
  skillTitle.textContent = english ? 'ACTIVE SKILLS' : 'HABILIDADES ATIVAS';
  statsContent.append(skillTitle);
  const activeSkills = Object.entries(skills.levels);
  if (!activeSkills.length) {
    statsContent.append(statRow('⚽', english ? 'No skills acquired' : 'Nenhuma habilidade adquirida', '—'));
  } else {
    activeSkills.forEach(([id, level]) => {
      const value = skills.values(id);
      const details = english
        ? `Lv ${level} · Damage ${Math.round(value.damage)} · Cooldown ${value.cooldown.toFixed(2)}s`
        : `Nv ${level} · Dano ${Math.round(value.damage)} · Recarga ${value.cooldown.toFixed(2)}s`;
      statsContent.append(statRow(SKILL_ICONS[id] || '⚽', t(SKILLS[id].name), details, true));
    });
  }

  const cardsTitle = document.createElement('h3');
  cardsTitle.className = 'runstats-subtitle';
  cardsTitle.textContent = english ? 'CARDS ACQUIRED THIS MATCH' : 'CARTAS ADQUIRIDAS NESTA PARTIDA';
  statsContent.append(cardsTitle);
  if (!runCardHistory.length) {
    statsContent.append(statRow('🃏', english ? 'No cards selected yet' : 'Nenhuma carta escolhida ainda', '—'));
  } else {
    runCardHistory.forEach((entry, index) => {
      const rarityLabel = entry.rarity ? ` · ${entry.rarity}` : '';
      statsContent.append(statRow('🃏', `${index + 1}. ${entry.name}`, `${entry.detail}${rarityLabel}`.trim(), true));
    });
  }
}
function showRunStats(visible) {
  statsVisible = visible && game.state === 'playing';
  statsPanel.hidden = !statsVisible;
  if (statsVisible) updateRunStats();
}
$('runstats-close').addEventListener('click', () => showRunStats(false));
addEventListener('keydown', event => {
  if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') showRunStats(true);
});
addEventListener('keyup', event => {
  if (event.code === 'ShiftLeft' || event.code === 'ShiftRight') showRunStats(false);
});
addEventListener('blur', () => showRunStats(false));
bus.on('action', () => { if (game.state === 'playing') skills.activate(); });
$('action').addEventListener('pointerdown', () => bus.emit('action'));
const enemies = new EnemyController(ENEMIES), spawner = new EnemySpawner(enemies);
const waves = new WaveManager(WAVES.terrao, bus, spawner);
let banner = 0, intro = 0, seenBoss = null, victory = 0;
const bosses = new BossSystem(combat, spawner);
let storage; try { storage = window.localStorage; } catch { /* bloqueado: joga sem salvar */ }
const save = new SaveSystem(storage);
if (save.data.completed.includes('terrao')) $('message').textContent = t(`Terrão concluído! Vitórias: ${save.data.wins}`);
const infinite = new InfiniteModeManager();
function history() {
  save.addHistory({ map: mapId, character: save.data.character, difficulty: difficultyId,
    time: Math.floor(game.time), kills: combat.kills, level: experience.level, won: game.state === 'won' });
}
function record() {
  quests.best('cycles', infinite.completed);
  save.write(); // guarda o progresso das quests
  const coins = Math.floor(combat.kills / 10 * (1 + (stats.coinBonus || 0))) - paidKills; // 1 moeda a cada 10 derrotados
  if (coins > 0) { paidKills += coins; save.addCoins(coins); }
  const run = { time: Math.floor(game.time), kills: combat.kills, level: experience.level };
  save.record({ longestTime: run.time, mostKills: run.kills, maxLevel: run.level, cycles: infinite.completed, score: infinite.score(run) });
}
function nextCycle() {
  const next = infinite.next();
  enemies.types = next.types; waves.stages = limit(next.stages);
  waves.reset(); objectives.reset(); bosses.reset(); seenBoss = null; intro = victory = 0;
  banner = 3; $('banner').textContent = t(`Modo infinito: ciclo ${infinite.cycle}`);
}
bus.on('victory', () => {
  save.addCoins(Math.round(100 * (1 + (stats.coinBonus || 0)))); // recompensa especial do chefão
  // Toda vitória contra chefão passa pela tela de resultados, inclusive no modo infinito.
  // O próximo ciclo só começa quando o jogador escolher continuar.
  victory = .001;
  enemies.pool.each(e => combat.burst(e.x, e.y, e.cfg.shirt, 6));
  enemies.pool.clear(); combat.objects.clear();
  if (!infinite.active) {
    save.completeMap(mapId, MAPS[mapId].next, { time: Math.round(game.time), kills: combat.kills });
    fillMaps(mapId);
  }
});
bus.on('stage', s => {
  banner = 3; $('banner').textContent = t(s.name);
});
const skills = new SkillSystem({ stats, base: CHARACTERS.padrao, player, health, combat, enemies, map });

function fill(select, entries, chosen) {
  select.replaceChildren(...entries.map(([value, text, disabled]) => Object.assign(document.createElement('option'), { value, textContent: t(text), disabled })));
  select.value = chosen;
}
const fillMaps = chosen => fill($('mapsel'), Object.entries(MAPS).map(([id, m]) => {
  const open = save.data.unlocked.includes(id);
  return [id, open ? m.name : `${m.name} (bloqueado)`, !open];
}), chosen);
let mapId = 'terrao';
fillMaps(mapId);

$('mapsel').onchange = () => { map.map = MAPS[$('mapsel').value]; };

const fillCharacters = () => fill($('charsel'), save.data.owned.map(id => [id, CHARACTERS[id].name, false]), save.data.character);
fillCharacters();
$('charsel').onchange = () => { save.pickCharacter($('charsel').value, 0); menu.render(); };
const items = new ItemSystem(bus, stats);
const audio = new AudioManager(save.data.settings, window.AudioContext || window.webkitAudioContext);
function applySettings() {
  const s = save.data.settings;
  input.actionKey = s.actionKey; input.joySide = s.joySide;
  $('action').style.right = s.joySide === 'left' ? '24px' : 'auto';
  $('action').style.left = s.joySide === 'left' ? 'auto' : '24px';
  if (lowQuality !== (s.quality === 'baixa')) {
    lowQuality = s.quality === 'baixa';
    combat.particles = new Pool(lowQuality ? 40 : 150);
    resize();
  }
}
const limit = stages => stages.map(s => ({ ...s, max: Math.round(s.max * (lowQuality ? .6 : 1)) }));
addEventListener('pointerdown', () => audio.unlock());
addEventListener('keydown', () => audio.unlock());
bus.on('sfx', name => audio.play(name));
bus.on('kill', () => audio.play('kill'));
bus.on('pickup', p => { combat.burst(p.x, p.y, p.color, 14); audio.play('item'); });
bus.on('dead', () => audio.play('defeat'));
bus.on('victory', () => audio.play('victory'));
bus.on('stage', s => { if (s.boss) audio.play('boss'); });
bus.on('state', s => { audio.playing = s === 'playing'; if (s === 'levelup') audio.play('level'); });

const quests = new QuestManager(save);
const fillDiffs = chosen => fill($('diffsel'), Object.entries(DIFFICULTIES)
  .filter(([id, d]) => !d.locked || save.data.difficulties.includes(id)).map(([id, d]) => [id, d.name, false]), chosen);
let toastTimer;
quests.onComplete = q => {
  $('toast').textContent = `${q.icon} ${isEnglish() ? 'Quest complete' : 'Quest concluída'}: ${q.name[isEnglish() ? 1 : 0]}`;
  $('toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').hidden = true; }, 4000);
  fillDiffs($('diffsel').value || 'normal'); fillCharacters();
};
bus.on('kill', k => { quests.add('kills'); if (k.boss) quests.add('bosses'); });
bus.on('sfx', name => { if (name === 'hit') quests.add('hits'); });
bus.on('victory', () => {
  quests.add('wins');
  quests.add(`win_${save.data.character}`);
  if (difficultyId === 'dificil' || difficultyId === 'lenda') quests.add('hardWins');
});
bus.on('objectiveEnd', ({ success }) => { if (success) quests.add('objectives'); });
function countGoals() {
  const { width, height } = map.map;
  combat.balls.each(b => {
    if (!b.hits.goal && (b.x < 80 || b.x > width - 80) && Math.abs(b.y - height / 2) < 120) { b.hits.goal = true; quests.add('goals'); }
  });
}
const menu = new MenuUI({ getMap: () => $('mapsel').value || 'terrao', setup: $('setup'), play: $('play'), quests, save, panel: $('panel'), stage: $('stagebox'), hero: $('hero'), heroName: $('heroname'), onChange: () => { fillCharacters(); applySettings(); },
  onMap: id => { $('mapsel').value = id; $('mapsel').onchange(); } });
$('tab-lobby').onclick = () => { menu.tab = null; menu.render(); };
function stepCharacter(dir) {
  const owned = save.data.owned, i = owned.indexOf(save.data.character);
  save.pickCharacter(owned[(i + dir + owned.length) % owned.length], 0);
  fillCharacters(); menu.render();
}
$('prev').onclick = () => stepCharacter(-1);
$('next').onclick = () => stepCharacter(1);
applySettings();
setLanguage(save.data.settings.language);
translatePage(document.body || {});
fillCharacters(); fillMaps(mapId); menu.render();
fillDiffs('normal');
// celular: em pé o jogo pausa e pede para girar
window.matchMedia?.('(orientation: portrait) and (pointer: coarse)').addEventListener('change', e => { if (e.matches) game.pause(); });
for (const tab of ['maps', 'characters', 'upgrades', 'covenants', 'quests', 'settings']) $(`tab-${tab}`).onclick = () => menu.toggle(tab);

let paidKills = 0, difficultyId = 'normal', runRecorded = false;
let mods = combine(), extraTimer = 0;
skills.unlocked = id => quests.done(id);
bus.on('reset', () => {
  mods = combine(save.data.covenants); extraTimer = mods.extraBoss || 0;
  quests.add('runs');
  paidKills = 0; runRecorded = false; difficultyId = $('diffsel').value || 'normal';
  mapId = $('mapsel').value || 'terrao';
  const run = buildRun(mapId, $('diffsel').value || 'normal', mods);
  infinite.reset(run);
  map.map = run.map; enemies.types = run.types; waves.stages = limit(run.stages);
  $('mapname').textContent = t(run.map.name);
  Object.assign(stats, buildStats(CHARACTERS[save.data.character], mods.noMeta ? {} : save.data.meta));
  stats.coinBonus = (1 + stats.coinBonus) * mods.reward - 1;
  levels.cards = mods.cards || 3;
  Object.assign(stats.colors, SKINS[save.data.equipped[save.data.character]]?.colors);
  experience.reset(); items.reset(); levels.reset(); runCardHistory.length = 0; skills.reset(); elements.reset(); objectives.reset(); scrolls.reset(); skills.elements = elements; combat.enemies = enemies; waves.reset(); bosses.reset(); banner = intro = victory = respawn = 0; seenBoss = null;
  health.reset(); combat.reset(); spawner.reset(); enemies.pool.clear(); dying = 0;
  Object.assign(player, { x: run.map.width / 2, y: run.map.height / 2, kicking: 0 });
  if (stats.startSkill) { skills.levels[stats.startSkill] = 1; skills.timers[stats.startSkill] = 0; }
});
let respawn = 0, skillKey = '';
bus.on('lifeLost', () => {
  respawn = stats.respawn ?? 2;
  combat.objects.clear();
  enemies.pool.each(e => { // afasta quem está perto ao perder uma vida
    const dx = e.x - player.x, dy = e.y - player.y, d = Math.hypot(dx, dy) || 1;
    if (d < 250) { e.kx = dx / d * 900; e.ky = dy / d * 900; }
  });
});

function step(dt) {
  if (health.dead) { // animação de derrota antes da tela final
    if ((dying += dt) >= 1.2) game.setState('over');
    return;
  }
  if (respawn > 0) { // jogo parado; depois explode em volta do jogador
    if ((respawn -= dt) <= 0) {
      skills.around(player.x, player.y, 220, (e, dx, dy) => { combat.hit(e, 40, dx, dy); e.kx = dx * 700; e.ky = dy * 700; });
      skills.ring(220, '#ffd23f'); combat.burst(player.x, player.y, '#ff7a1a', 30); audio.play('boom');
      health.invulnerable = 1.5;
    }
    return;
  }
  if (intro > 0) { intro -= dt; return; } // apresentação do chefão
  if (victory) { // comemoração: gira e solta confete
    const before = victory; victory += dt;
    player.kick(victory * 12);
    if ((before * 4 | 0) !== (victory * 4 | 0)) for (const c of ['#ffd23f', '#35e0ff', '#ff6bf0']) combat.burst(player.x, player.y, c, 10);
    combat.particles.each(p => { p.x += p.vx * dt; p.y += p.vy * dt; if ((p.life -= dt) <= 0) p.active = false; });
    if (victory >= 3.5) game.setState('won');
    return;
  }
  game.update(dt);
  const before = { hp: health.hp, lives: health.lives };
  health.update(dt);
  player.update(dt, input, map);
  banner -= dt;
  spawner.hpScale = infinite.hpScale(experience.level);
  waves.update(dt, player, map.map, camera);
  if (victory) return;
  enemies.target = waves.gathering ? waves.spot : null;
  if (waves.boss && waves.boss !== seenBoss) { seenBoss = waves.boss; intro = banner = 3; return; }
  if (waves.stage.final) bosses.update(dt, waves.boss, waves.stage, player, map.map, camera);
  enemies.update(dt, player, map, health, combat);
  items.update(dt, player, health);
  skills.update(dt);
  combat.update(dt, player, enemies, health);
  countGoals();
  quests.best('time', Math.floor(game.time));
  quests.best('level', experience.level);
  crowd.update(dt, player, map.map, combat);
  if (mods.extraBoss && !waves.stage.boss && (extraTimer -= dt) <= 0) {
    extraTimer = mods.extraBoss;
    spawner.spawnAt('extra_gigante', waves.stage, player, map.map, camera);
  }
  // Sem substituições: nada recupera vida (perder uma vida ainda enche o HP)
  if (mods.noHeal && health.lives >= before.lives) { health.hp = Math.min(health.hp, before.hp); health.lives = before.lives; }
  objectives.update(dt, { player, map: map.map, enemies, combat, health, blocked: !!waves.stage.final, dt,
    hasBall: Object.keys(skills.levels).some(id => ['aimed', 'bomb', 'radial'].includes(SKILLS[id].kind)) });
  experience.update(dt, player, health);
  if (!health.dead && scrolls.update(dt, player, enemies, combat)) { openChest(); return; }
  if (!health.dead && experience.canLevel) offerUpgrades();
}

let rewardTitle = '';
function offerUpgrades() {
  const fromEvent = experience.bonus > 0;
  experience.levelUp();
  rewardTitle = fromEvent ? `${isEnglish() ? 'Event reward' : 'Recompensa do evento'} (${3 - experience.bonus % 3}/3)` : '';
  scrolls.onLevel();
  const options = levels.choices();
  if (!options.length) { health.hp = health.maxHp; return; } // tudo no máximo
  game.levelUp();
  showUpgrades(options);
  $('leveltitle').textContent = rewardTitle || t('Subiu de nível!');
  $('choices').hidden = $('tools').hidden = true;
  setTimeout(() => {
    $('choices').hidden = $('tools').hidden = false;
    $('leveltitle').textContent = rewardTitle || t(options.some(o => o.unlock) ? 'Novo poder!' : 'Subiu de nível! Escolha uma melhoria');
  }, 2000);
}

/** Cartas de nível; "mode" indica se o próximo clique bloqueia ou guarda a carta. */
function showUpgrades(options) {
  const lang = isEnglish() ? 1 : 0;
  const visible = options.slice(0, 3);
  $('leveltitle').textContent = rewardTitle || t(visible.some(o => o.unlock) ? 'Novo poder!' : 'Subiu de nível! Escolha uma melhoria');
  $('choices').replaceChildren(...visible.map(u => {
    const skill = u.id.startsWith('skill:') ? u.id.slice(6) : null;
    const wrap = document.createElement('div');
    wrap.className = 'card-wrap';
    const selected = card({ color: u.rarity?.color || (u.unlock ? '#ffd23f' : '#7fd8ff'), rarityId: u.rarity?.id || '', level: u.level || 0, max: u.max || 0, icon: skill || u.spell ? SKILL_ICONS[skill || u.spell] : u.icon,
      title: t(u.name), text: t(u.text),
      tag: u.rarity ? u.rarity.name[lang].toUpperCase() : t(u.unlock ? 'NOVO PODER' : 'MELHORIA') }, () => {
      recordRunCard(u.name, u.rarity?.name?.[lang] || '', u.text || '');
      levels.choose(u);
      afterChoice();
    });
    const lock = document.createElement('button');
    const isHeld = levels.reserved?.id === u.id && !levels.reserved?.promoted;
    lock.type = 'button';
    lock.className = `card-lock${isHeld ? ' is-locked' : ''}`;
    lock.textContent = isHeld ? '🔒' : '🔓';
    lock.title = isHeld ? (lang ? 'Unlock saved card' : 'Destrancar carta') : (lang ? 'Save this card for the next level' : 'Guardar para o próximo nível');
    lock.setAttribute('aria-label', lock.title);
    lock.disabled = !isHeld && levels.uses.reserve <= 0;
    lock.onclick = event => {
      event.preventDefault();
      event.stopPropagation();
      if (levels.reserve(u)) showUpgrades(visible);
    };
    wrap.append(selected, lock);
    return wrap;
  }));

  const tools = $('tools');
  const hasReserveCapacity = (stats.reserves || 0) > 0;
  tools.hidden = levels.uses.reroll <= 0 && !hasReserveCapacity && !levels.reserved;
  tools.replaceChildren();
  if (levels.uses.reroll > 0) {
    const reroll = document.createElement('button');
    reroll.type = 'button';
    reroll.className = 'reroll-side';
    reroll.innerHTML = `<span class="reroll-icon">🔄</span><strong>${t('Reescolher')}</strong><small>${levels.uses.reroll}</small>`;
    reroll.title = lang ? 'Reroll the three cards' : 'Sortear outras três cartas';
    reroll.onclick = () => { if (levels.spend('reroll')) showUpgrades(levels.choices(3)); };
    tools.append(reroll);
  }
  if (hasReserveCapacity || levels.uses.reserve > 0 || levels.reserved) {
    const reserveCount = document.createElement('div');
    reserveCount.className = 'reserve-remaining';
    reserveCount.innerHTML = `<span>🔒</span><strong>${lang ? 'Save' : 'Guardar'}</strong><small>${levels.uses.reserve}</small>`;
    reserveCount.title = lang ? 'Remaining card saves' : 'Cartas que ainda pode guardar';
    tools.append(reserveCount);
  }
}

var lowQuality;
function resize() {
  dpr = lowQuality ? 1 : Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
  camera.resize(innerWidth, innerHeight);
}
addEventListener('resize', resize); resize();

function renderResults(state) {
  const root = $('results-screen');
  if (!root) return;
  const defeated = state === 'over';
  root.classList.toggle('is-defeat', defeated);
  $('results-title').textContent = t(defeated ? 'FIM DE JOGO!' : 'PARTIDA CONCLUÍDA!');
  $('results-subtitle').textContent = t(defeated
    ? 'Confira seu desempenho e prepare-se para a próxima partida.'
    : 'Confira seus resultados e estatísticas!');
  $('results-status').textContent = t(defeated ? 'FIM DE JOGO' : 'VITÓRIA');
  $('results-time').textContent = `${String(Math.floor(game.time / 60)).padStart(2,'0')}:${String(Math.floor(game.time % 60)).padStart(2,'0')}`;
  $('results-kills').textContent = String(combat.kills);
  $('results-level').textContent = String(experience.level);

  const attributes = $('results-attributes-list');
  const current = document.createElement('div');
  current.className = 'results-stat';
  current.innerHTML = `<span><i>❤️</i><b>${t('Vida atual')}</b></span><strong>${Math.ceil(health.hp)} / ${health.maxHp}</strong>`;
  const lives = document.createElement('div');
  lives.className = 'results-stat';
  lives.innerHTML = `<span><i>💗</i><b>${t('Vidas restantes')}</b></span><strong>${Math.max(0, health.lives ?? 0)}</strong>`;
  attributes.replaceChildren(current, lives, ...statRows.map(([icon, label, get, suffix]) => {
    const row = document.createElement('div');
    row.className = 'results-stat';
    const name = document.createElement('span');
    name.innerHTML = `<i>${icon}</i><b>${t(label)}</b>`;
    const value = document.createElement('strong');
    value.textContent = `${get(stats)}${suffix}`;
    row.append(name, value);
    return row;
  }));

  const spellList = $('results-spells');
  const activeSkills = Object.entries(skills.levels);
  spellList.replaceChildren();
  if (!activeSkills.length) {
    const empty = document.createElement('div'); empty.className = 'results-empty';
    empty.textContent = t('Nenhum feitiço adquirido'); spellList.append(empty);
  } else {
    activeSkills.forEach(([id, level]) => {
      const definition = SKILLS[id];
      if (!definition) return;
      const item = document.createElement('div'); item.className = 'results-collect-card';
      const icon = document.createElement('span'); icon.className = 'results-collect-icon'; icon.textContent = SKILL_ICONS[id] || definition.icon || '⚽';
      const name = document.createElement('strong'); name.textContent = t(definition.name);
      const tier = document.createElement('small'); tier.textContent = `${t('Nível')} ${level}`;
      item.append(icon, name, tier); spellList.append(item);
    });
  }

  const scrollList = $('results-scrolls');
  const ownedScrolls = Object.entries(scrolls.owned);
  scrollList.replaceChildren();
  if (!ownedScrolls.length) {
    const empty = document.createElement('div'); empty.className = 'results-empty';
    empty.textContent = t('Nenhum pergaminho coletado'); scrollList.append(empty);
  } else {
    const language = isEnglish() ? 1 : 0;
    ownedScrolls.forEach(([id, value]) => {
      const definition = scrollData.find(item => item.id === id);
      if (!definition) return;
      const item = document.createElement('div'); item.className = 'results-collect-card';
      const icon = document.createElement('span'); icon.className = 'results-collect-icon'; icon.textContent = definition.icon;
      const name = document.createElement('strong'); name.textContent = definition.name[language];
      const tierIndex = Math.max(0, definition.values.indexOf(value));
      const tier = document.createElement('small'); tier.textContent = `${t('Nível')} ${tierIndex + 1}`;
      item.append(icon, name, tier); scrollList.append(item);
    });
  }

  $('results-continue').hidden = defeated;
  $('results-continue').textContent = t('▶ CONTINUAR NO MODO INFINITO');
  $('results-lobby').textContent = t('⌂ IR PARA O LOBBY');
}

function renderPauseScreen() {
  const match = $('pause-match-stats'), attrs = $('pause-player-stats');
  if (!match || !attrs) return;
  const elapsed = `${String(Math.floor(game.time / 60)).padStart(2,'0')}:${String(Math.floor(game.time % 60)).padStart(2,'0')}`;
  const rows = [
    ['⏱️',t('Tempo de partida'),elapsed], ['💀',t('Inimigos derrotados'),combat.kills],
    ['⭐',t('Nível do jogador'),experience.level], ['❤️',t('Vida atual'),`${Math.ceil(health.hp)} / ${health.maxHp}`]
  ];
  match.replaceChildren(...rows.map(([icon,label,value]) => {
    const row=document.createElement('div'); row.className='pause-stat';
    const name=document.createElement('span'); name.textContent=`${icon} ${label}`;
    const result=document.createElement('strong'); result.textContent=String(value);
    row.append(name,result); return row;
  }));
  const attributeRows = [
    ['⚔️',t('Dano'),percentIncrease(stats.damage,baseStats.damage)],
    ['👟',t('Velocidade'),percentIncrease(stats.speed,baseStats.speed)],
    ['🛡️',t('Armadura'),`${Math.round((stats.reduce||0)*100)}%`],
    ['🎯',t('Chance crítica'),`${Math.round((stats.crit||0)*100)}%`],
    ['💥',t('Tamanho dos ataques'),`${Math.round((stats.area||0)*100)}%`]
  ];
  attrs.replaceChildren(...attributeRows.map(([icon,label,value]) => {
    const row=document.createElement('div'); row.className='pause-stat';
    const name=document.createElement('span'); name.textContent=`${icon} ${label}`;
    const result=document.createElement('strong'); result.textContent=value;
    if (String(value).startsWith('+') || (String(value).endsWith('%') && Number.parseInt(value,10)>0)) result.className='positive';
    row.append(name,result); return row;
  }));
}
$('pause-continue').onclick = () => game.resume();
$('pause-lobby').onclick = () => $('lobby').click();
$('pause-settings').onclick = () => {
  menu.tab = 'settings';
  menu.render();
};

bus.on('state', state => {
  input.reset();
  // Na derrota, a tela de resultados deve ser a única interface visível.
  // O HUD completo contém XP, habilidades, HP, vidas e painel superior.
  document.body.classList.toggle('results-active', state === 'over' || state === 'won');
  $('hud').hidden = state === 'over' || state === 'won';
  $('menu').hidden = state === 'playing' || state === 'levelup';
  $('levelup').hidden = state !== 'levelup';
  $('setup').hidden = state === 'paused' || state === 'won';
  $('tab-lobby').hidden = state === 'paused';
  $('finish').hidden = state !== 'won';
  $('results-screen').hidden = state !== 'won' && state !== 'over';
  $('lobby').hidden = state !== 'paused' && state !== 'over';
  $('nav').hidden = state === 'won';
  for (const tab of ['maps', 'characters', 'upgrades', 'covenants', 'quests']) $(`tab-${tab}`).hidden = state === 'paused';
  if (state === 'won' || (state === 'paused' && menu.tab !== 'settings')) menu.tab = null;
  menu.paused = state === 'paused' || state === 'won';
  $('menu').className = state;
  if (state === 'paused') renderPauseScreen();
  menu.render();
  $('play').textContent = (state === 'menu' || state === 'over' ? '▶ ' : '') + t({ paused: 'Continuar', over: 'Jogar de novo', won: 'Continuar no modo infinito' }[state] ?? 'Jogar');
  if (state === 'over') $('message').textContent = t(`Fim de jogo! Derrotados: ${combat.kills}. Tempo: ${$('time').textContent}`);
  if (state === 'won') $('message').textContent = t(`Vitória! ${MAPS[mapId].name} conquistado. Derrotados: ${combat.kills}. Tempo: ${$('time').textContent}`);
  if (state === 'over' || state === 'won') {
    if (!runRecorded) { record(); history(); runRecorded = true; }
    renderResults(state);
  }
  if (state === 'playing') $('message').textContent = t('O poder do seu personagem é automático.');
  $('pause').hidden = state !== 'playing';
});
bus.on('togglePause', () => {
  // ESC dentro das configurações abertas sobre a pausa volta ao menu de pausa.
  // Só um segundo ESC, já no menu de pausa, retoma a partida.
  if (game.state === 'paused' && menu.tab === 'settings') {
    menu.tab = null;
    menu.render();
    return;
  }
  if (game.state === 'playing' || game.state === 'paused') game.toggle();
});
bus.on('blur', () => game.pause());
let portalEntryRunning = false;
$('play').onclick = async () => {
  $('play').blur();
  if (portalEntryRunning) return;
  if (game.state === 'won') { nextCycle(); game.resume(); return; }

  // A entrada pelo portal acontece apenas ao iniciar/reiniciar uma partida.
  portalEntryRunning = true;
  const stage = $('stagebox'), menuRoot = $('menu'), playButton = $('play');
  stage.classList.add('portal-entering');
  menuRoot.classList.add('portal-transition');
  playButton.disabled = true;
  try {
    await new Promise(resolve => setTimeout(resolve, 1080));
    game.play();
  } finally {
    stage.classList.remove('portal-entering');
    menuRoot.classList.remove('portal-transition');
    playButton.disabled = false;
    portalEntryRunning = false;
  }
};
$('lobby').onclick = () => {
  if (game.state === 'paused') record(); // guarda moedas e recordes
  game.setState('menu');
  $('message').textContent = t('O poder do seu personagem é automático.');
};
$('finish').onclick = () => {
  if (!runRecorded) { record(); history(); runRecorded = true; }
  game.setState('menu');
  $('message').textContent = t(`Vitória registrada! Recorde de pontos: ${save.data.records.score}`);
};
$('results-continue').onclick = () => {
  if (game.state !== 'won') return;
  nextCycle();
  game.resume();
};
$('results-lobby').onclick = () => {
  menu.tab = null;
  game.setState('menu');
  menu.render();
  $('message').textContent = t('O poder do seu personagem é automático.');
};
$('pause').onclick = () => game.pause();
$('pause').hidden = true;

function drawSuction(to) {
  const time = performance.now() / 1000;
  ctx.fillStyle = '#7b2cbf55'; ctx.beginPath(); ctx.arc(to.x, to.y, 90 + Math.sin(time * 9) * 12, 0, 7); ctx.fill();
  ctx.strokeStyle = '#d9a8ff'; ctx.lineWidth = 5;
  for (let r = 0; r < 3; r++) { ctx.beginPath(); ctx.arc(to.x, to.y, 40 + r * 35, time * 6 + r * 2, time * 6 + r * 2 + 3); ctx.stroke(); }
  enemies.pool.each(e => {
    if (e === waves.boss) return;
    for (let i = 0; i < 4; i++) { // essência saindo de cada inimigo
      const k = (time * 1.4 + i / 4) % 1;
      ctx.fillStyle = i % 2 ? '#8dff9a' : '#d9a8ff'; ctx.beginPath();
      ctx.arc(e.x + (to.x - e.x) * k, e.y + (to.y - e.y) * k, 6 * (1 - k) + 2, 0, 7); ctx.fill();
    }
  });
}

function draw() {
  camera.follow(intro > 0 ? waves.boss : player, map.map);
  const s = camera.zoom * dpr;
  ctx.setTransform(s, 0, 0, s, -camera.x * s, -camera.y * s);
  map.draw(ctx, camera, game.time);
  scrolls.draw(ctx, game.time);
  objectives.draw(ctx, game.time, player, enemies);
  experience.draw(ctx, game.time);
  items.draw(ctx, game.time);
  if (waves.gathering || (intro > 0 && waves.spot)) drawSuction(intro > 0 ? waves.boss : waves.spot);
  enemies.draw(ctx, camera);
  player.draw(ctx, health.flash, health.invulnerable, respawn > 0 ? respawn / 2 : Math.min(dying, 1));
  skills.draw(ctx);
  combat.draw(ctx);
  if (input.joy) {
    const { ox, oy } = input.joy, d = input.direction;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const [x, y, r] of [[ox, oy, JOY_RADIUS], [ox + d.x * JOY_RADIUS, oy + d.y * JOY_RADIUS, 26]]) {
      ctx.fillStyle = '#fff5'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    }
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  objectives.drawIndicator(ctx, camera, innerWidth, innerHeight, enemies);
}

const STEP = 1 / 60;
let last = performance.now(), acc = 0, hudAt = 0;
function loop(now) {
  acc += Math.min((now - last) / 1000, .1); last = now;
  for (; acc >= STEP; acc -= STEP) {
    if (game.state === 'playing') step(STEP);
  }
  if (now - hudAt >= 90) { hudAt = now; hud(); }
  draw();
  requestAnimationFrame(loop);
}
let hudAvatarKey = '';
function hud() {
  const characterId = save.data.character;
  const skinId = save.data.equipped?.[characterId] || '';
  const avatarKey = `${characterId}:${skinId}`;
  if (avatarKey !== hudAvatarKey) {
    hudAvatarKey = avatarKey;
    const character = CHARACTERS[characterId] || CHARACTERS.padrao;
    const skin = skinId && SKINS[skinId] ? SKINS[skinId] : null;
    const avatarCharacter = skin
      ? { ...character, colors: { ...character.colors, ...skin.colors } }
      : character;
    drawHeroAvatar($('player-avatar'), avatarCharacter);
  }
  const seconds = Math.floor(game.time);
  $('time').textContent = `${String(seconds / 60 | 0).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  const life = Math.max(0, health.hp / health.maxHp); // o coração desbota conforme o HP cai
  $('heart').style.fill = `hsl(353 ${Math.round(life * 100)}% ${Math.round(32 + life * 24)}%)`;
  $('lives').textContent = health.lives;
  $('hptext').textContent = `HP ${Math.ceil(health.hp)}/${health.maxHp}`;
  const filled = experience.xp / experience.needed * capsules.length;
  capsules.forEach((c, i) => {
    const part = Math.max(0, Math.min(1, filled - i)) * 100;
    c.style.background = `linear-gradient(90deg,#ffc21c ${part}%,#ffffff26 ${part}%)`;
  });
  const hpPercent = health.maxHp > 0 ? Math.max(0, Math.min(100, health.hp / health.maxHp * 100)) : 0;
  $('hpfill').style.width = `${hpPercent}%`;
  $('hpbar').setAttribute('aria-valuenow', String(Math.ceil(health.hp)));
  $('hpbar').setAttribute('aria-valuemax', String(health.maxHp));
  $('hpbar').title = `HP ${Math.ceil(health.hp)} / ${health.maxHp}`;
  if (statsVisible) updateRunStats();
  $('level').textContent = experience.level;
  $('kills').textContent = combat.kills;
  const key = JSON.stringify([skills.levels, elements.chosen]);
  if (key !== skillKey) { // só recria a barra quando algo muda
    skillKey = key;
    const owned = Object.entries(skills.levels);
    $('skills').replaceChildren(...Array.from({ length: MAX_SLOTS }, (_, i) => {
      const slot = document.createElement('span');
      if (!owned[i]) { slot.className = 'glass empty'; return slot; }
      const [id, lv] = owned[i], badge = document.createElement('b');
      slot.className = `glass skill-slot skill-${id}`; slot.title = `${t(SKILLS[id].name)} · ${t('Nv')} ${lv}`;
      const art = document.createElement('span'); art.className = 'skill-art'; art.setAttribute('aria-hidden', 'true'); art.textContent = SKILL_ICONS[id];
      badge.className = 'skill-level'; badge.textContent = `${t('Nv')} ${lv}`;
      slot.append(art, badge);
      return slot;
    }));
  }
  const goal = objectives.active, l = isEnglish() ? 1 : 0;
  $('objective').hidden = !goal || game.state !== 'playing';
  if (goal) $('objective').textContent = `${goal.icon} ${goal.name[l]}: ${goal.text[l]}\n${Math.floor(goal.progress)}/${goal.goal} · ${Math.ceil(goal.left)}s`;
  $('buffs').textContent = scrolls.icons() + ' ' + t(Object.entries(items.active).map(([id, t]) => `${ITEMS[id].name} ${Math.ceil(t)}s`).join(', '));
  $('action').hidden = !skills.levels.carrinho || game.state !== 'playing';
  $('action').textContent = t(Math.ceil(skills.cooldownLeft('carrinho')) || 'Carrinho');
  $('stage').textContent = waves.index + 1;
  $('cycle').textContent = infinite.active ? `(ciclo ${infinite.cycle})` : '';
  $('banner').hidden = (banner <= 0 && respawn <= 0) || game.state !== 'playing';
  if (respawn > 0) $('banner').textContent = t('Ressurgindo...');
  else if (banner <= 0) $('banner').textContent = '';
  $('hud').hidden = game.state === 'menu' || game.state === 'over' || game.state === 'won';
  if (game.state !== 'playing' && statsVisible) showRunStats(false);
  const boss = waves.boss;
  $('bossbar').hidden = !boss || waves.cleared || game.state !== 'playing';
  if (boss) { $('bossname').textContent = t(boss.cfg.name); $('bossfill').style.width = `${Math.max(0, boss.hp / boss.maxHp * 100)}%`; }
}
requestAnimationFrame(loop);
