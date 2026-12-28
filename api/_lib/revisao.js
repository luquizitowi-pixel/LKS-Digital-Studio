'use strict';
/** Lê o site montado e devolve só o que a equipe precisa conferir: textos, links e fotos enviadas. Nada é executado nem publicado. */
const { build } = require('./montar');
const NAMES = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ' };
const plain = (v) => v.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (all, dec, hex, name) => (name ? NAMES[name.toLowerCase()] || all : String.fromCodePoint(dec ? Number(dec) : parseInt(hex, 16))));

async function read(data) {
  const made = await build(data, { store: true }), html = made.files.find((f) => f.name === made.index).data.toString('utf8');
  const shown = html.replace(/<(script|style|svg)\b[\s\S]*?<\/\1>/gi, '\n');
  const pick = (pattern) => [...new Set([...shown.matchAll(pattern)].map((m) => plain(m[1]).trim()).filter(Boolean))];
  const lines = plain(shown.replace(/<[^>]*>/g, '\n')).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  return { textos: [...new Set([...lines, ...pick(/\s(?:alt|title|placeholder|content)="([^"]*)"/g)])], links: pick(/\shref="((?:https?:|mailto:|tel:)[^"]*)"/g), fotos: made.assets };
}
module.exports = { read };
