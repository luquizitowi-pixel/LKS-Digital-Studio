'use strict';
/** Publicação: endereço, situação, publicar, acompanhar, cancelar, tirar do ar e voltar versão. */
const D = require('./_lib/plataforma');
const M = require('./_lib/publicacao');
const MP = require('./_lib/mercadopago');

const MESSAGES = {
  suspended: [409, 'Este site está suspenso. Fale com a LKS para reativar.'],
  payment_required: [402, 'O plano deste site ainda não está pago ou venceu.'],
  slug_missing: [409, 'Escolha o endereço do site antes de publicar.'],
  slug_invalid: [409, 'Esse endereço não pode ser usado. Escolha outro.'],
  already_publishing: [409, 'Já existe uma publicação em andamento para este site.'],
  too_many_publications: [429, 'Este site chegou ao limite de publicações de hoje. Tente amanhã.'],
  cannot_cancel: [409, 'A publicação já está na etapa final e não pode ser cancelada.'],
  already_done: [409, 'Isso já foi feito.'],
};
const slug = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');

async function situation(id, user) {
  const [rows, deployments, versions] = await Promise.all([
    D.select(`lks_projects?id=eq.${D.needId(id)}&deleted_at=is.null&select=id,title,business_name,current_version,updated_at,lks_sites(status,slug,plan,setup_paid_at,paid_until,live_version,live_deployment_id,suspended_reason)`, user),
    D.select(`lks_deployments?project_id=eq.${id}&select=id,version_number,kind,status,attempts,error_code,files,bytes,url,created_at,finished_at&order=created_at.desc&limit=20`, user),
    D.select(`lks_project_versions?project_id=eq.${id}&select=version_number,label,created_at&order=version_number.desc&limit=50`, user),
  ]);
  if (!rows.length) throw new D.AppError('not_found');
  const { lks_sites: site, ...project } = rows[0];
  const paid = Boolean(site.paid_until && Date.parse(site.paid_until) > Date.now());
  const live = site.live_version !== null;
  return {
    project, site: { ...site, live, paid, url: site.slug ? M.publicUrl(M.slugHost(site.slug)) : null },
    changed: live && project.current_version !== site.live_version,
    deployments, versions,
  };
}
const config = () => ({ enabled: D.configured(), payments: MP.configured(), domain: D.env('LKS_SITES_DOMAIN') || null });

module.exports = D.route({
  GET: {
    config: async () => config(),
    situacao: async ({ id }, user) => situation(id, user),
    endereco: async ({ id, nome }, user) => {
      const name = slug(nome);
      await situation(id, user);
      return { slug: name, state: await D.rpc('lks_slug_state', { p_owner: user.id, p_project: id, p_slug: name }) };
    },
  },
  POST: {
    endereco: async ({ id, nome }, user) => {
      await D.rpc('lks_set_slug', { p_owner: user.id, p_project: D.needId(id), p_slug: slug(nome) });
      await M.syncSite(id);
      return situation(id, user);
    },
    publicar: async ({ id, numero }, user) => {
      await D.limit(`publicar:${user.id}`, 30, 3600);
      await D.rpc('lks_enqueue', { p_project: D.needId(id), p_actor: user.id, p_kind: 'cliente', p_version: Number.isInteger(numero) ? numero : null });
      return situation(id, user);
    },
    /* A tela chama enquanto espera. Se a página fechar, a fila continua pelo /api/processar. */
    andamento: async ({ id }, user) => {
      await situation(id, user);
      await M.next(id);
      return situation(id, user);
    },
    cancelar: async ({ id }, user) => {
      await D.rpc('lks_cancel', { p_project: D.needId(id), p_owner: user.id });
      await M.syncSite(id);
      return situation(id, user);
    },
    despublicar: async ({ id }, user) => {
      await D.rpc('lks_take_down', { p_project: D.needId(id), p_actor: user.id, p_kind: 'cliente', p_action: 'despublicar' });
      await M.syncSite(id);
      return situation(id, user);
    },
  },
}, { open: ['config'], messages: MESSAGES, perMinute: 240 });
module.exports.situation = situation;
