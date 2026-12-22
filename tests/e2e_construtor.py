"""Construtor, prévia, preços e Pix no navegador. Uso: node tests/e2e-servers.js & python3 tests/e2e_construtor.py"""
import os, re, sys, urllib.request
from playwright.sync_api import sync_playwright

OFFSET = int(os.environ.get('E2E_OFFSET', '0'))
B = f'http://localhost:{3200 + OFFSET}/'
MODE = f'http://localhost:{4211 + OFFSET}/'
results = []


def check(name, cond, detail=''):
    results.append(bool(cond))
    print(('  ok   ' if cond else '  FALHA'), name, ('— ' + str(detail)) if (detail and not cond) else '')


def crc(payload):
    c = 0xFFFF
    for byte in payload.encode():
        c ^= byte << 8
        for _ in range(8):
            c = ((c << 1) ^ 0x1021 if c & 0x8000 else c << 1) & 0xFFFF
    return f'{c:04X}'


def pix_fields(code):
    out, i = {}, 0
    while i < len(code):
        size = int(code[i + 2:i + 4])
        out[code[i:i + 2]] = code[i + 4:i + 4 + size]
        i += 4 + size
    return out


with sync_playwright() as p:
    br = p.chromium.launch()
    errors = []
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, locale='pt-BR')
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.goto(B + '#builder')
    pg.click('#intro-skip')

    print('\nConstrutor')
    check('botão bloqueado sem descrição', pg.is_disabled('#builder-start'))
    pg.fill('#builder-prompt', 'Quero um site para minha padaria em Bauru.')
    pg.click('#builder-start')
    pg.wait_for_selector('#builder-preview .preview-title')
    check('gera e mostra a prévia', pg.inner_text('.preview-title') == 'Site de teste' and pg.locator('.preview-section').count() == 1)
    pg.click('[data-a="editar"]')
    pg.fill('.preview-title', 'Padaria Nova')
    pg.click('[data-a="editar"]')
    check('edição manual é salva e contada', pg.inner_text('.preview-title') == 'Padaria Nova' and '4 restantes' in pg.inner_text('[data-a="editar"]'))

    print('\nPreços e Pix')
    pg.click('[data-a="publicar"]')
    plans = pg.inner_text('.lks-plans')
    check('mostra os três preços oficiais', all(v in plans for v in ['R$ 29,90', 'R$ 12,00 por mês', 'R$ 79,90 por ano']), plans)
    old = re.search(r'19,90|24,90|49,90|69,80|R\$ 5(?!\d)', plans)
    check('nenhum preço antigo na tela', not old, plans)
    for option, value, label in [('publicar', '41.90', 'R$ 41,90'), ('dominio', '109.80', 'R$ 109,80'), ('mes', '12.00', 'R$ 12,00')]:
        button = f'[data-opcao="{option}"]'
        text = pg.inner_text(button)
        pg.click(button)
        code = pg.input_value('.lks-pix textarea')
        check(f'{option}: botão, pedido e código Pix cobram {label}',
              label in text and label in pg.inner_text('.lks-pix h3') and pix_fields(code)['54'] == value, (text, code))
        check(f'{option}: código Pix íntegro (CRC) e com QR', crc(code[:-4]) == code[-4:] and pg.evaluate("document.querySelector('.lks-pix canvas').width") > 100, code)
    pg.click('.lks-pix button:has-text("Já paguei")')
    message = pg.input_value('#f-message')
    check('"Já paguei" leva pedido e valor ao formulário', 'Mensalidade (R$ 12,00)' in message and 'Padaria Nova' in message, message)

    pg.evaluate("localStorage.setItem('lksEdicoes', '5')")
    pg.goto(B + '#builder'); pg.reload()
    pg.fill('#builder-prompt', 'Quero um site para minha padaria em Bauru.')
    pg.click('#builder-start')
    pg.wait_for_selector('#builder-preview .preview-title')
    pg.click('[data-a="editar"]')
    check('fim das edições grátis cita a hospedagem de R$ 12,00', 'R$ 12,00 por mês' in pg.input_value('#f-message'), pg.input_value('#f-message'))
    check('nenhum erro de console', not errors, errors)

    print('\nErro da IA')
    urllib.request.urlopen(MODE + 'fail').read()
    pg.goto(B + '#builder'); pg.reload()
    pg.fill('#builder-prompt', 'Quero um site para minha padaria em Bauru.')
    pg.click('#builder-start')
    pg.wait_for_selector('#builder-start:not([disabled])')
    check('falha mostra aviso e libera nova tentativa', 'Não foi possível gerar' in pg.inner_text('#builder-status') and pg.is_enabled('#builder-start'))
    urllib.request.urlopen(MODE + 'ok').read()
    br.close()

print(f'\n{sum(results)} passaram, {len(results) - sum(results)} falharam')
sys.exit(0 if all(results) else 1)
