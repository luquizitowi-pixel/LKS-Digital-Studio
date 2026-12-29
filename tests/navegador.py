"""Funções comuns dos testes do construtor no navegador."""
import base64, os, time
import pronto  # noqa: F401 (espera o site terminar de ligar)

OFFSET = int(os.environ.get('E2E_OFFSET', '0'))
B = f'http://localhost:{3200 + OFFSET}/'
MODE = f'http://localhost:{4211 + OFFSET}/'
results = []


def check(name, cond, detail=''):
    results.append(bool(cond))
    print(('  ok   ' if cond else '  FALHA'), name, ('— ' + str(detail)) if (detail and not cond) else '')


# PNG de 1x1 px, no lugar das fotografias
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')
IDEA = 'Quero um site para minha padaria em Bauru.'
SHOTS = os.environ.get('E2E_SHOTS')
AXE = os.environ.get('E2E_AXE')  # caminho do axe.min.js: confere a acessibilidade de cada tela fotografada


def acessivel(pg, name):
    pg.wait_for_timeout(400)
    pg.evaluate(open(AXE, encoding='utf-8').read())
    bad = pg.evaluate("() => axe.run(document, {runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']}).then(r => r.violations.map(v => v.id + ' (' + v.nodes.length + '): ' + v.nodes.slice(0, 3).map(n => n.target + ' ' + (n.any[0] || {message: ''}).message).join(' | ')))")
    check(f'acessibilidade: {name}', not bad, '; '.join(bad)[:600])


def shot(pg, name):
    if AXE: acessivel(pg, name)
    if SHOTS:
        pg.wait_for_timeout(500)
        pg.screenshot(path=f'{SHOTS}/{name}.png')


def until(pg, js, arg=None, limit=10):
    """Espera a condição ficar verdadeira. O wait_for_function do Playwright às vezes esbarra na CSP do site."""
    end = time.time() + limit
    while not pg.evaluate(js, arg):
        if time.time() > end: raise AssertionError('não aconteceu: ' + js[:160])
        time.sleep(0.05)


def question(pg, text):
    until(pg, "t => { const m = document.querySelectorAll('.st-log .is-ai'); return m.length && m[m.length - 1].textContent.includes(t) && document.querySelector('#bchat-options button') }", text)


def store(pg, name='', phone='(14) 99999-0000', email='', city='Bauru, SP', address='', instagram='', hours=''):
    """Preenche os dados da loja, sempre a última etapa antes de criar."""
    pg.wait_for_selector('#loja-phone')
    for field, value in dict(name=name, phone=phone, email=email, city=city, address=address).items(): pg.fill(f'#loja-{field}', value)
    if instagram or hours:
        pg.click('.st-store-more summary'); pg.fill('#loja-instagram', instagram); pg.fill('#loja-hours', hours)
    pg.click('.st-store button[type=submit]')


def create(pg):
    """Percorre a conversa pulando as perguntas."""
    pg.fill('#builder-prompt', IDEA)
    pg.click('#builder-start')
    for text in ['Qual cor', 'catálogo', 'O que mais']:
        question(pg, text)
        pg.click('#bchat-options button:has-text("Pular")')
    store(pg)
    pg.wait_for_selector('#builder-preview .preview-title')
