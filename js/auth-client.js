/* LKS Plano 2 — cliente Supabase Auth.
 * Não inicia sessão falsa. Requer configuração explícita no objeto LKS_AUTH_CONFIG.
 * A chave anon/public pode estar no navegador; a service-role nunca.
 */
(function (global) {
  'use strict';

  const config = global.LKS_AUTH_CONFIG || {};
  const state = { client: null, ready: false, error: null };

  function configured() {
    return Boolean(config.url && config.anonKey && sdk());
  }

  // O bundle local (js/vendor/supabase.js) expõe window.supabaseBundle.
  function sdk() {
    const lib = global.supabase || global.supabaseBundle;
    return lib && typeof lib.createClient === 'function' ? lib : null;
  }

  function getClient() {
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

  async function signUp(email, password, metadata) {
    validateCredentials(email, password);
    const { data, error } = await getClient().auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: { data: metadata && typeof metadata === 'object' ? metadata : {} }
    });
    if (error) throw error;
    return { user: data.user || null, session: data.session || null, confirmationRequired: !data.session };
  }

  async function signIn(email, password) {
    validateCredentials(email, password);
    const { data, error } = await getClient().auth.signInWithPassword({
      email: email.trim().toLowerCase(), password
    });
    if (error) throw error;
    return { user: data.user, session: data.session };
  }

  async function signOut() {
    const { error } = await getClient().auth.signOut({ scope: 'local' });
    if (error) throw error;
    return true;
  }

  async function getSession() {
    const { data, error } = await getClient().auth.getSession();
    if (error) throw error;
    return data.session || null;
  }

  async function getUser() {
    const { data, error } = await getClient().auth.getUser();
    if (error) throw error;
    return data.user || null;
  }

  async function requestPasswordReset(email, redirectTo) {
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      throw new Error('Informe um e-mail válido.');
    }
    const { error } = await getClient().auth.resetPasswordForEmail(email.trim().toLowerCase(),
      redirectTo ? { redirectTo } : undefined);
    if (error) throw error;
    return true;
  }

  function validateCredentials(email, password) {
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      throw new Error('Informe um e-mail válido.');
    }
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      throw new Error('A senha deve ter entre 8 e 128 caracteres.');
    }
  }

  global.LKSAuth = Object.freeze({
    isConfigured: configured,
    signUp, signIn, signOut, getSession, getUser, requestPasswordReset,
    getState: () => ({ ready: state.ready, error: state.error })
  });
})(window);
