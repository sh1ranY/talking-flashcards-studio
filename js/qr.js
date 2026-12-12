(function(){
// Pure-JS ISO/IEC 18004 QR Code encoder (Byte mode, ECC Level L, Versions 1..8)
// Zero external dependencies. Produces boolean matrix, row strings ("10110..."), and crisp SVG.

// Capacity table for ECC Level L (total codewords, ec codewords per block, num blocks)
// Using ECC Level L (single block up to Version 5 = 108 bytes, 2 blocks for v6..8 = up to 230 bytes)
const VERSION_SPEC_L = [
  null,
  { total: 26, ecPerBlock: 7, blocks: [1, 19, 0, 0] },      // v1: 21x21, max 17 bytes
  { total: 44, ecPerBlock: 10, blocks: [1, 34, 0, 0] },     // v2: 25x25, max 32 bytes
  { total: 70, ecPerBlock: 15, blocks: [1, 55, 0, 0] },     // v3: 29x29, max 53 bytes
  { total: 100, ecPerBlock: 20, blocks: [1, 80, 0, 0] },    // v4: 33x33, max 78 bytes
  { total: 134, ecPerBlock: 26, blocks: [1, 108, 0, 0] },   // v5: 37x37, max 106 bytes
  { total: 172, ecPerBlock: 18, blocks: [2, 68, 0, 0] },    // v6: 41x41, max 134 bytes
  { total: 196, ecPerBlock: 20, blocks: [2, 78, 0, 0] },    // v7: 45x45, max 154 bytes
  { total: 242, ecPerBlock: 24, blocks: [2, 97, 0, 0] },    // v8: 49x49, max 192 bytes
];

const ALIGNMENT_POS = [
  null,
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
];

// GF(256) tables with primitive polynomial 0x11d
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

function gfMul(a, b) {
  return a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const root = EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data, ecLen) {
  const gen = rsGeneratorPoly(ecLen);
  const rem = new Uint8Array(ecLen);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecLen - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecLen; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

function pickVersion(byteLen) {
  for (let v = 1; v <= 8; v++) {
    const spec = VERSION_SPEC_L[v];
    const dataCodewords = spec.blocks[0] * spec.blocks[1] + spec.blocks[2] * spec.blocks[3];
    // 4 bits mode + 8 bits length = 12 bits -> max bytes = dataCodewords - 2
    if (byteLen + 2 <= dataCodewords) return v;
  }
  throw new Error(`QR payload too long (${byteLen} bytes > 192 max)`);
}

function encodeCodewords(bytes, version) {
  const spec = VERSION_SPEC_L[version];
  const dataCap = spec.blocks[0] * spec.blocks[1] + spec.blocks[2] * spec.blocks[3];
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, 8); // Versions 1..9 use 8-bit character count in Byte mode
  for (const b of bytes) pushBits(b, 8);

  const maxBits = dataCap * 8;
  const term = Math.min(4, maxBits - bits.length);
  for (let i = 0; i < term; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = new Uint8Array(dataCap);
  let idx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let b = 0; b < 8; b++) v = (v << 1) | bits[i + b];
    dataBytes[idx++] = v;
  }
  const pad = [0xec, 0x11];
  let p = 0;
  while (idx < dataCap) dataBytes[idx++] = pad[p++ & 1];

  // Split into blocks and compute Reed-Solomon EC
  const [g1Blocks, g1Len] = spec.blocks;
  const blocksData = [];
  const blocksEc = [];
  let offset = 0;
  for (let b = 0; b < g1Blocks; b++) {
    const slice = dataBytes.slice(offset, offset + g1Len);
    offset += g1Len;
    blocksData.push(slice);
    blocksEc.push(rsRemainder(slice, spec.ecPerBlock));
  }

  // Interleave data codewords, then EC codewords
  const out = [];
  for (let i = 0; i < g1Len; i++) {
    for (let b = 0; b < blocksData.length; b++) out.push(blocksData[b][i]);
  }
  for (let i = 0; i < spec.ecPerBlock; i++) {
    for (let b = 0; b < blocksEc.length; b++) out.push(blocksEc[b][i]);
  }
  return out;
}

function formatBits(eclBits, mask) {
  const data = (eclBits << 3) | mask;
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function versionBits(version) {
  let rem = version << 12;
  for (let i = 17; i >= 12; i--) {
    if ((rem >>> i) & 1) rem ^= 0x1f25 << (i - 12);
  }
  return (version << 12) | rem;
}

function buildBaseGrid(version) {
  const size = version * 4 + 17;
  const modules = Array.from({ length: size }, () => new Uint8Array(size));
  const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

  const setFunc = (r, c, dark) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    modules[r][c] = dark ? 1 : 0;
    isFunc[r][c] = 1;
  };

  const placeFinder = (topR, leftC) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = topR + dr, c = leftC + dc;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFunc(r, c, inOuter && (onBorder || inInner));
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  const align = ALIGNMENT_POS[version];
  for (const ar of align) {
    for (const ac of align) {
      if ((ar === 6 && ac === 6) || (ar === 6 && ac === size - 7) || (ar === size - 7 && ac === 6)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(ar + dr, ac + dc, dist !== 1);
        }
      }
    }
  }

  // Dark module & reserved format areas
  setFunc(size - 8, 8, true);
  for (let i = 0; i <= 8; i++) {
    if (i !== 6) {
      if (!isFunc[8][i]) setFunc(8, i, false);
      if (!isFunc[i][8]) setFunc(i, 8, false);
    }
  }
  for (let i = 0; i < 8; i++) {
    setFunc(8, size - 1 - i, false);
    setFunc(size - 1 - i, 8, false);
  }

  // Version info for v >= 7
  if (version >= 7) {
    const vBits = versionBits(version);
    for (let i = 0; i < 18; i++) {
      const bit = ((vBits >>> i) & 1) === 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFunc(a, b, bit);
      setFunc(b, a, bit);
    }
  }

  return { size, modules, isFunc };
}

function drawFormatBits(modules, size, mask) {
  // ECC Level L indicator bits = 01; ISO/IEC 18004 Fig. 25 (modules[row][col])
  const bits = formatBits(0b01, mask);
  // First copy around top-left finder
  for (let i = 0; i <= 5; i++) modules[i][8] = (bits >>> i) & 1;
  modules[7][8] = (bits >>> 6) & 1;
  modules[8][8] = (bits >>> 7) & 1;
  modules[8][7] = (bits >>> 8) & 1;
  for (let i = 9; i < 15; i++) modules[8][14 - i] = (bits >>> i) & 1;

  // Second copy (top-right horizontal + bottom-left vertical)
  for (let i = 0; i < 8; i++) modules[8][size - 1 - i] = (bits >>> i) & 1;
  for (let i = 8; i < 15; i++) modules[size - 15 + i][8] = (bits >>> i) & 1;
  modules[size - 8][8] = 1;
}

function maskBit(mask, r, c) {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return false;
  }
}

function penaltyScore(m, size) {
  let score = 0;
  // Rule 1: adjacent runs
  for (let r = 0; r < size; r++) {
    let runColor = m[r][0], runLen = 1;
    for (let c = 1; c < size; c++) {
      if (m[r][c] === runColor) {
        runLen++;
        if (runLen === 5) score += 3;
        else if (runLen > 5) score += 1;
      } else {
        runColor = m[r][c];
        runLen = 1;
      }
    }
  }
  for (let c = 0; c < size; c++) {
    let runColor = m[0][c], runLen = 1;
    for (let r = 1; r < size; r++) {
      if (m[r][c] === runColor) {
        runLen++;
        if (runLen === 5) score += 3;
        else if (runLen > 5) score += 1;
      } else {
        runColor = m[r][c];
        runLen = 1;
      }
    }
  }
  // Rule 2: 2x2 blocks
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = m[r][c];
      if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) score += 3;
    }
  }
  return score;
}

function encodeQR(text) {
  const bytes = new TextEncoder().encode(text);
  const version = pickVersion(bytes.length);
  const codewords = encodeCodewords(bytes, version);
  const base = buildBaseGrid(version);
  const { size, isFunc } = base;

  // Place data bits upward/downward in 2-column zig-zag
  const dataGrid = base.modules.map((row) => Uint8Array.from(row));
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;

  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert++) {
      const r = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (!isFunc[r][c]) {
          let dark = 0;
          if (bitIdx < totalBits) {
            dark = (codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1;
            bitIdx++;
          }
          dataGrid[r][c] = dark;
        }
      }
    }
    upward = !upward;
  }

  let bestMask = 0;
  let bestScore = Infinity;
  let bestMatrix = null;

  for (let mask = 0; mask < 8; mask++) {
    const trial = dataGrid.map((row) => Uint8Array.from(row));
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isFunc[r][c] && maskBit(mask, r, c)) {
          trial[r][c] ^= 1;
        }
      }
    }
    drawFormatBits(trial, size, mask);
    const sc = penaltyScore(trial, size);
    if (sc < bestScore) {
      bestScore = sc;
      bestMask = mask;
      bestMatrix = trial;
    }
  }

  const rows = bestMatrix.map((row) => Array.from(row, (v) => (v ? '1' : '0')).join(''));
  return { version, size, mask: bestMask, rows };
}

function renderQRSvg(text, pixelSize = 140, quiet = 4) {
  const { size, rows } = encodeQR(text);
  const total = size + quiet * 2;
  let path = '';
  for (let r = 0; r < size; r++) {
    const row = rows[r];
    for (let c = 0; c < size; c++) {
      if (row[c] === '1') {
        path += `M${c + quiet},${r + quiet}h1v1h-1z`;
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${pixelSize}" height="${pixelSize}" shape-rendering="crispEdges" role="img" aria-label="QR Code"><rect width="${total}" height="${total}" fill="#ffffff" rx="1.5"/><path d="${path}" fill="#0f172a"/></svg>`;
}
window.renderQRSvg=renderQRSvg;})();
