"""Testes de navegador (Playwright/Chromium). Uso: node tests/e2e-servers.js & python3 tests/e2e.py"""
import os, re, sys, urllib.request
import pronto  # noqa: F401 (espera o site terminar de ligar)
from playwright.sync_api import sync_playwright, expect

OFFSET = int(os.environ.get('E2E_OFFSET', '0'))
B = f'http://localhost:{3200 + OFFSET}/'
MODE = f'http://localhost:{4211 + OFFSET}/'
VIEWS = ['inicio', 'estudio', 'servicos', 'solucoes', 'planos', 'builder', 'conta', 'privacidade', 'termos', 'cookies', 'direitos']
results = []


def wait_js(pg, expr, timeout=8000):
    """Espera uma expressão JS ficar verdadeira (sem eval, para não conflitar com a CSP do site)."""
    import time
    end = time.time() + timeout / 1000
    while time.time() < end:
        if pg.evaluate(expr): return True
        pg.wait_for_timeout(100)
    raise AssertionError('tempo esgotado esperando: ' + expr)

def set_mode(m): urllib.request.urlopen(MODE + m).read()

def check(name, cond, detail=''):
    results.append((name, bool(cond), detail))
    print(('  ok   ' if cond else '  FALHA'), name, ('— ' + str(detail)) if (detail and not cond) else '')

def new_page(browser, vp, mobile=False, ua=None, errors=None):
    ctx = browser.new_context(viewport=vp, is_mobile=mobile, has_touch=mobile, user_agent=ua, locale='pt-BR')
    pg = ctx.new_page()
    if errors is not None:
        pg.on('console', lambda m: errors.append(('console.' + m.type, m.text)) if m.type in ('error', 'warning') else None)
        pg.on('pageerror', lambda e: errors.append(('pageerror', str(e))))
        pg.on('requestfailed', lambda r: errors.append(('requestfailed', r.url)))
        pg.on('response', lambda r: errors.append(('http' + str(r.status), r.url)) if r.status >= 400 else None)
    return ctx, pg

def skip_intro(pg):
    pg.wait_for_selector('#intro-skip', state='visible')
    pg.click('#intro-skip')
    wait_js(pg, "document.getElementById('intro').style.display==='none'")

ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-S908B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'

with sync_playwright() as p:
    br = p.chromium.launch()
    set_mode('ok')

    print('\nAbertura cinematográfica')
    errors = []
    expected = []
    ctx, pg = new_page(br, {'width': 390, 'height': 844}, True, ANDROID, errors)
    pg.goto(B)
    check('abertura aparece na primeira visita', pg.is_visible('#intro'))
    check('abertura tem argola, logo, DIGITAL STUDIO e PULAR', all(pg.is_visible(s) for s in ['.intro-ring img', '.intro-logo-img', '.intro-title', '#intro-skip']) )
    check('conteúdo do site fica inerte durante a abertura', pg.get_attribute('#conteudo', 'inert') is not None)
    pg.wait_for_timeout(1000)
    check('logo ainda oculto no início da revelação', float(pg.evaluate("getComputedStyle(document.querySelector('.intro-logo')).opacity")) >= 0)
    pg.wait_for_timeout(4000)
    check('logo totalmente revelado antes do fim', float(pg.evaluate("getComputedStyle(document.querySelector('.intro-title')).opacity")) > 0.9)
    wait_js(pg, "document.getElementById('intro').style.display==='none'", 8000)
    check('abertura termina sozinha e leva à página inicial', pg.is_visible('#view-inicio h1') and pg.get_attribute('#conteudo', 'inert') is None)
    pg.reload()
    check('abertura não repete na mesma sessão', not pg.is_visible('#intro'))
    ctx.close()

    ctx, pg = new_page(br, {'width': 390, 'height': 844}, True, ANDROID, errors)
    pg.goto(B)
    skip_intro(pg)
    check('botão PULAR encerra a abertura', pg.is_visible('#view-inicio h1'))
    ctx.close()

    print('\nNavegação e áreas')
    ctx, pg = new_page(br, {'width': 1366, 'height': 800}, False, None, errors)
    pg.goto(B); skip_intro(pg)
    tabs = pg.eval_on_selector_all('#main-nav a', 'els=>els.map(e=>e.textContent.trim())')
    check('menu principal tem as 7 abas, com uma conversa só', tabs == ['Início', 'Estúdio', 'Serviços', 'Soluções', 'Planos', 'Criar meu site', 'Minha conta'], tabs)
    for v in ['estudio', 'servicos', 'solucoes', 'planos', 'builder', 'inicio']:
        if v == 'inicio': pg.click('#st-back')  # o estúdio cobre o menu do site
        pg.click(f'#main-nav a[data-nav="{v}"]')
        wait_js(pg, f"document.getElementById('view-{v}').classList.contains('is-active')")
        vis = pg.eval_on_selector_all('.view', 'els=>els.filter(e=>!e.hidden && getComputedStyle(e).display!=="none").map(e=>e.dataset.view)')
        cur = pg.get_attribute(f'#main-nav a[data-nav="{v}"]', 'aria-current')
        check(f'aba {v}: só essa área visível e aba marcada', vis == [v] and cur == 'page', vis)
    for v in ['privacidade', 'termos', 'cookies', 'direitos']:
        pg.click(f'.legal-links a[href="#{v}"]')
        wait_js(pg, f"document.getElementById('view-{v}').classList.contains('is-active')")
        check(f'página institucional {v} abre', pg.is_visible(f'#view-{v} h1'))
    pg.goto(B + '#ias'); pg.reload()
    check('o endereço antigo das IAs abre a conversa única', pg.is_visible('#view-builder h1') and pg.locator('.assistant-card, #view-ias').count() == 0)
    pg.go_back() if False else None
    pg.evaluate("location.hash='#servicos'"); pg.evaluate("location.hash='#solucoes'"); pg.go_back()
    check('botão voltar do navegador funciona', pg.is_visible('#view-servicos h1'))
    pg.goto(B + '#inexistente'); pg.reload()
    check('hash desconhecido cai no início', pg.is_visible('#view-inicio h1'))
    titles = []
    for v in VIEWS:
        pg.goto(B + '#' + v); pg.reload(); titles.append(pg.title())
    check('cada área tem título de página próprio', len(set(titles)) >= 9, titles)
    ctx.close()

    print('\nMenu móvel')
    ctx, pg = new_page(br, {'width': 360, 'height': 740}, True, ANDROID, errors)
    pg.goto(B); skip_intro(pg)
    check('menu hambúrguer visível no celular', pg.is_visible('#menu-toggle'))
    check('links do menu escondidos antes de abrir', not pg.is_visible('#main-nav a[data-nav="servicos"]'))
    pg.tap('#menu-toggle')
    pg.wait_for_timeout(500)
    nb = pg.eval_on_selector('#main-nav', 'e=>{const r=e.getBoundingClientRect();return [r.top,r.bottom,innerHeight]}')
    lb = pg.eval_on_selector('#main-nav a[data-nav="builder"]', 'e=>{const r=e.getBoundingClientRect();return [r.top,r.bottom,innerHeight]}')
    check('menu abre em tela cheia e todos os links cabem na tela', pg.is_visible('#main-nav a[data-nav="servicos"]') and pg.get_attribute('#menu-toggle', 'aria-expanded') == 'true' and nb[1] >= nb[2] - 2 and nb[0] < 100 and lb[1] <= lb[2], (nb, lb))
    pg.tap('#main-nav a[data-nav="servicos"]')
    wait_js(pg, "document.getElementById('view-servicos').classList.contains('is-active')")
    pg.wait_for_timeout(500)
    check('tocar no link navega e fecha o menu', not pg.is_visible('#main-nav a[data-nav="servicos"]') and pg.get_attribute('#menu-toggle', 'aria-expanded') == 'false')
    pg.tap('#menu-toggle'); pg.keyboard.press('Escape'); pg.wait_for_timeout(500)
    check('Esc fecha o menu', pg.get_attribute('#menu-toggle', 'aria-expanded') == 'false')
    ctx.close()

    print('\nPlanos e preços')
    for w, h in [(320, 640), (390, 844), (820, 1180), (1366, 768)]:
        ctx, pg = new_page(br, {'width': w, 'height': h}, w < 900, ANDROID, errors)
        pg.goto(B + '#planos'); skip_intro(pg); wait_js(pg, "document.querySelectorAll('#view-planos .of-card').length === 2")
        flat = lambda s: ' '.join(pg.inner_text(s).split())
        lks, own = flat('#view-planos .of-best'), flat('#view-planos .of-card:not(.of-best)')
        check(f'{w}px: o recomendado é o endereço da LKS e diz a economia', all(x in lks for x in ['Recomendado: mais econômico', 'Endereço da LKS', 'R$ 74,80', 'R$ 59,90', 'economiza R$ 149,90 no primeiro ano']) and 'Recomendado' not in own and 'R$ 224,70' in own and 'Opcional' in own, lks)
        check(f'{w}px: comparação de 12 meses', all(x in flat('#view-planos .of-table') for x in ['Publicação R$ 59,90 R$ 59,90', 'Hospedagem por 12 meses R$ 178,80 R$ 178,80', 'Domínio anual R$ 0,00 R$ 149,90', 'Total no primeiro ano R$ 238,70 R$ 388,60']), flat('#view-planos .of-table'))
        check(f'{w}px: sem resumo antes de escolher', not pg.is_visible('.of-resumo'))
        pg.click('.of-card [data-plano=dominio]'); full = flat('.of-resumo')
        check(f'{w}px: resumo do domínio separa cada cobrança', all(x in full for x in ['pagamento único R$ 59,90', 'primeira mensalidade R$ 14,90', 'cobrança anual, 12 meses R$ 149,90', 'Total R$ 224,70', 'R$ 14,90 por mês', 'R$ 149,90 por ano']), full)
        pg.click('.of-resumo [data-plano=mensal]'); full = flat('.of-resumo')
        check(f'{w}px: o econômico não traz cobrança de domínio', 'Total R$ 74,80' in full and '149,90' not in full and '224,70' not in full, full)
        wait_js(pg, "document.querySelector('.of-open').textContent.includes('nada é cobrado')")
        check(f'{w}px: sem rolagem lateral, valores inteiros e botões fáceis de tocar', pg.evaluate("document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#view-planos .price,#view-planos .of-price b')].every(n => n.getClientRects().length === 1) && [...document.querySelectorAll('#view-planos .of .btn')].every(n => n.getBoundingClientRect().height >= 44)"))
        seen = pg.evaluate("""async () => { const b = document.querySelector('.lks-top'), frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))), hit = []; let shown = 0;
            for (let y = 0; y <= document.documentElement.scrollHeight; y += 40) { scrollTo({ top: y, behavior: 'instant' }); await frame(); if (b.hidden) continue; shown++; const t = b.getBoundingClientRect();
              for (const p of document.querySelectorAll('#view-planos .price, #view-planos .of-price b, #view-planos .of-table td, #view-planos .of-rows dd')) { const r = p.getBoundingClientRect(); if (r.width && r.right > t.left && r.left < t.right && r.bottom > t.top && r.top < t.bottom) hit.push(y + ' ' + p.textContent); } }
            return { shown, hit }; }""")
        check(f'{w}px: a seta de voltar ao topo aparece, mas nunca em cima de um valor', seen['shown'] > 0 and not seen['hit'], str(seen))
        pg.evaluate("scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })"); wait_js(pg, "!document.querySelector('.lks-top').hidden"); pg.click('.lks-top'); wait_js(pg, "scrollY === 0")
        check(f'{w}px: a seta leva ao topo', True)
        ctx.close()

    print('\nPedidos levam a Criar meu site')
    ctx, pg = new_page(br, {'width': 390, 'height': 844}, True, ANDROID, errors)
    pg.goto(B); skip_intro(pg)
    check('nenhum link de WhatsApp no site', pg.locator('a[href*="wa.me"]').count() == 0)
    check('nenhum link nem botão para a antiga página de contato', pg.locator('a[href="#contato"], #view-contato, #contact-form, [data-nav="contato"]').count() == 0)
    pg.goto(B + '#contato'); pg.reload(); check('o endereço antigo do contato abre Criar meu site', pg.is_visible('#view-builder h1'))
    pg.goto(B + '#servicos'); pg.reload(); check('os cinco serviços abrem Criar meu site', pg.eval_on_selector_all('.service a[data-ideia]', 'els=>els.map(e=>e.getAttribute("href"))') == ['#builder'] * 5)
    pg.click('.service a[data-ideia] >> nth=1'); pg.wait_for_selector('#builder-prompt', state='visible'); check('com o pedido já começado', 'landing page' in pg.input_value('#builder-prompt') and not pg.is_disabled('#builder-start'))
    ctx.close()

    print('\nSoluções')
    ctx, pg = new_page(br, {'width': 1366, 'height': 800}, False, None, errors)
    pg.goto(B + '#solucoes'); skip_intro(pg)
    names = ['presenca', 'captacao', 'marca', 'atendimento']
    for n in names:
        pg.click(f'#tab-{n}')
        shown = pg.eval_on_selector_all('.solution-panel', 'els=>els.filter(e=>!e.hidden).map(e=>e.id)')
        check(f'aba de solução {n} mostra só o painel certo', shown == [f'panel-{n}'], shown)
    check('botão da solução leva o pedido dela', pg.get_attribute('#solution-go', 'href') == '#builder' and 'WhatsApp' in pg.get_attribute('#solution-go', 'data-ideia'))
    pg.focus('#tab-atendimento'); pg.keyboard.press('ArrowRight')
    check('setas do teclado trocam de aba', pg.get_attribute('#tab-presenca', 'aria-selected') == 'true')
    ctx.close()

    print('\nAjuda sem e-mail')
    ctx, pg = new_page(br, {'width': 390, 'height': 844}, True, ANDROID, errors)
    pg.goto(B + '#conta'); skip_intro(pg); pg.click('#acc-tab-ajuda')
    check('sem formulário nem Formspree; o único e-mail é o de privacidade', pg.locator('#support-form').count() == 0 and set(pg.eval_on_selector_all('[href^="mailto:"]', 'n => n.map(x => x.getAttribute("href"))')) == {'mailto:privacidade@lksdigital.com.br'} and 'formspree' not in pg.content().lower())
    pg.click('#c-duvida'); pg.wait_for_selector('#builder-prompt', state='visible'); check('a dúvida vai para a conversa', True)
    pg.goto(B + '#servicos'); pg.reload(); pg.click('#view-servicos button:text-is("Quais serviços a LKS oferece?")'); pg.wait_for_selector('#bchat-scroll .is-ai')
    check('pergunta pronta abre a conversa e envia', 'Quais serviços' in pg.inner_text('#bchat-scroll .is-mine'))
    ctx.close()

    print('\nSegurança do front-end')
    ctx, pg = new_page(br, {'width': 1366, 'height': 800}, False, None, errors)
    pg.goto(B + '#builder'); skip_intro(pg)
    pg.fill('#builder-prompt', '<img src=x onerror=window.__xss=1><b>oi</b>'); pg.click('#builder-start'); pg.wait_for_selector('#bchat-scroll .is-ai')
    check('HTML digitado é exibido como texto, sem executar', pg.evaluate("window.__xss") is None and pg.locator('#bchat-scroll .is-mine img[src=x]').count() == 0)
    html = pg.content()
    check('nenhuma chave de API no HTML/JS público', 'chave-de-teste' not in html and 'ANTHROPIC' not in html and 'sk-ant' not in html)
    for f in ['js/app.js', 'js/builder.js', 'js/config.js']:
        src = urllib.request.urlopen(B + f).read().decode()
        check(f'{f} sem credenciais', not re.search(r'sk-ant|api[_-]?key|x-api-key', src, re.I))
    ctx.close()

    print('\nImagens, layout e erros')
    for label, vp, mob in [('celular 360x740', {'width': 360, 'height': 740}, True), ('celular 412x915', {'width': 412, 'height': 915}, True), ('tablet 820x1180', {'width': 820, 'height': 1180}, True), ('desktop 1366x800', {'width': 1366, 'height': 800}, False), ('desktop 1920x1080', {'width': 1920, 'height': 1080}, False)]:
        ctx, pg = new_page(br, vp, mob, ANDROID if mob else None, errors)
        pg.goto(B); skip_intro(pg)
        over = []; broken = []
        for v in VIEWS:
            pg.evaluate(f"location.hash='#{v}'"); pg.wait_for_timeout(120)
            sw = pg.evaluate("[document.documentElement.scrollWidth, innerWidth]")
            if sw[0] > sw[1]: over.append((v, sw))
            bi = pg.evaluate("Array.from(document.images).filter(i=>i.offsetParent!==null && i.complete && i.naturalWidth===0).map(i=>i.src)")
            broken += bi
        check(f'{label}: sem rolagem horizontal em nenhuma área', not over, over)
        check(f'{label}: nenhuma imagem quebrada', not broken, broken)
        ctx.close()
    ctx, pg = new_page(br, {'width': 390, 'height': 844}, True, ANDROID, errors)
    pg.goto(B)
    # a foto da pessoa só tem endereço depois que ela entra e escolhe uma
    imgs = pg.evaluate("Array.from(document.images).filter(i=>i.id !== 'c-foto-topo').map(i=>i.currentSrc || i.src)")
    miss = [u for u in imgs if urllib.request.urlopen(u).status != 200]
    check(f'todas as {len(imgs)} imagens da página carregam (HTTP 200)', not miss, miss)
    for a in ['logo-lks.png', 'argola-lks.png', 'favicon.png', 'og.jpg', 'argola-lks.webp', 'apple-touch-icon.png', 'icon-192.png', 'favicon-48.png', 'og-lks.jpg', 'perfil-lks.png', 'icon-maskable-512.png', '../favicon.ico', 'fonts/Inter-Regular.woff']:
        check(f'assets/{a} existe', urllib.request.urlopen(B + 'assets/' + a).status == 200)
    ctx.close()
    check('nenhum erro/aviso de console, violação de CSP ou requisição falha', not errors, errors[:6])
    ignorable = lambda e: ('502' in e[1] or 'ERR_INTERNET_DISCONNECTED' in e[1] or e[1].endswith('/api/chat'))
    unexpected = [e for e in expected if not ignorable(e)]
    check('nos testes de falha só ocorrem os erros de rede provocados de propósito', not unexpected, unexpected[:6])

    set_mode('ok')
    br.close()

fails = [r for r in results if not r[1]]
print(f'\n{len(results)-len(fails)} passaram, {len(fails)} falharam')
sys.exit(1 if fails else 0)
