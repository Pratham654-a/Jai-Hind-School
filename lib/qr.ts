// Minimal pure-TypeScript QR Code generator (Byte mode, Error Correction Level L, Versions 1–4)
// Generates a boolean module matrix for an opaque verification token with zero external network calls.

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();

function gfMul(a: number, b: number) {
  return a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]];
}

function rsGenerator(degree: number) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data: number[], ecLen: number) {
  const gen = rsGenerator(ecLen);
  const msg = [...data, ...new Array<number>(ecLen).fill(0)];
  for (let i = 0; i < data.length; i++) {
    const coef = msg[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) msg[i + j] ^= gfMul(gen[j], coef);
    }
  }
  return msg.slice(data.length);
}

// Version 1-4 (ECC Level L): [totalCodewords, dataCodewords, ecCodewords, alignmentCenter]
const SPECS: Record<number, { total: number; data: number; ec: number; align: number[] }> = {
  1: { total: 26, data: 19, ec: 7, align: [] },
  2: { total: 44, data: 34, ec: 10, align: [6, 18] },
  3: { total: 70, data: 55, ec: 15, align: [6, 22] },
  4: { total: 100, data: 80, ec: 20, align: [6, 26] },
};

function chooseVersion(byteLen: number) {
  for (const v of [1, 2, 3, 4]) {
    if (byteLen + 2 <= SPECS[v].data) return v;
  }
  return 4;
}

function placeFinder(grid: (boolean | null)[][], row: number, col: number) {
  const size = grid.length;
  for (let dr = -1; dr <= 7; dr++) {
    for (let dc = -1; dc <= 7; dc++) {
      const r = row + dr;
      const c = col + dc;
      if (r < 0 || c < 0 || r >= size || c >= size) continue;
      if (dr === -1 || dr === 7 || dc === -1 || dc === 7) grid[r][c] = false;
      else if (dr === 0 || dr === 6 || dc === 0 || dc === 6) grid[r][c] = true;
      else if (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4) grid[r][c] = true;
      else grid[r][c] = false;
    }
  }
}

function placeAlignment(grid: (boolean | null)[][], cr: number, cc: number) {
  if (grid[cr][cc] !== null) return;
  for (let dr = -2; dr <= 2; dr++) {
    for (let dc = -2; dc <= 2; dc++) {
      grid[cr + dr][cc + dc] = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
    }
  }
}

function formatBits(mask: number) {
  // ECC L = 01
  const data = (0b01 << 3) | mask;
  let rem = data << 10;
  const poly = 0b10100110111;
  for (let i = 14; i >= 10; i--) {
    if ((rem >> i) & 1) rem ^= poly << (i - 10);
  }
  return ((data << 10) | rem) ^ 0b101010000010010;
}

export function encodeQrMatrix(text: string): boolean[][] {
  const bytes = Array.from(new TextEncoder().encode(text)).slice(0, 78);
  const version = chooseVersion(bytes.length);
  const spec = SPECS[version];
  const size = version * 4 + 17;
  const grid: (boolean | null)[][] = Array.from({ length: size }, () => Array<boolean | null>(size).fill(null));

  placeFinder(grid, 0, 0);
  placeFinder(grid, 0, size - 7);
  placeFinder(grid, size - 7, 0);
  for (const r of spec.align) for (const c of spec.align) placeAlignment(grid, r, c);
  for (let i = 8; i < size - 8; i++) {
    if (grid[6][i] === null) grid[6][i] = i % 2 === 0;
    if (grid[i][6] === null) grid[i][6] = i % 2 === 0;
  }
  grid[size - 8][8] = true;

  // Reserve format info cells
  const reserved = new Set<string>();
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) { reserved.add(`8,${i}`); reserved.add(`${i},8`); }
  }
  for (let i = size - 8; i < size; i++) {
    reserved.add(`8,${i}`);
    reserved.add(`${i},8`);
  }

  // Encode byte stream
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  for (let i = 0; i < 4 && bits.length < spec.data * 8; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const codewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let j = 0; j < 8; j++) val = (val << 1) | bits[i + j];
    codewords.push(val);
  }
  const pad = [0xec, 0x11];
  for (let i = 0; codewords.length < spec.data; i++) codewords.push(pad[i % 2]);
  const allBytes = [...codewords, ...rsRemainder(codewords, spec.ec)];
  const stream: number[] = [];
  for (const byte of allBytes) {
    for (let b = 7; b >= 0; b--) stream.push((byte >> b) & 1);
  }

  // Place data bits with mask 0 ((r + c) % 2 === 0)
  const mask = 0;
  let bitIdx = 0;
  let up = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < size; step++) {
      const r = up ? size - 1 - step : step;
      for (const dc of [0, -1]) {
        const c = col + dc;
        if (grid[r][c] !== null || reserved.has(`${r},${c}`)) continue;
        const bit = bitIdx < stream.length ? stream[bitIdx++] : 0;
        grid[r][c] = ((r + c) % 2 === 0 ? bit ^ 1 : bit) === 1;
      }
    }
    up = !up;
  }

  const fmt = formatBits(mask);
  const coordsA = [[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]];
  const coordsB = [[size-1,8],[size-2,8],[size-3,8],[size-4,8],[size-5,8],[size-6,8],[size-7,8],[8,size-8],[8,size-7],[8,size-6],[8,size-5],[8,size-4],[8,size-3],[8,size-2],[8,size-1]];
  for (let i = 0; i < 15; i++) {
    const bit = ((fmt >> (14 - i)) & 1) === 1;
    grid[coordsA[i][0]][coordsA[i][1]] = bit;
    grid[coordsB[i][0]][coordsB[i][1]] = bit;
  }

  return grid.map(row => row.map(cell => Boolean(cell)));
}
