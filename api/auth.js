'use strict';

const { createClient } = require('@supabase/supabase-js');

const ALLOWED_METHODS = new Set(['GET']);

function send(res, status, payload) {
  res.status(status).setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.end(JSON.stringify(payload));
}

function getBearer(req) {
  const value = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(value);
  return match ? match[1].trim() : '';
}

function getSupabaseConfig() {
  return {
    url: process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '',
    key: process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ''
  };
}

module.exports = async function authHandler(req, res) {
  if (!ALLOWED_METHODS.has(req.method)) {
    res.setHeader('Allow', 'GET');
    return send(res, 405, { ok: false, error: 'Método não permitido.' });
  }

  const { url, key } = getSupabaseConfig();
  if (!url || !key) {
    return send(res, 503, {
      ok: false,
      code: 'AUTH_NOT_CONFIGURED',
      error: 'Autenticação ainda não configurada. Defina SUPABASE_URL e SUPABASE_ANON_KEY na hospedagem.'
    });
  }

  const token = getBearer(req);
  if (!token) {
    return send(res, 401, { ok: false, code: 'TOKEN_REQUIRED', error: 'Sessão não informada.' });
  }

  try {
    const supabase = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { headers: { Authorization: `Bearer ${token}` } }
    });
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data || !data.user) {
      return send(res, 401, { ok: false, code: 'INVALID_SESSION', error: 'Sessão inválida ou expirada.' });
    }

    const user = data.user;
    return send(res, 200, {
      ok: true,
      user: {
        id: user.id,
        email: user.email || null,
        emailConfirmed: Boolean(user.email_confirmed_at),
        createdAt: user.created_at || null,
        lastSignInAt: user.last_sign_in_at || null
      }
    });
  } catch (_) {
    return send(res, 500, { ok: false, code: 'AUTH_CHECK_FAILED', error: 'Não foi possível validar a sessão.' });
  }
};
