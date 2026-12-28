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


def background_moves(pg, wait=700):
    """Esconde a página e compara duas fotos: só o fundo pode mudar."""
    show = "v => document.querySelectorAll('body>*:not(.lks-bg)').forEach(n => { n.style.visibility = v })"
    pg.evaluate(show, 'hidden'); pg.wait_for_timeout(500)
    a = pg.screenshot(); pg.wait_for_timeout(wait); b = pg.screenshot()
    pg.evaluate(show, '')
    return a != b


def swipe(cdp, pg, x0, y0, x1, y1):
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x0, 'y': y0}]})
    for i in range(1, 11):
        cdp.send('Input.dispatchTouchEvent', {'type': 'touchMove', 'touchPoints': [{'x': round(x0 + (x1 - x0) * i / 10), 'y': round(y0 + (y1 - y0) * i / 10)}]})
        pg.wait_for_timeout(12)
    cdp.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    pg = open_page(browser)
    check('a demonstração espera o visitante chegar até ela', pg.evaluate(STEP) == '-1')
    pg.evaluate("document.querySelector('.mv-demo').scrollIntoView({ behavior: 'instant' })")
    until(pg, STEP + " === '5'", limit=25)
    check('o pedido digitado termina em um site montado', pg.inner_text('.mv-ask').endswith('preços.') and pg.inner_text('.mv-state') == 'Site pronto para revisar' and pg.inner_text('.mv-win .mv-bar b') == 'Sua barbearia')
    height = pg.evaluate("document.querySelector('.mv-demo').offsetHeight")
    color = "getComputedStyle(document.querySelector('.mv-stage')).getPropertyValue('--c')"
    first = pg.evaluate(color)
    until(pg, STEP + " === '7'", limit=25)
    pg.wait_for_timeout(300)
    check('a mudança pedida na conversa troca as cores do site', pg.inner_text('.mv-ask') == 'Agora troque para tons de vinho.' and pg.evaluate(color) != first)
    pg.click('.mv-pause')
    pg.wait_for_timeout(4500)
    check('pausar para de verdade', pg.evaluate(STEP) == '7' and pg.inner_text('.mv-pause') == 'Continuar demonstração')
    pg.click('.mv-pause')
    until(pg, "document.querySelector('.mv-stage').dataset.look === '1'")
    check('continuar segue para o próximo exemplo, sem empurrar a página', pg.evaluate("document.querySelector('.mv-demo').offsetHeight") == height)
    pg.click('.mv-tabs button:has-text("Pet shop")')
    until(pg, STEP + " === '2'", limit=25)
    check('tocar em um exemplo mostra aquele exemplo', pg.inner_text('.mv-win .mv-bar b') == 'Seu pet shop' and pg.get_attribute('.mv-tabs button:has-text("Pet shop")', 'aria-pressed') == 'true')
    pill = "(() => { const a = document.querySelector('.lks-bar a[aria-current]').getBoundingClientRect(), b = document.querySelector('.mv-pill').getBoundingClientRect(); return Math.abs(a.left - b.left) < 2 && Math.abs(a.width - b.width) < 2; })()"
    check('a pastilha do menu está no item atual', pg.evaluate(pill))
    pg.evaluate("location.hash = 'servicos'"); until(pg, "document.querySelector('.view.is-active').id === 'view-servicos' && " + pill, limit=5)
    check('e desliza para o item escolhido', True)
    pg.evaluate("location.hash = 'inicio'"); until(pg, "document.querySelector('.view.is-active').id === 'view-inicio'", limit=5)
    pg.click('.mv-demo .btn-primary')
    pg.wait_for_selector('#builder-prompt', state='visible')
    check('o botão da demonstração abre o construtor', pg.evaluate('location.hash') == '#builder')
    for name in ['inicio', 'servicos', 'solucoes', 'estudio', 'conta']:
        pg.evaluate("n => { location.hash = n }", name)
        pg.wait_for_timeout(150); walk(pg)
        until(pg, f"({HIDDEN})('{name}') === 0")
        check(f'{name}: nada fica escondido e nada sobra na lateral', pg.evaluate('document.documentElement.scrollWidth <= innerWidth'))
    pg.evaluate("location.hash = 'servicos'"); until(pg, "document.querySelector('.view.is-active').id === 'view-servicos'", limit=5)
    check('cada serviço tem a sua cena, e só a que está na tela se move', pg.locator('.service .cn-art').count() == 5 and pg.evaluate("(() => { scrollTo({ top: 0, behavior: 'instant' }); return new Promise(ok => setTimeout(() => { const s = [...document.querySelectorAll('.service .cn-art')]; ok(s[0].classList.contains('cn-on') && !s[4].classList.contains('cn-on') && getComputedStyle(s[4].querySelector('.wait')).animationPlayState === 'paused'); }, 400)); })()"))
    pg.evaluate("location.hash = 'solucoes'"); pg.click('#tab-marca')
    glide = "(q => { const a = document.querySelector(q + ' [aria-selected=true]').getBoundingClientRect(), b = document.querySelector(q + ' .cn-glide').getBoundingClientRect(); return Math.abs(a.left - b.left) < 2 && Math.abs(a.width - b.width) < 2 && Math.abs(a.top - b.top) < 2; })"
    until(pg, glide + "('.solution-tabs')", limit=5)
    check('soluções: a marca desliza até a aba escolhida', pg.is_visible('#panel-marca'))
    pg.evaluate("location.hash = 'conta'"); pg.click('#acc-tab-seguranca')
    until(pg, glide + "('.acc-tabs')", limit=5)
    check('conta: a marca desliza até a aba escolhida', pg.is_visible('#acc-seguranca'))
    pg.evaluate("location.hash = 'builder'"); pg.evaluate("document.activeElement.blur()")
    until(pg, "document.getElementById('builder-prompt').placeholder.startsWith('Quero um site')", limit=8)
    pg.focus('#builder-prompt')
    check('criar site: os exemplos param quando a pessoa toca no campo', pg.get_attribute('#builder-prompt', 'placeholder') == 'Conte sobre o site que você quer' and pg.input_value('#builder-prompt') == '')
    check('sem erros na página', not pg.problems)

    LIVE = "q => document.getAnimations().filter(a => a.playState === 'running' && a.effect.getComputedTiming().duration > 1000 && a.effect.target.matches(q)).length"
    calm = open_page(browser, reduced_motion='reduce')
    check('"Reduzir Movimento" do iPhone: fundo, reflexo e argola continuam vivos', background_moves(calm) and calm.evaluate(LIVE, '.ring3d img') == 1)
    check('e nada fica escondido esperando a rolagem', calm.evaluate(HIDDEN, 'inicio') == 0)
    calm.evaluate("scrollTo({ top: 500, behavior: 'instant' })"); calm.wait_for_timeout(150)
    check('mas a argola não corre com a página', calm.evaluate("document.querySelector('.ring3d').style.transform") == '')
    calm.evaluate("document.querySelector('.mv-stage').scrollIntoView({ block: 'center', behavior: 'instant' })"); until(calm, f"Number({STEP}) > 0 && Number({STEP}) < 7", limit=10); check('a demonstração roda e pode ser pausada', calm.is_visible('.mv-pause'))
    calm.evaluate("location.hash = 'servicos'"); until(calm, "document.querySelector('.view.is-active').id === 'view-servicos'")
    calm.evaluate("document.querySelector('.cn-art').scrollIntoView({ block: 'center', behavior: 'instant' })"); until(calm, f"({LIVE})('.cn-art *') > 0"); check('os desenhos se movem, e a troca de aba não desliza', calm.evaluate("getComputedStyle(document.querySelector('#view-servicos>.page')).animationName") == 'none')
    calm.evaluate("document.documentElement.classList.add('reduce-motion')"); check('"Reduzir animações", na conta, para tudo', calm.evaluate("document.getAnimations().filter(a => a.effect.getComputedTiming().iterations === Infinity && a.playState === 'running').length") == 0)
    check('e as cenas paradas aparecem completas', calm.evaluate("[...document.querySelectorAll('.cn-art *')].every(n => getComputedStyle(n).animationName === 'none') && getComputedStyle(document.querySelector('.cn-chat .talk>g')).opacity === '1'"))

    check('com "Reduzir animações" o fundo aparece parado', not background_moves(calm))

    # Fluidez no celular: o que travava a rolagem e a fila de modelos
    pg = open_page(browser, is_mobile=True, has_touch=True); cdp = pg.context.new_cdp_session(pg)
    WALKS = "document.querySelector('.lks-bg-site').dataset.anda"
    until(pg, WALKS + " === 'true'", limit=5)
    check('o fundo é um desenho só, e não tem animação da página presa a ele', pg.locator('.lks-bg-site canvas').count() == 1 and pg.evaluate("document.getAnimations().filter(a => a.effect.target.closest('.lks-bg')).length") == 0)
    pg.evaluate("scrollTo({ top: 600, behavior: 'instant' })"); until(pg, WALKS + " === 'false'", limit=3); until(pg, WALKS + " === 'true'", limit=3)
    check('o fundo espera durante a rolagem e depois continua', background_moves(pg))
    until(pg, "!document.querySelector('.ring3d').classList.contains('cn-on') || scrollY < 700", limit=3)
    pg.evaluate("scrollTo({ top: 2000, behavior: 'instant' })"); until(pg, "!document.querySelector('.ring3d').classList.contains('cn-on')", limit=5)
    check('a argola descansa quando sai da tela', pg.evaluate(LIVE, '.ring3d img') == 0)
    pg.evaluate("document.querySelector('.ct-row').scrollIntoView({ block: 'center', behavior: 'instant' })")
    until(pg, "document.querySelectorAll('.ct-row .sp-thumb .site').length >= 6", limit=10)
    check('os modelos ficam prontos antes de o dedo chegar neles', pg.evaluate("document.querySelector('.ct-row').scrollLeft") < 10)
    pg.wait_for_timeout(500); box = pg.locator('.ct-row').bounding_box(); y = box['y'] + 100; top = pg.evaluate('scrollY')
    swipe(cdp, pg, 330, y, 60, y + 12); pg.wait_for_timeout(700)
    side = pg.evaluate("document.querySelector('.ct-row').scrollLeft")
    check('o dedo de lado anda a fila e não a página', side > 200 and pg.evaluate('scrollY') == top)
    swipe(cdp, pg, 200, y, 206, y - 260); pg.wait_for_timeout(700)
    check('o dedo para cima, sobre a fila, anda a página e não a fila', pg.evaluate('scrollY') > top + 150 and pg.evaluate("document.querySelector('.ct-row').scrollLeft") == side)
    check('nada sobra na lateral', pg.evaluate('document.documentElement.scrollWidth <= innerWidth'))
    pg.evaluate('LKS.catalogo.open()'); until(pg, "document.querySelectorAll('.ct .sp-thumb .site').length > 1", limit=5)
    check('o catálogo tem os 124 modelos e prepara só os próximos da tela', pg.locator('.ct .ct-card').count() == 124 and pg.locator('.ct .sp-thumb .site').count() < 20)
    pg.evaluate("document.querySelector('.ct .st-dialog-body').scrollTo({ top: 1e6, behavior: 'instant' })")
    until(pg, "document.querySelector('.ct .ct-group:last-child li:last-child .site')", limit=8); check('o último modelo também aparece', True)
    check('celular sem erros na página', not pg.problems)
    ctx = browser.new_context(viewport={'width': 390, 'height': 844}); ctx.add_init_script("sessionStorage.setItem('lks-intro-seen', '1'); delete window.Worker"); old = ctx.new_page(); old.goto(B)
    until(old, "Boolean(window.LKS.pintarFundo)", limit=8); check('navegador antigo, sem Worker: o fundo é pintado na própria página', background_moves(old))

    pg = open_page(browser)
    pg.evaluate("document.documentElement.classList.add('reduce-motion')")
    until(pg, STEP + " === '7'", limit=25)
    until(pg, "document.querySelector('.ring3d').style.transform === ''", limit=3)
    pg.wait_for_timeout(100)  # um quadro da tela
    check('a opção "reduzir movimento" da conta vale na hora', pg.evaluate(HIDDEN, 'inicio') == 0)
    browser.close()

print(f'{sum(results)} passaram, {len(results) - sum(results)} falharam')
sys.exit(0 if all(results) else 1)
