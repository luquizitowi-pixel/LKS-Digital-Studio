'use strict';
/** Publicação: endereço, situação, publicar, acompanhar, cancelar, tirar do ar e voltar versão. */
const D = require('./_lib/plataforma');
const M = require('./_lib/publicacao');
const MP = require('./_lib/mercadopago');
const Domains = require('./_lib/dominios');
const Plans = require('./_lib/planos');
const Models = require('./_lib/modelos');

const MESSAGES = {
  suspended: [409, 'Este site está suspenso. Fale com a LKS para reativar.'],
  payment_required: [402, 'O plano deste site ainda não está pago ou venceu.'],
  files_need_plan: [402, 'Os arquivos do site são liberados junto com o plano. Publique e baixe quando quiser.'],
  invalid_project: [409, 'O projeto não pôde ser lido.'], empty_site: [409, 'O site está sem nenhuma seção visível.'], photos_not_sent: [409, 'Uma foto ainda não foi enviada. Salve o projeto e tente de novo.'], sensitive_form: [409, 'O formulário não pode pedir senha nem dados de cartão. Tire esse campo e tente de novo.'],
  slug_missing: [409, 'Escolha o endereço do site antes de publicar.'],
  model_required: [402, 'O modelo deste site é pago e ainda não é seu. Compre o modelo ou troque por um gratuito.'],
  slug_invalid: [409, 'Esse endereço não pode ser usado. Escolha outro.'],
  already_publishing: [409, 'Já existe uma publicação em andamento para este site.'],
  too_many_publications: [429, 'Este site chegou ao limite de publicações de hoje. Tente amanhã.'],
  cannot_cancel: [409, 'A publicação já está na etapa final e não pode ser cancelada.'],
  already_done: [409, 'Isso já foi feito.'],
  domain_not_configured: [503, 'O domínio próprio ainda não está ligado. Fale com a LKS.'],
  domain_invalid: [400, 'Esse domínio não é válido. Escreva como seusite.com.br.'],
  domain_plan_required: [402, 'O domínio próprio faz parte do plano anual.'],
  too_many_domains: [409, 'Cada site pode ter até 3 domínios.'],
  dns_down: [503, 'Não foi possível consultar o DNS agora. Tente de novo em instantes.'],
  certificate_down: [503, 'O serviço de certificados não respondeu agora. Vamos tentar de novo sozinhos.'],
};
const slug = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');

async function situation(id, user) {
  const [rows, deployments, versions, domains] = await Promise.all([
    D.select(`lks_projects?id=eq.${D.needId(id)}&deleted_at=is.null&select=id,title,business_name,current_version,updated_at,modelo:project_data->design->>model,lks_sites(status,slug,plan,setup_paid_at,paid_until,cancel_asked_at,live_version,live_deployment_id,suspended_reason)`, user),
    D.select(`lks_deployments?project_id=eq.${id}&select=id,version_number,kind,status,attempts,error_code,files,bytes,url,created_at,finished_at&order=created_at.desc&limit=20`, user),
    D.select(`lks_project_versions?project_id=eq.${id}&select=version_number,label,created_at&order=version_number.desc&limit=50`, user),
    D.select(`lks_domains?project_id=eq.${id}&select=id,host,token,needs_registration,status,error_code,created_at,active_at,expires_at&order=created_at`, user),
  ]);
  if (!rows.length) throw new D.AppError('not_found');
  const { lks_sites: site, modelo, ...project } = rows[0];
  const model = await Models.owed({ design: { model: modelo } }, user.id);
  const paid = Boolean(site.paid_until && Date.parse(site.paid_until) > Date.now());
  const live = site.live_version !== null, last = deployments[0];
  return {
    project, model_owed: model && { key: model.key, name: model.name, amount_cents: Models.price(model) }, site: { ...site, live, paid, url: site.slug ? M.publicUrl(M.slugHost(site.slug)) : null,
      retrying: site.status === 'falha' && paid && Boolean(last) && !M.isFinal(last.error_code) }, /* a fila tenta de novo sozinha */
    changed: live && project.current_version !== site.live_version,
    deployments, versions,
    domains: domains.map(({ token, ...d }) => {
      const { root } = Domains.normalize(d.host), record = (type, name, value) => ({ type, name, short: name.slice(0, -root.length - 1), value }); /* a maioria dos painéis completa o domínio sozinha e pede só o começo do nome */
      return { ...d, root, url: M.publicUrl(d.host), records: [record('TXT', Domains.txtName(d.host), `lks=${token}`), record('CNAME', d.host, Domains.target())] };
    }),
  };
}
const config = async () => { const { publicacao, mes, ano } = await Plans.show(); return { prices: { publicacao, mes, ano }, models: Models.PRICES, enabled: D.configured(), payments: MP.configured(), domains: Domains.configured(), domain: D.env('LKS_SITES_DOMAIN') || null }; };

module.exports = D.route({
  GET: {
    config: async () => config(),
    situacao: async ({ id }, user) => situation(id, user),
    /* Os arquivos do site pronto, para o dono guardar ou levar para outra hospedagem. As fotos o navegador busca uma a uma. */
    arquivos: async ({ id }, user) => {
      if (!(await situation(id, user)).site.paid) throw new D.AppError('files_need_plan');
      await D.limit(`arquivos:${user.id}`, 20, 3600);
      const data = (await D.select(`lks_projects?id=eq.${id}&select=project_data`, user))[0].project_data;
      await Models.need(data, user.id);
      const made = await require('./_lib/montar').build(data);
      const near = (f) => (f.name === made.index ? { name: 'index.html', data: Buffer.from(f.data.toString('utf8').replaceAll('"/a/', '"a/')).toString('base64') } : { name: `a/${f.name}`, data: f.data.toString('base64') });
      return { files: made.files.map(near), photos: made.assets };
    },
    dominio: async ({ nome }, user) => {
      if (!Domains.configured()) throw new D.AppError('domain_not_configured');
      await D.limit(`dominio:${user.id}`, 60, 3600);
      return Domains.availability(nome);
    },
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
      const version = Number.isInteger(numero) ? await D.select(`lks_project_versions?project_id=eq.${D.needId(id)}&version_number=eq.${numero}&select=project_data`, user) : await D.select(`lks_projects?id=eq.${D.needId(id)}&select=project_data`, user);
      if (version.length) await Models.need(version[0].project_data, user.id);
      await D.rpc('lks_enqueue', { p_project: id, p_actor: user.id, p_kind: 'cliente', p_version: Number.isInteger(numero) ? numero : null });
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
    dominio: async ({ id, nome, registrar }, user) => {
      if (!Domains.configured()) throw new D.AppError('domain_not_configured');
      await D.limit(`dominio:${user.id}`, 60, 3600);
      await D.rpc('lks_add_domain', { p_owner: user.id, p_project: D.needId(id), p_host: Domains.normalize(nome).host, p_register: registrar === true });
      return situation(id, user);
    },
    verificar_dominio: async ({ id, dominio }, user) => {
      if (!Domains.configured()) throw new D.AppError('domain_not_configured');
      const mine = await D.select(`lks_domains?id=eq.${D.needId(dominio)}&project_id=eq.${D.needId(id)}&select=id`, user);
      if (!mine.length) throw new D.AppError('not_found');
      await D.limit(`dominio:${user.id}`, 60, 3600);
      await Domains.check((await D.select(`lks_domains?id=eq.${dominio}&select=*`))[0]);
      return situation(id, user);
    },
    remover_dominio: async ({ id, dominio }, user) => {
      await D.rpc('lks_remove_domain', { p_domain: D.needId(dominio), p_project: D.needId(id), p_actor: user.id, p_kind: 'cliente', p_reason: 'pedido do cliente' });
      await M.cleanup();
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
