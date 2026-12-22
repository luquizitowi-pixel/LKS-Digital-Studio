"""Construtor, prévia, preços e Pix no navegador. Uso: node tests/e2e-servers.js & python3 tests/e2e_construtor.py"""
import base64, json, os, re, subprocess, sys, urllib.request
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


# PNG de 1x1 px, no lugar das fotografias
PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')
IDEA = 'Quero um site para minha padaria em Bauru.'
SHOTS = os.environ.get('E2E_SHOTS')


def shot(pg, name):
    if SHOTS:
        pg.wait_for_timeout(500)
        pg.screenshot(path=f'{SHOTS}/{name}.png')


def question(pg, text):
    pg.wait_for_function("t => { const m = document.querySelectorAll('#bchat-log .msg-ai'); return m.length && m[m.length - 1].textContent.includes(t) && !document.getElementById('bchat-foot').hidden }", arg=text)


def create(pg):
    """Percorre a conversa pulando as perguntas."""
    pg.fill('#builder-prompt', IDEA)
    pg.click('#builder-start')
    for text in ['Qual cor', 'catálogo', 'O que mais', 'Quais contatos']:
        question(pg, text)
        pg.click('#bchat-options button:has-text("Pular")')
    pg.wait_for_selector('#builder-preview .preview-title')


with sync_playwright() as p:
    br = p.chromium.launch()
    errors = []
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, locale='pt-BR')
    ctx.set_default_timeout(10000)
    ctx.route('https://images.pexels.com/**', lambda r: r.fulfill(content_type='image/png', body=PNG))  # o CSP continua valendo
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.goto(B + '#builder')
    pg.click('#intro-skip')

    print('\nConstrutor')
    check('botão bloqueado sem descrição', pg.is_disabled('#builder-start'))
    sent = []
    pg.on('request', lambda q: sent.append(q.post_data_json) if q.url.endswith('/api/builder') else None)
    pg.fill('#builder-prompt', IDEA)
    pg.click('#builder-start')
    question(pg, 'Qual cor')
    r = pg.evaluate("(() => { const b = document.getElementById('builder-chat').getBoundingClientRect(); return [b.x, b.y, b.width, b.height] })()")
    check('conversa abre em tela cheia', r == [0, 0, 390, 844], r)
    check('a ideia do cliente aparece na conversa', IDEA in pg.inner_text('#bchat-log'))
    shot(pg, '1-pergunta')
    pg.fill('#bchat-input', 'Azul bem escuro'); pg.keyboard.press('Enter')
    question(pg, 'catálogo')
    pg.click('#bchat-options button:has-text("Sim")')
    question(pg, 'O que mais')
    pg.click('#bchat-options button:has-text("Sobre nós")'); pg.click('#bchat-options button:has-text("Galeria")')
    shot(pg, '2-opcoes')
    pg.click('#bchat-options button:has-text("Continuar")')
    question(pg, 'Quais contatos')
    pg.fill('#bchat-input', 'Whats (14) 99999-0000, Rua das Flores, 10. Seg a sáb 6h às 20h, insta @padarianova'); pg.keyboard.press('Enter')
    pg.wait_for_selector('#builder-preview .preview-title')
    got = [a['answer'] for a in sent[-1]['answers']]
    check('respostas digitadas, por botão e múltiplas vão para a IA', got[:3] == ['Azul bem escuro', 'Sim', 'Sobre nós, Galeria'], got)
    check('gera e mostra a prévia', pg.inner_text('.preview-title') == 'Site de teste' and pg.locator('.preview-section').count() == 4)
    check('identidade e catálogo aparecem no site', pg.evaluate("getComputedStyle(document.getElementById('builder-preview')).backgroundColor") == 'rgb(251, 245, 234)' and pg.locator('.preview-catalog .site-tile').count() == 2)
    check('a IA explica a identidade escolhida', 'pão saindo do forno' in pg.inner_text('#bchat-log'))
    pg.wait_for_function("document.querySelectorAll('#builder-preview img.site-photo').length === 3")
    check('fotografias entram no lugar das ilustrações, com crédito', pg.evaluate("[...document.querySelectorAll('#builder-preview img')].every(i => i.naturalWidth > 0)") and 'Pexels' in pg.inner_text('.site-credit'))
    check('botão do site chama no WhatsApp do cliente', pg.get_attribute('.site-hero .site-button', 'href') == 'https://wa.me/5514999990000')
    contacts = pg.inner_text('.site-contact')
    check('mostra endereço, horário e Instagram informados', all(v in contacts for v in ['(14) 99999-0000', 'Rua das Flores, 10', '6h às 20h', '@padarianova']) and '3333' not in contacts, contacts)
    check('perguntas frequentes aparecem', 'Fazem encomendas?' in pg.inner_text('.site-faq'))
    pg.wait_for_timeout(900)
    before = pg.evaluate("document.querySelector('.preview-catalog').getBoundingClientRect().top")
    pg.click('.site-nav button:has-text("Catálogo")'); pg.wait_for_timeout(900)
    after = pg.evaluate("document.querySelector('.preview-catalog').getBoundingClientRect().top")
    check('menu do site criado leva à seção', after < before and pg.url.endswith('#builder'), (before, after))
    shot(pg, '3-site')
    pg.go_back()
    check('voltar do celular fecha a conversa sem sair da página', not pg.is_visible('#builder-chat') and pg.url.endswith('#builder'))
    pg.click('#builder-resume')
    check('"Voltar para a conversa" mantém o site criado', pg.is_visible('.preview-title'))
    pg.click('#bchat-close'); pg.wait_for_timeout(200); pg.click('#builder-resume')
    pg.click('[data-a="fotos"]')
    check('lista todos os espaços de foto', pg.locator('.lks-photos li').count() == 3)
    pg.set_input_files('.lks-photos li:first-child input', {'name': 'minha.png', 'mimeType': 'image/png', 'buffer': PNG})
    pg.wait_for_selector('.lks-photos [role="status"]:has-text("Foto trocada: Capa")')
    check('a foto do cliente entra na capa sem sair do aparelho', pg.get_attribute('.site-hero img', 'src').startswith('data:image/jpeg'))
    pg.set_input_files('.lks-photos li:first-child input', {'name': 'x.png', 'mimeType': 'image/png', 'buffer': b'nada'})
    pg.wait_for_selector('.lks-photos [role="status"]:has-text("Não foi possível abrir")')
    check('arquivo inválido mantém a foto anterior', pg.get_attribute('.site-hero img', 'src').startswith('data:image/jpeg'))
    pg.click('[data-a="editar"]')
    pg.fill('.preview-title', 'Padaria Nova')
    pg.click('[data-a="editar"]')
    check('edição manual é salva e contada', pg.inner_text('.preview-title') == 'Padaria Nova' and '4 restantes' in pg.inner_text('[data-a="editar"]'))

    print('\nPreços e Pix')
    pg.click('[data-a="publicar"]')
    plans = pg.inner_text('.lks-plans')
    shot(pg, '4-publicar')
    check('mostra os três preços oficiais', all(v in plans for v in ['R$ 29,90', 'R$ 12,00 por mês', 'R$ 79,90 por ano', 'com a publicação incluída']), plans)
    old = re.search(r'19,90|24,90|49,90|69,80|109,80|R\$ 5(?!\d)', plans)
    check('nenhum preço antigo na tela', not old, plans)
    for option, value, label in [('publicar', '41.90', 'R$ 41,90'), ('dominio', '79.90', 'R$ 79,90'), ('mes', '12.00', 'R$ 12,00')]:
        button = f'[data-opcao="{option}"]'
        text = pg.inner_text(button)
        pg.click(button)
        code = pg.input_value('.lks-pix textarea')
        check(f'{option}: botão, pedido e código Pix cobram {label}',
              label in text and label in pg.inner_text('.lks-pix h3') and pix_fields(code)['54'] == value, (text, code))
        check(f'{option}: código Pix íntegro (CRC) e com QR', crc(code[:-4]) == code[-4:] and pg.evaluate("document.querySelector('.lks-pix canvas').width") > 100, code)
    pg.click('.lks-pix button:has-text("Já paguei")')
    message = pg.input_value('#f-message')
    check('ir ao formulário fecha a tela cheia', not pg.is_visible('#builder-chat') and pg.is_visible('#view-contato h1'))
    check('"Já paguei" leva pedido e valor ao formulário', 'Mensalidade (R$ 12,00)' in message and 'Padaria Nova' in message, message)
    check('a equipe recebe a identidade visual para publicar igual', 'Identidade: Nature & Organic; cores #4b2e20' in message, message)
    check('a equipe recebe contatos e fotos usadas', 'WhatsApp: (14) 99999-0000' in message and '(Pexels)' in message and 'Fotos próprias do cliente: Capa' in message, message)

    pg.evaluate("localStorage.setItem('lksEdicoes', '5')")
    pg.goto(B + '#builder'); pg.reload()
    create(pg)
    pg.click('[data-a="editar"]')
    check('fim das edições grátis cita a hospedagem de R$ 12,00', 'R$ 12,00 por mês' in pg.input_value('#f-message'), pg.input_value('#f-message'))
    check('nenhum erro de console', not errors, errors)

    print('\nErro da IA')
    pg.close(); pg = ctx.new_page()
    pg.set_extra_http_headers({'x-real-ip': '203.0.113.9'})  # outro visitante: não herda o limite por minuto
    urllib.request.urlopen(MODE + 'bad-questions').read()
    pg.goto(B + '#builder'); pg.click('#intro-skip')
    pg.fill('#builder-prompt', IDEA); pg.click('#builder-start')
    question(pg, 'Deseja alguma cor')
    colors = pg.locator('#bchat-options button').all_inner_texts()
    check('sem perguntas da IA, usa as perguntas padrão com cores sorteadas', 'Pode escolher por mim' in colors and len(colors) >= 4, colors)
    check('para padaria, só sugere cores que combinam', not re.search('preto|vermelho|roxo', ' '.join(colors), re.I), colors)
    urllib.request.urlopen(MODE + 'fail').read()
    pg.locator('#bchat-options button').first.click()
    for text in ['sensação', 'catálogo', 'mais alguma coisa', 'Quais contatos']:
        question(pg, text); pg.click('#bchat-options button:has-text("Pular")')
    pg.wait_for_selector('#bchat-options button:has-text("Tentar de novo")')
    check('falha ao criar mostra aviso', 'Não foi possível gerar' in pg.inner_text('#bchat-log'))
    urllib.request.urlopen(MODE + 'ok').read()
    pg.click('#bchat-options button:has-text("Tentar de novo")')
    pg.wait_for_selector('#builder-preview .preview-title')
    check('"Tentar de novo" cria o site sem repetir as perguntas', pg.locator('.preview-section').count() == 3)
    print('\nIdentidades visuais')
    projects = json.loads(subprocess.check_output(['node', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures-design.js')]))
    pg.close(); problems = []; looks = set()
    for width in (360, 1180):
        page = br.new_context(viewport={'width': width, 'height': 800}, reduced_motion='reduce').new_page()
        page.on('console', lambda m: problems.append(m.text) if m.type in ('error', 'warning') else None)
        page.on('pageerror', lambda e: problems.append(str(e)))
        page.goto(B)
        for project in projects:
            found = page.evaluate("""async p => {
                const site = document.getElementById('builder-preview');
                site.hidden = false; site.style.margin = 0; document.body.replaceChildren(site);
                LKS.site.render(site, p); await document.fonts.ready;
                const wide = [...site.querySelectorAll('h2,h3,p,li,button')].filter(e => !e.closest('.layout-carousel .site-tiles, .site-nav') &&
                    (e.getBoundingClientRect().right > innerWidth + 1 || e.getBoundingClientRect().left < -1)).map(e => e.textContent.slice(0, 40));
                return { ok: LKS.site.valid(p.design), scroll: document.documentElement.scrollWidth > innerWidth, wide, look: site.className };
            }""", project)
            looks.add(found['look'])
            if not found['ok'] or found['scroll'] or found['wide']: problems.append((width, project['title'], found))
    check(f'{len(projects)} identidades sorteadas cabem no celular e no computador, sem erros', not problems, problems[:3])
    check('as identidades são diferentes entre si', len(looks) >= len(projects) * 0.95, len(looks))
    br.close()

print(f'\n{sum(results)} passaram, {len(results) - sum(results)} falharam')
sys.exit(0 if all(results) else 1)
