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

  async function getClient() {
    if (state.client) return state.client;
    await load();
    /* outra parte da página pode ter chegado antes: dois clientes disputariam o mesmo login e o link da senha */
    if (state.client) return state.client;
    if (!configured()) {
      state.error = 'AUTH_NOT_CONFIGURED';
      throw new Error('Autenticação não configurada. Informe URL e chave pública do Supabase.');
    }
    state.client = sdk().createClient(config.url, config.anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'lks-auth-session'
      }
    });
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
    [/same_password|different from the old/i, 'A senha nova precisa ser diferente da atual.'],
    [/rate_limit|security purposes|too many/i, 'Muitas tentativas. Espere alguns minutos e tente de novo.'],
    [/otp_expired|expired|session_not_found|session missing/i, 'Este link expirou. Peça um novo em "Esqueci a senha".'],
    [/signup_disabled|not allowed/i, 'A criação de contas está fechada no momento.'],
    [/fetch|network/i, 'Sem conexão. Verifique sua internet.'],
  ];
  function explain(error) {
    const text = `${(error && error.code) || ''} ${(error && error.message) || ''}`;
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
    const { error } = await (await getClient()).auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
    if (error) throw new Error(explain(error));
  }
  /* O servidor de login diz se o Google está ligado: o botão só aparece quando funciona. */
  async function hasGoogle() {
    try {
      const r = await fetch(`${config.url.replace(/\/$/, '')}/auth/v1/settings`, { headers: { apikey: config.anonKey } });
      return r.ok && (await r.json()).external?.google === true;
    } catch (e) { return false; }
  }

  /* everywhere: encerra a conta em todos os aparelhos, inclusive neste */
  async function signOut(everywhere) {
    const { error } = await (await getClient()).auth.signOut({ scope: everywhere === true ? 'global' : 'local' });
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

  /* Quem já está na conta: prova a senha atual antes de escolher outra. */
  async function changePassword(email, before, password) {
    checkPassword(password);
    const { auth } = await getClient();
    const { error } = await auth.signInWithPassword({ email, password: before });
    if (error) throw new Error(/invalid/i.test(`${error.code} ${error.message}`) ? 'A senha atual está errada.' : explain(error));
    const { error: refused } = await auth.updateUser({ password });
    if (refused) throw new Error(/insufficient_aal/.test(refused.code) ? 'Você tem um celular cadastrado no painel. Troque a senha por "Esqueci a senha", que pede o código dele.' : explain(refused));
  }
  /* Depois de mudar o nome: o login passa a mostrar o novo também nos outros aparelhos. */
  async function rename(name) {
    const { data, error } = await (await getClient()).auth.updateUser({ data: { display_name: name } });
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
    signUp, signIn, signInWithGoogle, hasGoogle, signOut, getSession, getUser, requestPasswordReset, updatePassword, changePassword, rename, setSession, explain,
    getState: () => ({ ready: state.ready, error: state.error })
  });
})(window);
