/** Contrato da hospedagem, igual no motor real da Cloudflare (workerd com o banco D1, que é o que vai ao ar, e com R2) e no servidor local de Node. */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { start } from '../../scripts/hospedagem-local.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '../..');
const TOKEN = 'token-de-teste-da-hospedagem', ADMIN = 'hospedagem.localhost';
const sha = (d) => crypto.createHash('sha256').update(d).digest('hex');
const uuid = () => crypto.randomUUID();
let passed = 0, failed = 0;

function call(port, host, method, url, { body, token, headers } = {}) {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? null : Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
    const req = http.request({ agent: false, host: '127.0.0.1', port, method, path: url, headers: { Host: `${host}:${port}`, ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(data ? { 'Content-Length': data.length } : {}), ...headers } }, (res) => {
      const parts = [];
      res.on('data', (c) => parts.push(c)).on('end', () => { const text = Buffer.concat(parts).toString(); let j = null; try { j = JSON.parse(text); } catch { /* página */ } resolve({ status: res.statusCode, headers: res.headers, raw: Buffer.concat(parts), text, json: j }); });
    });
    req.on('error', reject);
    req.end(data);
  });
}

async function suite(name, port) {
  const t = async (label, work) => {
    try { await work(); passed++; console.log(`  ok   ${name}: ${label}`); }
    catch (e) { failed++; console.log(`  FALHA ${name}: ${label}\n        ${e.message.split('\n').slice(0, 4).join(' ')}`); }
  };
  const admin = (method, url, body) => call(port, ADMIN, method, `/_lks/${url}`, { body, token: TOKEN });
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function release(site, html, css = 'body{color:red}') {
    const index = `${sha(html)}.html`, style = `${sha(css)}.css`, id = uuid();
    assert.equal((await admin('PUT', `site/${site}/file/${index}`, html)).status, 200);
    assert.equal((await admin('PUT', `site/${site}/file/${style}`, css)).status, 200);
    const r = await admin('PUT', `site/${site}/release/${id}`, { index, files: [index, style] });
    assert.equal(r.status, 200, r.text);
    return { id, index, style };
  }
  const A = uuid(), B = uuid();
  let one, two;

  await t('administração exige o token e não existe nos endereços dos clientes', async () => {
    assert.equal((await call(port, ADMIN, 'GET', '/_lks/health')).status, 401);
    assert.equal((await call(port, ADMIN, 'GET', '/_lks/health', { token: 'errado' })).status, 401);
    assert.equal((await admin('GET', 'health')).status, 200);
    assert.equal((await call(port, 'padaria.localhost', 'GET', '/_lks/health', { token: TOKEN })).status, 404);
    assert.equal((await call(port, 'padaria.localhost', 'PUT', `/_lks/host/padaria.localhost`, { token: TOKEN, body: {} })).status, 405);
  });
  await t('endereço sem site -> 404 sem indexação', async () => {
    const r = await call(port, 'nada.localhost', 'GET', '/');
    assert.equal(r.status, 404); assert.equal(r.headers['x-robots-tag'], 'noindex');
  });
  await t('arquivo corrompido, vazio, fora do padrão ou com caminho estranho é recusado', async () => {
    assert.equal((await admin('PUT', `site/${A}/file/${sha('x')}.css`, 'outra coisa')).status, 422);
    assert.equal((await admin('PUT', `site/${A}/file/${sha('x')}.php`, 'x')).status, 404);
    assert.equal((await admin('PUT', `site/${A}/file/..%2F..%2Fhosts%2Fa.json`, 'x')).status, 404);
    assert.equal((await admin('PUT', `site/../file/${sha('x')}.css`, 'x')).status, 404);
  });
  await t('publicação com arquivo faltando não é confirmada nem pode ir ao ar', async () => {
    const id = uuid(), r = await admin('PUT', `site/${A}/release/${id}`, { index: `${sha('q')}.html`, files: [`${sha('q')}.html`] });
    assert.equal(r.status, 409); assert.equal(r.json.missing.length, 1);
    assert.equal((await admin('PUT', 'host/padaria.localhost', { state: 'live', site: A, release: id, rev: 1 })).status, 409);
  });
  await t('publica, confere antes pela prévia e serve com segurança', async () => {
    one = await release(A, '<!doctype html><p>um</p>');
    const before = await admin('GET', `site/${A}/release/${one.id}`);
    assert.equal(before.status, 200); assert.equal(before.headers['x-lks-release'], one.id);
    assert.equal((await admin('PUT', 'host/padaria.localhost', { state: 'live', site: A, release: one.id, rev: 1 })).status, 200);
    const r = await call(port, 'padaria.localhost', 'GET', '/');
    assert.equal(r.text, '<!doctype html><p>um</p>'); assert.equal(r.headers['x-lks-release'], one.id);
    assert.match(r.headers['content-security-policy'], /default-src 'none'/); assert.equal(r.headers['cache-control'], 'no-cache');
    const css = await call(port, 'padaria.localhost', 'GET', `/a/${one.style}`);
    assert.equal(css.status, 200); assert.match(css.headers['content-type'], /text\/css/); assert.match(css.headers['cache-control'], /immutable/);
    assert.equal((await call(port, 'padaria.localhost', 'GET', '/', { headers: { 'If-None-Match': r.headers.etag } })).status, 304);
    assert.equal((await call(port, 'padaria.localhost', 'HEAD', '/')).text, '');
  });
  await t('um site não entrega arquivos de outro, nem listas internas', async () => {
    const other = await release(B, '<p>B</p>', 'b{}');
    await admin('PUT', 'host/outro.localhost', { state: 'live', site: B, release: other.id, rev: 1 });
    assert.equal((await call(port, 'padaria.localhost', 'GET', `/a/${other.style}`)).status, 404);
    assert.equal((await call(port, 'padaria.localhost', 'GET', `/a/${one.index}`)).status, 404);
    for (const p of [`/sites/${B}/files/${other.style}`, `/a/..%2F..%2F${B}%2Ffiles%2F${other.style}`, `/releases/${one.id}.json`, '/hosts/padaria.localhost.json']) assert.equal((await call(port, 'padaria.localhost', 'GET', p)).status, 404, p);
  });
  await t('endereço em uso não muda de dono', async () => {
    const other = await release(B, '<p>B</p>', 'b{}');
    assert.equal((await admin('PUT', 'host/padaria.localhost', { state: 'live', site: B, release: other.id, rev: 99 })).status, 409);
    assert.equal((await admin('PUT', 'host/padaria.localhost', { state: 'off', site: B, rev: 99 })).status, 409);
  });
  await t('atualiza e volta para a versão anterior sem reenviar arquivos', async () => {
    two = await release(A, '<!doctype html><p>dois</p>');
    await admin('PUT', 'host/padaria.localhost', { state: 'live', site: A, release: two.id, rev: 2 });
    await wait(5200);
    assert.match((await call(port, 'padaria.localhost', 'GET', '/')).text, /dois/);
    await admin('PUT', 'host/padaria.localhost', { state: 'live', site: A, release: one.id, rev: 3 });
    await wait(5200);
    assert.match((await call(port, 'padaria.localhost', 'GET', '/')).text, /um/);
  });
  await t('ordem atrasada não desfaz a suspensão', async () => {
    await admin('PUT', 'host/padaria.localhost', { state: 'suspended', site: A, rev: 5 });
    const late = await admin('PUT', 'host/padaria.localhost', { state: 'live', site: A, release: two.id, rev: 4 });
    assert.equal(late.json.stale, true); assert.equal(late.json.current.state, 'suspended');
    await wait(5200);
    const r = await call(port, 'padaria.localhost', 'GET', '/');
    assert.equal(r.status, 503); assert.doesNotMatch(r.text, /<p>(um|dois)/);
    assert.equal((await call(port, 'padaria.localhost', 'GET', `/a/${one.style}`)).status, 503);
  });
  await t('ordens simultâneas: vence sempre a mais nova', async () => {
    const list = Array.from({ length: 8 }, (_, i) => ({ state: 'live', site: A, release: i % 2 ? one.id : two.id, rev: 10 + i }));
    await Promise.all(list.map((b) => admin('PUT', 'host/padaria.localhost', b)));
    await admin('PUT', 'host/padaria.localhost', list[7]); /* quem recebeu "busy" tenta de novo, como o servidor faz */
    assert.equal((await admin('GET', 'host/padaria.localhost')).json.rev, 17);
  });
  await t('fotos ficam fora do ar até serem usadas e a limpeza guarda só o que vale', async () => {
    const photo = `${sha('foto')}.jpg`;
    await admin('PUT', `asset/${A}/${photo}`, 'foto');
    assert.equal((await call(port, 'padaria.localhost', 'GET', `/a/${photo}`)).status, 404);
    assert.equal((await admin('GET', `asset/${B}/${photo}`)).status, 404);
    assert.equal((await admin('POST', `site/${B}/use-asset/${photo}`)).status, 404);
    assert.equal((await admin('POST', `site/${A}/use-asset/${photo}`)).status, 200);
    const cleaned = await admin('POST', `site/${A}/clean`, { keep: [one.id], graceMs: 0 });
    assert.equal(cleaned.json.removed, 3, cleaned.text); /* publicação 2, página 2 e foto sem uso */
    assert.equal((await admin('GET', `site/${A}/release/${one.id}`)).status, 200);
    assert.equal((await admin('GET', `site/${A}/release/${two.id}`)).status, 404);
  });
  await t('publicação inteira em um pedido: tudo conferido ou nada confirmado', async () => {
    const page = Buffer.from('<p>lote</p>'), css = Buffer.from('i{}'), photo = Buffer.alloc(2.5e6, 7), name = `${sha(photo)}.png`, id = uuid();
    const lote = (list, ...data) => { const head = Buffer.from(JSON.stringify(list)), size = Buffer.alloc(4); size.writeUInt32BE(head.length); return call(port, ADMIN, 'PUT', `/_lks/site/${B}/release/${id}`, { token: TOKEN, body: Buffer.concat([size, head, ...data]), headers: { 'Content-Type': 'application/x-lks-lote' } }); };
    const index = `${sha(page)}.html`, style = `${sha(css)}.css`, files = [[index, page.length], [style, css.length]];
    const lost = await lote({ index, files, assets: [name] }, page, css); assert.equal(lost.status, 404); assert.equal(lost.json.error, 'asset_missing');
    assert.equal((await admin('GET', `site/${B}/release/${id}`)).status, 404);
    assert.equal((await admin('PUT', `asset/${B}/${name}`, photo)).status, 200);
    assert.equal((await lote({ index, files, assets: [] }, page, Buffer.from('i{ }'))).status, 400);
    assert.equal((await lote({ index, files, assets: [] }, page, Buffer.from('j{}'))).status, 422);
    assert.equal((await lote({ index: style, files, assets: [] }, page, css)).status, 400);
    assert.equal((await lote({ index, files: [['../x.html', 3]], assets: [] }, css)).status, 400);
    const good = await lote({ index, files, assets: [name] }, page, css); assert.equal(good.status, 200, good.text); assert.equal(good.json.files, 3); assert.equal(good.json.bytes, page.length + css.length + photo.length);
    await admin('PUT', 'host/lote.localhost', { state: 'live', site: B, release: id, rev: 1 });
    assert.equal((await call(port, 'lote.localhost', 'GET', '/')).text, '<p>lote</p>');
    /* arquivo maior do que uma linha do banco: volta inteiro */
    const whole = await call(port, 'lote.localhost', 'GET', `/a/${name}`); assert.equal(whole.headers['content-length'], String(photo.length)); assert.equal(sha(whole.raw), sha(photo));
    /* foto de produto da loja: fora da publicação, mas não é apagada pela limpeza */
    await admin('POST', `site/${B}/clean`, { keep: [], files: [name], graceMs: 0 }); assert.equal((await call(port, 'lote.localhost', 'GET', `/a/${name}`)).status, 200);
  });
  await t('domínio sem www leva ao www, só quando existe site nele', async () => {
    const other = await release(B, '<p>dominio</p>', 'b{}');
    await admin('PUT', 'host/www.cliente.localhost', { state: 'live', site: B, release: other.id, rev: 1 });
    const r = await call(port, 'cliente.localhost', 'GET', '/x?y=1'); assert.equal(r.status, 301); assert.match(r.headers.location, /^http:\/\/www\.cliente\.localhost:\d+\/x\?y=1$/);
    assert.equal((await call(port, 'ninguem.localhost', 'GET', '/')).status, 404);
  });
  await t('loja: só os três caminhos existem, e só em site no ar', async () => {
    for (const [method, url] of [['GET', '/loja/outra'], ['POST', '/loja/vitrine'], ['DELETE', '/loja/pedido']]) assert.equal((await call(port, 'www.cliente.localhost', method, url)).status, 404, url);
    assert.equal((await call(port, 'nada.localhost', 'GET', '/loja/vitrine')).status, 404); assert.equal((await call(port, 'www.cliente.localhost', 'GET', '/loja/vitrine')).status, 503);
  });
  await t('mede acessos e bytes por site', async () => {
    await wait(600);
    const day = new Date().toISOString().slice(0, 10), r = await admin('GET', `usage/${day}`);
    assert(r.json.sites[A].requests >= 5, r.text); assert(r.json.sites[A].bytes > 50); 
    assert((await admin('GET', `site/${A}/storage`)).json.bytes > 0);
  });
  await t('desligar libera o endereço e apagar remove tudo do site', async () => {
    await admin('PUT', 'host/padaria.localhost', { state: 'off', site: A, rev: 50 });
    await wait(5200);
    assert.equal((await call(port, 'padaria.localhost', 'GET', '/')).status, 404);
    const other = await release(B, '<p>B</p>', 'b{}');
    assert.equal((await admin('PUT', 'host/padaria.localhost', { state: 'live', site: B, release: other.id, rev: 1 })).status, 200);
    await admin('DELETE', `site/${A}`);
    assert.equal((await admin('GET', `site/${A}/storage`)).json.objects, 0);
    assert((await admin('GET', `site/${B}/storage`)).json.objects > 0);
  });
}

const env = { ADMIN_TOKEN: TOKEN, ADMIN_HOST: ADMIN, USAGE_FLUSH_MS: '300' }, jobs = [];
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'lks-hosp-'));
const local = await start({ port: 0, folder, env });
jobs.push(suite('Node', local.address().port));
const engines = [];
try {
  const { Miniflare, convertV4MiniflareOptions } = createRequire(path.join(root, 'hospedagem/'))('miniflare');
  const engine = async (name, files, extra = {}) => {
    const mf = new Miniflare(convertV4MiniflareOptions({ modules: [{ type: 'ESModule', path: 'worker.mjs', contents: fs.readFileSync(path.join(root, 'hospedagem/worker.mjs'), 'utf8') }], compatibilityDate: '2026-08-01', bindings: { ...env, ...extra }, port: 0, ...files }));
    engines.push(mf);
    return [name, Number((await mf.ready).port)];
  };
  jobs.push(suite(...await engine('Cloudflare com D1', { d1Databases: ['BANCO'] })), suite(...await engine('Cloudflare com R2', { r2Buckets: ['BUCKET'] })));
  const [, small] = await engine('cheio', { d1Databases: ['BANCO'] }, { MAX_TOTAL: '120000' });
  jobs.push((async () => {
    const put = (name, data) => call(small, ADMIN, 'PUT', `/_lks/asset/${uuid()}/${name}`, { token: TOKEN, body: data }), big = Buffer.alloc(90000, 1);
    try {
      assert.equal((await put(`${sha(big)}.png`, big)).status, 200);
      const r = await put(`${sha(big)}.png`, big); assert.equal(r.status, 409); assert.equal(r.json.error, 'storage_full');
      const h = (await call(small, ADMIN, 'GET', '/_lks/health', { token: TOKEN })).json; assert(h.used > 90000 && h.max === 120000, JSON.stringify(h));
      passed++; console.log('  ok   Cloudflare com D1: banco cheio recusa arquivo novo com aviso, sem mexer no que existe');
    } catch (e) { failed++; console.log(`  FALHA banco cheio: ${e.message}`); }
  })());
} catch (e) {
  if (e.code !== 'MODULE_NOT_FOUND') throw e; /* erro de configuração não vira "pulado" */
  console.log('  PULADO Cloudflare: rode "npm install" na pasta hospedagem (não funciona no Android).');
}
await Promise.all(jobs);
await Promise.all(engines.map((e) => e.dispose()));
local.close();
fs.rmSync(folder, { recursive: true, force: true });
console.log(`${passed} passaram, ${failed} falharam${engines.length ? '' : ' (sem o motor da Cloudflare)'}`);
process.exit(failed ? 1 : 0);
