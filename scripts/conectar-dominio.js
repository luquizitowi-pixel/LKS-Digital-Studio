'use strict';
/**
 * Conecta o domínio da LKS à Cloudflare: zona, DNS, desvios, armazenamento, os dois Workers e as chaves internas.
 *
 *   node scripts/conectar-dominio.js                  só olha e diz o que falta (não muda nada)
 *   node scripts/conectar-dominio.js teste --sim      liga em teste.DOMINIO
 *   node scripts/conectar-dominio.js no-ar --sim      liga o www, o endereço sem www e os sites dos clientes
 *   node scripts/conectar-dominio.js testar [no-ar]   abre os endereços reais e confere
 *
 * O teste é separado de tudo: Workers, banco de arquivos e projeto do Supabase próprios, e só endereços exatos. Um registro "*"
 * responderia também pelo www, então ele só existe no ar.
 *
 * Pode ser repetido: cada passo confere antes e só faz o que falta. Nunca apaga nem troca um registro que não criou,
 * nunca contrata plano, só usa o que é grátis sem cartão, e nunca mostra uma chave. O token vem de CLOUDFLARE_API_TOKEN (ou do segredo de rede do ambiente).
 * --ensaio: usa a Cloudflare indicada em LKS_CF_API_URL e monta os pacotes sem publicar (testes).
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { isPublicKey } = require('./preparar-cloudflare');

const ROOT = path.join(__dirname, '..');
const settings = () => ({ ...JSON.parse(fs.readFileSync(path.join(ROOT, 'nuvem/ligar.json'), 'utf8')), ...(process.env.LKS_LIGAR_CONFIG ? JSON.parse(process.env.LKS_LIGAR_CONFIG) : {}) });
const NOTE = 'LKS: criado pelo conector', BANK_REAL = 'lks-sites';
const parts = (live) => ({ APP: live ? 'lks-app' : 'lks-app-teste', SITES: live ? 'lks-sites' : 'lks-sites-teste', BANK: live ? BANK_REAL : `${BANK_REAL}-teste`, host: live ? 'www' : 'teste', admin: live ? 'hospedagem' : 'hospedagem-teste' });
/** Os únicos endereços em que um site pode ser publicado durante o teste. */
const SAMPLES = ['site-teste-1', 'site-teste-2'];

/** Login e banco da fase. O teste nunca usa o projeto real, nem por engano. */
function phase(cfg, live) {
  if (live) return cfg;
  const own = cfg.teste || {}, id = (u) => String(u || '').trim().toLowerCase().replace(/\/+$/, '');
  if (!own.loginUrl || !own.loginChavePublica) throw new Stop('Falta o banco separado do teste: um projeto grátis do Supabase, preenchido em "teste" no nuvem/ligar.json.');
  if (id(own.loginUrl) === id(cfg.loginUrl) || own.loginChavePublica === cfg.loginChavePublica) throw new Stop('O teste está apontando para o banco real. Ele precisa de um projeto do Supabase só dele.');
  return { ...cfg, loginUrl: own.loginUrl, loginChavePublica: own.loginChavePublica };
}

/** Chaves que só o proprietário tem. Ele preenche no painel da Cloudflare; aqui só se confere se o nome existe. */
const OWNER_KEYS = [
  ['SUPABASE_SERVICE_ROLE_KEY', 'Supabase (contas, projetos e publicação)', true],
  ['LKS_OWNER_EMAIL', 'seu e-mail de acesso, que abre o painel', true],
  ['MP_ACCESS_TOKEN', 'Mercado Pago (pagamentos)', true],
  ['MP_WEBHOOK_SECRET', 'Mercado Pago (aviso de pagamento)', true],
  ['LKS_CF_API_TOKEN', 'Cloudflare (domínio próprio dos clientes: Zone, DNS e Workers Routes, Edit)', false],
  ['FORMSPREE_FORM_ID', 'formulário de contato', false],
  ['RESEND_API_KEY', 'Resend (e-mails de aviso)', false],
  ['LKS_EMAIL_FROM', 'Resend (remetente)', false],
  ['PEXELS_API_KEY', 'Pexels (fotos)', false],
  ['ANTHROPIC_API_KEY', 'inteligência artificial (a última: só quando o resto estiver validado)', false],
];

class Stop extends Error {}

function client() {
  const base = (process.env.LKS_CF_API_URL || 'https://api.cloudflare.com/client/v4').replace(/\/$/, '');
  const token = process.env.CLOUDFLARE_API_TOKEN || 'token-no-segredo-de-rede';
  return async function call(method, url, body) {
    let response, data;
    try {
      response = await fetch(base + url, { method, signal: AbortSignal.timeout(20000), headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
      data = await response.json();
    } catch (_) { throw new Stop('A Cloudflare não respondeu. Nada foi perdido: é só rodar de novo.'); }
    const error = (data.errors && data.errors[0]) || {};
    return { ok: response.ok && data.success !== false, status: response.status, result: data.result, code: error.code, message: error.message || '' };
  };
}
const need = (r, what) => { if (!r.ok) throw new Stop(`${what} A Cloudflare respondeu ${r.status}${r.code ? ` (código ${r.code})` : ''}.`); return r.result; };

/** Os registros da fase. O proxy recebe tudo; 100:: é o endereço "vazio" usado quando quem atende é um Worker. */
const names = (domain, live) => (live ? ['*', 'hospedagem', 'www'] : ['teste', 'hospedagem-teste', ...SAMPLES]).map((n) => `${n}.${domain}`).concat(live ? domain : []);

function redirects(domain, live) {
  const rule = (ref, expression, target) => ({ ref, description: NOTE, expression, enabled: true, action: 'redirect', action_parameters: { from_value: { status_code: 301, preserve_query_string: true, target_url: { expression: target } } } });
  return [
    ...(live ? [rule('lks_sem_www', `(http.host eq "${domain}")`, `concat("https://www.${domain}", http.request.uri.path)`)] : []),
    rule(live ? 'lks_https' : 'lks_teste_https', `(not ssl and (http.host eq "${parts(live).host}.${domain}"))`, 'concat("https://", http.host, http.request.uri.path)'),
  ];
}

/** As configurações que vão para o ar: as mesmas dos wrangler.toml, com o domínio, a fase e os valores que não são segredo. */
function configs(cfg, live, { account, bank }) {
  const d = cfg.dominio, { APP, SITES, BANK, host, admin } = parts(live), site = `https://${host}.${d}`;
  const vars = (o) => `[vars]\n${Object.entries(o).map(([k, v]) => `${k} = ${JSON.stringify(v)}`).join('\n')}\n`;
  const swap = (text, from, to) => { if (text.split(from).length !== 2) throw new Stop(`O arquivo de configuração mudou e não tem mais "${from.split('\n')[0]}" uma única vez.`); return text.replace(from, () => to); };
  const route = (h) => `[[routes]]\npattern = "${h}/*"\nzone_name = "${d}"\n`;
  let app = swap(fs.readFileSync(path.join(ROOT, 'nuvem/wrangler.toml'), 'utf8'), '[[routes]]\npattern = "www.lksdigital.com.br/*"\nzone_name = "lksdigital.com.br"\n', route(`${host}.${d}`));
  app = swap(swap(app, 'name = "lks-app"', `name = "${APP}"`), 'service = "lks-app"', `service = "${APP}"`);
  let sites = fs.readFileSync(path.join(ROOT, 'hospedagem/wrangler.toml'), 'utf8');
  sites = swap(sites, '[[routes]]\npattern = "*/*"\nzone_name = "lksdigital.com.br"\n', live ? `[[routes]]\npattern = "*/*"\nzone_name = "${d}"\n` : [admin, ...SAMPLES].map((n) => route(`${n}.${d}`)).join('\n'));
  sites = swap(swap(sites, '\nname = "lks-sites"', `\nname = "${SITES}"`), 'database_name = "lks-sites"', `database_name = "${BANK}"`);
  sites = swap(sites, 'ADMIN_HOST = "hospedagem.lksdigital.com.br"', `ADMIN_HOST = "${admin}.${d}"`);
  sites = swap(sites, 'LKS_URL = "https://www.lksdigital.com.br"', 'LKS_URL = ""'); /* o lks-app tem relógio próprio */
  sites = swap(sites, '[triggers]\ncrons = ["* * * * *"]\n', '');
  sites = swap(sites, 'LKS_API = "https://www.lksdigital.com.br"', `LKS_API = "${site}"`);
  sites = swap(sites, 'database_id = "NUMERO-DO-BANCO"', `database_id = "${bank}"`);
  return {
    /* keep_vars: o que o proprietário preencher no painel nunca é apagado por uma publicação */
    app: `keep_vars = true\n${app}\n${vars({ LKS_PUBLIC_URL: site, ALLOWED_ORIGINS: site, LKS_HOSTING_URL: `https://${admin}.${d}`, LKS_SITES_DOMAIN: d, LKS_CF_ACCOUNT_ID: account, SUPABASE_URL: cfg.loginUrl, SUPABASE_ANON_KEY: cfg.loginChavePublica })}`,
    sites: `keep_vars = true\n${sites}`,
  };
}

function wrangler(folder, text, secrets, cfg, dry) {
  const file = path.join(ROOT, folder, 'wrangler.ligar.toml'), keys = path.join(ROOT, folder, `.env.ligar-${crypto.randomBytes(6).toString('hex')}`);
  const bin = path.join(ROOT, 'hospedagem/node_modules/.bin/wrangler');
  if (!fs.existsSync(bin)) throw new Stop('Falta a ferramenta da Cloudflare: rode "cd hospedagem && npm install".');
  try {
    fs.writeFileSync(file, text);
    if (secrets) fs.writeFileSync(keys, JSON.stringify(secrets), { mode: 0o600 });
    const run = spawnSync(bin, ['deploy', '-c', file, ...(secrets ? ['--secrets-file', keys] : []), ...(dry ? ['--dry-run'] : [])], {
      cwd: path.join(ROOT, 'hospedagem'), encoding: 'utf8', timeout: 180000,
      env: { ...process.env, CLOUDFLARE_API_TOKEN: process.env.CLOUDFLARE_API_TOKEN || 'token-no-segredo-de-rede', WRANGLER_SEND_METRICS: 'false', CI: '1', LKS_LIGAR_DOMINIO: cfg.dominio, LKS_LIGAR_LOGIN_URL: cfg.loginUrl, LKS_LIGAR_LOGIN_KEY: cfg.loginChavePublica },
    });
    if (run.status === 0) return;
    let out = `${run.stdout || ''}\n${run.stderr || ''}`;
    for (const v of Object.values(secrets || {})) out = out.split(v).join('[chave]');
    if (/free plan|paid plan|limits are not supported/i.test(out)) throw new Stop('A Cloudflare pediu um plano pago. A LKS foi feita para caber no grátis: nada foi contratado e nada deve ser. Veja qual configuração pediu isso.');
    throw new Stop(`A publicação de ${folder} falhou:\n${out.split('\n').filter((l) => /error|✘/i.test(l)).slice(0, 6).join('\n')}`);
  } finally { fs.rmSync(file, { force: true }); fs.rmSync(keys, { force: true }); }
}

async function connect({ apply, live, dry, say = console.log }) {
  const base = settings(), d = base.dominio, cf = client(), missing = [], { APP, SITES, BANK, host } = parts(live);
  if (!/^[a-z0-9-]+(\.[a-z]{2,})+$/.test(d) || !isPublicKey(base.loginChavePublica)) throw new Stop('nuvem/ligar.json tem domínio ou chave pública inválidos.');
  const cfg = phase(base, live);
  if (!isPublicKey(cfg.loginChavePublica)) throw new Stop('A chave pública do banco de teste é inválida.');
  const done = (t) => say(`  pronto   ${t}`), did = (t) => say(`  feito    ${t}`), lack = (t) => { missing.push(t); say(`  falta    ${t}`); };
  const step = async (ready, text, work) => { if (ready) return done(text); if (!apply) return lack(text); await work(); return did(text); };
  say(`${apply ? 'Conectando' : 'Conferindo (nada será mudado)'}: ${d}${live ? ', no ar' : ', só em teste'}\n`);

  const accounts = await cf('GET', '/accounts?per_page=50');
  if (!accounts.ok) throw new Stop('A Cloudflare recusou a chave de acesso. Confira o token e as permissões em docs/plataforma/CONECTAR-DOMINIO.md.');
  if (accounts.result.length !== 1) throw new Stop(`A chave enxerga ${accounts.result.length} contas. Crie uma que enxergue só a conta da LKS.`);
  const account = accounts.result[0].id;

  let zone = need(await cf('GET', `/zones?name=${d}`), 'Não deu para ler os domínios da conta.')[0];
  if (!zone) {
    if (!apply) { lack('Domínio na conta da Cloudflare. Os outros passos dependem deste.'); return { missing, stage: 'sem_zona' }; }
    const made = await cf('POST', '/zones', { name: d, account: { id: account }, type: 'full' });
    if ([1049, 1099, 1110].includes(made.code)) throw new Stop(`${d} ainda não aparece como registrado. Se a compra foi agora, espere alguns minutos e rode de novo.`);
    zone = need(made, 'Não deu para cadastrar o domínio.');
    did('Domínio cadastrado na Cloudflare');
  } else done('Domínio na conta da Cloudflare');

  /* Só aponta para onde não há nada. Um registro de outra pessoa ou serviço fica como está e é avisado. */
  const records = need(await cf('GET', `/zones/${zone.id}/dns_records?per_page=500`), 'Não deu para ler o DNS.');
  for (const name of names(d, live)) {
    const same = records.filter((r) => r.name === name && ['A', 'AAAA', 'CNAME'].includes(r.type));
    if (same.length && !same.every((r) => r.proxied && r.type === 'AAAA' && r.content === '100::')) { lack(`DNS ${name}: já existe um registro diferente, que não foi tocado. Confira se pode ser trocado.`); continue; }
    await step(same.length, `DNS ${name}`, async () => need(await cf('POST', `/zones/${zone.id}/dns_records`, { type: 'AAAA', name, content: '100::', proxied: true, ttl: 1, comment: NOTE }), `Não deu para criar ${name}.`));
  }

  const entry = `/zones/${zone.id}/rulesets/phases/http_request_dynamic_redirect/entrypoint`, current = await cf('GET', entry);
  const blind = current.status === 403; /* chave sem a permissão de desvios: o resto segue, e o teste final confere se o desvio existe */
  if (!current.ok && current.status !== 404 && !blind) need(current, 'Não deu para ler os desvios.');
  const existing = (current.ok && current.result.rules) || [], wanted = redirects(d, live), others = existing.filter((r) => !wanted.some((w) => w.ref === r.ref));
  const key = (r) => JSON.stringify([r.ref, r.expression, r.enabled, r.action_parameters?.from_value?.target_url?.expression]);
  if (blind) say('  confira  Desvios para o endereço seguro: esta chave não enxerga (falta Single Redirect).');
  else await step(wanted.every((w) => existing.some((r) => key(r) === key(w))), 'Desvios para o endereço seguro', async () =>
    need(await cf('PUT', entry, { rules: [...others.map(({ version, last_updated, ...r }) => r), ...wanted] }), 'Não deu para criar os desvios.'));

  if (zone.status !== 'active') {
    if (apply) await cf('PUT', `/zones/${zone.id}/activation_check`);
    lack(`No registro.br, em "Alterar servidores DNS", colocar: ${(zone.name_servers || []).join('  e  ')}`);
    say('\nO registro.br costuma levar de alguns minutos a algumas horas. Depois é só rodar de novo.');
    return { missing, stage: 'esperando_dns', nameServers: zone.name_servers };
  }
  done('O registro.br já aponta para a Cloudflare');

  const banks = need(await cf('GET', `/accounts/${account}/d1/database?name=${BANK}&per_page=100`), 'Não deu para ler os bancos de arquivos.');
  let bank = banks.find((x) => x.name === BANK);
  await step(bank, 'Armazenamento dos sites (D1, grátis até 500 MB)', async () => { bank = need(await cf('POST', `/accounts/${account}/d1/database`, { name: BANK }), 'Não deu para criar o armazenamento.'); });

  const secretsOf = async (script) => { const r = await cf('GET', `/accounts/${account}/workers/scripts/${script}/secrets`); if (!r.ok && r.status !== 404) need(r, 'Não deu para ler os nomes das chaves.'); return { exists: r.ok, names: new Set((r.ok ? r.result : []).map((s) => s.name)) }; };
  const app = await secretsOf(APP), sites = await secretsOf(SITES);
  /* As chaves internas andam em par: se faltar um lado, os dois são trocados juntos. As que já funcionam não mudam. */
  const paired = app.names.has('LKS_HOSTING_TOKEN') && sites.names.has('ADMIN_TOKEN'), random = () => crypto.randomBytes(32).toString('hex');
  const forApp = {}, forSites = {};
  if (!paired) forApp.LKS_HOSTING_TOKEN = forSites.ADMIN_TOKEN = random();
  if (!app.names.has('LKS_CRON_SECRET')) forApp.LKS_CRON_SECRET = random();
  if (!app.names.has('CHAT_SIGNING_SECRET')) forApp.CHAT_SIGNING_SECRET = random();
  if (apply) {
    const text = configs(cfg, live, { account, bank: bank.uuid }), some = (o) => (Object.keys(o).length ? o : null);
    wrangler('hospedagem', text.sites, some(forSites), cfg, dry); did(dry ? 'Pacote da hospedagem montado (ensaio: nada foi publicado)' : 'Hospedagem dos clientes publicada');
    wrangler('nuvem', text.app, some(forApp), cfg, dry); did(dry ? 'Pacote do site montado (ensaio: nada foi publicado)' : `Site da LKS publicado em ${host}.${d}`);
  } else {
    sites.exists ? done('Hospedagem dos clientes') : lack('Publicar a hospedagem dos clientes');
    app.exists ? done('Site da LKS na Cloudflare') : lack('Publicar o site da LKS');
  }

  say(`\nChaves que só você tem (painel da Cloudflare > Workers > ${APP} > Settings > Variables and Secrets, tipo Secret):`);
  for (const [name, use, required] of OWNER_KEYS) say(`  ${app.names.has(name) ? 'pronto  ' : required ? 'falta   ' : 'opcional'} ${name}: ${use}`);
  const site = `https://${host}.${d}`;
  if (!live) say('\nNo teste: só credenciais de TESTE do Mercado Pago, e a SUPABASE_SERVICE_ROLE_KEY do projeto de teste. Nada das chaves reais.');
  say(`\nEndereços para preencher uma vez:\n  Supabase > Authentication > URL Configuration: ${site}  (e liberar ${site}/?conta=senha e ${site}/?conta=confirmada)\n  Mercado Pago > Webhooks: ${site}/api/pagamentos?origem=mercadopago`);
  return { missing, stage: 'conectado', ownerKeys: OWNER_KEYS.filter(([n, , r]) => r && !app.names.has(n)).map(([n]) => n) };
}

/** Abre os endereços de verdade, como um visitante. */
async function check(live, say = console.log) {
  const { dominio: d } = settings(), { host, admin } = parts(live), site = `https://${host}.${d}`, real = settings().loginUrl;
  const get = (url) => fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15000) });
  const tests = [
    ['a página inicial abre', async () => { const r = await get(`${site}/`); return r.status === 200 && (await r.text()).includes('LKS Digital Studio') && !!r.headers.get('content-security-policy'); }],
    ['a parte que atende pedidos responde, com os preços certos', async () => { const t = await (await get(`${site}/api/publicacao?acao=config`)).text(); return ['2990', '1200', '7990'].every((p) => t.includes(p)); }],
    ['página que não existe mostra o aviso', async () => (await get(`${site}/nada-aqui`)).status === 404],
    ['arquivo interno não abre', async () => (await get(`${site}/package.json`)).status === 404],
    ['a hospedagem recusa quem não tem a chave', async () => (await get(`https://${admin}.${d}/_lks/hosts/x`)).status === 401],
    ['http vai para o endereço seguro', async () => { const r = await get(`${site.replace('https', 'http')}/`); return r.status === 301 && r.headers.get('location').startsWith('https://'); }],
    ...(live ? [['endereço de cliente que não existe mostra o aviso', async () => (await get(`https://endereco-${crypto.randomBytes(4).toString('hex')}.${d}/`)).status === 404]] : [
      ['o login do teste não usa o banco real', async () => { const t = await (await get(`${site}/js/auth-config.js`)).text(); return t.includes('.supabase.co') && !t.includes(real); }],
      ['buscadores não mostram o teste', async () => /noindex/.test((await get(`${site}/`)).headers.get('x-robots-tag') || '')],
    ]),
    ...(live ? [['sem www vai para o www', async () => { const r = await get(`https://${d}/`); return r.status === 301 && r.headers.get('location').startsWith(site); }]] : []),
  ];
  let bad = 0;
  for (const [name, run] of tests) { let ok = false; try { ok = await run(); } catch (_) { /* fora do ar conta como falha */ } if (!ok) bad++; say(`  ${ok ? 'ok   ' : 'FALHA'} ${name}`); }
  return bad;
}

async function main(args) {
  const word = args.find((a) => !a.startsWith('--')), live = args.includes('no-ar');
  if (args.some((a) => !['teste', 'no-ar', 'testar', '--sim', '--ensaio'].includes(a))) throw new Stop('Uso: node scripts/conectar-dominio.js [teste|no-ar] [--sim]   ou   testar [no-ar]');
  if (word === 'testar') { process.exitCode = (await check(live)) ? 1 : 0; return; }
  const apply = args.includes('--sim'), dry = args.includes('--ensaio');
  if (dry && !process.env.LKS_CF_API_URL) throw new Stop('O ensaio precisa de LKS_CF_API_URL, para nunca encostar na conta real.');
  if (apply && !word) throw new Stop('Diga onde ligar: teste ou no-ar.');
  const { missing, ownerKeys = [] } = await connect({ apply, live, dry });
  console.log(missing.length || ownerKeys.length ? '\nAinda falta o que está marcado acima.' : '\nTudo conectado. Agora: node scripts/conectar-dominio.js testar');
}

if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error(e instanceof Stop ? `\nPAROU: ${e.message}` : e); process.exit(2); });
module.exports = { connect, configs, redirects, names, phase, check, Stop };
