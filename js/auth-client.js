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

  async function signOut() {
    const { error } = await (await getClient()).auth.signOut({ scope: 'local' });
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

  /* Depois do link de recuperação, a pessoa está com uma sessão temporária e define a senha. */
  async function updatePassword(password) {
    checkPassword(password);
    const { error } = await (await getClient()).auth.updateUser({ password });
    if (error) throw new Error(explain(error));
    return true;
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
    signUp, signIn, signOut, getSession, getUser, requestPasswordReset, updatePassword, explain,
    getState: () => ({ ready: state.ready, error: state.error })
  });
})(window);
