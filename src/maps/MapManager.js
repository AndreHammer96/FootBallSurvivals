export class MapManager {
  constructor(map) { this.map = map; }

  /** Empurra o círculo para fora de obstáculos e o mantém no campo. */
  resolve(e) {
    const { width, height, rects, circles } = this.map;
    for (const c of circles) {
      const dx = e.x - c.x, dy = e.y - c.y, d = Math.hypot(dx, dy), min = e.radius + c.r;
      if (d >= min) continue;
      e.x = c.x + (d ? dx / d : 1) * min;
      e.y = c.y + (d ? dy / d : 0) * min;
    }
    for (const r of rects) {
      const nx = Math.max(r.x, Math.min(e.x, r.x + r.w)), ny = Math.max(r.y, Math.min(e.y, r.y + r.h));
      const dx = e.x - nx, dy = e.y - ny, d = Math.hypot(dx, dy);
      if (d >= e.radius) continue;
      if (d) { e.x = nx + dx / d * e.radius; e.y = ny + dy / d * e.radius; }
      else e.y = e.y < r.y + r.h / 2 ? r.y - e.radius : r.y + r.h + e.radius;
    }
    const edge = e.radius + (this.map.inset || 0);
    e.x = Math.max(edge, Math.min(width - edge, e.x));
    e.y = Math.max(edge, Math.min(height - edge, e.y));
  }

  slowAt(x, y) { return this.map.mud?.some(m => Math.hypot(x - m.x, y - m.y) < m.r) ? .55 : 1; }

  draw(ctx, view, time) {
    const { width: W, height: H, ground, outside, line } = this.map;
    const visible = (x, y, p = 60) => x > view.x - p && x < view.x + view.w + p && y > view.y - p && y < view.y + view.h + p;
    const box = (c, x, y, w, h) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
    const dot = (c, x, y, r) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };

    box(outside, view.x, view.y, view.w, view.h);
    box(ground, 0, 0, W, H);
    const { stripe, rows, ads, lights } = this.map;
    if (stripe) {
      // Faixas de gramado com pequenas variações de cor para evitar aspecto chapado.
      for (let x = 0; x < W; x += 320) {
        box(stripe, x, 0, 160, H);
        box('#ffffff08', x + 8, 0, 8, H);
      }
      for (let i = 0; i < 1450; i++) {
        const x = (i * 977 + 83) % W, y = (i * 613 + 41) % H;
        if (!visible(x, y, 18)) continue;
        const h = 5 + (i % 5) * 1.7, lean = ((i * 7) % 9) - 4;
        ctx.strokeStyle = i % 4 ? '#b8ef6b55' : '#d7ff8a55';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(x, y + h); ctx.quadraticCurveTo(x + lean, y + h * .45, x + lean * 1.5, y); ctx.stroke();
        if (i % 7 === 0) {
          dot('#1e6d3540', x + 3, y + 3, 5 + i % 4);
        }
      }
    } else {
      // Terrão: marcas de chuteira, pedrinhas e pequenas manchas de terra seca.
      for (let i = 0; i < 1500; i++) {
        const x = (i * 977 + 31) % W, y = (i * 613 + 97) % H;
        if (!visible(x, y, 20)) continue;
        const r = 2 + (i % 9);
        ctx.save();
        ctx.translate(x, y); ctx.rotate((i % 13) * .31);
        ctx.fillStyle = i % 4 ? '#713f2250' : '#e2a56a55';
        ctx.beginPath(); ctx.ellipse(0, 0, r * 1.45, r * .62, 0, 0, 7); ctx.fill();
        if (i % 5 === 0) {
          ctx.fillStyle = '#f0bd8050';
          ctx.beginPath(); ctx.ellipse(-r, -r * .7, r * .7, r * .35, 0, 0, 7); ctx.fill();
        }
        ctx.restore();
      }
      // Trilhas sutis de uso no solo.
      ctx.strokeStyle = '#6f3f2450'; ctx.lineWidth = 18; ctx.lineCap = 'round';
      for (let i = 0; i < 9; i++) {
        const x = 260 + i * 337, y = 300 + (i * 271) % (H - 600);
        if (!visible(x, y, 120)) continue;
        ctx.beginPath(); ctx.moveTo(x - 38, y + 14); ctx.quadraticCurveTo(x, y - 16, x + 48, y + 8); ctx.stroke();
      }
    }
    for (const m of this.map.mud || []) if (visible(m.x, m.y, m.r)) {
      dot('#2e1b12', m.x + 5, m.y + 8, m.r * 1.02);
      dot('#563019', m.x, m.y, m.r);
      dot('#402313', m.x - 8, m.y + 5, m.r * .72);
      dot('#6f4325', m.x + m.r * .28, m.y - m.r * .28, m.r * .2);
      ctx.strokeStyle = '#9b603455'; ctx.lineWidth = 3;
      for (let k = 0; k < 5; k++) {
        const a = k * 1.256 + .25, r1 = m.r * .62, r2 = m.r * .9;
        ctx.beginPath(); ctx.moveTo(m.x + Math.cos(a) * r1, m.y + Math.sin(a) * r1);
        ctx.lineTo(m.x + Math.cos(a + .18) * r2, m.y + Math.sin(a + .18) * r2); ctx.stroke();
      }
    }
    // Cal nas linhas: sombra de contato e traço principal levemente irregular.
    ctx.strokeStyle = '#2b251d30'; ctx.lineWidth = 13;
    ctx.strokeRect(80, 60, W - 160, H - 120);
    ctx.beginPath(); ctx.moveTo(W / 2 + 3, 60); ctx.lineTo(W / 2 + 3, H - 60); ctx.stroke();
    ctx.strokeStyle = line; ctx.lineWidth = 7;
    ctx.strokeRect(80, 60, W - 160, H - 120);
    ctx.beginPath(); ctx.moveTo(W / 2, 60); ctx.lineTo(W / 2, H - 60); ctx.stroke();
    ctx.beginPath(); ctx.arc(W / 2, H / 2, 170, 0, 7); ctx.stroke();
    ctx.strokeRect(80, H / 2 - 300, 260, 600); ctx.strokeRect(W - 340, H / 2 - 300, 260, 600);

    for (const [gx, post] of [[20, 20], [W - 80, W - 20]]) { // redes das traves
      ctx.lineWidth = 2;
      for (let y = H / 2 - 110; y <= H / 2 + 110; y += 22) { ctx.beginPath(); ctx.moveTo(gx, y); ctx.lineTo(gx + 60, y); ctx.stroke(); }
      box('#fff', post - 5, H / 2 - 120, 10, 240);
    }
    for (const r of this.map.rects) box(r.color || '#fff', r.x, r.y, r.w, r.h);

    for (const [y, up] of [[-130, -1], [H + 70, 1]]) {               // arquibancadas de tábua e torcida
      for (let k = 0; k < rows; k++) box(stripe ? '#777f8c' : '#8b5a2b', 200, y + up * k * 28, W - 400, 20);
      for (let i = 0; i < rows * 70; i++) {
        const x = 220 + (i % 70) * (W - 440) / 70, py = y + up * Math.floor(i / 70) * 28 + Math.sin(time * 6 + i) * 3;
        if (!visible(x, py)) continue;
        box(['#d7263d', '#1b998b', '#f4f4f4', '#3a3adb'][i % 4], x - 9, py, 18, 14);
        dot(['#f1c27d', '#c68642', '#8d5524'][i % 3], x, py - 4, 8);
      }
    }
    if (ads) for (const y of [-72, H + 40]) for (let i = 0, x = 0; x < W; x += 260, i++) {
      box(['#ffd23f', '#35e0ff', '#ff5d8f'][i % 3], x + 5, y, 250, 30);
      ctx.fillStyle = '#111'; ctx.font = 'bold 20px sans-serif'; ctx.fillText(['BOLA DE OURO', 'ÁGUA DO CRAQUE', 'CHUTE CERTO'][i % 3], x + 30, y + 22);
    }
    if (lights) for (const x of [-190, W + 190]) for (const y of [-90, H + 90]) { // refletores e bandeiras
      dot('#fff2', x, y, 130); box('#ccd', x - 30, y - 18, 60, 36);
      for (let i = 0; i < 6; i++) dot('#fffbe0', x - 20 + (i % 3) * 20, y - 8 + (i / 3 | 0) * 16, 7);
      box(x < 0 ? '#d7263d' : '#3a3adb', x - 20, y + 150 + Math.sin(time * 5) * 6, 60, 36);
    }
    ctx.strokeStyle = '#d9c3a0'; ctx.lineWidth = 3; // cerca de arame
    ctx.strokeRect(-25, -25, W + 50, H + 50);
    for (let x = -25; x <= W + 25; x += 70) { box('#4a2c17', x - 4, -34, 9, 20); box('#4a2c17', x - 4, H + 16, 9, 20); }
    if (!lights) for (const x of [-140, W + 140]) for (let y = 0; y <= H; y += 190) {
      if (!visible(x, y, 90)) continue;
      dot('#1f5c2e', x, y, 62); dot('#2f7d3b', x - 14, y - 14, 42); dot('#48a14d', x - 24, y - 24, 20);
    }
    const n = this.map.inset;
    if (n) { ctx.strokeStyle = '#ff3b3b'; ctx.lineWidth = 12; ctx.strokeRect(n, n, W - 2 * n, H - 2 * n); }
    for (const c of this.map.circles) {
      dot('#0004', c.x + 6, c.y + 8, c.r);
      if (c.type === 'rock') {
        dot('#55504d', c.x + 2, c.y + 3, c.r);
        dot('#77716b', c.x, c.y, c.r * .94);
        dot('#b4aea5', c.x - c.r * .25, c.y - c.r * .27, c.r * .58);
        dot('#d8d0c4aa', c.x - c.r * .35, c.y - c.r * .42, c.r * .18);
      } else if (c.type === 'tire') {
        dot('#15191d', c.x, c.y, c.r);
        dot('#353a40', c.x - 1, c.y - 2, c.r * .78);
        dot('#111820', c.x, c.y, c.r * .49);
        dot('#8c6a49', c.x, c.y, c.r * .36);
        ctx.strokeStyle = '#687078'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(c.x, c.y, c.r * .83, .2, 5.8); ctx.stroke();
      } else {
        dot('#a83c12', c.x + 2, c.y + 3, c.r);
        dot('#ff7927', c.x, c.y, c.r * .95);
        dot('#fff0d0', c.x, c.y - 2, c.r * .63);
        dot('#f04d18', c.x, c.y + 1, c.r * .37);
      }
    }
  }
}
