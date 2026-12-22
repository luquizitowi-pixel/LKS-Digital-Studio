/**
 * LKS Digital Studio — Plano 02: Contas e usuários
 * Camada de autenticação Supabase (ES module).
 *
 * Requer que o cliente Supabase seja fornecido pela aplicação:
 *   import { createClient } from '@supabase/supabase-js';
 *   import { createLksAuth } from './lks-auth.js';
 *   const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
 *   const auth = createLksAuth(supabase);
 *
 * Nunca coloque service_role, senha de banco ou chave privada no navegador.
 */
export function createLksAuth(supabase) {
  if (!supabase || !supabase.auth) {
    throw new TypeError('Cliente Supabase inválido: supabase.auth não encontrado.');
  }

  return Object.freeze({
    async signUp({ email, password, displayName = '' }) {
      validateEmail(email);
      validatePassword(password);
      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: { data: { display_name: String(displayName).trim().slice(0, 80) } }
      });
      if (error) throw safeAuthError(error);
      return { user: data.user, session: data.session };
    },

    async signIn({ email, password }) {
      validateEmail(email);
      if (typeof password !== 'string' || !password) {
        throw new TypeError('Informe sua senha.');
      }
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(), password
      });
      if (error) throw safeAuthError(error);
      return { user: data.user, session: data.session };
    },

    async signOut() {
      const { error } = await supabase.auth.signOut();
      if (error) throw safeAuthError(error);
    },

    async getSession() {
      const { data, error } = await supabase.auth.getSession();
      if (error) throw safeAuthError(error);
      return data.session;
    },

    async getUser() {
      const { data, error } = await supabase.auth.getUser();
      if (error) throw safeAuthError(error);
      return data.user;
    },

    async requestPasswordReset(email, redirectTo) {
      validateEmail(email);
      const options = redirectTo ? { redirectTo } : undefined;
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim().toLowerCase(), options
      );
      if (error) throw safeAuthError(error);
    },

    onAuthStateChange(callback) {
      if (typeof callback !== 'function') {
        throw new TypeError('Callback de autenticação inválido.');
      }
      const { data } = supabase.auth.onAuthStateChange((event, session) => {
        callback({ event, session, user: session?.user ?? null });
      });
      return () => data.subscription.unsubscribe();
    }
  });
}

function validateEmail(email) {
  if (typeof email !== 'string' || email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    throw new TypeError('Informe um e-mail válido.');
  }
}
function validatePassword(password) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
    throw new TypeError('A senha deve ter entre 8 e 72 caracteres.');
  }
}
function safeAuthError(error) {
  const message = typeof error?.message === 'string' ? error.message : '';
  // Evita expor objetos internos, tokens ou detalhes técnicos no UI.
  const known = [
    [/invalid login credentials/i, 'E-mail ou senha incorretos.'],
    [/email not confirmed/i, 'Confirme seu e-mail antes de entrar.'],
    [/user already registered/i, 'Este e-mail já possui uma conta.'],
    [/password.*(weak|short)/i, 'A senha não atende aos requisitos.'],
    [/rate limit/i, 'Muitas tentativas. Aguarde um pouco e tente novamente.']
  ];
  const match = known.find(([pattern]) => pattern.test(message));
  return new Error(match ? match[1] : 'Não foi possível concluir a operação. Tente novamente.');
}
