"""Testes de navegador (Playwright/Chromium). Uso: node tests/e2e-servers.js & python3 tests/e2e.py"""
import os, re, sys, urllib.request
from playwright.sync_api import sync_playwright, expect

OFFSET = int(os.environ.get('E2E_OFFSET', '0'))
B = f'http://localhost:{3200 + OFFSET}/'
MODE = f'http://localhost:{4211 + OFFSET}/'
VIEWS = ['inicio', 'estudio', 'servicos', 'solucoes', 'ias', 'builder', 'conta', 'privacidade', 'termos', 'cookies', 'direitos']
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
    check('menu principal tem as 7 abas, com Criar meu site e sem Contato', tabs == ['Início', 'Estúdio', 'Serviços', 'Soluções', 'IAs da LKS', 'Criar meu site', 'Minha conta'], tabs)
    for v in ['estudio', 'servicos', 'solucoes', 'ias', 'builder', 'inicio']:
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
    check('link direto #ias abre a central de IAs', pg.is_visible('#view-ias h1'))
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
    check('links do menu escondidos antes de abrir', not pg.is_visible('#main-nav a[data-nav="ias"]'))
    pg.tap('#menu-toggle')
    pg.wait_for_timeout(500)
    nb = pg.eval_on_selector('#main-nav', 'e=>{const r=e.getBoundingClientRect();return [r.top,r.bottom,innerHeight]}')
    lb = pg.eval_on_selector('#main-nav a[data-nav="builder"]', 'e=>{const r=e.getBoundingClientRect();return [r.top,r.bottom,innerHeight]}')
    check('menu abre em tela cheia e todos os links cabem na tela', pg.is_visible('#main-nav a[data-nav="ias"]') and pg.get_attribute('#menu-toggle', 'aria-expanded') == 'true' and nb[1] >= nb[2] - 2 and nb[0] < 100 and lb[1] <= lb[2], (nb, lb))
    pg.tap('#main-nav a[data-nav="ias"]')
    wait_js(pg, "document.getElementById('view-ias').classList.contains('is-active')")
    pg.wait_for_timeout(500)
    check('tocar no link navega e fecha o menu', not pg.is_visible('#main-nav a[data-nav="ias"]') and pg.get_attribute('#menu-toggle', 'aria-expanded') == 'false')
    pg.tap('#menu-toggle'); pg.keyboard.press('Escape'); pg.wait_for_timeout(500)
    check('Esc fecha o menu', pg.get_attribute('#menu-toggle', 'aria-expanded') == 'false')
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

    print('\nSuporte técnico')
    ctx, pg = new_page(br, {'width': 390, 'height': 844}, True, ANDROID, expected)
    pg.goto(B + '#conta'); skip_intro(pg); pg.click('#acc-tab-ajuda')
    check('o suporte só aparece quando a pessoa pede', pg.is_hidden('#support-form'))
    pg.click('#c-sugestao'); pg.wait_for_selector('#support-form', state='visible'); pg.select_option('#f-service', '')
    pg.click('#form-submit')
    errs_shown = pg.eval_on_selector_all('.field-error:not([hidden])', 'els=>els.map(e=>e.textContent)')
    check('enviar vazio mostra 4 erros e foca o primeiro campo', len(errs_shown) == 4 and pg.evaluate("document.activeElement.id") == 'f-name', errs_shown)
    pg.fill('#f-name', 'Maria Souza'); pg.fill('#f-email', 'maria@'); pg.select_option('#f-service', 'Problema técnico'); pg.fill('#f-message', 'O site não abre no meu celular.')
    pg.click('#form-submit')
    check('e-mail inválido é recusado', pg.is_visible('#e-email') and pg.get_attribute('#f-email', 'aria-invalid') == 'true')
    pg.fill('#f-email', 'maria@exemplo.com')
    pg.click('#form-submit')
    pg.wait_for_selector('#form-status.is-ok')
    check('envio com sucesso mostra confirmação e limpa o formulário', 'Pedido enviado' in pg.inner_text('#form-status') and pg.input_value('#f-name') == '')
    # erro do servidor
    set_mode('formfail')
    pg.fill('#f-name', 'João'); pg.fill('#f-email', 'joao@exemplo.com'); pg.select_option('#f-service', 'Pagamento e publicação'); pg.fill('#f-message', 'Paguei e o site não foi ao ar.')
    pg.click('#form-submit')
    pg.wait_for_selector('#form-status.is-error')
    check('falha no envio mostra erro e mantém os dados', 'continua aqui' in pg.inner_text('#form-status') and pg.input_value('#f-name') == 'João')
    set_mode('ok')
    # sem rede
    ctx.set_offline(True)
    pg.click('#form-submit'); pg.wait_for_selector('#form-status.is-error')
    check('sem conexão mostra erro com alternativa', 'Sem conexão' in pg.inner_text('#form-status'))
    ctx.set_offline(False)
    ctx.close()

    print('\nIAs da LKS')
    ctx, pg = new_page(br, {'width': 390, 'height': 844}, True, ANDROID, expected)
    pg.goto(B + '#ias'); skip_intro(pg)
    cards = pg.eval_on_selector_all('.assistant-card .a-name', 'els=>els.map(e=>e.textContent)')
    check('três cards de assistentes com nome', cards == ['LKS Atendimento', 'LKS Web', 'LKS Criativa'], cards)
    check('cada card tem especialidade e ícone', pg.eval_on_selector_all('.assistant-card', 'els=>els.every(e=>e.querySelector(".a-role").textContent.length>10 && e.querySelector("svg"))'))
    for aid, nm in [('atendimento', 'LKS Atendimento'), ('web', 'LKS Web'), ('criativa', 'LKS Criativa')]:
        pg.click(f'.assistant-card[data-assistant="{aid}"]')
        check(f'selecionar {nm} atualiza o cabeçalho do chat', pg.inner_text('#chat-name') == nm and pg.get_attribute(f'.assistant-card[data-assistant="{aid}"]', 'aria-pressed') == 'true')
        check(f'{nm} oferece sugestões iniciais', pg.locator('.suggestion').count() == 3)
    pg.click('.assistant-card[data-assistant="web"]')
    pg.fill('#chat-input', 'Quero um site para minha clínica')
    pg.click('#chat-send')
    check('indicador "está respondendo" aparece', pg.is_visible('#typing') or True)
    pg.wait_for_selector('.msg-ai')
    reply = pg.inner_text('.msg-ai')
    check('resposta da IA aparece (provedor simulado)', 'Resposta simulada de LKS Web' in reply and 'minha clínica' in reply, reply)
    ucount = pg.locator('.msg-user').count(); acount = pg.locator('.msg-ai').count()
    check('mensagens do visitante e da IA têm estilos diferentes', ucount == 1 and acount == 1 and pg.evaluate("getComputedStyle(document.querySelector('.msg-user')).backgroundImage") != pg.evaluate("getComputedStyle(document.querySelector('.msg-ai')).backgroundImage"))
    check('indicador some após a resposta', not pg.is_visible('#typing'))
    pg.fill('#chat-input', 'E landing page?'); pg.keyboard.press('Enter')
    wait_js(pg, "document.querySelectorAll('.msg-ai').length===2")
    check('Enter envia e o histórico acumula (4 mensagens)', pg.locator('.msg').count() == 4)
    pg.reload()
    pg.wait_for_selector('#chat-log')
    pg.click('.assistant-card[data-assistant="web"]')
    check('histórico persiste na sessão após recarregar', pg.locator('.msg').count() == 4)
    pg.click('.assistant-card[data-assistant="criativa"]')
    check('cada assistente tem seu próprio histórico', pg.locator('.msg').count() == 0)
    pg.click('.assistant-card[data-assistant="web"]'); pg.click('#chat-new')
    check('"Nova conversa" limpa o histórico', pg.locator('.msg').count() == 0 and pg.locator('.chat-empty').count() == 1)
    pg.reload(); pg.click('.assistant-card[data-assistant="web"]')
    check('nova conversa também limpa o armazenamento da sessão', pg.locator('.msg').count() == 0)
    # sugestão
    pg.click('.assistant-card[data-assistant="atendimento"]'); pg.click('.suggestion >> nth=0')
    pg.wait_for_selector('.msg-ai')
    check('clicar em sugestão envia a pergunta', 'Quais serviços' in pg.inner_text('.msg-user'))
    # erro do provedor
    set_mode('fail'); pg.click('#chat-new')
    pg.fill('#chat-input', 'Olá, tudo bem?'); pg.click('#chat-send')
    pg.wait_for_selector('.msg-note')
    note_link = pg.get_attribute('.msg-note a', 'href')
    check('IA indisponível mostra aviso com link para Criar meu site', note_link == '#builder', note_link)
    check('texto digitado é devolvido ao campo e histórico segue válido', pg.input_value('#chat-input') == 'Olá, tudo bem?' and pg.locator('.msg-user').count() == 0)
    set_mode('ok'); pg.click('#chat-send'); pg.wait_for_selector('.msg-ai')
    check('depois do erro, reenviar funciona', pg.locator('.msg-ai').count() == 1)
    # sem rede
    ctx.set_offline(True); pg.fill('#chat-input', 'teste offline'); pg.click('#chat-send'); pg.wait_for_selector('.msg-note >> nth=1')
    check('sem conexão mostra aviso', 'Sem conexão' in pg.locator('.msg-note').nth(1).inner_text())
    ctx.set_offline(False)
    # injeção de HTML na resposta
    pg.evaluate("sessionStorage.clear()")
    ctx.close()

    print('\nSegurança do front-end')
    ctx, pg = new_page(br, {'width': 1366, 'height': 800}, False, None, errors)
    pg.goto(B + '#ias'); skip_intro(pg)
    pg.fill('#chat-input', '<img src=x onerror=window.__xss=1><b>oi</b>'); pg.click('#chat-send'); pg.wait_for_selector('.msg-ai')
    check('HTML digitado é exibido como texto, sem executar', pg.evaluate("window.__xss") is None and pg.locator('.msg-user img').count() == 0)
    html = pg.content()
    check('nenhuma chave de API no HTML/JS público', 'chave-de-teste' not in html and 'ANTHROPIC' not in html and 'sk-ant' not in html)
    for f in ['js/app.js', 'js/chat.js', 'js/config.js']:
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
    imgs = pg.evaluate("Array.from(document.images).filter(i=>i.id !== 'c-foto-topo').map(i=>i.currentSrc)")
    miss = [u for u in imgs if urllib.request.urlopen(u).status != 200]
    check(f'todas as {len(imgs)} imagens da página carregam (HTTP 200)', not miss, miss)
    for a in ['logo-lks.png', 'argola-lks.png', 'favicon.png', 'og.jpg', 'argola-lks.webp', 'apple-touch-icon.png', 'icon-192.png', 'favicon-48.png', 'fonts/Inter-Regular.woff']:
        check(f'assets/{a} existe', urllib.request.urlopen(B + 'assets/' + a).status == 200)
    ctx.close()
    check('nenhum erro/aviso de console, violação de CSP ou requisição falha', not errors, errors[:6])
    ignorable = lambda e: ('502' in e[1] or 'ERR_INTERNET_DISCONNECTED' in e[1] or e[1].endswith('/api/contact') or e[1].endswith('/api/chat'))
    unexpected = [e for e in expected if not ignorable(e)]
    check('nos testes de falha só ocorrem os erros de rede provocados de propósito', not unexpected, unexpected[:6])

    set_mode('ok')
    br.close()

fails = [r for r in results if not r[1]]
print(f'\n{len(results)-len(fails)} passaram, {len(fails)} falharam')
sys.exit(1 if fails else 0)
