"""Movimento do site da LKS: entradas, demonstração, pausa e respeito a quem pede menos movimento."""
import sys
from playwright.sync_api import sync_playwright
from navegador import B, check, results, until

STEP = "document.querySelector('.mv-stage').dataset.step"
HIDDEN = "name => [...document.querySelectorAll('#view-' + name + ' .mv')].filter(n => n.offsetParent && getComputedStyle(n).opacity !== '1').length"


def open_page(browser, **options):
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}, **options)
    ctx.set_default_timeout(15000)
    ctx.add_init_script("sessionStorage.setItem('lks-intro-seen', '1')")
    pg = ctx.new_page()
    pg.problems = []
    pg.on('pageerror', lambda e: pg.problems.append(str(e)))
    pg.on('console', lambda m: pg.problems.append(m.text) if m.type == 'error' else None)
    pg.goto(B)
    return pg


def walk(pg):
    """Desce a página inteira, como faria o visitante."""
    for y in range(0, pg.evaluate('document.documentElement.scrollHeight'), 450):
        pg.evaluate("y => scrollTo({ top: y, behavior: 'instant' })", y)
        pg.wait_for_timeout(60)


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    pg = open_page(browser)
    check('a demonstração espera o visitante chegar até ela', pg.evaluate(STEP) == '-1')
    pg.evaluate("document.querySelector('.mv-demo').scrollIntoView({ behavior: 'instant' })")
    until(pg, STEP + " === '4'", limit=25)
    check('o pedido digitado termina em um site montado', pg.inner_text('.mv-ask').endswith('preços.') and pg.inner_text('.mv-state') == 'Site pronto para revisar')
    height = pg.evaluate("document.querySelector('.mv-demo').offsetHeight")
    pg.click('.mv-pause')
    before = pg.evaluate(STEP); pg.wait_for_timeout(4500)
    check('pausar para de verdade', pg.evaluate(STEP) == before and pg.inner_text('.mv-pause') == 'Continuar demonstração')
    pg.click('.mv-pause')
    until(pg, "document.querySelector('.mv-stage').dataset.look === 'b'")
    check('continuar segue para o próximo exemplo, sem empurrar a página', pg.evaluate("document.querySelector('.mv-demo').offsetHeight") == height)
    pg.click('.mv-demo .btn-primary')
    pg.wait_for_selector('#builder-prompt', state='visible')
    check('o botão da demonstração abre o construtor', pg.evaluate('location.hash') == '#builder')
    for name in ['inicio', 'servicos', 'solucoes', 'estudio', 'ias']:
        pg.evaluate("n => { location.hash = n }", name)
        pg.wait_for_timeout(150); walk(pg)
        until(pg, f"({HIDDEN})('{name}') === 0")
        check(f'{name}: nada fica escondido e nada sobra na lateral', pg.evaluate('document.documentElement.scrollWidth <= innerWidth'))
    check('sem erros na página', not pg.problems)

    calm = open_page(browser, reduced_motion='reduce')
    check('com movimento reduzido, tudo já aparece pronto', calm.evaluate(HIDDEN, 'inicio') == 0 and calm.evaluate(STEP) == '4' and not calm.is_visible('.mv-pause'))

    pg = open_page(browser)
    pg.evaluate("document.documentElement.classList.add('reduce-motion')")
    until(pg, STEP + " === '4'", limit=25)
    until(pg, "document.querySelector('.ring3d').style.transform === ''", limit=3)
    pg.wait_for_timeout(100)  # um quadro da tela
    check('a opção "reduzir movimento" da conta vale na hora', pg.evaluate(HIDDEN, 'inicio') == 0)
    browser.close()

print(f'{sum(results)} passaram, {len(results) - sum(results)} falharam')
sys.exit(0 if all(results) else 1)
