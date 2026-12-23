'use strict';
/**
 * Pix da loja do cliente. A LKS só monta o código "copia e cola" (padrão BR Code do Banco Central) com a chave do lojista:
 * o dinheiro vai do comprador direto para a conta dele e nunca passa pela LKS. Por isso quem confirma o recebimento é o lojista.
 */
const cpf = (d) => /^\d{11}$/.test(d) && !/^(\d)\1+$/.test(d) && [9, 10].every((n) => ([...d.slice(0, n)].reduce((s, c, i) => s + c * (n + 1 - i), 0) * 10) % 11 % 10 === Number(d[n]));
const cnpj = (d) => /^\d{14}$/.test(d) && !/^(\d)\1+$/.test(d) && [12, 13].every((n) => { const r = [...d.slice(0, n)].reduce((s, c, i) => s + c * (((n - 1 - i) % 8) + 2), 0) % 11; return (r < 2 ? 0 : 11 - r) === Number(d[n]); });

/** Chave no formato que o Pix espera, ou '' se não valer para o tipo escolhido. */
function key(type, value) {
  const v = String(value || '').trim(), d = v.replace(/\D/g, '');
  if (type === 'documento') return cpf(d) || cnpj(d) ? d : '';
  if (type === 'celular') { const n = d.length > 11 ? d.replace(/^55/, '') : d; return /^[1-9]{2}9\d{8}$/.test(n) ? `+55${n}` : ''; }
  if (type === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 77 ? v.toLowerCase() : '';
  if (type === 'aleatoria') return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v) ? v.toLowerCase() : '';
  return '';
}
const typeOf = (k) => (!k ? '' : k.includes('@') ? 'email' : k.startsWith('+') ? 'celular' : k.includes('-') ? 'aleatoria' : 'documento');
/* Nome e cidade vão sem acento: nem todo banco aceita. */
const plain = (v, max) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 .-]/g, '').replace(/\s+/g, ' ').trim().slice(0, max).trim();
const field = (id, v) => `${id}${String(v.length).padStart(2, '0')}${v}`;
function crc(text) {
  let c = 0xffff;
  for (const b of Buffer.from(text)) { c ^= b << 8; for (let i = 0; i < 8; i++) c = ((c & 0x8000) ? (c << 1) ^ 0x1021 : c << 1) & 0xffff; }
  return c.toString(16).toUpperCase().padStart(4, '0');
}
function code({ key: k, name, city, cents, id }) {
  const text = field('00', '01') + field('26', field('00', 'br.gov.bcb.pix') + field('01', k)) + field('52', '0000') + field('53', '986') + field('54', (cents / 100).toFixed(2)) + field('58', 'BR')
    + field('59', plain(name, 25)) + field('60', plain(city, 15)) + field('62', field('05', id)) + '6304';
  return text + crc(text);
}
module.exports = { key, typeOf, plain, code };
