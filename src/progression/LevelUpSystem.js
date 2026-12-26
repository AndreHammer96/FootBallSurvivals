import { RARITIES, SPELL_UPGRADES } from '../data/upgrades.js';

const PERCENT_BASE = ['speed', 'damage', 'pickup']; // somam uma fração do valor original

export class LevelUpSystem {
  taken = {};
  banned = new Set();
  reserved = null;
  uses = { reroll: 0, ban: 0, reserve: 0 };
  owned = () => [];      // poderes em uso: [{ id, name, kind }]
  addMod = () => {};
  lang = () => 0;
  constructor(upgrades, base, stats, health, random = Math.random, extra = () => []) {
    Object.assign(this, { upgrades, base, stats, health, random, extra });
  }
  reset() {
    this.taken = {}; this.banned = new Set(); this.reserved = null;
    this.uses = { reroll: this.stats.rerolls || 0, ban: this.stats.bans || 0, reserve: this.stats.reserves || 0 };
  }
  spend(kind) { if (!(this.uses?.[kind] > 0)) return false; this.uses[kind]--; return true; }
  ban(u) { if (!this.spend('ban')) return false; this.banned.add(u.id); if (this.reserved?.id === u.id) this.reserved = null; return true; }
  reserve(u) {
    if (this.reserved?.id === u.id) {
      this.reserved = null;
      this.uses.reserve++;
      return true;
    }
    if (!this.spend('reserve')) return false;
    this.reserved = { ...u, held: true, promoted: false };
    return true;
  }
  promoteReserved() {
    const held = this.reserved;
    if (!held || held.promoted) return held;
    const currentIndex = Math.max(0, RARITIES.findIndex(r => r.id === held.rarity?.id));
    const nextIndex = Math.min(RARITIES.length - 1, currentIndex + 1);
    const nextRarity = RARITIES[nextIndex];
    let nextValue = held.value;
    if (held.source) nextValue = held.source.values
      ? held.source.values[Math.min(nextIndex, held.source.values.length - 1)]
      : nextRarity.bonus * held.source.scale;
    else if (held.rarity && held.value != null) {
      const oldBonus = RARITIES[currentIndex].bonus || 1;
      nextValue = held.value * (nextRarity.bonus / oldBonus);
    }
    const shown = held.source?.percent || !held.source?.values
      ? Math.round((nextValue || 0) * 100) : nextValue;
    const text = held.source?.text?.[this.lang()]
      ? held.source.text[this.lang()].replace('{v}', shown)
      : held.text;
    const promoted = {
      ...held,
      rarity: nextRarity,
      value: nextValue,
      level: (held.level || 0) + 1,
      text,
      promoted: true,
      apply: held.applyValue ? () => held.applyValue(nextValue) : held.apply
    };
    // A reserva foi consumida ao retornar: a carta aparece destrancada.
    // Para guardá-la novamente, o jogador precisa gastar outra carga.
    this.reserved = null;
    return promoted;
  }
  /** Sorte aumenta o peso de tudo que não é Comum. */
  roll() {
    const weights = RARITIES.map((r, i) => r.weight * (i ? 1 + (this.stats.luck || 0) : 1));
    let n = this.random() * weights.reduce((a, b) => a + b, 0);
    return Math.max(0, weights.findIndex(w => (n -= w) < 0));
  }
  value(u, r) { return u.values ? u.values[r] : RARITIES[r].bonus * u.scale; }
  option(u, id, name, apply) {
    const r = this.roll(), v = this.value(u, r), l = this.lang();
    const shown = u.percent || !u.values ? Math.round(v * 100) : v;
    return { id, rarity: RARITIES[r], icon: u.icon, max: u.max, level: (this.taken[id] || 0) + 1, value: v,
      source: u, applyValue: apply, name: name || u.name[l], text: u.text[l].replace('{v}', shown), apply: () => apply(v) };
  }
  apply(u, v) {
    const s = this.stats;
    if (u.stat === 'hp') { this.health.maxHp += v; this.health.hp += v; }
    else if (u.stat === 'cooldown') s.attack.cooldown *= 1 - v;
    else if (u.stat === 'luck') { s.luck += v; s.heartChance += .003; }
    else if (PERCENT_BASE.includes(u.stat)) s[u.stat] += this.base[u.stat] * v;
    else s[u.stat] = (s[u.stat] || 0) + v;
    if (u.stat === 'dodge' || u.stat === 'reduce') s[u.stat] = Math.min(.6, s[u.stat]);
  }
  cards = 3;
  choices(n = this.cards) {
    const extra = this.extra(), unlock = extra.filter(o => o.unlock), l = this.lang();
    const free = id => max => (this.taken[id] || 0) < max;
    // vaga de poder aberta: o sorteio traz somente poderes novos
    let open = unlock;
    if (!unlock.length) {
      const general = this.upgrades.filter(u => free(u.id)(u.max))
        .map(u => () => this.option(u, u.id, null, v => this.apply(u, v)));
      const spells = this.owned().flatMap(spell => SPELL_UPGRADES
        .filter(u => (!u.kinds || u.kinds.includes(spell.kind)) && free(`mod:${spell.id}:${u.id}`)(u.max))
        .map(u => () => ({ ...this.option(u, `mod:${spell.id}:${u.id}`, `${spell.name}: ${u.name[l]}`,
          v => this.addMod(spell.id, u.id, v)), spell: spell.id })));
      open = [...extra.map(o => () => o), ...general, ...spells];
    }
    const pool = [...open], out = [], allowed = o => !this.banned?.has(o.id) && !out.some(x => x.id === o.id);
    // Carta trancada retorna na próxima escolha, com raridade/nível promovido.
    if (this.reserved) {
      const held = this.promoteReserved();
      out.push(held);
      const index = pool.findIndex(p => typeof p !== 'function' && p.id === held.id);
      if (index >= 0) pool.splice(index, 1);
    }
    // uma das cartas é sempre o nível de um poder, para as infusões serem alcançáveis
    const ups = unlock.length ? [] : extra;
    if (ups.length) {
      const up = ups[this.random() * ups.length | 0];
      if (allowed(up)) out.push(up);
      pool.splice(pool.findIndex(p => typeof p === 'function' && p() === up), 1);
    }
    while (out.length < n && pool.length) {
      const [pick] = pool.splice(this.random() * pool.length | 0, 1);
      const option = typeof pick === 'function' ? pick() : pick;
      if (allowed(option)) out.push(option);
    }
    return out;
  }
  choose(u) {
    this.taken[u.id] = (this.taken[u.id] || 0) + 1;
    if (this.reserved?.id === u.id) this.reserved = null;
    u.apply(this.stats, this.health, this.base);
  }
}
