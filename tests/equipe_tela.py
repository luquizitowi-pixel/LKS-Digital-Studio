"""Equipe da LKS (Atendimento, Criativa e Web) e o modo vitrine: o que o site oferece enquanto a IA está desligada."""
import sys
from playwright.sync_api import sync_playwright
from navegador import B, PNG, check, results, until

OVER = 'document.documentElement.scrollWidth - innerWidth'
VIEW = "document.querySelector('.view.is-active').id"


def open_page(browser, ia, width=390, **options):
    """ia: True ou False troca a resposta do servidor; None usa a de verdade."""
    ctx = browser.new_context(viewport={'width': width, 'height': 844}, **options)
    ctx.set_default_timeout(15000)
    ctx.add_init_script("sessionStorage.setItem('lks-intro-seen', '1')")
    pg = ctx.new_page(); pg.problems, pg.ai = [], []
    pg.on('pageerror', lambda e: pg.problems.append(str(e)))
    pg.on('console', lambda m: pg.problems.append(m.text + ' ' + (m.location or {}).get('url', '')) if m.type == 'error' else None)
    pg.on('request', lambda r: pg.ai.append(r.url) if any(x in r.url for x in ('/api/chat', '/api/builder', '/api/conversa')) else None)
    pg.ia = ia
    ctx.route('https://images.pexels.com/**', lambda r: r.fulfill(content_type='image/png', body=PNG))
    if ia is not None: ctx.route('**/api/publicacao?acao=config', lambda r: r.fulfill(json={'prices': {}, 'enabled': False, 'ia': pg.ia}))
    return pg


def step(pg, name): until(pg, "n => document.querySelector('.eq').dataset.step === n", name, 6)
def project(pg): return pg.evaluate("[...document.querySelectorAll('.eq-page .preview-section')].map(n => n.className)")
def shown(pg, q): return pg.evaluate("q => [...document.querySelectorAll(q)].filter(n => n.offsetParent).length", q)


def walk(pg, name='Padaria Aurora'):
    pg.fill('#eq-name', name); pg.click('.eq-field .btn'); step(pg, 'type')
    pg.click('[data-key=padaria]'); step(pg, 'mood')
    pg.click('[data-key=elegante]'); step(pg, 'model')
    pg.click('.eq-models li:nth-child(2) button'); step(pg, 'parts')


with sync_playwright() as pw:
    b = pw.chromium.launch()

    print('\nVitrine: IA desligada')
    pg = open_page(b, False); pg.goto(B)
    until(pg, "document.documentElement.classList.contains('vitrine')")
    check('a barra do celular troca criar e conta por contato', pg.evaluate("[...document.querySelectorAll('.lks-bar a')].filter(a => a.offsetParent).map(a => a.dataset.nav)") == ['inicio', 'servicos', 'ias', 'contato'])
    until(pg, "(() => { const a = document.querySelector('.lks-bar a[aria-current]').getBoundingClientRect(), b = document.querySelector('.mv-pill').getBoundingClientRect(); return Math.abs(a.left - b.left) < 2 && Math.abs(a.width - b.width) < 2; })()", limit=5)
    check('some o que depende da IA', shown(pg, '.lks-ask, .account-trigger, .main-nav [data-nav="builder"]') == 0)
    check('o convite não promete a IA', pg.inner_text('.mv-demo .btn-primary') == 'Montar meu rascunho' and 'a IA escreve' not in pg.inner_text('.ct-home') and pg.inner_text('#view-inicio .btn-primary >> nth=0') == 'Montar meu rascunho')
    for name in ('builder', 'conta'):
        pg.evaluate("n => { location.hash = n }", name); until(pg, VIEW + " === 'view-ias' && location.hash === '#ias'")
    check('links para criar e para a conta levam à equipe', True)
    check('a conversa com a IA não aparece e a tela diz isso', shown(pg, '#chat, .assistant-card') == 0 and 'ainda não está aberta' in pg.inner_text('.eq-fine') and 'regras prontas' in pg.inner_text('.eq-fine') and 'IA' not in pg.inner_text('#h-ias'))
    pg.evaluate("location.hash = 'inicio'"); pg.click('.mv-demo .btn-primary'); until(pg, VIEW + " === 'view-ias'")
    check('o botão da demonstração abre a equipe', True)
    pg.reload(); check('na volta já abre como vitrine, sem piscar', pg.evaluate("localStorage.getItem('lks-vitrine')") == '1' and pg.is_visible('.eq-talk'))

    print('\nO catálogo na vitrine')
    pg.evaluate("LKS.catalogo.show('folio')"); pg.wait_for_selector('.ct-show .site-hero')
    check('o modelo só oferece o que já funciona', [x.strip() for x in pg.locator('.ct-show .ct-acts button').all_inner_texts()] == ['Quero este modelo'])
    pg.evaluate("location.hash = 'inicio'"); pg.click('text=Quero este modelo'); until(pg, VIEW + " === 'view-ias'"); step(pg, 'name')
    pg.fill('#eq-name', 'Livro & Cia'); pg.click('.eq-field .btn'); step(pg, 'type'); pg.click('[data-key=outro]'); pg.fill('#eq-other', 'Editora'); pg.click('.eq-field:not([hidden]) .btn'); step(pg, 'parts')
    check('testar mantém o modelo escolhido, com o nome e o ramo escritos', 'Fólio' in pg.inner_text('.eq-notes') and 'Editora' in pg.inner_text('.eq-notes') and 'Livro & Cia' in pg.inner_text('.eq-page') and pg.locator('.eq-page .model-folio').count() == 1)
    pg.click('text=Está bom assim'); pg.click('text=Começar de novo'); step(pg, 'name')
    check('começar de novo apaga tudo', pg.evaluate("JSON.parse(localStorage.getItem('lks-equipe')).name") == '' and pg.input_value('#eq-name') == '' and pg.locator('.eq-notes li').count() == 0 and pg.is_visible('.eq-empty'))

    print('\nA equipe trabalhando')
    pg.click('.eq-field .btn'); check('sem nome não avança', pg.get_attribute('.eq', 'data-step') == 'name')
    walk(pg, '<img src=x onerror=alert(1)>')
    check('o nome entra como texto, nunca como código', pg.locator('.eq img[src="x"]').count() == 0 and '<img' in pg.inner_text('.eq-bar'))
    pg.click('.eq-notes button:has-text("Nome")'); step(pg, 'name'); pg.fill('#eq-name', 'Padaria Aurora'); pg.click('.eq-field .btn'); step(pg, 'done')
    check('mudar o nome não perde o resto', 'Padaria Aurora' in pg.inner_text('.eq-page') and pg.locator('.eq-notes li').count() == 5)
    pg.click('.eq-notes button:has-text("Seções")'); step(pg, 'parts')
    check('a corrente mostra quem está com o trabalho', pg.inner_text('.eq-names [aria-current=step] strong') == 'Web' and pg.locator('.eq-link.is-on').count() == 1)
    before = len(project(pg)); pg.click('[data-key=faq]'); more = len(project(pg)); pg.click('[data-key=faq]')
    check('a Web monta e desmonta a seção na hora', more == before + 1 and len(project(pg)) == before)
    pg.click('[data-key=faq]'); pg.reload(); pg.wait_for_selector('.eq-page .site-faq'); check('a equipe lembra de tudo depois de recarregar', 'Padaria Aurora' in pg.inner_text('.eq-page') and pg.get_attribute('.eq', 'data-step') == 'parts')
    pg.click('text=Está bom assim'); pg.click('text=Ver em tela cheia'); check('abre em tela cheia e fecha', pg.locator('.ct-show .site-faq').count() == 1); pg.click('.ct-show [aria-label="Fechar"]'); pg.locator('.ct-show').wait_for(state='detached')
    check('na vitrine nada é enviado para ninguém, e a tela diz por quê', pg.locator('.eq-acts button').all_inner_texts() == ['Ver em tela cheia', 'Começar de novo'] and 'guardado neste aparelho' in pg.inner_text('.eq-help') and 'ainda não abriu' in pg.inner_text('.eq-help'))
    check('nada disso chamou a IA', pg.ai == [], pg.ai)

    print('\nTodos os ramos e tamanhos')
    if pg.get_attribute('.eq', 'data-step') != 'done': step(pg, 'done')
    bad, seen = [], set()
    for key in pg.evaluate("(() => { document.querySelector('.eq-notes button[aria-label^=\"Mudar ramo\"]').click(); return [...document.querySelectorAll('.eq-chips [data-key]')].map(n => n.dataset.key).filter(k => k !== 'outro'); })()"):
        if pg.get_attribute('.eq', 'data-step') != 'type': pg.click('.eq-notes button[aria-label^="Mudar ramo"]')
        pg.click(f'[data-key={key}]'); step(pg, 'model')
        names = pg.locator('.eq-models button').all_inner_texts(); seen.update(names)
        if len(set(names)) != 3 or not project(pg): bad.append((key, names))
    check('cada ramo recebe três modelos e um rascunho', not bad and len(seen) > 20, (bad, len(seen)))
    first = pg.locator('.eq-models button').all_inner_texts(); pg.click('text=Ver outros três'); check('ver outros três troca os modelos', not set(first) & set(pg.locator('.eq-models button').all_inner_texts()))
    for width in (320, 390, 768, 1024, 1440):
        pg.set_viewport_size({'width': width, 'height': 844}); pg.wait_for_timeout(80)
        check(f'{width} px: nada sobra na lateral', pg.evaluate(OVER) <= 0)
    check('nenhum erro no navegador', not pg.problems, pg.problems)

    print('\nQuando a IA é ligada')
    pg.set_viewport_size({'width': 390, 'height': 844}); pg.ia = True; pg.goto(B); until(pg, "!document.documentElement.classList.contains('vitrine')")
    check('tudo volta sozinho', pg.evaluate("[...document.querySelectorAll('.lks-bar a')].filter(a => a.offsetParent).map(a => a.dataset.nav)") == ['inicio', 'servicos', 'builder', 'ias', 'conta'] and pg.inner_text('.mv-demo .btn-primary') == 'Criar meu site' and 'a IA escreve' in pg.inner_text('.ct-home'))
    pg.evaluate("location.hash = 'ias'"); until(pg, VIEW + " === 'view-ias'"); check('a conversa com as três volta', shown(pg, '.assistant-card') == 3 and pg.inner_text('#h-ias') == 'Três IAs. Uma equipe só.' and 'ainda não' not in pg.inner_text('.eq-fine'))
    pg.click('.eq-models li:first-child button'); pg.click('text=Está bom assim')
    check('o rascunho vai para a IA, nunca para o e-mail da equipe', pg.locator('.eq-acts button').all_inner_texts() == ['Enviar para a IA', 'Ver em tela cheia', 'Começar de novo'])
    model = pg.evaluate("JSON.parse(localStorage.getItem('lks-equipe')).model"); mail = []; pg.on('request', lambda q: mail.append(q.url) if '/api/contact' in q.url else None)
    pg.click('text=Enviar para a IA'); until(pg, VIEW + " === 'view-builder'"); pg.wait_for_selector('#builder-preview .site-hero')
    check('a conversa mostra o rascunho e pergunta as cores', 'Quais cores' in pg.inner_text('#bchat-scroll') and pg.evaluate('LKS.estudio.project().title') == 'Padaria Aurora' and pg.evaluate('LKS.estudio.project().contact.address') is None and pg.ai == [], pg.ai)
    until(pg, "(() => { const m = [...document.querySelectorAll('#bchat-scroll .is-ai')].pop().getBoundingClientRect(), s = document.getElementById('bchat-scroll').getBoundingClientRect(); return m.top >= s.top - 2 && m.top < s.bottom - 40; })()", limit=5); check('a pergunta aparece na tela sem precisar rolar', True)
    pg.click('#bchat-options button:text-is("Manter as cores do modelo")'); pg.wait_for_selector('text=Quer mudar alguma coisa nos produtos'); pg.click('text=Deixar assim por enquanto')
    pg.wait_for_selector('.st-store'); check('depois pede nome, telefone com DDD, e-mail e cidade', pg.input_value('#loja-name') == 'Padaria Aurora' and all(pg.is_visible('#loja-' + k) for k in ('phone', 'email', 'city')))
    pg.fill('#loja-phone', '99999'); pg.click('.st-store .is-next'); check('telefone sem DDD não passa', pg.is_visible('#loja-phone-erro') and pg.ai == [])
    pg.fill('#loja-phone', '14999990000'); pg.fill('#loja-email', 'ana@teste.dev'); pg.fill('#loja-city', 'Bauru, SP')
    with pg.expect_request('**/api/builder') as asked: pg.click('.st-store .is-next')
    sent = asked.value.post_data_json; check('a IA recebe o rascunho, as respostas e os contatos', all(x in sent['prompt'] for x in ('Padaria Aurora', 'elegante')) and len(sent['answers']) == 3 and sent['store']['email'] == 'ana@teste.dev', sent)
    pg.wait_for_selector('text=Seu site está pronto!'); done = pg.evaluate('LKS.estudio.project()')
    check('o site da IA mantém o modelo e as cores escolhidas, com os contatos', done['title'] == 'Padaria Aurora' and done['design']['model'] == model and pg.evaluate("m => LKS.projeto.asPalette(LKS.projeto.MODELS.find(x => x.key === m).palette).primary === LKS.estudio.project().design.colors.primary", model) and done['contact']['email'] == 'ana@teste.dev', (done['title'], done['design'].get('model'), done['contact']))
    check('o rascunho continua guardado como versão anterior', pg.evaluate('LKS.estudio.versions().length') == 1)
    pg.click('#bchat-options button:text-is("Publicar no ar")'); until(pg, "[...document.querySelectorAll('.lks-buy')].some(n => n.offsetParent) || !!document.querySelector('.st-tips[open], .pb')")
    check('publicar abre a compra, e nada foi para o e-mail', mail == [], mail)
    check('nenhum erro com a IA ligada', not pg.problems, pg.problems)

    real = open_page(b, None); real.goto(B); real.wait_for_timeout(600)
    check('com a chave no servidor de verdade, não é vitrine', real.evaluate('LKS.vitrine()') is False)
    off = open_page(b, None); off.route('**/api/publicacao?acao=config', lambda r: r.abort()); off.goto(B); off.wait_for_timeout(400)
    check('se a consulta falhar, o site segue como estava', off.evaluate('LKS.vitrine()') is False and off.is_visible('#view-inicio h1'))

    late, held = open_page(b, None), []; late.route('**/api/publicacao?acao=config', lambda r: held.append(r)); late.goto(B); late.evaluate("LKS.catalogo.show('folio')")
    until(late, "!!document.querySelector('.ct-show')"); late.wait_for_timeout(200); held[0].fulfill(json={'ia': False}); until(late, 'LKS.vitrine()'); late.click('text=Usar este modelo'); until(late, VIEW + " === 'view-ias'")
    check('resposta atrasada não perde o modelo escolhido', late.evaluate("JSON.parse(localStorage.getItem('lks-equipe')).model") == 'folio')

    print('\nMovimento')
    run = "document.querySelector('.eq').getAnimations({ subtree: true }).filter(a => a.playState === 'running' && a.effect.getTiming().iterations === Infinity && a.effect.target.closest('.eq-chain')).length"
    move = open_page(b, False); move.goto(B + '#ias'); until(move, run + ' > 0'); n = move.evaluate(run)
    move.evaluate("scrollTo({ top: document.body.scrollHeight, behavior: 'instant' })"); until(move, run + ' === 0'); check('só o elo da vez se move, e para fora da tela', 0 < n <= 6, n)
    calm = open_page(b, False, reduced_motion='reduce'); calm.goto(B + '#ias'); walk(calm); check('quem pediu menos movimento usa tudo parado', calm.evaluate(run) == 0 and calm.locator('.eq-page .preview-section').count() > 3)
    key = open_page(b, False, 1280); key.goto(B + '#ias'); key.focus('#eq-name'); key.keyboard.type('Bar do Zé'); key.keyboard.press('Enter'); step(key, 'type')
    check('dá para usar só com o teclado, e o foco vai para a pergunta', key.evaluate("document.activeElement.textContent") == 'O que você faz?')
    b.close()

print(f'{sum(results)} passaram, {len(results) - sum(results)} falharam')
sys.exit(0 if all(results) else 1)
