/**
 * Renderiza os personagens oficiais em PNG transparente.
 * As skins possuem arquivos derivados que recolorem somente a camisa.
 */
const CHARACTER_ART = {
  "Zeca Canela": "zeca-canela",
  "Nina Foguete": "nina-foguete",
  "Tonhão Muralha": "tonhao-muralha",
  "Lia Maestrina": "lia-maestrina",
  "Paulão Luvas": "paulao-luvas"
};
const imageCache = new Map();
const frames = new Map();

/** Mede a área desenhada e o centro entre os pés, para qualquer PNG centralizar sozinho. */
function measure(file, image) {
  if (frames.has(file)) return frames.get(file);
  const w = image.naturalWidth, h = image.naturalHeight;
  let frame = { x: 0, y: 0, w, h, center: w / 2 };
  try {
    const probe = document.createElement("canvas");
    probe.width = w; probe.height = h;
    const ctx = probe.getContext("2d");
    ctx.drawImage(image, 0, 0);
    const alpha = ctx.getImageData(0, 0, w, h).data;
    const bounds = fromY => {
      let left = w, right = 0, top = h, bottom = 0;
      for (let y = fromY; y < h; y++) for (let x = 0; x < w; x++) {
        if (alpha[(y * w + x) * 4 + 3] < 40) continue;
        left = Math.min(left, x); right = Math.max(right, x + 1);
        top = Math.min(top, y); bottom = Math.max(bottom, y + 1);
      }
      return { left, right, top, bottom };
    };
    const all = bounds(0), feet = bounds(Math.floor(all.bottom - (all.bottom - all.top) * .12));
    frame = { x: all.left, y: all.top, w: all.right - all.left, h: all.bottom - all.top, center: (feet.left + feet.right) / 2 };
  } catch { /* sem acesso aos pixels: usa a imagem inteira */ }
  frames.set(file, frame);
  return frame;
}
const skinSuffix = shirt => {
  const color = String(shirt || "").toLowerCase();
  if (color === "#ffcc00") return "-ouro";
  if (color === "#f1e3c6") return "-retro";
  return "";
};
export function drawHero(canvas, character) {
  if (!canvas || !character) return;
  const key = CHARACTER_ART[character.name] || "zeca-canela";
  const file = `${key}${skinSuffix(character.colors?.shirt)}.png`;
  const image = imageCache.get(file) || new Image();
  if (!imageCache.has(file)) {
    imageCache.set(file, image);
    image.onload = () => {
      drawHero(canvas, character);
    };
    image.src = window.__CHARACTER_ASSETS?.[file] || `./assets/characters/${file}`;
  }
  canvas.width = 280;
  canvas.height = 380;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (image.complete && image.naturalWidth > 0) {
    const f = measure(file, image);
    // mesma proporção do original; os pés ficam no meio do quadro, sobre o pedestal
    const reach = Math.max(f.center - f.x, f.x + f.w - f.center);
    const scale = Math.min(366 / f.h, 138 / reach);
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.28)";
    ctx.shadowBlur = 7;
    ctx.shadowOffsetY = 4;
    ctx.drawImage(image, f.x, f.y, f.w, f.h, 140 - (f.center - f.x) * scale, 374 - f.h * scale, f.w * scale, f.h * scale);
    ctx.restore();
  } else {
    // Placeholder discreto enquanto o PNG carrega.
    ctx.fillStyle = "#ffffff30";
    ctx.beginPath(); ctx.arc(140, 185, 42, 0, Math.PI*2); ctx.fill();
  }
}

export function drawHeroAvatar(canvas, character) {
  if (!canvas || !character) return;
  const key = CHARACTER_ART[character.name] || "zeca-canela";
  const file = `${key}${skinSuffix(character.colors?.shirt)}.png`;
  const image = imageCache.get(file) || new Image();
  if (!imageCache.has(file)) {
    imageCache.set(file, image);
    image.onload = () => drawHeroAvatar(canvas, character);
    image.src = window.__CHARACTER_ASSETS?.[file] || `./assets/characters/${file}`;
  }
  canvas.width = 280;
  canvas.height = 280;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (image.complete && image.naturalWidth > 0) {
    // Recorta um quadrado com cabeça e ombros, centrado no jogador.
    const f = measure(file, image), sourceSize = f.h * .56;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,.3)";
    ctx.shadowBlur = 8;
    ctx.drawImage(image, f.center - sourceSize / 2, f.y, sourceSize, sourceSize, 5, 2, 270, 270);
    ctx.restore();
  } else {
    ctx.fillStyle = "#ffffff30";
    ctx.beginPath();
    ctx.arc(140, 140, 52, 0, Math.PI * 2);
    ctx.fill();
  }
}
