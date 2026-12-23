"""Projetos na conta, pela tela: salvar, abrir em outro aparelho, fotos, conflito, busca, versões, exclusão."""
from playwright.sync_api import sync_playwright
from tela import *

with Plataforma() as P, sync_playwright() as pw:
    b = pw.chromium.launch()
    for e in ('ana@teste.dev', 'bia@teste.dev'): P.cmd('signUp', e)
    pg = page(b, P)
    new_site(pg)
    until(pg, "() => document.querySelector('.pl-cloud').textContent.includes('Entrar para salvar')")
    check('sem conta, o site avisa que está só no aparelho', True)
    login(pg, 'ana@teste.dev'); tab(pg)
    until(pg, "() => document.querySelector('.pl-sub')")
    check('projeto local aparece para salvar', 'Só neste aparelho' in pg.inner_text('#pl-projetos'))
    # foto do cliente
    pg.evaluate("""() => { const c = document.createElement('canvas'); c.width = 400; c.height = 300; const x = c.getContext('2d'); x.fillStyle = '#c04020'; x.fillRect(0, 0, 400, 300); const u = c.toDataURL('image/jpeg');
      LKS.estudio.change(p => { p.sections[0].img = u; p.logo = c.toDataURL('image/png'); }) }""")
    pg.click('#pl-projetos >> text=Salvar na conta')
    until(pg, "() => document.querySelector('#pl-projetos .pl-say').textContent === 'Projeto salvo na conta.'", limit=15)
    check('salva na conta com as fotos', P.cmd('sql', 'select count(*) from public.lks_assets') == '2')
    title = pg.inner_text('.pl-card h3'); check('cartão mostra a situação', 'Não publicado' in pg.inner_text('.pl-card'))
    shot(pg, 'projetos'); check('sem rolagem lateral no celular', overflow(pg) <= 0)

    # salvamento automático
    pg.evaluate("location.hash='builder'; LKS.estudio.change(p => { p.tagline = 'Frase nova da Ana'; })")
    until(pg, "() => LKS.nuvem.clean(LKS.estudio.current()) && document.querySelector('.pl-cloud').textContent.includes('Salvo na sua conta')", limit=12)
    check('mudança é salva sozinha', 'Frase nova da Ana' in P.cmd('sql', 'select project_data from public.lks_projects'))
    check('foto não é enviada de novo', P.cmd('sql', 'select count(*) from public.lks_assets') == '2')

    # outro aparelho
    two = page(b, P, 1280, 800); login(two, 'ana@teste.dev'); tab(two)
    two.click('.pl-card >> text=Abrir')
    until(two, "() => LKS.estudio.project() && LKS.estudio.project().tagline === 'Frase nova da Ana'", limit=15)
    same = "() => LKS.estudio.project().sections[0].img + LKS.estudio.project().logo"
    check('outro aparelho abre igual, com as fotos', two.evaluate(same) == pg.evaluate(same))
    two.wait_for_selector('#builder-preview .preview-title')
    two.evaluate("LKS.estudio.change(p => { p.tagline = 'Mudança no computador'; })")
    until(two, "() => LKS.nuvem.clean(LKS.estudio.current())", limit=12)
    # conflito no primeiro
    pg.evaluate("LKS.estudio.change(p => { p.tagline = 'Mudança no celular'; })")
    until(pg, "() => document.querySelector('.pl-cloud').textContent.includes('outro aparelho')", limit=12)
    check('conflito não sobrescreve', 'Mudança no computador' in P.cmd('sql', 'select project_data from public.lks_projects'))
    pg.click('.pl-cloud button'); pg.click('.st-ask .btn-primary')
    until(pg, "() => LKS.estudio.project().tagline === 'Mudança no computador'", limit=12)
    check('a versão do aparelho fica guardada', pg.evaluate("LKS.estudio.versions().some(v => v.project.tagline === 'Mudança no celular')"))

    # lista
    tab(two); two.wait_for_selector('.pl-card')
    two.evaluate("const real = window.realFetch = fetch; window.fetch = (u, o) => /listar/.test(u) ? new Promise(r => setTimeout(r, 1200)).then(() => real(u, o)) : real(u, o); void LKS.projetosDaConta()")
    until(two, "() => document.querySelector('#pl-projetos .pl-say').textContent.includes('Buscando')"); two.locator('.pl-card').first.get_by_text('Abrir').click()
    until(two, "() => location.hash === '#builder'", limit=12); check('tocar em Abrir durante a atualização da lista funciona', True)
    two.evaluate('window.fetch = realFetch'); tab(two)
    two.click('.pl-card >> text=Duplicar'); until(two, "() => document.querySelectorAll('#pl-projetos > .pl-list .pl-card').length === 2", limit=15)
    two.locator('.pl-card', has_text='(cópia)').get_by_text('Renomear').click(); two.fill('.pl-name', 'Filial de Marília'); two.press('.pl-name', 'Enter')
    until(two, "() => document.querySelector('#pl-projetos').textContent.includes('Filial de Marília')")
    two.fill('#pl-busca', 'marilia'); check('busca sem acento', two.locator('#pl-projetos > .pl-list .pl-card').count() == 1)
    two.fill('#pl-busca', 'zzz'); check('busca sem resultado avisa', 'Nenhum projeto com essa busca' in two.inner_text('#pl-projetos')); two.fill('#pl-busca', '')
    two.select_option('#pl-filtro', 'ar'); check('filtro por situação', two.locator('#pl-projetos > .pl-list .pl-card').count() == 0); two.select_option('#pl-filtro', 'todos')
    card = two.locator('#pl-projetos > .pl-list .pl-card').filter(has_not_text='Marília')
    card.get_by_text('Versões').click(); two.wait_for_selector('.pl-versions li')
    n = two.locator('.pl-versions > li').count(); check('histórico de versões', n >= 3, n); shot(two, 'versoes-conta')
    two.locator('.pl-versions > li').nth(1).get_by_text('Comparar com a atual').click(); two.wait_for_selector('.pl-changes li'); check('compara versões', 'Mudanças da versão' in two.inner_text('.pl-changes'), two.inner_text('.pl-changes'))
    two.locator('.pl-versions > li').nth(1).get_by_text('Ver', exact=True).click(); two.wait_for_selector('.pl-versions .preview-title')
    two.locator('.pl-versions > li').nth(1).get_by_text('Voltar para esta').click()
    until(two, "() => LKS.estudio.project().tagline === 'Frase nova da Ana'", limit=12); check('volta para a versão antiga', True)
    tab(two); two.locator('.pl-card', has_text='Marília').get_by_text('Excluir').click(); two.click('.st-ask .btn-primary')
    until(two, "() => document.querySelectorAll('#pl-projetos > .pl-list .pl-card').length === 1", limit=12)
    two.select_option('#pl-filtro', 'excluidos'); check('excluído pode ser recuperado', 'Será apagado de vez em 30 dias' in two.inner_text('#pl-projetos'))
    two.click('.pl-card >> text=Recuperar'); two.select_option('#pl-filtro', 'todos'); until(two, "() => document.querySelectorAll('#pl-projetos > .pl-list .pl-card').length === 2", limit=12)

    # a IA na conta: limites da conta, projeto certo e resposta que se perdeu no caminho
    ops = lambda sql: P.cmd('sql', 'select ' + sql + ' from public.lks_ai_ops o left join public.lks_ai_calls c on c.op_id = o.id')
    who = P.cmd('sql', "select id from auth.users where email='ana@teste.dev'")
    check('antes de entrar, o uso é contado como visitante', ops('count(*) filter (where o.user_id is not null)') == '0' and int(ops('count(*)')) > 0)
    two.evaluate("location.hash='builder'"); two.wait_for_selector('#builder-prompt', state='visible'); sent = []
    def lose(route):
        """A IA responde, mas a internet cai antes de a resposta chegar."""
        sent.append(route.request.post_data_json); route.fetch(); route.abort()
    two.route('**/api/builder', lose, times=1); two.fill('#builder-prompt', 'Mude a cor do site'); two.click('#builder-start')
    two.wait_for_selector('#bchat-options button:text-is("Tentar de novo")', timeout=20000)
    held = []
    def busy(route):
        """Outro servidor ainda está respondendo o mesmo pedido."""
        sent.append(route.request.post_data_json); held.append(route.request.headers.get('authorization', '')); route.fulfill(status=409, json={'error': {'code': 'in_progress', 'message': 'x'}})
    two.route('**/api/builder', busy, times=1); two.click('#bchat-options button:text-is("Tentar de novo")')
    two.wait_for_selector('.st-busy'); until(two, "() => !document.querySelector('.st-busy')", limit=20)
    check('resposta perdida volta sem pagar de novo', ops("count(c.id) filter (where o.kind = 'edicao')") == '1' and two.locator('#bchat-options button:text-is("Tentar de novo")').count() == 0, ops("count(c.id) filter (where o.kind = 'edicao')"))
    check('as tentativas levam o mesmo número de pedido', len(sent) == 2 and sent[0]['pedido'] == sent[1]['pedido'] and len(sent[0]['pedido']) == 36, sent and [x.get('pedido') for x in sent])
    check('na conta, conversa e mudança contam para a pessoa', ops(f"count(*) filter (where o.user_id = '{who}')") == '2')
    check('a mudança é contada no projeto da conta', held[0].startswith('Bearer ') and int(ops("count(*) filter (where o.project_id is not null and o.kind = 'edicao')")) > 0)

    # outra pessoa no mesmo aparelho
    pg.evaluate("location.hash='conta'"); pg.click('#acc-tab-geral'); pg.click('#lks-auth-logout'); pg.wait_for_selector('#lks-auth-form:not([hidden])')
    check('sair esconde os projetos da conta', pg.locator('#pl-projetos').is_hidden())
    login(pg, 'bia@teste.dev'); tab(pg); until(pg, "() => document.querySelector('.pl-none')")
    check('outra conta não vê nada da Ana', 'Nenhum projeto salvo na conta ainda' in pg.inner_text('#pl-projetos'))
    check('nenhum erro no navegador', not pg.problems and not two.problems, pg.problems + two.problems)
    b.close()
finish()
