'use strict';
/** Para os testes: um servidor de DNS de verdade (protocolo real, dados de teste) e a API de domínios da Cloudflare SIMULADA. */
const dgram = require('dgram');
const http = require('http');
const TYPES = { 2: 'NS', 5: 'CNAME', 15: 'MX', 16: 'TXT' };

function name(text) { return Buffer.concat([...text.split('.').map((p) => Buffer.concat([Buffer.from([p.length]), Buffer.from(p)])), Buffer.from([0])]); }
async function startDns() {
  const zone = {}, server = dgram.createSocket('udp4');
  let down = false;
  server.on('message', (msg, from) => {
    if (down) return;
    let at = 12; const parts = [];
    while (msg[at]) { parts.push(msg.toString('latin1', at + 1, at + 1 + msg[at])); at += msg[at] + 1; }
    const type = msg.readUInt16BE(at + 1), host = parts.join('.').toLowerCase(), known = zone[host], values = (known && known[TYPES[type]]) || [];
    const answers = values.map((v) => { const data = type === 16 ? Buffer.concat([Buffer.from([v.length]), Buffer.from(v)]) : type === 15 ? Buffer.concat([Buffer.from([0, 10]), name(v)]) : name(v), head = Buffer.from([0xc0, 12, 0, type, 0, 1, 0, 0, 0, 5, 0, 0]); head.writeUInt16BE(data.length, 10); return Buffer.concat([head, data]); });
    const head = Buffer.from(msg.subarray(0, 12)); head[2] = 0x81; head[3] = known ? 0x80 : 0x83; head.writeUInt16BE(1, 4); head.writeUInt16BE(answers.length, 6); head.writeUInt32BE(0, 8);
    server.send(Buffer.concat([head, msg.subarray(12, at + 5), ...answers]), from.port, from.address);
  });
  await new Promise((r) => { server.bind(0, '127.0.0.1', r); });
  return { zone, address: `127.0.0.1:${server.address().port}`, setDown: (v) => { down = v; }, stop: () => server.close() };
}
/* Domínios na conta da Cloudflare. Um domínio só fica ativo quando os servidores DNS dele (os do DNS de teste) são os que a conta indicou, como na verdadeira. */
async function startCertificates(dns) {
  const NS = ['ana.ns.cloudflare.com', 'rui.ns.cloudflare.com'], ACCOUNT = 'conta-de-teste', TOKEN = 'token-cloudflare-de-teste';
  const own = { id: 'zona-da-lks', name: 'lksdigital.com.br', created_on: '2020-01-01T00:00:00Z', dns: [], routes: [] };
  const state = { zones: new Map([[own.id, own]]), down: false, ready: false, next: 1, found: [], checks: 0 };
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; }).on('end', () => {
      const url = new URL(req.url, 'http://x'), body = raw ? JSON.parse(raw) : {}, m = req.method, send = (code, result, error = 1) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ success: code < 400, errors: code < 400 ? [] : [{ code: error }], result })); };
      if (state.down) return send(500);
      if (req.headers.authorization !== `Bearer ${TOKEN}`) return send(403);
      const points = (z) => ((dns.zone[z.name] || {}).NS || []).some((v) => NS.includes(v)), show = ({ dns: d, routes, ...z }) => ({ ...z, name_servers: NS, status: z.id === own.id || (state.ready && points(z)) ? 'active' : 'pending' });
      const [, area, id, part, sub] = url.pathname.split('/'), all = [...state.zones.values()];
      if (area !== 'zones') return send(403);
      if (!id && m === 'GET') return send(200, all.filter((z) => !url.searchParams.has('name') || z.name === url.searchParams.get('name')).map(show));
      if (!id) { if (body.account.id !== ACCOUNT) return send(403); if (!dns.zone[body.name]) return send(400, null, 1049); if (all.some((z) => z.name === body.name)) return send(400, null, 1061); const z = { id: `z${state.next++}`, name: body.name, created_on: new Date().toISOString(), dns: [], routes: [] }; state.zones.set(z.id, z); return send(200, show(z)); }
      const zone = state.zones.get(id);
      if (!zone) return send(404);
      if (!part) { if (m === 'DELETE') state.zones.delete(id); return send(200, show(zone)); }
      if (part === 'activation_check') { state.checks++; return send(200, { id }); }
      const list = part === 'dns_records' ? zone.dns : part === 'workers' ? zone.routes : null, item = url.pathname.split('/')[part === 'workers' ? 5 : 4];
      if (!list) return send(404);
      if (sub === 'scan') { zone.dns.push(...state.found.map((r) => ({ id: `r${state.next++}`, ...r }))); return send(200, {}); }
      if (m === 'GET') return send(200, list.filter((r) => !url.searchParams.has('name') || r.name === url.searchParams.get('name')));
      if (m === 'POST') { const made = { id: `r${state.next++}`, ...body }; list.push(made); return send(200, made); }
      if (m === 'DELETE') { list.splice(list.findIndex((r) => r.id === item), 1); return send(200, { id: item }); }
      return send(405);
    });
  });
  await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
  return { state, TOKEN, ACCOUNT, NS, url: `http://127.0.0.1:${server.address().port}`, own, zone: (name) => [...state.zones.values()].find((z) => z.name === name), names: () => [...state.zones.values()].filter((z) => z !== own).map((z) => z.name), stop: () => { server.closeAllConnections(); server.close(); } };
}
/** API de e-mail da Resend SIMULADA, no formato documentado: guarda o que seria enviado, sem enviar nada. */
async function startEmail() {
  const state = { sent: [], calls: 0, fail: null, verified: true }, TOKEN = 're_chave-de-teste', keys = new Map();
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => { raw += c; }).on('end', () => {
      const send = (code, body) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
      if (req.headers.authorization !== `Bearer ${TOKEN}`) return send(401, { name: 'validation_error', message: 'API key is invalid' });
      if (req.method === 'GET' && req.url.startsWith('/domains')) return send(200, { object: 'list', has_more: false, data: [{ id: 'd1', name: 'lks.teste', status: state.verified ? 'verified' : 'pending' }] });
      if (req.method !== 'POST' || req.url !== '/emails') return send(404, { name: 'not_found' });
      state.calls += 1;
      if (state.fail) return send(state.fail[0], { name: state.fail[1] });
      const key = req.headers['idempotency-key'];
      if (!keys.has(key)) { keys.set(key, `e${keys.size + 1}`); state.sent.push({ key, ...JSON.parse(raw) }); }
      return send(200, { id: keys.get(key) });
    });
  });
  await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
  return { state, TOKEN, url: `http://127.0.0.1:${server.address().port}`, stop: () => { server.closeAllConnections(); server.close(); } };
}
/* Página de autorização e API do GitHub: só o que o login (GoTrue) usa. Confere o segredo e o código, como o verdadeiro. */
async function startGithub() {
  const state = { asked: [], deny: false, id: 4242, email: 'ana-dev@exemplo.com' };
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x'), send = (code, body) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };
    if (url.pathname === '/login/oauth/authorize') {
      state.asked.push(Object.fromEntries(url.searchParams));
      const back = new URL(url.searchParams.get('redirect_uri'));
      back.searchParams.set('state', url.searchParams.get('state'));
      if (state.deny) { back.searchParams.set('error', 'access_denied'); back.searchParams.set('error_description', 'The user denied access'); } else back.searchParams.set('code', 'codigo-do-github');
      res.writeHead(302, { Location: back.href });
      return res.end();
    }
    let raw = '';
    req.on('data', (c) => { raw += c; }).on('end', () => {
      if (url.pathname === '/login/oauth/access_token') return send(raw.includes('codigo-do-github') ? 200 : 400, { access_token: 'ficha-do-github', token_type: 'bearer', scope: 'user:email' });
      if (!/ficha-do-github/.test(req.headers.authorization || '')) return send(401, {});
      if (url.pathname.endsWith('/user/emails')) return send(200, [{ email: state.email, primary: true, verified: true }]);
      if (url.pathname.endsWith('/user')) return send(200, { id: state.id, login: 'ana-dev', name: 'Ana Dev', avatar_url: '' });
      return send(404, {});
    });
    return undefined;
  });
  await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
  return { state, url: `http://127.0.0.1:${server.address().port}`, stop: () => { server.closeAllConnections(); server.close(); } };
}
module.exports = { startGithub, startDns, startCertificates, startEmail };
