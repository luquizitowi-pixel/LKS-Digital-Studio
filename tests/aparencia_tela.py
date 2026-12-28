"""Minha conta sem login: aparência (cores, texto, animação, abertura), nome, rascunho e a leitura do tema claro em todas as abas."""
import sys
from playwright.sync_api import sync_playwright
from navegador import B, PNG, check, results, until

ACTIVE = "document.querySelector('.view.is-active').id"
BG = "getComputedStyle(document.documentElement).backgroundColor"
WHITE, BLACK = 'rgb(255, 255, 255)', 'rgb(0, 0, 0)'
# menor contraste entre cada texto visível e o fundo sólido mais próximo; letreiros em metal (transparentes) e os sites de exemplo ficam de fora
CONTRAST = """() => {
  const rgb = (c) => { const m = c.match(/[\\d.]+/g).map(Number); return m.length < 4 ? [...m, 1] : m; };
  const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const lum = (c) => { const f = (v) => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  const bad = [];
  for (const n of document.querySelectorAll('body *')) {
    if (!n.offsetParent || n.closest('.site, .mv-stage, .sr-only, .skip-link, .lks-bg, .th, .st-new, .lks-bar [aria-current], :disabled') || ![...n.childNodes].some((t) => t.nodeType === 3 && t.data.trim())) continue;
    const css = getComputedStyle(n); let ink = rgb(css.color);
    if (!ink[3] || rgb(css.webkitTextFillColor)[3] === 0 || css.visibility === 'hidden') continue;
    let back = null, layers = [], metal = false;
    for (let p = n; p && !back; p = p.parentElement) {
      const s = getComputedStyle(p), c = rgb(s.backgroundColor);
      if (s.backgroundImage.includes('gradient') && /btn-primary|lks-bar|mv-pill/.test(p.className + ' ' + (p.parentElement ? p.parentElement.className : ''))) metal = true;
      if (c[3] === 1) back = c; else if (c[3]) layers.push(c);
    }
    if (metal) continue;
    back = layers.reverse().reduce((b, l) => over(l, b), back || rgb(getComputedStyle(document.documentElement).backgroundColor));
    const [a, b] = [lum(over(ink, back)), lum(back)].sort((x, y) => y - x), ratio = (a + .05) / (b + .05);
    if (ratio < 4.5) bad.push(n.className + ' "' + n.textContent.trim().slice(0, 30) + '" ' + ratio.toFixed(2));
  }
  return bad;
}"""


def open_page(browser, ia, width=390, **options):
    ctx = browser.new_context(viewport={'width': width, 'height': 844}, **options)
    ctx.set_default_timeout(15000)
    ctx.add_init_script("sessionStorage.setItem('lks-intro-seen', '1')")
    ctx.route('https://images.pexels.com/**', lambda r: r.fulfill(content_type='image/png', body=PNG))
    ctx.route('**/api/publicacao?acao=config', lambda r: r.fulfill(json={'prices': {}, 'enabled': False, 'ia': ia}))
    pg = ctx.new_page(); pg.problems = []
    pg.on('pageerror', lambda e: pg.problems.append(str(e)))
    pg.on('console', lambda m: pg.problems.append(m.text) if m.type == 'error' else None)
    return pg


def go(pg, tab): pg.goto(B + '#conta'); pg.reload(); pg.click('#acc-tab-' + tab)
def pick(pg, value): pg.click(f'label:has(input[value="{value}"])')


with sync_playwright() as pw:
    b = pw.chromium.launch(); pages = []

    print('\nCores')
    pg = open_page(b, False); pages.append(pg); go(pg, 'preferencias')
    check('a conta aparece na vitrine, com preto e cinza de início', pg.evaluate(ACTIVE) == 'view-conta' and pg.is_checked('[value=escuro]') and pg.evaluate(BG) == BLACK)
    check('são só três opções de cor', pg.locator('.acc-theme strong').all_inner_texts() == ['Preto e cinza', 'Branco e cinza', 'Cor do sistema'])
    pick(pg, 'claro'); until(pg, f"{BG} === '{WHITE}'")
    check('branco e cinza troca na hora, até a barra do navegador', pg.get_attribute('meta[name="theme-color"]', 'content') == '#ffffff')
    pg.reload(wait_until='commit'); until(pg, "!!document.body")
    check('e continua ao voltar, desde o começo', pg.evaluate("document.documentElement.classList.contains('claro')") and pg.evaluate(BG) == WHITE)
    pg.click('#acc-tab-preferencias'); pg.wait_for_timeout(700); pick(pg, 'sistema'); until(pg, f"{BG} === '{WHITE}'")
    pg.emulate_media(color_scheme='dark'); until(pg, f"{BG} === '{BLACK}'"); pg.emulate_media(color_scheme='light'); until(pg, f"{BG} === '{WHITE}'")
    check('cor do sistema acompanha o aparelho sem recarregar', True)
    pick(pg, 'escuro'); until(pg, f"{BG} === '{BLACK}'"); check('voltar ao original não deixa nada guardado', pg.evaluate("localStorage.getItem('lks-tema')") is None)

    print('\nTexto, animação e abertura')
    size = "parseFloat(getComputedStyle(document.documentElement).fontSize)"; before = pg.evaluate(size)
    pick(pg, 'maior'); check('texto maior aumenta de verdade', pg.evaluate(size) == before * 1.25)
    wide = []
    for v in ('inicio', 'servicos', 'solucoes', 'conta'):
        pg.evaluate('v => { location.hash = v }', v); until(pg, f"{ACTIVE} === 'view-{v}'"); wide.append(pg.evaluate('document.documentElement.scrollWidth - innerWidth'))
    check('com o texto maior nada sobra na lateral', max(wide) <= 0, wide)
    pg.reload(); check('o tamanho continua ao voltar', pg.evaluate(size) == before * 1.25)
    pg.click('#acc-tab-preferencias'); pick(pg, 'normal')
    pg.click('#pref-motion'); pg.click('#pref-intro')
    pg.reload(); check('reduzir animações continua ligado', pg.evaluate("document.documentElement.classList.contains('reduce-motion')"))
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, storage_state=pg.context.storage_state()); no = ctx.new_page(); no.goto(B); check('sem abertura, o site já entra na página', no.is_hidden('#intro'))
    ctx = b.new_context(viewport={'width': 390, 'height': 844}); yes = ctx.new_page(); yes.goto(B); check('quem não mudou nada vê a abertura', yes.is_visible('#intro'))

    print('\nPreferências')
    pg.click('#acc-tab-perfil'); pg.fill('#acc-name-field', '  Ana   Lima '); pg.click('#acc-name-form button')
    check('o nome e a inicial aparecem no topo', pg.inner_text('#lks-account-name') == 'Ana Lima' and pg.inner_text('#acc-letter') == 'A')
    pg.reload(); check('e continuam ao voltar', pg.inner_text('#lks-account-name') == 'Ana Lima')
    check('o login fechado é dito com clareza, sem botão que não funciona', pg.locator('#acc-ways em').all_inner_texts() == ['Abre em breve'] * 2 and pg.is_hidden('#acc-google') and pg.is_hidden('#lks-auth-form') and 'ainda não está aberto' in pg.inner_text('#lks-auth-off'))
    DRAFT = "localStorage.setItem('lks-equipe', JSON.stringify({ name: 'Padaria Aurora', type: 'padaria', other: '', mood: '', model: '', parts: ['catalog', 'faq'] }))"
    pg.evaluate(DRAFT); pg.reload()
    check('rascunho antigo continua na conversa única', pg.evaluate("Boolean(LKS.regras.TYPES.padaria)")); pg.click('#acc-now-go'); until(pg, ACTIVE + " === 'view-builder' && LKS.estudio.project().title === 'Padaria Aurora'")
    pg.evaluate(DRAFT)
    pg.evaluate("location.hash = 'conta'"); until(pg, "document.getElementById('acc-now-title').textContent === 'Continue o site de Padaria Aurora'")
    check('a conta oferece continuar o rascunho', pg.inner_text('#acc-now-go') == 'Continuar rascunho')
    pg.click('#acc-tab-armazenamento'); pg.click('#acc-team-delete'); pg.click('.st-ask .btn-primary'); until(pg, "document.getElementById('acc-team-text').textContent === 'Nenhum rascunho guardado.'")
    check('apagar o rascunho apaga', pg.is_hidden('#acc-team-delete') and not pg.evaluate("(JSON.parse(localStorage.getItem('lks-equipe')) || {}).name"))
    check('na vitrine some o que depende da IA, e o backup dos sites fica', pg.evaluate("!document.getElementById('acc-backup').closest('.so-ia')") and not pg.evaluate("[...document.querySelectorAll('#acc-forget')].some(n => n.closest('.so-ia').checkVisibility())"))
    pg.click('#acc-tab-ajuda'); pg.focus('#acc-tab-ajuda'); pg.keyboard.press('ArrowRight'); until(pg, "document.activeElement.id === 'acc-tab-geral'"); check('as setas do teclado percorrem as seções e dão a volta', pg.is_visible('#acc-geral'))
    check('as 11 seções estão lá', pg.locator('.acc-tabs [role=tab] span').count() == 11)
    asks = [k for k in ('perfil', 'seguranca', 'avisos') if pg.click('#acc-tab-' + k) or 'login ainda não está aberto' not in pg.inner_text(f'#acc-{k} .acc-need')]
    check('sem login, a seção diz isso em vez de mostrar botão morto', not asks and pg.locator('.acc-need button:visible').count() == 0, asks)
    pg.click('#acc-tab-conexoes'); check('conexão sem configuração é dita com clareza', pg.locator('#c-conexoes .acc-tag').all_inner_texts() == ['Disponível após configuração'] * 4 and pg.locator('#c-conexoes button').count() == 0)
    pg.click('#acc-tab-planos'); check('planos mostram os preços de verdade', '59,90' in pg.inner_text('#c-opcoes') and '14,90' in pg.inner_text('#c-opcoes') and '149,90' in pg.inner_text('#c-opcoes'))
    pg.click('#acc-tab-projetos'); pg.click('#c-modelos'); pg.wait_for_selector('.ct[open]'); check('ver modelos abre o catálogo', True); pg.keyboard.press('Escape')
    pg.click('#acc-tab-ajuda'); pg.click('.acc-faq summary'); check('a ajuda responde na própria tela', '59,90' in pg.inner_text('.acc-faq [open]'))
    check('a ajuda leva à conversa, sem formulário', pg.is_visible('#c-duvida') and pg.locator('#support-form').count() == 0)

    full = open_page(b, True); pages.append(full); go(full, 'privacidade')
    full.evaluate("LKS.memoria.learn(['Vende pão'])"); full.evaluate("location.hash = 'inicio'"); full.evaluate("location.hash = 'conta'"); until(full, "document.getElementById('acc-facts').textContent.startsWith('1 informação')")
    full.click('#acc-forget'); full.click('.st-ask .btn-primary'); until(full, 'LKS.memoria.facts().length === 0'); check('esquecer tudo limpa a memória da IA', True)
    full.click('#acc-tab-armazenamento'); full.click('#acc-backup'); check('backup sem conversas explica', 'Ainda não há conversas' in full.inner_text('.st-toast') and full.is_visible('.st-toast'))
    full.click('#acc-tab-perfil'); full.fill('#acc-name-field', 'Bia'); full.click('#acc-name-form button'); full.click('#acc-tab-armazenamento'); full.click('#acc-erase'); full.click('.st-ask .btn-primary'); until(full, "document.getElementById('lks-account-name').textContent === 'Visitante'")
    check('apagar tudo leva também o nome', full.evaluate("localStorage.getItem('lks-nome')") is None)

    look = "JSON.stringify([...document.querySelectorAll('.ct-show .site, .ct-show .site *')].map(n => { const s = getComputedStyle(n); return [...s].filter(p => /color|background|border|shadow|fill|font|filter/.test(p)).map(p => s.getPropertyValue(p)); }))"

    print('\nLeitura do tema claro')
    for width in (390, 1280):
        pg = open_page(b, True, width, reduced_motion='reduce'); pages.append(pg); pg.add_init_script("localStorage.setItem('lks-tema', 'claro')")
        faint = []
        for v in ('inicio', 'estudio', 'servicos', 'solucoes', 'builder', 'conta', 'privacidade', 'cookies'):
            pg.goto(B + '#' + v); pg.reload(); until(pg, f"{ACTIVE} === 'view-{v}'"); pg.wait_for_timeout(250)
            for tab in (('geral', 'perfil', 'conexoes', 'seguranca', 'preferencias', 'avisos', 'planos', 'projetos', 'armazenamento', 'privacidade', 'ajuda') if v == 'conta' else (None,)):
                if tab: pg.click('#acc-tab-' + tab); pg.wait_for_timeout(300)
                faint += [f'{v}: {x}' for x in pg.evaluate(CONTRAST)]
        check(f'{width} px: todo texto se lê no branco e cinza', not faint, faint[:12])
    pg.evaluate("location.hash = 'inicio'"); pg.evaluate("LKS.catalogo.show('folio')"); pg.wait_for_selector('.ct-show .site-hero'); pg.wait_for_timeout(600); light = pg.evaluate(look)
    pg.evaluate("document.documentElement.classList.remove('claro')"); pg.wait_for_timeout(600); dark = pg.evaluate(look)
    check('os sites dos clientes não mudam com o tema', light == dark and len(light) > 5000)
    bad = [m for x in pages for m in x.problems]; check('nenhum erro no navegador', not bad, bad[:5])
    b.close()
print(f'{sum(results)} passaram, {len(results) - sum(results)} falharam')
sys.exit(0 if all(results) else 1)
