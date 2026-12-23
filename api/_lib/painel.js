'use strict';
/**
 * Porta do painel da equipe. Senha não basta: cada acesso é aberto com o código do celular cadastrado, vence sozinho e pode ser encerrado.
 * O Supabase confere o código; o banco da LKS guarda qual celular vale, quantos erros houve e quais acessos estão abertos.
 */
const D = require('./plataforma');
const S = require('./security');
const Mail = require('./avisos');

const TRIES = 5, RECENT = 600;
/* Só isto funciona antes do código, e só para quem já está na equipe. */
const DOOR = ['eu', 'codigo_novo', 'codigo'];
/* Tira site do ar, mexe em dinheiro ou em acesso: exige um código digitado há menos de 10 minutos. */
const CRITICAL = ['suspender', 'despublicar', 'equipe_mudar', 'equipe_celular', 'ia_mudar', 'acesso_encerrar', 'precos_mudar', 'devolver'];

const MESSAGES = {
  panel_locked: [403, 'Digite o código do seu celular para abrir o painel.'],
  confirm_required: [403, 'Por segurança, digite de novo o código do seu celular para fazer isto.'],
  wrong_code: [400, 'Código errado. Digite o que aparece agora no aplicativo.'],
  code_used: [409, 'Este código já foi digitado. Espere o próximo aparecer no aplicativo.'],
  code_locked: [429, 'Muitos códigos errados. Por segurança, espere 15 minutos.'],
  factor_missing: [409, 'O cadastro do seu celular não existe mais. Peça ao proprietário para zerar o celular na tela Equipe.'],
  already_enrolled: [409, 'Já existe um celular cadastrado. Para trocar, peça ao proprietário para zerar o celular na tela Equipe.'],
};

/** "Chrome no Android": o bastante para a pessoa reconhecer o próprio acesso. */
function device(req) {
  const ua = String(req.headers['user-agent'] || '');
  const browser = (/(Edg|OPR|SamsungBrowser|Firefox|Chrome|Safari)\//.exec(ua) || [])[1], system = (/(Android|iPhone|iPad|Windows|Mac OS X|Linux)/.exec(ua) || [])[1];
  return `${{ Edg: 'Edge', OPR: 'Opera', SamsungBrowser: 'Samsung Internet' }[browser] || browser || 'Navegador'}${system ? ` no ${system === 'Mac OS X' ? 'Mac' : system}` : ''}`;
}
const auth = (path, options) => D.call(`/auth/v1${path}`, options);
const own = (user) => ({ key: D.config().anon, token: user.token });
const server = () => ({ key: D.config().service });

/* Avisa a própria pessoa. Se o e-mail não sair, o registro continua na auditoria. */
async function warn(user, subject, text) {
  if (!Mail.configured()) return;
  try { await Mail.send([user.email], { subject, text, html: `<p>${text}</p>` }, `painel-${user.id}-${Date.now()}`); } catch (e) { console.error('painel: aviso não enviado', e.code || e.name); }
}

/** Confere a porta depois de a função da pessoa ser conhecida. */
async function check(user, name, state) {
  user.panel = state;
  if (DOOR.includes(name)) return;
  if (state.passo !== 'aberto') throw new D.AppError('panel_locked');
  if (CRITICAL.includes(name) && state.confirmado > RECENT) throw new D.AppError('confirm_required');
}
async function removeFactors(id) {
  for (const f of await auth(`/admin/users/${D.needId(id)}/factors`, server()) || []) await auth(`/admin/users/${id}/factors/${D.needId(f.id)}`, { ...server(), method: 'DELETE' });
  await D.rpc('lks_account_save', { p_user: id, p: { two_step: false } }); /* sem celular, não há como pedir o código em Minha conta */
}
/** Primeiro acesso: mostra o desenho e a chave para o aplicativo de códigos. Só vale depois que o primeiro código der certo. */
async function enroll(user) {
  if (user.panel.passo === 'aberto' || user.panel.fator) throw new D.AppError('already_enrolled');
  await D.limit(`celular:${user.id}`, 10, 3600);
  await removeFactors(user.id); /* sobras de tentativas anteriores, ou um aparelho cadastrado sem passar por aqui */
  const made = await auth('/factors', { ...own(user), method: 'POST', body: { factor_type: 'totp', friendly_name: `Painel ${Date.now()}`, issuer: 'LKS Digital Studio' } });
  return { fator: made.id, desenho: made.totp.qr_code, chave: made.totp.secret };
}
async function confirm(user, code, asked, req) {
  if (!/^\d{6}$/.test(String(code || ''))) throw new D.AppError('wrong_code');
  const factor = user.panel.fator || asked;
  if (!D.isId(factor)) throw new D.AppError('invalid_request');
  const n = await D.rpc('lks_panel_try', { p_user: user.id });
  if (n > TRIES) {
    if (n === TRIES + 1) await warn(user, 'Códigos errados no painel da LKS', 'Alguém entrou com a sua senha e errou o código do celular 5 vezes. O painel ficou travado por 15 minutos. Se não foi você, troque a sua senha agora no site da LKS.');
    throw new D.AppError('code_locked');
  }
  /* um código visto por cima do ombro não serve uma segunda vez */
  if (!(await D.rpc('lks_hit', { p_key: `codigo:${user.id}:${S.sign('codigo', code).slice(0, 20)}`, p_max: 1, p_seconds: 120 }))) throw new D.AppError('code_used');
  let session;
  try {
    const challenge = await auth(`/factors/${factor}/challenge`, { ...own(user), method: 'POST', body: {} });
    session = await auth(`/factors/${factor}/verify`, { ...own(user), method: 'POST', body: { challenge_id: challenge.id, code: String(code) } });
  } catch (e) {
    const why = e.detail && e.detail.code;
    if (/verification_failed|challenge_expired/.test(why)) throw new D.AppError('wrong_code');
    if (/factor_not_found/.test(why)) throw new D.AppError('factor_missing');
    throw e.code === 'auth_refused' ? new D.AppError(e.detail.status === 429 ? 'rate_limited' : 'unavailable') : e;
  }
  const what = await D.rpc('lks_panel_open', { p_user: user.id, p_session: user.session, p_factor: factor, p_device: device(req) });
  if (what === 'celular_cadastrado') await warn(user, 'Celular cadastrado no painel da LKS', `Um celular foi cadastrado para abrir o painel da LKS com a sua conta (${device(req)}). Se não foi você, avise o proprietário e troque a sua senha agora.`);
  return { access_token: session.access_token, refresh_token: session.refresh_token };
}
/** Celular perdido: apaga o cadastro no Supabase e depois na LKS. Se a primeira parte falhar, nada muda. */
async function reset(actor, email) {
  const person = (await D.rpc('lks_team')).find((p) => p.email.toLowerCase() === String(email || '').trim().toLowerCase());
  if (!person) throw new D.AppError('person_not_found');
  await removeFactors(person.user_id);
  await D.rpc('lks_panel_reset', { p_actor: actor.id, p_email: person.email });
}

module.exports = { MESSAGES, CRITICAL, check, enroll, confirm, reset };
