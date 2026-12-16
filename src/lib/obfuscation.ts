// Deterministic PRNG & VTS Obfuscation / Anti-Obfuscation Utilities

function hashSeed(key: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getTilePermutation(cols: number, rows: number, key: string): number[] {
  const total = cols * rows;
  const perm = Array.from({ length: total }, (_, i) => i);
  const rand = createMulberry32(hashSeed(key || 'VTS-DEFAULT-KEY'));
  for (let i = total - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = perm[i];
    perm[i] = perm[j];
    perm[j] = tmp;
  }
  return perm;
}

/**
 * Scrambles or unscrambles an HTMLCanvasElement into deterministic N x M blocks.
 * When reverse = false, visually obfuscates the frame.
 * When reverse = true with the matching key, restores the original frame cleanly.
 */
export function transformCanvasTiles(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  key: string,
  reverse: boolean,
  cols = 8,
  rows = 6
): void {
  if (width <= 0 || height <= 0) return;
  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const offCtx = offscreen.getContext('2d');
  if (!offCtx) return;

  offCtx.drawImage(ctx.canvas, 0, 0);
  const perm = getTilePermutation(cols, rows, key);
  const tileW = width / cols;
  const tileH = height / rows;

  ctx.clearRect(0, 0, width, height);

  for (let i = 0; i < perm.length; i++) {
    const srcIdx = reverse ? perm[i] : i;
    const dstIdx = reverse ? i : perm[i];

    const sx = (srcIdx % cols) * tileW;
    const sy = Math.floor(srcIdx / cols) * tileH;
    const dx = (dstIdx % cols) * tileW;
    const dy = Math.floor(dstIdx / cols) * tileH;

    ctx.drawImage(offscreen, sx, sy, tileW, tileH, dx, dy, tileW, tileH);
  }
}

/**
 * Counter-obfuscation ("Ofuscar la ofuscación"):
 * Applies subtle protective chroma lattice & micro-jitter anchors around VTS zones
 * to resist automated scraping or AI watermark-removal filters without obscuring viewing.
 */
export function applyAntiAiLattice(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  key: string,
  frameTick: number
): void {
  const rand = createMulberry32(hashSeed(`${key}-${Math.floor(frameTick / 6)}`));
  ctx.save();
  ctx.globalAlpha = 0.055;
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 1;

  const step = 48;
  for (let x = 0; x < width; x += step) {
    if (rand() > 0.45) {
      ctx.beginPath();
      ctx.moveTo(x + rand() * 8, 0);
      ctx.lineTo(x - rand() * 8, height);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 0.04;
  ctx.fillStyle = '#38BDF8';
  for (let i = 0; i < 18; i++) {
    const px = Math.floor(rand() * width);
    const py = Math.floor(rand() * height);
    ctx.fillRect(px, py, 3, 2);
  }
  ctx.restore();
}

/**
 * Encodes VTS provenance metadata into a layered double-obfuscated ASCII-safe string
 * (XOR stream + Base64 envelope) and reverses it cleanly on demand.
 */
export function obfuscateVtsMetadata(
  payload: Record<string, string | number | boolean>,
  key: string
): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  const keyBytes = new TextEncoder().encode(key || 'VTS-SEAL');
  const xored = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    xored[i] = bytes[i] ^ keyBytes[i % keyBytes.length] ^ ((i * 31) & 0xff);
  }
  let bin = '';
  for (let i = 0; i < xored.length; i++) {
    bin += String.fromCharCode(xored[i]);
  }
  const layer1 = btoa(bin);
  // Second layer: reversed chunk envelope ("ofuscar la ofuscación")
  const layer2 = btoa(`VTS2::${layer1.split('').reverse().join('')}`);
  return layer2;
}

export function deobfuscateVtsMetadata(
  token: string,
  key: string
): { ok: true; data: Record<string, unknown> } | { ok: false; error: string } {
  try {
    const decodedOuter = atob(token.trim());
    if (!decodedOuter.startsWith('VTS2::')) {
      return { ok: false, error: 'Firma de capa externa VTS no reconocida.' };
    }
    const layer1 = decodedOuter.slice(6).split('').reverse().join('');
    const bin = atob(layer1);
    const keyBytes = new TextEncoder().encode(key || 'VTS-SEAL');
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i) ^ keyBytes[i % keyBytes.length] ^ ((i * 31) & 0xff);
    }
    const jsonStr = new TextDecoder().decode(out);
    const parsed = JSON.parse(jsonStr);
    return { ok: true, data: parsed };
  } catch {
    return { ok: false, error: 'Llave incorrecta o carga corrupta al desofuscar.' };
  }
}
