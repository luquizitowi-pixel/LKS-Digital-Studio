'use strict';
/**
 * "Pronto para vender?": testa cada serviço de verdade, na hora, e diz em português o que falta.
 * Nada é presumido: o que não dá para conferir por aqui aparece escrito como não conferido. Nenhuma chave sai na resposta.
 */
const crypto = require('crypto');
const D = require('./plataforma');
const H = require('./hospedagem');
const M = require('./publicacao');
const MP = require('./mercadopago');
const Domains = require('./dominios');
const Mail = require('./avisos');
const { askAI } = require('./ia');
const control = require('./controle');
const S = require('./security');

/* Onde o proprietário preenche as chaves depende de onde a LKS está no ar */
const cloud = () => S.proxy() === 'cloudflare';
const inner = () => (cloud() ? 'na Cloudflare, no Worker da LKS, em Settings > Variables and Secrets' : 'na Vercel, em Settings > Environment Variables');
const panel = () => `N${inner().slice(1)}`;

const ok = (text) => ({ state: 'ok', text });
const missing = (text, fix) => ({ state: 'falta', text, fix });
const broken = (text, fix) => ({ state: 'erro', text, fix });
const warn = (text, fix) => ({ state: 'aviso', text, fix });
const get = async (url, headers) => { const r = await fetch(url, { headers, signal: AbortSignal.timeout(9000) }); return { status: r.status, data: await r.json().catch(() => null) }; };

/* Uma prova por migração que pode faltar. Sem elas a LKS parece funcionar, mas cobra errado ou deixa uma proteção de fora. */
const NOBODY = '00000000-0000-0000-0000-000000000000';
const MIGRATIONS = [
  ['013', () => D.select('lks_sites?select=domain_until&limit=1')],
  ['014', () => D.select('lks_domain_holders?select=owner_id&limit=1').catch((e) => { if (e.detail !== '42501') throw e; })],
  /* na 014, "sem permissão" é o certo: a tabela existe e nem o servidor lê os dados do titular direto */
  ['016', () => D.select('lks_reviews?select=id&limit=1')],
  ['017', async () => { if (await D.rpc('lks_second_step', { p_user: NOBODY }) !== false) throw new D.AppError('unavailable'); }], /* antes da 017 o servidor nem podia perguntar */
];
async function lacking() {
  const seen = await Promise.all(MIGRATIONS.map(([n, test]) => test().then(() => null, (e) => { if (e.detail === 'banco') throw e; return n; })));
  return seen.filter(Boolean);
}

/* chave, nome, obrigatório para vender, teste */
const CHECKS = [
  ['contas', 'Contas e banco de dados', true, async () => {
    await Promise.all(['lks_projects', 'lks_deployments', 'lks_orders', 'lks_domains', 'lks_notices', 'lks_products', 'lks_shop_orders'].map((t) => D.select(`${t}?select=*&limit=1`)));
    const late = await lacking();
    if (late.length) return broken(`O banco responde, mas falta aplicar: ${late.join(', ')}. Não ligue as contas nem as vendas antes disso.`, 'Aplique, na ordem dos números, os arquivos de supabase/migrations que começam com esses números.');
    const { url, anon } = D.config(), r = await get(`${url}/auth/v1/settings`, { apikey: anon });
    if (r.status !== 200 || !r.data) return broken('O login do Supabase não respondeu.', 'Abra o painel do Supabase e veja se o projeto está ativo.');
    if (r.data.mailer_autoconfirm) return warn('O banco responde, mas a confirmação de e-mail está desligada: alguém pode criar conta com o e-mail de outra pessoa.', 'No Supabase, em Authentication, ligue a confirmação de e-mail.');
    return ok('O banco responde, todas as tabelas existem e a confirmação de e-mail está ligada.');
  }],
  ['site', 'Endereço do site da LKS', true, async () => {
    const home = D.env('LKS_PUBLIC_URL').replace(/\/$/, '');
    if (!home) return missing('Falta dizer qual é o endereço do site.', `${panel()}, preencha LKS_PUBLIC_URL.`);
    const r = await get(`${home}/api/publicacao?acao=config`, {});
    if (!r.data || r.data.enabled !== true) return broken(`${home} não respondeu como o site da LKS (resposta ${r.status}). Os avisos do Mercado Pago também não chegariam.`, cloud() ? 'Confira o endereço em LKS_PUBLIC_URL e se o Worker da LKS está publicado nele.' : 'Confira o endereço em LKS_PUBLIC_URL e se a proteção de acesso da Vercel está desligada na produção.');
    return ok(`${home} responde para qualquer pessoa.`);
  }],
  ['hospedagem', 'Hospedagem dos clientes', true, async () => {
    const h = await H.health(), part = h.max ? Math.round((h.used || 0) / h.max * 100) : 0;
    return part >= 80 ? warn(`A hospedagem responde, mas ${part}% do espaço grátis já foi usado.`, 'Retire projetos parados ou peça uma revisão do armazenamento antes de vender mais.') : ok(`A hospedagem responde e aceita a chave. ${part}% do espaço grátis em uso.`);
  }],
  ['enderecos', 'Endereços dos sites, com certificado', true, async () => {
    const host = M.slugHost(`conferencia-${crypto.randomBytes(4).toString('hex')}`), problem = await M.reaches(host);
    return problem ? broken(`Um endereço de teste (${host}) não chegou à hospedagem: ${problem}.`, 'Na Cloudflare, confira o registro * no DNS com o proxy ligado e a rota */* do Worker.') : ok(`Qualquer nome.${D.env('LKS_SITES_DOMAIN')} abre na hospedagem com conexão segura.`);
  }],
  ['fila', 'Fila automática', true, async () => {
    if (!D.env('LKS_CRON_SECRET')) return missing('A fila não tem a chave dela.', cloud() ? `${panel()}, preencha LKS_CRON_SECRET.` : `${panel()}, preencha LKS_CRON_SECRET com o mesmo valor do CRON_SECRET do Worker.`);
    const last = await M.lastBeat(), minutes = Math.round((Date.now() - last) / 60e3);
    if (!last) return broken('A fila nunca deu sinal.', cloud() ? 'Na Cloudflare, confira se o Worker da LKS foi publicado com o agendamento de 1 minuto e se LKS_CRON_SECRET está preenchida.' : 'Confira se o Worker foi publicado, se LKS_URL aponta para este site e se os dois segredos são iguais.');
    return (await M.alive()) ? ok('A fila acorda sozinha a cada minuto e publica sem ninguém clicar.') : broken(`A fila parou há ${minutes} minutos. Enquanto isso a LKS não cobra ninguém.`, `Na Cloudflare, abra o Worker ${cloud() ? 'da LKS' : 'lks-sites'} e veja os registros do agendamento.`);
  }],
  ['pagamento', 'Mercado Pago', true, async () => {
    if (!MP.configured()) return missing('O pagamento está desligado.', `${panel()}, preencha MP_ACCESS_TOKEN e MP_WEBHOOK_SECRET.`);
    await MP.onlyTest();
    const methods = await MP.methods(), active = methods.filter((m) => m.status === 'active');
    if (!active.some((m) => m.id === 'pix')) return broken('A credencial funciona, mas o Pix, único meio aceito pela LKS, não aparece como ativo na conta.', 'No aplicativo do Mercado Pago, cadastre uma chave Pix.');
    return ok('A credencial funciona e o Pix está ativo. Daqui não dá para saber se ela é de teste ou de produção: confira no painel do Mercado Pago antes da primeira venda.');
  }],
  ['ia', 'Inteligência artificial', true, async (user) => {
    if (!process.env.ANTHROPIC_API_KEY) return missing('A IA está desligada.', `${panel()}, preencha ANTHROPIC_API_KEY.`);
    if (!control.ready()) return broken('A IA está desligada porque o controle de gasto fica no banco, e o banco não está configurado.', 'Preencha SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY.');
    const r = await control.team(user, 'conferencia', (op) => askAI({ op, kind: 'conferencia', system: 'Você é a conferência automática da LKS Digital Studio. Responda só com a palavra pronto.', messages: [{ role: 'user', content: 'Você está funcionando?' }] }));
    if (r.ok) return ok('A IA respondeu agora.');
    if (r.reason === 'limit' && r.limit === 'controle') return broken('O controle de gasto não respondeu, então a IA fica desligada.', 'Aplique o arquivo supabase/migrations/007_controle_ia.sql.');
    if (r.reason === 'limit' && r.limit === 'pausada') return warn('A IA está em pausa.', 'Para voltar, abra a aba IA deste painel.');
    if (r.reason === 'limit') return warn('Um limite de gasto da IA foi atingido.', 'Veja qual foi, e aumente se quiser, na aba IA deste painel.');
    if (r.reason === 'account') return broken('A Anthropic recusou a chave ou o crédito acabou.', 'Entre em platform.claude.com e confira a chave e o saldo.');
    return warn('A Anthropic está ocupada agora.', 'Tente de novo em alguns minutos.');
  }],
  ['fotos', 'Fotos profissionais (Pexels)', false, async () => {
    if (!process.env.PEXELS_API_KEY) return missing('Sem a chave, os sites saem com desenhos no lugar das fotos.', `Crie a chave grátis em pexels.com/api. Depois, ${inner()}, preencha PEXELS_API_KEY.`);
    const r = await get(`${process.env.PEXELS_API_URL || 'https://api.pexels.com/v1/search'}?per_page=1&query=bakery`, { Authorization: process.env.PEXELS_API_KEY });
    if (r.status === 429) return warn('A cota de fotos desta hora acabou.', 'Ela volta sozinha.');
    return r.status === 200 && r.data && Array.isArray(r.data.photos) ? ok('A busca de fotos funciona.') : broken('O Pexels recusou a chave.', 'Confira PEXELS_API_KEY.');
  }],
  ['dominios', 'Domínio próprio dos clientes', false, async () => {
    if (!Domains.configured()) return missing('O domínio próprio está escondido dos clientes.', `${panel()}, preencha LKS_CF_API_TOKEN e LKS_CF_ACCOUNT_ID.`);
    await Domains.ping();
    return ok('A Cloudflare aceita a chave: cada domínio de cliente entra no plano grátis da conta da LKS.');
  }],
  ['email', 'Avisos por e-mail', false, async () => {
    if (!Mail.configured()) return missing('Clientes e equipe não recebem avisos.', `Crie uma conta na Resend e verifique o seu domínio. Depois, ${inner()}, preencha RESEND_API_KEY e LKS_EMAIL_FROM.`);
    const s = await Mail.status();
    if (s.error === 'restricted_api_key') return warn('A chave só permite enviar, então daqui não dá para conferir o domínio.', 'Toque em Enviar e-mail de teste e veja se ele chega.');
    if (s.error) return broken('A Resend recusou a chave.', 'Confira RESEND_API_KEY.');
    return s.verified ? ok(`O domínio ${s.domain} está verificado para envio.`) : broken(`O domínio ${s.domain} ainda não foi verificado na Resend.`, 'Crie no DNS os registros que a Resend mostra.');
  }],
  ['copias', 'Cópia de segurança', true, async () => {
    const s = await D.rpc('lks_backup_state'), when = s.ultima_boa ? new Date(s.ultima_boa).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' }) : '';
    if (s.estado === 'nunca') return missing('Ainda não existe nenhuma cópia dos dados. Se algo se perder, não dá para recuperar.', 'Siga docs/plataforma/BACKUP.md antes da primeira venda.');
    if (s.estado === 'falhou') return broken(`A última tentativa falhou${s.erro ? ` (${s.erro})` : ''}. ${when ? `A última cópia boa é de ${when}.` : 'Não existe cópia boa.'}`, 'No GitHub, abra Actions, Cópia de segurança, e veja em que etapa parou.');
    if (s.estado === 'atrasada') return broken(`A última cópia boa é de ${when}. Deveria haver uma por dia.`, 'No GitHub, abra Actions e ligue de novo o agendamento da cópia.');
    if (s.detalhe && s.detalhe.arquivos === null) return warn(`A cópia de ${when} foi testada, mas só leva o banco: os arquivos dos sites ficaram de fora.`, 'Preencha LKS_SITES_HOSPEDAGEM_URL e LKS_SITES_HOSPEDAGEM_CHAVE no GitHub.');
    if (s.detalhe && s.detalhe.fora) return warn(`A cópia de ${when} foi testada, mas há dados novos que ela não leva.`, 'Peça uma revisão da cópia de segurança.');
    return ok(`A última cópia é de ${when}. Ela foi restaurada em um banco de teste e ficou idêntica.`);
  }],
];
const DOWN = { hosting_down: 'A hospedagem não respondeu.', hosting_refused: 'A hospedagem recusou a chave.', payment_test_only: 'A chave cadastrada não é de uma conta de teste. Aqui ninguém é cobrado.', payment_down: 'O Mercado Pago recusou a credencial ou não respondeu.', certificate_down: 'A Cloudflare recusou a chave ou não respondeu.', unavailable: 'O banco recusou a consulta. Confira se todas as migrações foram aplicadas.' };
const FIX = { hosting_down: 'Confira LKS_HOSTING_URL e se o Worker foi publicado.', hosting_refused: 'LKS_HOSTING_TOKEN precisa ser igual ao ADMIN_TOKEN do Worker.', payment_test_only: 'Troque MP_ACCESS_TOKEN pelo da conta de teste.', payment_down: 'Confira MP_ACCESS_TOKEN.', certificate_down: 'Confira o token da Cloudflare e o ID da zona.', unavailable: 'Rode os arquivos de supabase/migrations que faltam.' };

async function diagnose(userId) {
  const items = await Promise.all(CHECKS.map(async ([key, name, needed, work]) => {
    const result = await work(userId).catch((e) => { if (!e.code) console.error('conferência', key, e.name); return broken(DOWN[e.code] || 'O serviço não respondeu.', FIX[e.code] || 'Tente de novo em alguns minutos.'); });
    return { key, name, needed, ...result };
  }));
  return { ready: items.every((i) => !i.needed || i.state === 'ok' || i.state === 'aviso'), items, at: new Date().toISOString() };
}
module.exports = { diagnose };
