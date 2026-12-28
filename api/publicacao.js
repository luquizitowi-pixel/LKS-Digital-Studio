'use strict';
/** Publicação: endereço, situação, publicar, acompanhar, cancelar, tirar do ar e voltar versão. */
const D = require('./_lib/plataforma');
const M = require('./_lib/publicacao');
const MP = require('./_lib/mercadopago');
const Domains = require('./_lib/dominios');
const Plans = require('./_lib/planos');
const Shop = require('./_lib/loja');

const MESSAGES = {
  ...Shop.MESSAGES,
  review_not_needed: [409, 'Este site não está esperando revisão. Atualize a tela.'], review_open: [409, 'O seu pedido já foi enviado e está esperando a conferência.'],
  review_message: [400, 'Conte em poucas palavras o que você corrigiu.'], review_limit: [429, 'Você já fez 3 pedidos em 24 horas. Confira a última resposta e tente amanhã.'],
  suspended: [409, 'Este site está suspenso. Para entender o que isso significa, pergunte à IA da LKS em Criar meu site.'],
  payment_required: [402, 'O plano deste site ainda não está pago ou venceu.'],
  files_need_plan: [402, 'Os arquivos do site são liberados junto com o plano. Publique e baixe quando quiser.'],
  invalid_project: [409, 'O projeto não pôde ser lido.'], empty_site: [409, 'O site está sem nenhuma seção visível.'], photos_not_sent: [409, 'Uma foto ainda não foi enviada. Salve o projeto e tente de novo.'], sensitive_form: [409, 'O formulário não pode pedir senha nem dados de cartão. Tire esse campo e tente de novo.'],
  slug_missing: [409, 'Escolha o endereço do site antes de publicar.'],
  slug_invalid: [409, 'Esse endereço não pode ser usado. Escolha outro.'],
  already_publishing: [409, 'Já existe uma publicação em andamento para este site.'],
  too_many_publications: [429, 'Este site chegou ao limite de publicações de hoje. Tente amanhã.'],
  cannot_cancel: [409, 'A publicação já está na etapa final e não pode ser cancelada.'],
  already_done: [409, 'Isso já foi feito.'],
  domain_not_configured: [503, 'O domínio próprio ainda não está ligado. Se tiver dúvida, pergunte à IA da LKS em Criar meu site.'],
  domain_invalid: [400, 'Esse domínio não é válido. Escreva como seusite.com.br.'],
  domain_costlier: [409, 'Essa terminação custa mais para registrar, e o valor precisa ser calculado à parte. Ela ainda não está à venda por aqui. Escolha .com.br, .com, .net ou .org, ou registre no seu nome e ligue ao site.'],
  holder_name: [400, 'Escreva o nome completo de quem vai ser o dono do domínio.'],
  holder_document: [400, 'O CPF ou CNPJ não está certo. Confira os números.'],
  holder_responsible: [400, 'Para CNPJ, escreva também o nome completo da pessoa responsável.'],
  holder_phone: [400, 'Escreva o telefone com DDD.'],
  holder_address: [400, 'Escreva o endereço completo: rua, número, bairro, cidade e estado.'],
  holder_zip: [400, 'O CEP precisa ter 8 números.'],
  domain_plan_required: [402, 'Contrate o domínio próprio em Plano e pagamento, com a hospedagem em dia, para ligar o seu endereço.'],
  too_many_domains: [409, 'Cada site pode ter até 3 domínios.'],
  dns_down: [503, 'Não foi possível consultar o DNS agora. Tente de novo em instantes.'],
  certificate_down: [503, 'O serviço de certificados não respondeu agora. Vamos tentar de novo sozinhos.'],
};
const slug = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');

async function situation(id, user) {
  const [rows, deployments, versions, domains] = await Promise.all([
    D.select(`lks_projects?id=eq.${D.needId(id)}&deleted_at=is.null&select=id,title,business_name,current_version,updated_at,lks_sites(status,slug,plan,setup_paid_at,paid_until,domain_until,domain_off,cancel_asked_at,live_version,live_deployment_id,suspended_reason)`, user),
    D.select(`lks_deployments?project_id=eq.${id}&select=id,version_number,kind,status,attempts,error_code,files,bytes,url,created_at,finished_at&order=created_at.desc&limit=20`, user),
    D.select(`lks_project_versions?project_id=eq.${id}&select=version_number,label,created_at&order=version_number.desc&limit=50`, user),
    D.select(`lks_domains?project_id=eq.${id}&select=id,host,root,name_servers,token,needs_registration,status,error_code,created_at,active_at,expires_at&order=created_at`, user),
  ]);
  if (!rows.length) throw new D.AppError('not_found');
  const { lks_sites: site, ...project } = rows[0];
  const paid = Boolean(site.paid_until && Date.parse(site.paid_until) > Date.now());
  const live = site.live_version !== null, last = deployments[0];
  const review = site.status === 'suspenso' && site.suspended_reason !== 'pagamento' ? (await D.select(`lks_reviews?project_id=eq.${id}&select=message,status,answer,created_at,closed_at&order=id.desc&limit=1`, user))[0] || null : null;
  return {
    project, site: { ...site, live, paid, domain_paid: Boolean(site.domain_until && Date.parse(site.domain_until) > Date.now()), url: site.slug ? M.publicUrl(M.slugHost(site.slug)) : null,
      retrying: site.status === 'falha' && paid && Boolean(last) && !M.isFinal(last.error_code) }, /* a fila tenta de novo sozinha */
    review,
    changed: live && project.current_version !== site.live_version,
    deployments, versions,
    /* proof: só quando outra conta pediu o mesmo domínio antes. No caso comum o cliente só troca os dois servidores. */
    domains: domains.map(({ token, name_servers: servers, ...d }) => ({ ...d, url: M.publicUrl(d.host), servers: servers || [], proof: d.error_code === 'domain_taken' ? { short: '_lks-verificacao', name: Domains.txtName(d.root), value: `lks=${token}` } : null })),
  };
}
/** Confere agora. O que faltar fica anotado no próprio domínio, e a tela explica. */
async function examine(id) {
  const row = (await D.select(`lks_domains?id=eq.${id}&select=*`))[0];
  await Domains.check(row).catch((e) => { if (!['not_registered', 'domain_reserved'].includes(e.code)) throw e; return D.rpc('lks_domain_note', { p_domain: id, p_status: null, p_error: e.code, p_cf: null, p_wait_seconds: 600 }); });
}
const config = async () => { const { publicacao, mes, ano } = await Plans.show(); return { prices: { publicacao, mes, ano }, enabled: D.configured(), ia: Boolean(process.env.ANTHROPIC_API_KEY), payments: MP.configured(), renovacao: MP.renewals(), domains: Domains.configured(), domain: D.env('LKS_SITES_DOMAIN') || null }; };

module.exports = D.route({
  GET: {
    config: async () => config(),
    ...Shop.open.GET, /* loja: chega pela hospedagem, sem login */
    situacao: async ({ id }, user) => situation(id, user),
    /* Os arquivos do site pronto, para o dono guardar ou levar para outra hospedagem. As fotos o navegador busca uma a uma. */
    arquivos: async ({ id }, user) => {
      if (!(await situation(id, user)).site.paid) throw new D.AppError('files_need_plan');
      await D.limit(`arquivos:${user.id}`, 20, 3600);
      const data = (await D.select(`lks_projects?id=eq.${id}&select=project_data`, user))[0].project_data;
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
    ...Shop.open.POST,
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
    dominio: async ({ id, nome, registrar, titular }, user) => {
      if (!Domains.configured()) throw new D.AppError('domain_not_configured');
      await D.limit(`dominio:${user.id}`, 60, 3600);
      const { host, root } = Domains.normalize(nome);
      if (registrar === true && !Domains.covered(root)) throw new D.AppError('domain_costlier');
      const made = registrar === true
        ? await D.rpc('lks_register_domain', { p_owner: user.id, p_project: D.needId(id), p_host: host, p_root: root, p_holder: Domains.holder(titular) })
        : await D.rpc('lks_add_domain', { p_owner: user.id, p_project: D.needId(id), p_host: host, p_register: false, p_root: root });
      await examine(made);
      return situation(id, user);
    },
    verificar_dominio: async ({ id, dominio }, user) => {
      if (!Domains.configured()) throw new D.AppError('domain_not_configured');
      const mine = await D.select(`lks_domains?id=eq.${D.needId(dominio)}&project_id=eq.${D.needId(id)}&select=id`, user);
      if (!mine.length) throw new D.AppError('not_found');
      await D.limit(`dominio:${user.id}`, 60, 3600);
      await examine(dominio);
      return situation(id, user);
    },
    remover_dominio: async ({ id, dominio }, user) => {
      await D.rpc('lks_remove_domain', { p_domain: D.needId(dominio), p_project: D.needId(id), p_actor: user.id, p_kind: 'cliente', p_reason: 'pedido do cliente' });
      await M.cleanup();
      return situation(id, user);
    },
    /* Só avisa a equipe: o site continua suspenso até alguém conferir. */
    pedir_revisao: async ({ id, mensagem }, user) => {
      await D.limit(`revisao:${user.id}`, 10, 3600);
      await D.rpc('lks_review_ask', { p_owner: user.id, p_project: D.needId(id), p_message: String(mensagem || '').trim().slice(0, 500) });
      return situation(id, user);
    },
    despublicar: async ({ id }, user) => {
      await D.rpc('lks_take_down', { p_project: D.needId(id), p_actor: user.id, p_kind: 'cliente', p_action: 'despublicar' });
      await M.syncSite(id);
      return situation(id, user);
    },
  },
}, { open: ['config', 'loja_vitrine', 'loja_pedido', 'loja_comprar'], messages: MESSAGES, perMinute: 240 });
module.exports.situation = situation;
