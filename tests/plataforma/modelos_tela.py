"""Catálogo de modelos pela tela: ver, usar, trocar e publicar, sem nenhuma cobrança pelo modelo. Mercado Pago simulado."""
import re
from playwright.sync_api import sync_playwright
from tela import *

def plain(pg, where): return pg.inner_text(where).replace('\xa0', ' ')
def design(pg): return pg.evaluate('LKS.estudio.project() && LKS.estudio.project().design')
def pick(pg, name): pg.click(f'.ct .ct-card button:text-is("{name}")'); pg.wait_for_selector('.ct-show .site-hero')

with Plataforma() as P, sync_playwright() as pw:
    b = pw.chromium.launch()
    P.cmd('signUp', 'ana@teste.dev')
    pg = page(b, P)
    # vitrine e catálogo, sem conta
    pg.wait_for_selector('.ct-home .ct-card'); check('a página inicial mostra a vitrine', pg.locator('.ct-home .ct-card').count() == 10 and overflow(pg) == 0)
    pg.click('.ct-home > .btn'); pg.wait_for_selector('.ct .ct-card'); check('catálogo com as três coleções', [pg.locator(f'.ct .ct-{t}').count() for t in ['classico', 'especial', 'premium']] == [62, 31, 31])
    check('nenhum modelo mostra preço nem cobrança', not re.search(r'R\$|Grátis|[Cc]ompr', plain(pg, '.ct') + plain(pg, '.ct-home')))
    pg.click('.ct .sp-chips button:text-is("Coleção especial")'); check('o filtro mostra só a coleção', pg.locator('.ct .ct-card').count() == 31); shot(pg, 'catalogo')
    pg.select_option('.ct .ct-area select', 'campo'); check('o tipo de negócio filtra junto com a coleção', sorted(pg.locator('.ct .ct-card button').all_inner_texts()) == ['Despensa', 'Herbário', 'Oliva']); pg.select_option('.ct .ct-area select', '')
    pick(pg, 'Litoral'); check('a prévia é o site inteiro, com a capa se mexendo', pg.locator('.ct-show .preview-section').count() >= 4 and pg.evaluate("document.querySelector('.ct-show .site').getAnimations({subtree: true}).filter(a => a.playState === 'running').length") > 5)
    check('a prévia avisa que é exemplo e cabe na tela', 'Exemplo' in pg.inner_text('.ct-show') and pg.evaluate("(e => e.scrollWidth - e.clientWidth)(document.querySelector('.ct-stage'))") == 0); shot(pg, 'catalogo-previa')
    check('a prévia só oferece usar', [x.strip() for x in pg.locator('.ct-show .ct-acts button').all_inner_texts()] == ['Usar este modelo'] and 'R$' not in pg.inner_text('.ct-show')); pg.click('.ct-show [aria-label="Fechar"]'); pg.click('.ct [aria-label="Fechar"]')
    # escolhe antes, o site nasce com ele
    login(pg, 'ana@teste.dev'); pg.evaluate("location.hash='builder'"); pg.click('.st-models'); pick(pg, 'Fólio'); pg.click('.ct-show button:text-is("Usar este modelo")')
    check('o modelo escolhido aparece na conversa', 'Estilo: Fólio' in pg.inner_text('#bchat-options')); new_site(pg); check('o site nasce com o modelo e a capa', design(pg)['model'] == 'folio' and pg.locator('#builder-preview.has-cover').count() > 0)
    # painel: liga e desliga a capa
    pg.evaluate('LKS.painel.open()'); pg.click('#st-panel [role="tab"]:has-text("Estilo")'); check('o painel diz qual modelo está em uso', 'usa o modelo Fólio' in pg.inner_text('#st-panel')); pg.click('text=Capa do modelo na abertura'); check('dá para desligar a capa', design(pg)['scene'] is False and pg.locator('#builder-preview.has-cover').count() == 0)
    pg.click('text=Capa do modelo na abertura'); check('e voltar', design(pg)['scene'] is True and pg.locator('#builder-preview.has-cover').count() == 1)
    text = pg.evaluate('JSON.stringify(LKS.estudio.project().sections.map(s => [s.heading, s.items]))')
    # troca por um da coleção premium e publica: só o plano é cobrado
    pg.click('#st-panel button:text-is("Ver todos os modelos")'); pick(pg, 'Relojoaria'); pg.click('.ct-show button:text-is("Usar neste site")'); check('trocar de modelo mantém os textos', design(pg)['model'] == 'relojoaria' and pg.evaluate('JSON.stringify(LKS.estudio.project().sections.map(s => [s.heading, s.items]))') == text)
    pg.evaluate('LKS.painel.close()'); pg.click('[data-a="publicar"]'); pg.wait_for_selector('#pb-slug'); check('publicar não fala em comprar modelo', 'modelo' not in plain(pg, '.pb').lower())
    pg.fill('#pb-slug', 'pedra-luz'); until(pg, "() => document.querySelector('.pb').textContent.includes('Livre: ')"); pg.click('text=Usar este endereço'); pg.wait_for_selector('.pb button:has-text("Pagar R$ 74,80")')
    pg.click('.pb button:has-text("Pagar R$ 74,80")'); pg.wait_for_selector('.pb-pix'); P.cmd('payLast', {}); until(pg, "() => document.querySelector('.pl-badge.is-publicado') && document.querySelector('.pb')", limit=40)
    live = page(b, P); live.goto(P.site('pedra-luz')); check('o site no ar tem o modelo e a capa em movimento', live.locator('.model-relojoaria.has-cover').count() == 1 and live.evaluate("document.getAnimations().filter(a => a.playState === 'running').length") > 5 and overflow(live) == 0); live.wait_for_timeout(1200); shot(live, 'modelo-no-ar')
    # teclado e movimento reduzido
    calm = b.new_context(viewport={'width': 390, 'height': 844}, reduced_motion='reduce').new_page(); calm.goto(P.url); calm.evaluate('LKS.catalogo.show("compasso")'); calm.wait_for_selector('.ct-show .site-hero'); check('quem pediu menos movimento vê a prévia parada', calm.evaluate("document.querySelector('.ct-show .site').getAnimations({subtree: true}).filter(a => a.playState === 'running' && a.effect.getTiming().iterations === Infinity).length") == 0)
    calm.keyboard.press('Escape'); calm.locator('.ct-show').wait_for(state='detached', timeout=5000); check('Esc fecha a prévia', calm.locator('.ct-show').count() == 0)
    calm.close(); free = b.new_context(viewport={'width': 390, 'height': 844}).new_page(); free.goto(P.url); free.wait_for_function('window.LKS && LKS.arquivo && LKS.projeto')
    out = free.evaluate('''async () => { const Q = LKS.projeto, p = Q.clean({ title: 'Café Sol', design: { seed: 1, angle: 1, colors: Q.asPalette(Q.MODELS[0].palette) }, sections: [{ type: 'hero', heading: 'Café' }, { type: 'catalog', heading: 'Catálogo', items: ['Um', 'Dois', 'Três'] }] }); Q.applyLook(p, 'balcao', false);
      return { html: await LKS.arquivo.html(p), files: await LKS.arquivo.source(p) }; }''')
    images = len(re.findall(r'<img[^>]+src="data:image/webp;base64,[A-Za-z0-9+/=]{5000,}"', out['html']))
    check('o arquivo exportado leva as fotos do modelo dentro dele', images >= 4 and 'foto:' not in out['html'] and 'assets/modelos' not in out['html'] and 'src="fotos/' in out['files']['html'], images)
    check('nenhum erro no navegador', not pg.problems and not live.problems, pg.problems + live.problems)
    b.close()
finish()
