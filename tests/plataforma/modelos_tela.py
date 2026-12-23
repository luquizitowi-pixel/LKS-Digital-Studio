"""Catálogo de modelos pela tela: ver, usar, comprar, voltar do pagamento e publicar. Mercado Pago simulado."""
import re
from playwright.sync_api import sync_playwright
from tela import *

SAY = "t => document.querySelector('.pb-say').textContent.includes(t)"
def plain(pg, where): return pg.inner_text(where).replace('\xa0', ' ')
def design(pg): return pg.evaluate('LKS.estudio.project() && LKS.estudio.project().design')
def pick(pg, name): pg.click(f'.ct .ct-card button:text-is("{name}")'); pg.wait_for_selector('.ct-show .site-hero')

with Plataforma() as P, sync_playwright() as pw:
    b = pw.chromium.launch()
    for e in ['ana@teste.dev', 'dona@teste.dev']: P.cmd('signUp', e)
    P.cmd('sql', "insert into public.lks_admins (user_id, role) select id, 'proprietario' from auth.users where email='dona@teste.dev'"); secret = P.cmd('panel', 'dona@teste.dev')
    pg = page(b, P)
    # vitrine e catálogo, sem conta
    pg.wait_for_selector('.ct-home .ct-card'); check('a página inicial mostra a vitrine', pg.locator('.ct-home .ct-card').count() == 8 and overflow(pg) == 0)
    pg.click('.ct-home > .btn'); pg.wait_for_selector('.ct .ct-card'); check('catálogo com 15 gratuitos, 4 de R$ 3 e 4 de R$ 5', [pg.locator(f'.ct .ct-{t}').count() for t in ['gratis', 'especial', 'premium']] == [15, 4, 4])
    check('preços à vista', 'R$ 3,00 cada' in plain(pg, '.ct') and 'R$ 5,00 cada' in plain(pg, '.ct') and pg.locator('.ct .ct-badge.is-free').count() == 15)
    pg.click('.ct .sp-chips button:text-is("Coleção especial")'); check('o filtro mostra só a coleção', pg.locator('.ct .ct-card').count() == 4); shot(pg, 'catalogo')
    pick(pg, 'Litoral'); check('a prévia é o site inteiro, com a capa se mexendo', pg.locator('.ct-show .preview-section').count() >= 4 and pg.evaluate("document.querySelector('.ct-show .site').getAnimations({subtree: true}).filter(a => a.playState === 'running').length") > 5)
    check('a prévia avisa que é exemplo e cabe na tela', 'Exemplo' in pg.inner_text('.ct-show') and pg.evaluate("(e => e.scrollWidth - e.clientWidth)(document.querySelector('.ct-stage'))") == 0); shot(pg, 'catalogo-previa')
    pg.click('.ct-show button:has-text("Comprar por R$ 3,00")'); until(pg, "() => location.hash === '#conta'"); check('sem conta, a compra pede para entrar', 'comprar o modelo Litoral' in pg.inner_text('#lks-auth-status'))
    # gratuito: escolhe antes, o site nasce com ele
    login(pg, 'ana@teste.dev'); pg.evaluate("location.hash='builder'"); pg.click('.st-models'); pick(pg, 'Fólio'); check('gratuito não tem botão de comprar', 'Comprar' not in pg.inner_text('.ct-show')); pg.click('.ct-show button:text-is("Usar este modelo")')
    check('o modelo escolhido aparece na conversa', 'Estilo: Fólio' in pg.inner_text('#bchat-options')); new_site(pg); check('o site nasce com o modelo e a capa', design(pg)['model'] == 'folio' and pg.locator('#builder-preview.has-cover').count() > 0)
    # painel: liga e desliga a capa
    pg.evaluate('LKS.painel.open()'); pg.click('#st-panel [role="tab"]:has-text("Estilo")'); check('o painel diz qual modelo está em uso', 'usa o modelo Fólio' in pg.inner_text('#st-panel')); pg.click('text=Capa do modelo na abertura'); check('dá para desligar a capa', design(pg)['scene'] is False and pg.locator('#builder-preview.has-cover').count() == 0)
    pg.click('text=Capa do modelo na abertura'); check('e voltar', design(pg)['scene'] is True and pg.locator('#builder-preview.has-cover').count() == 1)
    text = pg.evaluate('JSON.stringify(LKS.estudio.project().sections.map(s => [s.heading, s.items]))')
    # pago: experimenta de graça
    pg.click('#st-panel button:text-is("Ver todos os modelos")'); pick(pg, 'Relojoaria'); pg.click('.ct-show button:text-is("Usar neste site")'); check('trocar de modelo mantém os textos', design(pg)['model'] == 'relojoaria' and pg.evaluate('JSON.stringify(LKS.estudio.project().sections.map(s => [s.heading, s.items]))') == text)
    pg.evaluate('LKS.painel.close()'); pg.click('[data-a="publicar"]'); pg.wait_for_selector('#pb-slug'); check('para publicar, o modelo vem antes do plano', 'Comprar o modelo por R$ 5,00' in plain(pg, '.pb'))
    pg.fill('#pb-slug', 'pedra-luz'); until(pg, "() => document.querySelector('.pb').textContent.includes('Livre: ')"); pg.click('text=Usar este endereço'); until(pg, "() => document.querySelector('.pb').textContent.includes('Resolva o modelo')"); check('o plano espera o modelo', pg.locator('.pb button:has-text("Pagar R$")').count() == 0); shot(pg, 'publicar-modelo')
    # volta sem pagar, depois paga
    pg.click('.pb button:has-text("Comprar o modelo")'); pg.wait_for_url('**/pagar/**'); order = P.cmd('sql', "select id from public.lks_model_orders"); site = P.cmd('sql', "select id from public.lks_projects")
    pg.goto(f'{P.url}?pagamento=ok&modelo=relojoaria&site={site}#builder'); until(pg, SAY, 'ainda não confirmou', limit=15); check('na volta, o site que estava sendo feito está aberto', (design(pg) or {}).get('model') == 'relojoaria'); check('endereço de volta sem pagamento não libera', pg.locator('.ct-show .is-mine').count() == 0 and P.cmd('sql', 'select status from public.lks_model_orders') == 'pendente')
    P.cmd('sql', 'update public.lks_model_orders set checked_at = null'); pg.goto(P.cmd('payLast', {'notify': False})); until(pg, SAY, 'Pagamento confirmado', limit=20); check('pago: o modelo é da pessoa', pg.locator('.ct-show .is-mine').count() == 1 and P.cmd('sql', 'select status from public.lks_model_orders') == 'aprovado'); shot(pg, 'modelo-comprado')
    pg.click('.ct-show button:has-text("Continuar a publicação")'); pg.wait_for_selector('.pb button:has-text("Pagar R$ 41,90")'); check('a publicação segue de onde parou', 'Comprar o modelo' not in pg.inner_text('.pb'))
    pg.click('.pb button:has-text("Pagar R$ 41,90")'); pg.wait_for_url('**/pagar/**'); pg.goto(P.cmd('payLast', {})); until(pg, "() => document.querySelector('.pl-badge.is-publicado') && document.querySelector('.pb')", limit=40)
    live = page(b, P); live.goto(P.site('pedra-luz')); check('o site no ar tem o modelo e a capa em movimento', live.locator('.model-relojoaria.has-cover').count() == 1 and live.evaluate("document.getAnimations().filter(a => a.playState === 'running').length") > 5 and overflow(live) == 0); shot(live, 'modelo-no-ar')
    # troca por gratuito
    pg.click('.pb [aria-label="Fechar"]'); pg.evaluate("location.hash='builder'"); pg.evaluate("document.querySelector('#st-list button').click()"); pg.wait_for_selector('#builder-preview .preview-title'); pg.evaluate('LKS.catalogo.show("revista")'); pg.click('.ct-show button:text-is("Usar neste site")'); pg.click('[data-a="publicar"]'); pg.click('.pb button:has-text("Trocar por um gratuito")'); pg.wait_for_selector('.ct .ct-card'); check('trocar abre só os gratuitos', pg.locator('.ct .ct-card').count() == 15)
    pick(pg, 'Fermento'); pg.click('.ct-show button:text-is("Usar neste site")'); pg.click('[data-a="publicar"]'); pg.wait_for_selector('.pb-block'); check('com o gratuito, nada mais trava', 'Comprar o modelo' not in pg.inner_text('.pb') and pg.locator('.pb button:has-text("Atualizar o site no ar")').is_enabled())
    # equipe
    a = page(b, P, 1280, 900); a.goto(P.url + 'admin'); a.wait_for_selector('#ad-login', state='visible'); a.fill('#ad-email', 'dona@teste.dev'); a.fill('#ad-password', SENHA); a.click('#ad-login button'); a.wait_for_selector('#ad-code', state='visible'); a.fill('#ad-digits', totp(secret)); a.press('#ad-digits', 'Enter'); until(a, "() => document.getElementById('ad-body').textContent.includes('Resumo do mês')", limit=15)
    a.click('#ad-nav a[href="#modelos"]'); until(a, "() => document.getElementById('ad-body').textContent.includes('Relojoaria')", limit=15); check('a equipe vê a venda', 'R$ 5,00' in plain(a, '#ad-body') and 'ana@teste.dev' in a.inner_text('#ad-body')); shot(a, 'admin-modelos')
    # teclado e movimento reduzido
    calm = b.new_context(viewport={'width': 390, 'height': 844}, reduced_motion='reduce').new_page(); calm.goto(P.url); calm.evaluate('LKS.catalogo.show("compasso")'); calm.wait_for_selector('.ct-show .site-hero'); check('quem pediu menos movimento vê a prévia parada', calm.evaluate("document.querySelector('.ct-show .site').getAnimations({subtree: true}).filter(a => a.playState === 'running' && a.effect.getTiming().iterations === Infinity).length") == 0)
    calm.keyboard.press('Escape'); check('Esc fecha a prévia', calm.locator('.ct-show').count() == 0)
    calm.close(); free = b.new_context(viewport={'width': 390, 'height': 844}).new_page(); free.goto(P.url); free.wait_for_function('window.LKS && LKS.arquivo && LKS.projeto')
    out = free.evaluate('''async () => { const Q = LKS.projeto, p = Q.clean({ title: 'Café Sol', design: { seed: 1, angle: 1, colors: Q.asPalette(Q.MODELS[0].palette) }, sections: [{ type: 'hero', heading: 'Café' }, { type: 'catalog', heading: 'Catálogo', items: ['Um', 'Dois', 'Três'] }] }); Q.applyLook(p, 'balcao', false);
      return { html: await LKS.arquivo.html(p), files: await LKS.arquivo.source(p) }; }''')
    images = len(re.findall(r'<img[^>]+src="data:image/webp;base64,[A-Za-z0-9+/=]{5000,}"', out['html']))
    check('o arquivo exportado leva as fotos do modelo dentro dele', images >= 4 and 'foto:' not in out['html'] and 'assets/modelos' not in out['html'] and 'src="fotos/' in out['files']['html'], images)
    check('nenhum erro no navegador', not pg.problems and not live.problems and not a.problems, pg.problems + live.problems + a.problems)
    b.close()
finish()
