'use strict';
/** Modelos de site: todos incluídos, as fotos vão junto e nenhum muda o que é cobrado. O Mercado Pago é SIMULADO; banco e login são reais. */
const assert = require('assert/strict');
const { start, project } = require('./plataforma');
const { runner } = require('./ambiente');
const P = require('../../js/site-projeto');
const real = console.error;
console.error = (...a) => { if (process.env.VERBOSE) real(...a); };

(async () => {
  const L = await start(), { t, end } = runner(), { api, db, mp } = L;
  try {
    const ana = await db.signUp('ana@teste.dev');
    const ok = (r) => { assert.equal(r.status, 200, r.body.toString()); return r.json; };
    const withModel = (name, key) => { const p = P.clean(project(name)); P.applyLook(p, key, false); return p; };
    const save = async (who, p, id) => ok(await api(who, 'POST', 'projetos', { acao: 'salvar', project: p, ...(id ? { id } : {}) })).id;
    const site = async (who, slug, key) => { const id = await save(who, withModel(slug, key)); ok(await api(who, 'POST', 'publicacao', { acao: 'endereco', id, nome: slug })); return id; };

    await t('são 124 modelos: 62 clássicos, 31 especiais e 31 premium, e nenhum tem preço', async () => {
      const count = (tier) => P.MODELS.filter((m) => m.tier === tier).length; assert.deepEqual([count('classico'), count('especial'), count('premium')], [62, 31, 31]);
      assert.equal(new Set(P.MODELS.concat(P.LOOKS).map((m) => m.key)).size, P.MODELS.length + P.LOOKS.length); assert.equal(new Set(P.MODELS.map((m) => m.name)).size, 124);
      for (const m of P.MODELS) for (const k of Object.keys(P.OPTIONS)) if (k in m.design) assert.ok(P.OPTIONS[k].includes(m.design[k]), `${m.key}: ${k}`);
      assert.deepEqual(Object.keys(ok(await api(null, 'GET', 'publicacao', { acao: 'config' })).prices).sort(), ['ano', 'mes', 'publicacao']); assert.ok(!('models' in ok(await api(null, 'GET', 'publicacao', { acao: 'config' }))));
      for (const acao of ['comprar_modelo', 'conferir_modelos']) assert.equal((await api(ana, 'POST', 'pagamentos', { acao, modelo: 'relojoaria' })).code, 'invalid_request', acao);
    });
    await t('as fotos do modelo vão junto com o site, conferidas pelo conteúdo, e todo ramo tem as cinco', async () => {
      const fs = require('fs'), path = require('path'), crypto = require('crypto'), M = require('../../js/site-modelos'), dir = path.join(__dirname, '../../assets/modelos');
      for (const name of M.themes) for (let n = 1; n <= M.COUNT; n++) assert.ok(fs.statSync(path.join(dir, `${name}-${n}.webp`)).size < 80000, name + n);
      const made = await require('../../api/_lib/montar').build(withModel('fotos', 'colmeia')), html = made.files.find((f) => f.name === made.index).data.toString('utf8');
      const used = [...new Set([...html.matchAll(/src="\/a\/([0-9a-f]{64}\.webp)"/g)].map((m) => m[1]))]; assert.ok(used.length >= 3); assert.ok(!html.includes('assets/modelos'));
      for (const name of used) assert.equal(`${crypto.createHash('sha256').update(made.files.find((f) => f.name === name).data).digest('hex')}.webp`, name);
      assert.ok(html.includes('Fotos ilustrativas'));
      const about = (title) => M.theme(P.clean({ ...withModel('ramo', 'colmeia'), title, tagline: '', sections: [{ type: 'hero', heading: title }] }));
      assert.deepEqual(['Padaria do Zé', 'Barbearia Central', 'Advocacia Lima', 'Pet shop Amigo', 'Pousada da Serra', 'Moda praia', 'Empresa XYZ', 'Hotel Central', 'Vinícola Sul', 'Dentista Ana', 'Óptica Visão', 'Transportadora Lima', 'Sushi Bar', 'Imobiliária Lar', 'Contabilidade Souza', 'Energia Solar', 'Loja de motos', 'Farmácia Central', 'Livraria Página', 'Loja de bicicletas', 'Cantina Nonna', 'Peixaria do Porto', 'Empório de queijos', 'Casa de Chá', 'Ateliê de cerâmica', 'Marmoraria Silva', 'Câmeras de segurança', 'Piscinas Azul', 'Agência de viagens', 'Coworking Centro', 'Loja de ferramentas', 'Fazenda Boa Vista'].map(about), ['padaria', 'barba', 'juridico', 'pet', 'viagem', 'moda', 'negocio', 'hotel', 'vinho', 'odonto', 'optica', 'logistica', 'japones', 'imovel', 'financas', 'energia', 'moto', 'farmacia', 'livraria', 'bicicleta', 'massa', 'peixe', 'queijo', 'cha', 'ceramica', 'marmore', 'seguranca', 'piscina', 'aviao', 'escritorio', 'ferramenta', 'agro']);
    });
    for (const key of ['rubro', 'litoral', 'relojoaria', 'encadernado', 'suico', 'compendio', 'quadricula', 'mural']) await t(`modelo ${key}: paga só o plano, publica e baixa os arquivos`, async () => {
      const id = await site(ana, `site-${key}`, key); ok(await api(ana, 'POST', 'pagamentos', { acao: 'criar', id, plano: 'mensal' }));
      const o = db.one(`select id, amount_cents from public.lks_orders where project_id='${id}'`); assert.equal(o.amount_cents, 4190);
      await L.notify(mp.pay(o.id, o.amount_cents / 100)); await L.queue(); assert.equal(L.site(id).status, 'publicado');
      const made = ok(await api(ana, 'GET', 'publicacao', { acao: 'arquivos', id })); const photos = made.files.filter((f) => f.name.endsWith('.webp')).map((f) => f.name.split('/').pop()), page = made.files.filter((f) => f.name === 'index.html').map((f) => Buffer.from(f.data, 'base64').toString('utf8')).join('');
      const used = [...new Set([...page.matchAll(/[0-9a-f]{64}\.webp/g)].map((m) => m[0]))]; assert.ok(used.length >= 1, 'a página usa fotos'); assert.deepEqual(used.filter((n) => !photos.includes(n)), []);
    });
  } finally { await L.stop(); }
  end();
})().catch((e) => { real(e); process.exit(1); });
