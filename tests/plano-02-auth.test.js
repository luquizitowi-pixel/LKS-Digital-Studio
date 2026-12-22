'use strict';
// Testes do Plano 2 sem rede: cliente de autenticação com SDK simulado e handler /api/auth.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const Module = require('module');
const root = path.join(__dirname, '..');
let n = 0; const ok = (name, fn) => Promise.resolve().then(fn).then(() => { n++; console.log('  OK   ' + name); });

function loadClient(windowExtras) {
  const calls = [];
  const fakeClient = {
    auth: {
      signUp: async (p) => { calls.push(['signUp', p]); return { data: { user: { id: 'u1' }, session: null }, error: null }; },
      signInWithPassword: async (p) => { calls.push(['signIn', p]); return { data: { user: { id: 'u1', email: p.email }, session: { access_token: 'x' } }, error: null }; },
      signOut: async (o) => { calls.push(['signOut', o]); return { error: null }; },
      getSession: async () => ({ data: { session: null }, error: null }),
      getUser: async () => ({ data: { user: null }, error: null }),
      resetPasswordForEmail: async (e, o) => { calls.push(['reset', e, o]); return { error: null }; }
    }
  };
  const win = Object.assign({ LKS_AUTH_CONFIG: { url: 'https://abc.supabase.co', anonKey: 'anon-publica' },
    supabaseBundle: { createClient: (u, k, o) => { calls.push(['create', u, k, o]); return fakeClient; } } }, windowExtras);
  win.window = win;
  vm.createContext(win);
  vm.runInContext(fs.readFileSync(path.join(root, 'js/auth-client.js'), 'utf8'), win);
  return { auth: win.LKSAuth, calls };
}

(async () => {
  await ok('cliente reconhece o SDK exposto como supabaseBundle', () => {
    assert.strictEqual(loadClient().auth.isConfigured(), true);
  });
  await ok('sem configuração, o cliente informa AUTH_NOT_CONFIGURED e não cria sessão', async () => {
    const { auth } = loadClient({ LKS_AUTH_CONFIG: { url: '', anonKey: '' } });
    assert.strictEqual(auth.isConfigured(), false);
    await assert.rejects(auth.signIn('a@b.co', '12345678'), /não configurada/);
  });
  await ok('cadastro envia e-mail normalizado e metadados (display_name)', async () => {
    const { auth, calls } = loadClient();
    const r = await auth.signUp('  Ana@Exemplo.COM ', 'senha-forte-1', { display_name: 'Ana' });
    const sc = calls.find(c => c[0] === 'signUp')[1];
    assert.strictEqual(sc.email, 'ana@exemplo.com');
    assert.deepStrictEqual(JSON.parse(JSON.stringify(sc.options.data)), { display_name: 'Ana' });
    assert.strictEqual(r.confirmationRequired, true);
  });
  await ok('login chama signInWithPassword com e-mail normalizado', async () => {
    const { auth, calls } = loadClient();
    await auth.signIn('Ana@Exemplo.com', 'senha-forte-1');
    assert.deepStrictEqual(JSON.parse(JSON.stringify(calls.find(c => c[0] === 'signIn')[1])), { email: 'ana@exemplo.com', password: 'senha-forte-1' });
  });
  await ok('logout encerra só a sessão local (mensagem da tela diz "neste aparelho")', async () => {
    const { auth, calls } = loadClient();
    await auth.signOut();
    assert.deepStrictEqual(JSON.parse(JSON.stringify(calls.find(c => c[0] === 'signOut')[1])), { scope: 'local' });
  });
  await ok('recuperação de senha envia redirectTo', async () => {
    const { auth, calls } = loadClient();
    await auth.requestPasswordReset('ana@exemplo.com', 'https://lks.example/#conta');
    assert.strictEqual(calls.find(c => c[0] === 'reset')[2].redirectTo, 'https://lks.example/#conta');
  });
  await ok('validação rejeita e-mail inválido e senha curta antes de chamar o Supabase', async () => {
    const { auth, calls } = loadClient();
    await assert.rejects(auth.signUp('sem-arroba', 'senha-forte-1'), /e-mail válido/);
    await assert.rejects(auth.signIn('ana@exemplo.com', '123'), /entre 8 e 128/);
    assert.strictEqual(calls.filter(c => c[0] === 'signUp' || c[0] === 'signIn').length, 0);
  });
  await ok('o cliente nunca recebe service role: a chave usada é a passada na configuração', async () => {
    const { auth, calls } = loadClient();
    await auth.getSession();
    assert.strictEqual(calls.find(c => c[0] === 'create')[2], 'anon-publica');
  });

  // Handler /api/auth com módulo @supabase/supabase-js simulado
  const fakeSdk = { createClient: () => ({ auth: { getUser: async (t) => t === 'bom'
    ? { data: { user: { id: 'u1', email: 'a@b.co', email_confirmed_at: '2026-01-01', created_at: 'c', last_sign_in_at: 'l', user_metadata: { secreto: 1 } } }, error: null }
    : { data: { user: null }, error: { message: 'bad' } } } }) };
  const origLoad = Module._load;
  Module._load = function (req, ...rest) { return req === '@supabase/supabase-js' ? fakeSdk : origLoad.call(this, req, ...rest); };
  const handler = require(path.join(root, 'api/auth.js'));
  Module._load = origLoad;
  function run(method, env, auth) {
    Object.assign(process.env, { SUPABASE_URL: 'https://abc.supabase.co', SUPABASE_ANON_KEY: 'anon' }, env);
    const res = { headers: {}, statusCode: 0, body: '',
      status(c) { this.statusCode = c; return this; }, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = b; return this; } };
    return handler({ method, headers: auth ? { authorization: auth } : {} }, res).then(() => res);
  }
  await ok('GET sem token -> 401 TOKEN_REQUIRED', async () => {
    const r = await run('GET', {}, ''); assert.strictEqual(r.statusCode, 401); assert.strictEqual(JSON.parse(r.body).code, 'TOKEN_REQUIRED');
  });
  await ok('POST -> 405 e cabeçalho Allow: GET', async () => {
    const r = await run('POST', {}, 'Bearer bom'); assert.strictEqual(r.statusCode, 405); assert.strictEqual(r.headers.Allow, 'GET');
  });
  await ok('sem variáveis de ambiente -> 503 AUTH_NOT_CONFIGURED', async () => {
    const r = await run('GET', { SUPABASE_URL: '', SUPABASE_ANON_KEY: '', NEXT_PUBLIC_SUPABASE_URL: '', NEXT_PUBLIC_SUPABASE_ANON_KEY: '' }, 'Bearer bom');
    assert.strictEqual(r.statusCode, 503);
  });
  await ok('token inválido -> 401 INVALID_SESSION', async () => {
    const r = await run('GET', {}, 'Bearer ruim'); assert.strictEqual(r.statusCode, 401); assert.strictEqual(JSON.parse(r.body).code, 'INVALID_SESSION');
  });
  await ok('token válido -> 200 apenas com campos públicos mínimos', async () => {
    const r = await run('GET', {}, 'Bearer bom'); const b = JSON.parse(r.body);
    assert.strictEqual(r.statusCode, 200);
    assert.deepStrictEqual(Object.keys(b.user).sort(), ['createdAt', 'email', 'emailConfirmed', 'id', 'lastSignInAt']);
  });

  console.log(`Resultado: APROVADO (${n} testes do Plano 2)`);
})().catch(e => { console.error('FALHOU:', e.message); process.exit(1); });
