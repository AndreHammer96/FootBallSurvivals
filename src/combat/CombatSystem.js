import { Pool } from '../core/Pool.js';
import { applyEffects, tickStatus } from '../elements/status.js';

export class CombatSystem {
  balls = new Pool(40); objects = new Pool(60); particles = new Pool(150);
  cooldown = 0; kills = 0; reflectDamage = 10;
  constructor(bus, config) { Object.assign(this, { bus, config }); }
  reset() { this.balls.clear(); this.objects.clear(); this.particles.clear(); this.cooldown = this.kills = 0; }
  throwObject(e, dx, dy, damage = e.cfg.damage) {
    damage *= 1 - (e.weaken || 0); this.objects.get({ x: e.x, y: e.y, vx: dx * 260, vy: dy * 260, life: 2, damage, can: false, color: e.cfg.shirt || '#e63946', ownerType: e.type }); }
  burst(x, y, color, n = 8) {
    for (let i = 0; i < n; i++) {
      const a = i / n * 7;
      this.particles.get({ x, y, vx: Math.cos(a) * 160, vy: Math.sin(a) * 160, life: .35, color });
    }
  }
  fire(x, y, angle, speed, range, damage, extra) {
    this.bus.emit('sfx', 'kick');
    this.balls.get({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: range / speed + .1,
      damage, r: 9, pierce: 0, blast: 0, color: '#fff', hits: new Set(), fx: null, back: 0, ...extra });
  }
  explode(b, enemies) {
    const radius = b.blast * (1 + (this.config.blast || 0));
    this.bus.emit('sfx', 'boom');
    for (const e of enemies.pool.items) {
      const dx = e.x - b.x, dy = e.y - b.y, d = Math.hypot(dx, dy) || 1;
      if (e.active && d < radius + e.radius) this.hit(e, b.damage, dx / d, dy / d, b.fx);
    }
    this.burst(b.x, b.y, '#ff7a1a', 20); this.burst(b.x, b.y, '#ffd23f', 12);
  }
  hit(e, damage, dx, dy, fx) {
    if (e.dying) return;
    const critical = Math.random() < (this.config.crit || 0);
    e.hp -= damage * (this.config.boost?.damage || 1) * (critical ? this.config.critDamage || 1.5 : 1) * (1 + (e.vulnerable || 0))
      * (this.config.scrollDamage || 1) * (e.cfg.boss ? 1 + (this.config.bossDamage || 0) : 1);
    if (critical) this.burst(e.x, e.y, '#ffd23f', 6);
    this.bus.emit('sfx', 'hit'); e.flash = .1; const push = 260 * (1 - (e.cfg.heavy || 0)); e.kx = dx * push; e.ky = dy * push;
    this.burst(e.x, e.y, '#fff', 5);
    if (fx) applyEffects(e, fx, damage, this);
    if (e.hp <= 0) this.kill(e);
  }
  kill(e) {
    if (e.dying) return;
    e.dying = .3; this.kills++;
    this.burst(e.x, e.y, e.cfg.shirt, 10);
    this.bus.emit('kill', { x: e.x, y: e.y, xp: e.cfg.xp, type: e.type, boss: e.cfg.boss });
  }
  update(dt, player, enemies, health) {
    const move = p => { p.x += p.vx * dt; p.y += p.vy * dt; if ((p.life -= dt) <= 0) p.active = false; };
    this.balls.each(b => {
      if (b.back > 0 && (b.back -= dt) <= 0) { b.vx *= -1; b.vy *= -1; b.hits = new Set(); }
      move(b);
      const e = enemies.pool.items.find(e => e.active && !e.dying && !b.hits.has(e) && Math.hypot(e.x - b.x, e.y - b.y) < e.radius + b.r);
      if (b.blast) {
        if (e || !b.active) { b.active = false; this.explode(b, enemies); }
      } else if (e) {
        const sp = Math.hypot(b.vx, b.vy);
        b.hits.add(e); this.hit(e, b.damage, b.vx / sp, b.vy / sp, b.fx);
        if (b.pierce-- <= 0) b.active = false;
      }
    });
    this.objects.each(o => {
      move(o);
      if (!o.active) return;
      const d = Math.hypot(o.x - player.x, o.y - player.y);
      if (health.shield > 0 && d < player.radius + 24) { // rebate
        o.active = false;
        this.fire(o.x, o.y, Math.atan2(-o.vy, -o.vx), 400, 350, this.reflectDamage);
      } else if (d < player.radius + 7) { o.active = false; health.damage(o.damage); }
    });
    enemies.pool.each(e => { if (!e.dying) tickStatus(e, dt, this); });
    this.particles.each(move);
  }
  draw(ctx) {
    const dot = (c, x, y, r) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
    const spark = (x, y, size, color, angle = 0) => {
      ctx.save(); ctx.translate(x, y); ctx.rotate(angle); ctx.fillStyle = color;
      ctx.beginPath(); ctx.moveTo(0, -size); ctx.lineTo(size * .34, -size * .2);
      ctx.lineTo(size, 0); ctx.lineTo(size * .25, size * .25);
      ctx.lineTo(0, size); ctx.lineTo(-size * .25, size * .25);
      ctx.lineTo(-size, 0); ctx.lineTo(-size * .34, -size * .2); ctx.closePath(); ctx.fill(); ctx.restore();
    };
    // Bolas e poderes do jogador: brilho, rastro e núcleo com leitura de bola.
    this.balls.each(b => {
      const a = Math.atan2(b.vy, b.vx), speed = Math.hypot(b.vx, b.vy);
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(a);
      ctx.globalAlpha = .28; ctx.fillStyle = b.color; ctx.shadowColor = b.color; ctx.shadowBlur = 13;
      ctx.beginPath(); ctx.moveTo(-b.r * 2.8, 0); ctx.lineTo(-b.r * .35, -b.r * .72);
      ctx.lineTo(b.r * .5, 0); ctx.lineTo(-b.r * .35, b.r * .72); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1; ctx.shadowBlur = 8; ctx.fillStyle = b.color;
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0; ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
      dot('#fff', -b.r * .25, -b.r * .28, Math.max(2, b.r * .22));
      ctx.restore();
    });
    // Ataques inimigos: projéteis com rastro direcional e núcleo luminoso,
    // mantendo a cor associada ao inimigo que os lançou.
    this.objects.each(o => {
      const a = Math.atan2(o.vy, o.vx), color = o.color || (o.can ? '#d7263d' : '#ef4444');
      const heavy = ['seguranca', 'gigante', 'capitao', 'paredao', 'mascotao'].includes(o.ownerType);
      ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(a);
      ctx.globalAlpha = .22; ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = heavy ? 18 : 11;
      ctx.beginPath(); ctx.moveTo(-30, 0); ctx.lineTo(-5, -7); ctx.lineTo(10, 0); ctx.lineTo(-5, 7); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1; ctx.shadowBlur = 8; ctx.fillStyle = color;
      if (o.ownerType === 'juiz' || o.ownerType === 'arbitro') {
        ctx.fillRect(-8, -10, 16, 20); ctx.strokeStyle = '#fff3b0'; ctx.lineWidth = 2; ctx.strokeRect(-8, -10, 16, 20);
        ctx.fillStyle = '#fff'; ctx.fillRect(-4, -6, 8, 2);
      } else {
        ctx.beginPath(); ctx.arc(0, 0, heavy ? 11 : 8, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
        dot('#fff4d6', -2, -2, heavy ? 3.5 : 2.5);
      }
      ctx.restore();
    });
    // Partículas viram faíscas facetadas em vez de pontos circulares.
    this.particles.each(p => {
      const t = Math.max(0, Math.min(1, p.life / .35));
      spark(p.x, p.y, 3 + t * 7, p.color, Math.atan2(p.vy, p.vx));
    });
  }
}
