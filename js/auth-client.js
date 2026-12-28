/* LKS Plano 2 — cliente Supabase Auth.
 * Não inicia sessão falsa. Requer configuração explícita no objeto LKS_AUTH_CONFIG.
 * A chave anon/public pode estar no navegador; a service-role nunca.
 */
(function (global) {
  'use strict';

  const config = global.LKS_AUTH_CONFIG || {};
  const state = { client: null, ready: false, error: null };

  function configured() {
    return Boolean(config.url && config.anonKey);
  }

  // A biblioteca (233 KB) só é baixada quando o login está configurado.
  let loading = null;
  function load() {
    if (sdk() || !configured()) return Promise.resolve();
    if (!loading) loading = new Promise((resolve, reject) => {
      const script = global.document.createElement('script');
      script.src = 'js/vendor/supabase.js';
      script.onload = resolve;
      script.onerror = () => { loading = null; reject(new Error('Não foi possível carregar o login. Verifique sua internet.')); };
      global.document.head.append(script);
    });
    return loading;
  }

  // O bundle local (js/vendor/supabase.js) expõe window.supabaseBundle.
  function sdk() {
    const lib = global.supabase || global.supabaseBundle;
    return lib && typeof lib.createClient === 'function' ? lib : null;
  }

  function create(options) {
    return sdk().createClient(config.url, config.anonKey, { auth: { persistSession: true, storageKey: 'lks-auth-session', ...options } });
  }
  /* Google, GitHub e Microsoft usam PKCE: o código que volta no endereço só serve neste navegador, que guardou a outra metade.
     Os links de e-mail continuam no formato comum, porque muita gente pede no computador e abre no celular. */
  let oauth = null;
  function pkce() {
    if (!oauth) oauth = create({ flowType: 'pkce', autoRefreshToken: false, detectSessionInUrl: false });
    return oauth.auth;
  }
  /* A ficha de acesso ao Google ou ao GitHub não é usada para nada: não fica guardada no navegador. */
  function dropTokens() {
    try {
      const saved = JSON.parse(global.localStorage.getItem('lks-auth-session'));
      delete saved.provider_token;
      delete saved.provider_refresh_token;
      global.localStorage.setItem('lks-auth-session', JSON.stringify(saved));
    } catch (e) { /* nada guardado */ }
  }
  let finishing = null;
  function finishOAuth() {
    const here = global.location ? new URL(global.location.href) : null, code = here && here.searchParams.get('conta') && here.searchParams.get('code');
    if (!code) return finishing || Promise.resolve();
    here.searchParams.delete('code');
    global.history.replaceState(null, '', here); /* o código não fica no histórico */
    finishing = pkce().exchangeCodeForSession(code).then(({ error }) => { state.error = error ? 'oauth_failed' : null; dropTokens(); });
    return finishing;
  }

  async function getClient() {
    if (state.client) return state.client;
    await load();
    /* outra parte da página pode ter chegado antes: dois clientes disputariam o mesmo login e o link da senha */
    if (state.client) return state.client;
    if (!configured()) {
      state.error = 'AUTH_NOT_CONFIGURED';
      throw new Error('Autenticação não configurada. Informe URL e chave pública do Supabase.');
    }
    await finishOAuth();
    if (state.client) return state.client;
    state.client = create({ autoRefreshToken: true, detectSessionInUrl: true });
    state.ready = true;
    return state.client;
  }

  /* Mensagens do Supabase em português. Não confirma se um e-mail está cadastrado. */
  const MESSAGES = [
    [/invalid_credentials|invalid login/i, 'E-mail ou senha incorretos.'],
    [/email_not_confirmed|not confirmed/i, 'Confirme seu e-mail pelo link que enviamos antes de entrar.'],
    [/user_already_exists|already registered/i, 'Não foi possível criar a conta com esses dados. Se você já tem conta, tente entrar ou recuperar a senha.'],
    [/weak_password|password should/i, 'Escolha uma senha mais forte, com letras e números.'],
    [/insufficient_aal/i, 'Digite também o código do seu celular.'],
    [/mfa_verification_failed|mfa_challenge_expired/i, 'Código errado. Digite o que aparece agora no aplicativo.'],
    [/identity_already_exists/i, 'Esta conta já está ligada a outra conta da LKS.'],
    [/single_identity|email_conflict_identity/i, 'Esta é a única forma de entrar na sua conta. Crie uma senha antes de desconectar.'],
    [/manual_linking_disabled|provider is not enabled|validation_failed/i, 'Esta conexão ainda não foi ligada pela LKS.'],
    [/same_password|different from the old/i, 'A senha nova precisa ser diferente da atual.'],
    [/rate_limit|security purposes|too many/i, 'Muitas tentativas. Espere alguns minutos e tente de novo.'],
    [/session_not_found|session_expired|session missing|refresh_token/i, 'Seu acesso venceu. Entre na conta de novo.'],
    [/otp_expired|expired/i, 'Este link já foi usado ou venceu. Peça um novo.'],
    [/signup_disabled|not allowed/i, 'A criação de contas está fechada no momento.'],
    [/fetch|network/i, 'Sem conexão. Verifique sua internet.'],
  ];
  /* Cada link vence de um jeito e pede uma saída diferente. O de confirmação só vale uma vez: quem abre de novo quase sempre já está com a conta confirmada. */
  const LINK = {
    confirmada: 'Este link já foi usado ou venceu. Sua conta pode já estar confirmada: tente entrar normalmente com seu e-mail e sua senha.',
    senha: 'Este link já foi usado ou venceu. Digite seu e-mail e toque em "Esqueci a senha" para receber outro.',
    email: 'Este link já foi usado ou venceu. Entre na conta e veja em Perfil qual e-mail está valendo. Se ainda for o antigo, peça a troca de novo.'
  };
  function explain(error, from) {
    const text = `${(error && error.code) || ''} ${(error && error.message) || ''}`;
    if (LINK[from] && /otp_expired|expired|access_denied/i.test(text)) return LINK[from];
    const found = MESSAGES.find((m) => m[0].test(text));
    return found ? found[1] : 'Não foi possível concluir agora. Tente de novo.';
  }

  async function signUp(email, password, metadata, redirectTo) {
    validateCredentials(email, password);
    const { data, error } = await (await getClient()).auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: { data: metadata && typeof metadata === 'object' ? metadata : {}, ...(redirectTo ? { emailRedirectTo: redirectTo } : {}) }
    });
    if (error) throw new Error(explain(error));
    return { user: data.user || null, session: data.session || null, confirmationRequired: !data.session };
  }

  async function signIn(email, password) {
    validateCredentials(email, password);
    const { data, error } = await (await getClient()).auth.signInWithPassword({
      email: email.trim().toLowerCase(), password
    });
    if (error) throw new Error(explain(error));
    return { user: data.user, session: data.session };
  }

  /* Vai para a página do Google e volta para redirectTo já dentro da conta. */
  async function signInWithGoogle(redirectTo) {
    await getClient();
    const { error } = await pkce().signInWithOAuth({ provider: 'google', options: { redirectTo } });
    if (error) throw new Error(explain(error));
  }
  /* O servidor de login diz se o Google está ligado: o botão só aparece quando funciona. */
  let external = null;
  function providers() {
    if (!configured()) return Promise.resolve({});
    if (!external) external = settings().catch(() => { external = null; return {}; });
    return external;
  }
  async function hasGoogle() { return (await providers()).google === true; }
  async function settings() {
    const r = await fetch(`${config.url.replace(/\/$/, '')}/auth/v1/settings`, { headers: { apikey: config.anonKey } });
    if (!r.ok) throw new Error(r.status);
    return (await r.json()).external || {};
  }
  /* Liga uma conta de fora à conta LKS já aberta. Pede só nome, e-mail e foto. */
  async function link(provider, redirectTo) {
    await getClient();
    const { error } = await pkce().linkIdentity({ provider, options: { redirectTo, ...(provider === 'azure' ? { scopes: 'email' } : {}) } });
    if (error) throw new Error(explain(error));
  }
  async function unlink(provider) {
    const { auth } = await getClient(), { data, error } = await auth.getUserIdentities();
    if (error) throw new Error(explain(error));
    const identity = data.identities.find((i) => i.provider === provider);
    if (!identity) return;
    const { error: refused } = await auth.unlinkIdentity(identity);
    if (refused) throw new Error(explain(refused));
    await auth.refreshSession();
  }

  /* true: encerra a conta em todos os aparelhos, inclusive neste; 'others': em todos menos neste */
  async function signOut(where) {
    const { error } = await (await getClient()).auth.signOut({ scope: where === true ? 'global' : where === 'others' ? 'others' : 'local' });
    if (error) throw new Error(explain(error));
    return true;
  }

  async function getSession() {
    const { data, error } = await (await getClient()).auth.getSession();
    if (error) throw new Error(explain(error));
    return data.session || null;
  }

  async function getUser() {
    const { data, error } = await (await getClient()).auth.getUser();
    if (error) throw new Error(explain(error));
    return data.user || null;
  }

  async function requestPasswordReset(email, redirectTo) {
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      throw new Error('Informe um e-mail válido.');
    }
    const { error } = await (await getClient()).auth.resetPasswordForEmail(email.trim().toLowerCase(),
      redirectTo ? { redirectTo } : undefined);
    if (error) throw new Error(explain(error));
    return true;
  }

  /* Depois do link de recuperação, a pessoa está com uma sessão temporária e define a senha.
   * Quem cadastrou um celular (a equipe da LKS) precisa também do código dele: o erro vem com needsCode. */
  async function updatePassword(password, code) {
    checkPassword(password);
    const { auth } = await getClient();
    if (code) {
      const { data, error } = await auth.mfa.listFactors();
      if (error) throw new Error(explain(error));
      const checked = data.totp.length ? await auth.mfa.challengeAndVerify({ factorId: data.totp[0].id, code: String(code).replace(/\D/g, '') }) : {};
      if (checked.error) throw Object.assign(new Error(explain(checked.error)), { needsCode: true });
    }
    const { error } = await auth.updateUser({ password });
    if (error) throw Object.assign(new Error(explain(error)), { needsCode: /insufficient_aal/.test(error.code) });
    return true;
  }

  /* Confere a senha sem mexer no login aberto: o acesso criado pela conferência é fechado na hora. */
  async function prove(email, password) {
    const call = (path, token, body) => fetch(`${config.url.replace(/\/$/, '')}/auth/v1${path}`, { method: 'POST', headers: { apikey: config.anonKey, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body || {}) });
    let r;
    try { r = await call('/token?grant_type=password', '', { email, password }); } catch (e) { throw new Error('Sem conexão. Verifique sua internet.'); }
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(/invalid/i.test(`${data.error_code} ${data.msg}`) ? 'A senha atual está errada.' : explain({ code: data.error_code, message: data.msg }));
    await call('/logout?scope=local', data.access_token).catch(() => { /* vence sozinho */ });
  }
  /* Quem já está na conta: prova a senha atual antes de escolher outra. */
  async function changePassword(email, before, password) {
    checkPassword(password);
    await prove(email, before);
    const { auth } = await getClient();
    const { error: refused } = await auth.updateUser({ password });
    if (refused) throw new Error(/insufficient_aal/.test(refused.code) ? 'Você tem um celular cadastrado no painel. Troque a senha por "Esqueci a senha", que pede o código dele.' : explain(refused));
  }
  /* Depois de mudar o nome: o login passa a mostrar o novo também nos outros aparelhos. */
  async function rename(name) {
    const { data, error } = await (await getClient()).auth.updateUser({ data: { display_name: name } });
    if (error) throw new Error(explain(error));
    return data.user;
  }

  /* O e-mail só muda depois dos links enviados. Quem tem senha prova que é a própria pessoa. */
  async function changeEmail(before, email, password, redirectTo) {
    const to = String(email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new Error('Informe um e-mail válido.');
    if (to === before) throw new Error('Este já é o seu e-mail.');
    if (password !== null) await prove(before, password);
    const { data, error } = await (await getClient()).auth.updateUser({ email: to }, { emailRedirectTo: redirectTo });
    if (error) throw new Error(/email_exists|already/i.test(`${error.code} ${error.message}`) ? 'Não foi possível usar este e-mail. Tente outro.' : explain(error));
    return data.user;
  }

  /* ---------- Duas etapas ---------- */
  /* A conta pede código e este acesso ainda não o digitou? */
  async function needsStep() {
    const { auth } = await getClient(), { data: { session } } = await auth.getSession();
    if (!session || !session.user.app_metadata?.lks_etapas) return false;
    const { data } = await auth.mfa.getAuthenticatorAssuranceLevel();
    return Boolean(data) && data.currentLevel === 'aal1' && data.nextLevel === 'aal2';
  }
  /* Primeira vez: devolve o desenho e a chave para o aplicativo. Quem já tem celular cadastrado (a equipe) só digita o código. */
  async function enrollStep() {
    const { auth } = await getClient(), { data, error } = await auth.mfa.listFactors();
    if (error) throw new Error(explain(error));
    if (data.totp.length) return { id: data.totp[0].id };
    for (const old of data.all) await auth.mfa.unenroll({ factorId: old.id });
    const made = await auth.mfa.enroll({ factorType: 'totp', friendlyName: `Conta ${Date.now()}`, issuer: 'LKS Digital Studio' });
    if (made.error) throw new Error(explain(made.error));
    return { id: made.data.id, image: made.data.totp.qr_code, secret: made.data.totp.secret };
  }
  async function verifyStep(code, id) {
    const digits = String(code || '').replace(/\D/g, ''), { auth } = await getClient();
    if (digits.length !== 6) throw new Error('Digite os 6 números do aplicativo.');
    let factorId = id;
    if (!factorId) {
      const { data, error } = await auth.mfa.listFactors();
      if (error || !data.totp.length) throw new Error(explain(error));
      factorId = data.totp[0].id;
    }
    const { error } = await auth.mfa.challengeAndVerify({ factorId, code: digits });
    if (error) throw new Error(explain(error));
  }
  async function refresh() {
    const { data, error } = await (await getClient()).auth.refreshSession();
    if (error) throw new Error(explain(error));
    return data.user;
  }

  /* A API do painel confere o código e devolve o login renovado. */
  async function setSession(tokens) {
    const { error } = await (await getClient()).auth.setSession(tokens);
    if (error) throw new Error(explain(error));
  }

  function checkPassword(password) {
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      throw new Error('A senha deve ter entre 8 e 128 caracteres.');
    }
  }

  function validateCredentials(email, password) {
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      throw new Error('Informe um e-mail válido.');
    }
    checkPassword(password);
  }

  global.LKSAuth = Object.freeze({
    isConfigured: configured,
    signUp, signIn, signInWithGoogle, hasGoogle, providers, link, unlink, changeEmail, needsStep, enrollStep, verifyStep, refresh, signOut, getSession, getUser, requestPasswordReset, updatePassword, changePassword, rename, setSession, explain,
    getState: () => ({ ready: state.ready, error: state.error })
  });
})(window);
