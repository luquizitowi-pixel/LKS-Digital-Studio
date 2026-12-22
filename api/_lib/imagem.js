'use strict';
/** Confere uma foto pelo conteúdo, nunca pelo nome ou tipo informado. SVG não é aceito: pode conter código. */
const crypto = require('crypto');
const MAX_BYTES = 3 * 1024 * 1024, MAX_SIDE = 6000;

function png(b) {
  if (b.length < 45 || b.readUInt32BE(0) !== 0x89504e47 || b.readUInt32BE(4) !== 0x0d0a1a0a || b.toString('latin1', 12, 16) !== 'IHDR') return null;
  if (b.toString('latin1', b.length - 8, b.length - 4) !== 'IEND') return null;
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}
function jpeg(b) {
  if (b.length < 20 || b[0] !== 0xff || b[1] !== 0xd8 || b[2] !== 0xff) return null;
  for (let i = 2; i + 9 < b.length;) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    if (marker === 0xff) { i += 1; continue; }
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}
function webp(b) {
  if (b.length < 30 || b.toString('latin1', 0, 4) !== 'RIFF' || b.toString('latin1', 8, 12) !== 'WEBP') return null;
  const kind = b.toString('latin1', 12, 16);
  if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (kind === 'VP8L') { const n = b.readUInt32LE(21); return [1 + (n & 0x3fff), 1 + ((n >> 14) & 0x3fff)]; }
  if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  return null;
}
/** Devolve { data, name, mime } ou null. O nome é o hash do conteúdo. */
function read(dataUrl) {
  const match = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(typeof dataUrl === 'string' ? dataUrl : '');
  if (!match || match[1].length > MAX_BYTES * 1.34) return null;
  const data = Buffer.from(match[1], 'base64');
  if (data.length > MAX_BYTES) return null;
  for (const [ext, mime, test] of [['png', 'image/png', png], ['jpg', 'image/jpeg', jpeg], ['webp', 'image/webp', webp]]) {
    let size = null;
    try { size = test(data); } catch (_) { /* arquivo cortado */ }
    if (size && size[0] > 0 && size[1] > 0 && size[0] <= MAX_SIDE && size[1] <= MAX_SIDE) return { data, mime, name: `${crypto.createHash('sha256').update(data).digest('hex')}.${ext}` };
  }
  return null;
}
module.exports = { read };
