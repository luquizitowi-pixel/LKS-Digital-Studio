'use strict';
/** Minha conta: perfil, foto, preferências, avisos, e-mail de contato, acessos, duas etapas e cópia dos dados. */
const crypto = require('crypto');
const D = require('./_lib/plataforma');
const S = require('./_lib/security');
const Mail = require('./_lib/avisos');
const image = require('./_lib/imagem');
const P = require('../js/site-projeto');
const { slugHost, publicUrl } = require('./_lib/publicacao');

const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');
/* Limites que o banco aplica de verdade (002_projetos.sql) */
const LIMITS = { projetos: 20, bytes: 209715200, fotos_por_projeto: 60, bytes_por_projeto: 41943040 };
/* campo da tela -> [coluna, tamanho] */
const FIELDS = { nome_completo: ['full_name', 120], empresa: ['company', 120], nome_comercial: ['trade_name', 120], pais: ['country', 60], estado: ['state', 60], cidade: ['city', 80] };
const PREFS = { tema: ['escuro', 'claro', 'sistema'], texto: ['normal', 'grande', 'maior'], animacao: ['normal', 'reduzida'], abertura: ['sempre', 'nunca'] };
const MAILS = ['sites', 'loja', 'dominios'];

const save = (user, p) => D.rpc('lks_account_save', { p_user: user.id, p });
const log = (user, action) => D.rpc('lks_log', { p_actor: user.id, p_kind: 'cliente', p_project: null, p_action: action, p_result: 'ok', p_detail: {} });
const zone = (v) => { try { return v && new Intl.DateTimeFormat('pt-BR', { timeZone: v }) ? v : ''; } catch (_) { throw new D.AppError('invalid_zone'); } };
const hash = (user, code) => S.sign('contato', `${user.id}:${code}`);

/** "Chrome no Android": o bastante para a pessoa reconhecer o próprio aparelho. */
function device(ua) {
  const browser = (/(Edg|OPR|SamsungBrowser|Firefox|Chrome|Safari)\//.exec(ua || '') || [])[1], system = (/(Android|iPhone|iPad|Windows|Mac OS X|Linux)/.exec(ua || '') || [])[1];
  return `${{ Edg: 'Edge', OPR: 'Opera', SamsungBrowser: 'Samsung Internet' }[browser] || browser || 'Navegador'}${system ? ` no ${system === 'Mac OS X' ? 'Mac' : system}` : ''}`;
}
async function read(user) {
  const a = await D.rpc('lks_account', { p_user: user.id });
  return {
    ...a,
    projetos: a.projetos.map(({ slug, ...p }) => ({ ...p, url: p.no_ar && slug ? publicUrl(slugHost(slug)) : null })),
    acessos: a.acessos.map(({ user_agent: ua, ...s }) => ({ ...s, aparelho: device(ua), este: s.id === user.session })),
    avisos: a.avisos.map(({ detail, ...n }) => ({ ...n, detail: n.kind === 'acesso' ? { aparelho: device(detail.navegador) } : detail })),
    limites: LIMITS, email_ligado: Mail.configured(),
  };
}

module.exports = D.route({
  GET: {
    ver: async (_, user) => read(user),
    /* Cópia de tudo o que a conta guarda, menos as fotos dos sites, que saem no arquivo de cada site. */
    exportar: async (_, user) => {
      await D.limit(`exportar:${user.id}`, 5, 3600);
      const a = await read(user), reviews = await D.select('lks_reviews?select=project_id,message,status,answer,created_at,closed_at&order=id', user), holders = await D.select('lks_domain_holders?select=name,document,responsible,phone,address,zip,created_at,lks_domains(root)', user), sites = await D.select(`lks_projects?user_id=eq.${user.id}&select=id,title,business_name,created_at,updated_at,deleted_at,project_data`, user);
      await log(user, 'dados_exportados');
      return { gerado_em: new Date().toISOString(), conta: a, titulares_de_dominio: holders, revisoes_de_suspensao: reviews, sites: sites.map(({ project_data: data, ...s }) => ({ ...s, conteudo: P.clean(data) })) };
    },
  },
  POST: {
    perfil: async (input, user) => {
      const p = {}, name = text(input.nome, 80), phone = String(input.telefone || '').replace(/\D/g, '');
      if (!name) throw new D.AppError('name_required');
      if (phone && (phone.length < 8 || phone.length > 15)) throw new D.AppError('invalid_phone');
      for (const [key, [column, max]] of Object.entries(FIELDS)) p[column] = text(input[key], max);
      await save(user, { ...p, display_name: name, phone, timezone: zone(text(input.fuso, 60)) });
      return read(user);
    },
    foto: async ({ data }, user) => {
      await D.limit(`foto-conta:${user.id}`, 20, 3600);
      if (data !== null) {
        const photo = image.read(data);
        if (!photo || photo.data.length > 100 * 1024) throw new D.AppError('invalid_photo');
      }
      await save(user, { photo: data });
      return read(user);
    },
    preferencias: async ({ prefs }, user) => {
      const kept = Object.entries(prefs && typeof prefs === 'object' ? prefs : {}).filter(([k, v]) => Object.prototype.hasOwnProperty.call(PREFS, k) && PREFS[k].includes(v));
      if (!kept.length) throw new D.AppError('invalid_request');
      await save(user, { prefs: Object.fromEntries(kept) });
      return { ok: true };
    },
    avisar: async (input, user) => {
      if (![...MAILS, 'novidades'].every((k) => typeof input[k] === 'boolean')) throw new D.AppError('invalid_request');
      await save(user, { mail_off: MAILS.filter((k) => !input[k]), news: input.novidades });
      return read(user);
    },
    avisos_lidos: async (_, user) => { await D.rpc('lks_inbox_mark', { p_user: user.id, p_clear: false }); return read(user); },
    avisos_limpar: async (_, user) => { await D.rpc('lks_inbox_mark', { p_user: user.id, p_clear: true }); return read(user); },
    acesso_encerrar: async ({ id }, user) => {
      if (!(await D.rpc('lks_session_end', { p_user: user.id, p_session: D.needId(id) }))) throw new D.AppError('access_gone');
      return read(user);
    },
    contato_pedir: async ({ email }, user) => {
      if (!Mail.configured()) throw new D.AppError('mail_off');
      const to = String(email || '').trim().toLowerCase();
      if (to.length > 254 || !/^[^\s@<>"',;]{1,64}@[^\s@<>"',;]{1,190}\.[^\s@<>"',;]{2,}$/.test(to)) throw new D.AppError('invalid_email');
      await D.limit(`contato:${user.id}`, 5, 3600);
      await D.limit(`contato-para:${S.sign('contato', to).slice(0, 24)}`, 5, 86400); /* ninguém usa a LKS para encher a caixa de outra pessoa */
      const code = String(crypto.randomInt(1000000)).padStart(6, '0');
      await D.rpc('lks_contact_ask', { p_user: user.id, p_email: to, p_hash: hash(user, code) });
      const line = `O código para receber os avisos da LKS neste e-mail é ${code}. Ele vale por 15 minutos. Se você não pediu, ignore esta mensagem.`;
      if (await Mail.send([to], { subject: `Código da LKS: ${code}`, text: line, html: `<p>${line}</p>` }, `contato-${user.id}-${Date.now()}`)) throw new D.AppError('mail_refused');
      return read(user);
    },
    contato_confirmar: async ({ codigo }, user) => {
      const code = String(codigo || '').replace(/\D/g, ''), result = await D.rpc('lks_contact_confirm', { p_user: user.id, p_hash: hash(user, code) });
      if (result !== 'ok') throw new D.AppError(result);
      return read(user);
    },
    contato_tirar: async (_, user) => { await D.rpc('lks_contact_remove', { p_user: user.id }); return read(user); },
    /* O celular é cadastrado e conferido pelo login (Supabase). Aqui a LKS passa a exigir, ou deixa de exigir, o código em toda entrada. */
    duas_etapas: async ({ ligar }, user) => {
      if (typeof ligar !== 'boolean') throw new D.AppError('invalid_request');
      if (user.aal !== 'aal2') throw new D.AppError('code_required');
      const admin = (path, options) => D.call(`/auth/v1/admin/users/${user.id}${path}`, { key: D.config().service, ...options }), team = (await D.rpc('lks_account', { p_user: user.id })).equipe;
      await save(user, { two_step: ligar });
      await admin('', { method: 'PUT', body: { app_metadata: { lks_etapas: ligar } } });
      /* o celular da equipe também abre o painel: continua cadastrado */
      if (!ligar && !team) for (const f of user.factors) await admin(`/factors/${D.needId(f.id)}`, { method: 'DELETE' });
      await log(user, ligar ? 'duas_etapas_ligadas' : 'duas_etapas_desligadas');
      return { ok: true };
    },
  },
}, { maxBody: 200 * 1024, messages: {
  name_required: [400, 'Escreva como podemos chamar você.'],
  invalid_phone: [400, 'Confira o telefone: use o DDD e só números.'],
  invalid_zone: [400, 'Escolha um fuso horário da lista.'],
  invalid_photo: [400, 'Não foi possível usar esta imagem. Tente outra.'],
  invalid_email: [400, 'Confira o e-mail.'],
  access_gone: [404, 'Este acesso já foi encerrado.'],
  mail_off: [503, 'O envio de e-mails da LKS ainda não foi ligado.'],
  mail_refused: [502, 'Não foi possível enviar o código agora. Tente de novo em instantes.'],
  wrong_code: [400, 'Código errado. Confira o e-mail e tente de novo.'],
  code_expired: [409, 'Este código venceu. Peça outro.'],
  code_locked: [429, 'Muitos códigos errados. Peça outro.'],
} });
