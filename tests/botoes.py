"""Toca em todos os botões e links do site pronto (o mesmo HTML que vai ao ar) e confere que cada um faz alguma coisa."""
import sys, urllib.parse
from playwright.sync_api import sync_playwright
from navegador import B, check, results

CONTACTS = {
    'WhatsApp': {'whatsapp': '14999990000'}, 'só telefone fixo': {'phone': '1433334444'}, 'só e-mail': {'email': 'loja@exemplo.com'}, 'nenhum contato': {},
    'todos': {'whatsapp': '14999990000', 'phone': '1433334444', 'email': 'loja@exemplo.com', 'address': 'Rua A, 5, Bauru', 'instagram': 'loja', 'facebook': 'loja', 'tiktok': 'loja', 'youtube': 'loja', 'hours': '8h às 18h'},
}
MAKE = """async o => {
  const P = LKS.projeto, kinds = Object.keys(P.SECTIONS), pages = o.pages ? ['Início', 'Mais'] : [];
  const sections = kinds.map((type, i) => Object.assign(P.newSection(type), { type, heading: 'Seção ' + type, body: 'Texto', page: o.pages && i > 4 ? 1 : 0 },
    ['catalog', 'features', 'steps', 'gallery', 'team'].includes(type) ? { items: ['Pão & Cia', 'Bolo'], details: ['Descrição', ''] } : {},
    type === 'prices' ? { offers: [{ name: 'Café', price: 'R$ 5,00', note: '' }] } : {}, type === 'form' ? { fields: ['Nome', 'Mensagem'] } : {},
    type === 'video' ? { video: 'https://youtu.be/dQw4w9WgXcQ' } : {}, type === 'faq' ? { faq: [{ q: 'Abre?', a: 'Sim' }] } : {}));
  return LKS.arquivo.html(P.clean({ title: 'Loja', tagline: 'Olá', design: { style: 'organic', header: o.header, motion: 'still', seed: 7, colors: { primary: '#7a3b12', secondary: '#a65e2e', accent: '#d79a2b', background: '#fffaf2', surface: '#f4e6cf' } }, contact: o.contact, pages, sections }));
}"""
# O que mudou na tela depois do toque: página aberta, rolagem, menu ou janela nova
STATE = "() => JSON.stringify([window.opened, Math.round(scrollY), [...document.querySelectorAll('[data-section]')].map(e => e.hidden), location.hash])"

with sync_playwright() as pw:
    b = pw.chromium.launch()
    maker = b.new_page(); maker.goto(B)
    pg = b.new_page(viewport={'width': 390, 'height': 700}, reduced_motion='reduce'); errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.route('http://site.teste/', lambda r: r.fulfill(body=html, content_type='text/html; charset=utf-8'))
    for name, contact in CONTACTS.items():
        for pages, header in ((False, 'left'), (True, 'minimal')):
            html = maker.evaluate(MAKE, {'contact': contact, 'pages': pages, 'header': header})
            pg.goto('http://site.teste/')
            pg.evaluate("window.opened = []; window.open = u => { opened.push(u) }")
            dead, total = [], pg.locator('button').count()
            for i in range(total):
                button = pg.locator('button').nth(i)
                if not button.is_visible():
                    menu = pg.locator('.site-menu summary'); page = button.evaluate("e => e.closest('[data-page]') && e.closest('[data-page]').dataset.page")
                    if menu.count() and button.evaluate("e => !!e.closest('.site-menu')"): menu.click()
                    elif page is not None: pg.evaluate("p => { location.hash = 'pagina-' + (Number(p) + 1) }", page); button.wait_for(state='visible')
                form = button.evaluate("e => !!e.closest('form')")
                if form: pg.fill('.site-form [name=Nome]', 'Ana'); pg.fill('.site-form [name=Mensagem]', 'Quero & preciso')
                # começa longe do destino, para a rolagem aparecer
                button.scroll_into_view_if_needed(); before = pg.evaluate(STATE)
                if button.is_disabled(): dead.append('desligado: ' + button.inner_text()); continue
                current = button.get_attribute('aria-current')
                button.click(); pg.wait_for_timeout(30)
                if pg.evaluate(STATE) == before and not current: dead.append(button.inner_text())
                if form:
                    sent = urllib.parse.unquote(pg.evaluate('opened.at(-1)'))
                    if 'Nome: Ana' not in sent or 'Quero & preciso' not in sent: dead.append('formulário sem o texto: ' + sent)
            links = pg.eval_on_selector_all('a', 'all => all.map(a => [a.textContent, a.getAttribute("href") || ""])')
            good = ('https://wa.me/5514999990000', 'tel:+551433334444', 'mailto:loja@exemplo.com', 'https://www.google.com/maps/', 'https://www.instagram.com/loja/', 'https://www.facebook.com/loja', 'https://www.tiktok.com/@loja', 'https://www.youtube.com/@loja', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'https://waze.com/ul?q=Rua%20A', 'https://www.pexels.com')
            dead += [f'{t}: {h}' for t, h in links if not h.startswith(good)]
            asks = [urllib.parse.unquote(h) for t, h in links if t in ('Tenho interesse', 'Ligar para pedir')]
            named = all(any(n in h for h in asks) for n in ('Pão & Cia', 'Bolo', 'Café')) if 'whatsapp' in contact or 'email' in contact else len(asks) == (3 if contact else 0)
            check(f'{name}, {"páginas" if pages else "página única"}: {total} botões e {len(links)} links funcionam', total + len(links) > 3 and not dead, dead)
            check(f'{name}: cada produto e preço tem o próprio contato', named, asks)
            check(f'{name}: como chegar {"abre o mapa" if "address" in contact else "não aparece sem endereço"}', pg.locator('.preview-place').count() == ('address' in contact))
            text = pg.content()
            check(f'{name}: formulário {"funciona" if "whatsapp" in contact or "email" in contact else "não aparece sem destino"}, sem aviso interno', (pg.locator('.site-form').count() == 1) == ('whatsapp' in contact or 'email' in contact) and 'Cadastre um WhatsApp' not in text)
    pg.route('https://www.youtube-nocookie.com/**', lambda r: r.fulfill(body='<!doctype html><title>player</title>', content_type='text/html'))
    pg.click('.site-play', force=True) if pg.locator('.site-play').is_visible() else pg.evaluate("document.querySelector('.site-play').click()")
    check('vídeo toca na própria página só depois do toque', pg.locator('.site-video iframe').get_attribute('src') == 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0' and pg.locator('.site-play').count() == 0)
    check('nenhum erro no site', not errors, errors)
    b.close()
print(f'{sum(results)} passaram, {len(results) - sum(results)} falharam')
sys.exit(0 if all(results) else 1)
