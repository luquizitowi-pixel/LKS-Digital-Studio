"""Personalizar, desfazer, versões, projetos e site exportado. Uso: node tests/e2e-servers.js & python3 tests/e2e_estudio.py"""
import json, os, re, sys, tempfile, urllib.request
from playwright.sync_api import sync_playwright
from navegador import B, IDEA, MODE, PNG, check, create, question, results, shot, until

ATTACK = '<img src=x onerror="window.hacked=1">'


def mode(name):
    urllib.request.urlopen(MODE + name).read()


def project(pg):
    return pg.evaluate("LKS.projeto.copy(LKS.estudio.project())")


def open_studio(ctx, errors, ip):
    pg = ctx.new_page()
    pg.set_extra_http_headers({'x-real-ip': ip})
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.goto(B + '#builder')
    if pg.is_visible('#intro-skip'): pg.click('#intro-skip')
    return pg


def diff(a, b, path=''):
    """Primeiras diferenças entre dois projetos, para explicar uma falha."""
    if type(a) is dict and type(b) is dict: return [d for k in {**a, **b} for d in diff(a.get(k), b.get(k), f'{path}.{k}')][:4]
    if type(a) is list and type(b) is list and len(a) == len(b): return [d for i in range(len(a)) for d in diff(a[i], b[i], f'{path}[{i}]')][:4]
    return [] if a == b else [f'{path}: {str(a)[:60]} != {str(b)[:60]}']


def tab(pg, name):
    if not pg.is_visible('#st-panel'): pg.click('.st-custom')
    pg.click(f'#sp-tab-{name}')


def chip(pg, group, label):
    pg.click(f'.sp-chips[aria-label="{group}"] button:text-is("{label}")')


def fill(pg, label, value, n=0):
    f = pg.locator('#st-panel').get_by_label(label, exact=True).nth(n)
    f.fill(value); f.blur()


def edit_section(pg, n):
    tab(pg, 'secoes')
    row = pg.locator('.sp-name').nth(n)
    if row.get_attribute('aria-expanded') != 'true': row.click()
    pg.click('text=Editar conteúdo')


with sync_playwright() as p:
    br = p.chromium.launch()
    errors = []
    ctx = br.new_context(viewport={'width': 390, 'height': 844}, locale='pt-BR', accept_downloads=True)
    ctx.set_default_timeout(8000)
    ctx.route('https://images.pexels.com/**', lambda r: r.fulfill(content_type='image/png', body=PNG))
    pg = open_studio(ctx, errors, '203.0.113.21')

    print('\nEstilo antes de criar')
    pg.click('.st-choose')
    until(pg, "document.querySelectorAll('.st-dialog .sp-thumb .site').length > 1")  # as miniaturas são montadas aos poucos, para não travar
    check('todos os estilos aparecem com miniatura', pg.locator('.st-dialog .sp-look').count() == 26 and pg.locator('.st-dialog .sp-thumb .site').count() > 1)
    pg.click('.st-dialog button:text-is("Bistrô")')
    check('o estilo escolhido fica visível e pode ser tirado', 'Estilo: Bistrô' in pg.inner_text('#bchat-options'))
    create(pg)
    check('o site nasce com o estilo escolhido', project(pg)['design']['label'] == 'Bistrô', project(pg)['design'].get('label'))

    print('\nPersonalizar sem escrever pedidos')
    tab(pg, 'estilo')
    first = project(pg)
    pg.click('.sp-look button:text-is("Brasa")')
    now = project(pg)
    check('trocar estilo muda o visual e mantém os textos', now['design']['type'] == 'bebas' and 'type-bebas' in pg.get_attribute('#builder-preview', 'class') and [s['heading'] for s in now['sections']] == [s['heading'] for s in first['sections']])
    tab(pg, 'cores')
    pg.click('.sp-palettes button:has-text("azul petróleo") >> nth=0') if pg.locator('.sp-palettes button:has-text("azul petróleo")').count() else pg.click('.sp-palettes button >> nth=-1')
    check('paleta pronta troca as cores do site', project(pg)['design']['colors'] != now['design']['colors'])
    pg.evaluate("() => { const i = document.querySelector('.sp-colors input'); i.value = '#ffee00'; i.dispatchEvent(new Event('change')); }")
    c = project(pg)['design']['colors']
    check('cor própria é aplicada com texto legível', c['primary'] == '#ffee00' and pg.evaluate("c => LKS.projeto.contrast(c.onPrimary, c.primary)", c) >= 4.5, c)
    tab(pg, 'detalhes')
    groups = pg.evaluate("Object.keys(LKS.projeto.GROUPS).map(k => [k, LKS.projeto.GROUPS[k][0], Object.entries(LKS.projeto.GROUPS[k][1])])")
    wrong = []
    for key, name, options in groups:
        value, label = options[-1]
        chip(pg, name, label)
        if project(pg)['design'][key] != value: wrong.append((key, value))
    check(f'{len(groups)} grupos de detalhes funcionam', not wrong and len(groups) >= 10, wrong)
    shot(pg, 'e1-detalhes')

    print('\nDesfazer e refazer')
    last = project(pg)
    pg.click('#st-panel-close')
    pg.click('[aria-label="Desfazer"]')
    middle = project(pg)
    pg.click('[aria-label="Refazer"]')
    check('desfazer e refazer andam uma mudança por vez', middle != last and project(pg) == last)
    n = 0
    while pg.is_enabled('[aria-label="Desfazer"]') and n < 45: pg.click('[aria-label="Desfazer"]'); n += 1
    check('desfazer tudo volta ao site criado', project(pg) == first and pg.is_disabled('[aria-label="Desfazer"]'), n)

    print('\nSeções')
    tab(pg, 'secoes')
    chip(pg, 'Incluir seção', 'Tabela de preços')
    fill(pg, 'O que é', 'Pão francês'); fill(pg, 'Preço', 'R$ 0,90')
    pg.click('.sp-save button:has-text("Salvar")')
    check('seção incluída pelo cliente não gasta edição', 'R$ 0,90' in pg.inner_text('.preview-prices') and pg.evaluate("LKS.edicoes.left()") == 5)
    names = [s['type'] for s in project(pg)['sections']]
    at = names.index('prices')
    pg.click(f'[data-k="up{at}"]')
    check('subir seção muda a ordem no site', [s['type'] for s in project(pg)['sections']].index('prices') == at - 1 and pg.evaluate("document.activeElement.dataset.k").startswith(('up', 'open')))
    at -= 1
    pg.click(f'[data-k="open{at}"]')
    chip(pg, 'Cor de fundo', pg.evaluate("LKS.projeto.TONE_NAMES.primary"))
    check('cor de fundo da seção muda no site', 'tone-primary' in pg.get_attribute('.preview-prices', 'class'))
    pg.click('.sp-tools button:text-is("Ocultar")')
    check('seção oculta some do site e continua guardada', pg.locator('.preview-prices').count() == 0 and project(pg)['sections'][at]['offers'][0]['price'] == 'R$ 0,90')
    pg.click('.sp-tools button:text-is("Mostrar")'); pg.click('.sp-tools button:text-is("Duplicar")')
    check('duplicar seção', pg.locator('.preview-prices').count() == 2)
    pg.click('.sp-tools button:text-is("Excluir")')
    pg.click('.st-toast button:text-is("Desfazer")')
    check('excluir seção pode ser desfeito no aviso', pg.locator('.preview-prices').count() == 2)
    edit_section(pg, 1)
    fill(pg, 'Título', 'Nosso cardápio')
    pg.locator('.sp-lines [aria-label="Subir"]').nth(1).click()
    before = project(pg)['sections'][1]
    pg.click('.sp-save button:has-text("Salvar")')
    after = project(pg)['sections'][1]
    check('texto da IA editado no painel gasta uma edição', after['heading'] == 'Nosso cardápio' and pg.evaluate("LKS.edicoes.left()") == 4)
    check('ao trocar a ordem, a foto acompanha o item', after['items'][0] == before['items'][1] and after['photos'][0] == before['photos'][1] and after['stocks'][0] == before['stocks'][1], after)
    chip(pg, 'Incluir seção', 'Depoimentos')
    check('depoimentos pedem que sejam reais', 'só depoimentos reais' in pg.inner_text('.sp-editor'))
    pg.click('.sp-save button:has-text("Cancelar")')
    tab(pg, 'secoes')
    chip(pg, 'Incluir seção', 'Formulário')
    pg.click('.sp-save button:has-text("Cancelar")')

    print('\nEquipe, vídeo, como chegar, aviso e redes')
    tab(pg, 'secoes')
    chip(pg, 'Incluir seção', 'Equipe')
    fill(pg, 'Nome', 'João Lima'); fill(pg, 'Função (opcional)', 'Padeiro')
    pg.click('.sp-save button:has-text("Salvar")')
    check('equipe aparece com as iniciais de quem não tem foto', pg.inner_text('.preview-team .site-initials') == 'JL' and 'Padeiro' in pg.inner_text('.preview-team'), pg.inner_text('.preview-team'))
    tab(pg, 'secoes'); chip(pg, 'Incluir seção', 'Vídeo')
    fill(pg, 'Link do vídeo no YouTube', 'https://exemplo.com/video'); pg.click('.sp-save button:has-text("Salvar")')
    check('link que não é do YouTube é recusado com explicação', 'não é de um vídeo do YouTube' in pg.inner_text('#st-panel-say') and [s['video'] for s in project(pg)['sections'] if s['type'] == 'video'] == [''] and 'Cole o link' in pg.inner_text('.preview-video'))
    fill(pg, 'Link do vídeo no YouTube', 'https://youtu.be/dQw4w9WgXcQ?si=abc'); pg.click('.sp-save button:has-text("Salvar")')
    check('vídeo entra no site', pg.get_attribute('.preview-video .site-play', 'href') == 'https://www.youtube.com/watch?v=dQw4w9WgXcQ')
    before = project(pg)['sections']; tab(pg, 'secoes'); chip(pg, 'Incluir seção', 'Gráficos e números'); chart = lambda: next(x for x in project(pg)['sections'] if x['type'] == 'chart')
    pg.click('.sp-save button:has-text("Salvar")'); check('gráfico vazio mostra exemplo avisado e a revisão cobra os números', pg.locator('.site-chart.is-example').count() == 1 and any(x.get('must') and 'número' in x['text'] for x in pg.evaluate('LKS.projeto.review(LKS.estudio.project())')))
    tab(pg, 'secoes'); edit_section(pg, [x['type'] for x in project(pg)['sections']].index('chart'))
    fill(pg, 'O que é, ou o período', 'Clientes'); fill(pg, 'Valor, como 35%, 120 ou R$ 1,2 mil', 'muitos'); pg.click('.sp-save button:has-text("Salvar")')
    check('valor sem número é recusado com explicação', 'Escreva um número' in pg.inner_text('#st-panel-say') and chart()['points'] == [])
    fill(pg, 'Valor, como 35%, 120 ou R$ 1,2 mil', '320'); pg.click('.sp-save button:has-text("Salvar")')
    check('número salvo aparece no gráfico e o resto do site continua', chart()['points'][0]['value'] == '320' and '320' in pg.inner_text('.preview-chart') and pg.locator('.site-chart.is-example').count() == 0 and [x for x in project(pg)['sections'] if x['type'] != 'chart'] == before, chart())
    tab(pg, 'secoes'); chip(pg, 'Incluir seção', 'Como chegar'); pg.click('.sp-save button:has-text("Salvar")')
    check('só com a cidade, a revisão pede rua e número', any('rua e número' in x['text'] for x in pg.evaluate('LKS.projeto.review(LKS.estudio.project())')))
    tab(pg, 'contato'); fill(pg, 'Endereço', '')
    check('sem endereço, a prévia diz onde cadastrar', 'Cadastre o endereço' in pg.inner_text('.preview-place'), pg.inner_text('.preview-place'))
    fill(pg, 'Endereço', 'Rua A, 5, Bauru')
    check('com endereço, abre o caminho no mapa', pg.eval_on_selector_all('.preview-place a', 'a => a.map(x => x.href)') == ['https://www.google.com/maps/dir/?api=1&destination=Rua%20A%2C%205%2C%20Bauru', 'https://waze.com/ul?q=Rua%20A%2C%205%2C%20Bauru&navigate=yes'])
    fill(pg, 'Facebook', 'https://www.facebook.com/PadariaNova/'); fill(pg, 'TikTok', '@padarianova'); fill(pg, 'YouTube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ')
    now = project(pg)['contact']
    check('redes aceitam nome ou link e recusam o que não é perfil', now.get('facebook') == 'padarianova' and now.get('tiktok') == 'padarianova' and not now.get('youtube'), now)
    fill(pg, 'Aviso (até 120 letras)', 'Aberto no feriado'); fill(pg, 'Link do aviso (opcional)', 'javascript:alert(1)')
    check('aviso aparece no topo e link perigoso é recusado', pg.inner_text('p.site-notice') == 'Aberto no feriado' and project(pg)['noticeLink'] == '')
    fill(pg, 'Link do aviso (opcional)', 'exemplo.com/promo')
    check('aviso com link', pg.get_attribute('a.site-notice', 'href') == 'https://exemplo.com/promo')
    shot(pg, 'e1-novidades')
    fill(pg, 'Aviso (até 120 letras)', ''); check('aviso vazio some do site', pg.locator('.site-notice').count() == 0)
    # o restante do teste segue com o site de antes
    while any(s['type'] in ('team', 'video', 'place') for s in project(pg)['sections']): pg.click('[aria-label="Desfazer"]')
    tab(pg, 'secoes')

    print('\nPáginas')
    pg.click('button:text-is("Dividir em páginas")')
    check('dividir em páginas cria menu e separa o formulário', project(pg)['pages'] == ['Início', 'Contato'] and pg.locator('#builder-preview .preview-form:visible').count() == 0)
    pg.click('#st-panel-close')
    pg.click('.site-nav button:has-text("Contato")')
    check('o menu do site troca de página', pg.is_visible('#builder-preview .preview-form') and not pg.is_visible('#builder-preview .site-hero'), pg.evaluate("[...document.querySelectorAll('#builder-preview [data-section]')].map(e => [e.dataset.type, e.dataset.page, e.hidden, e.offsetHeight])"))
    pg.click('.site-nav button:has-text("Início")')

    print('\nContato, marca e Google')
    tab(pg, 'contato')
    fill(pg, 'WhatsApp com DDD', '123')
    check('telefone errado mostra o que corrigir', 'Confira o número' in pg.inner_text('.sp-field:has([type="tel"]) .sp-error') and project(pg)['contact']['whatsapp'] == '14999990000')
    fill(pg, 'WhatsApp com DDD', '(14) 99999-0000'); fill(pg, 'E-mail', 'loja@exemplo.com'); fill(pg, 'Endereço', 'Rua das Flores, 10')
    pg.get_by_label('Botão de WhatsApp sempre visível').check()
    fill(pg, 'Link (opcional)', 'javascript:alert(1)')
    check('link perigoso é recusado', project(pg)['cta']['link'] == '')
    fill(pg, 'Link (opcional)', ''); fill(pg, 'Nome', 'Padaria Nova')
    check('trocar o nome conta como edição de texto', project(pg)['title'] == 'Padaria Nova' and pg.evaluate('LKS.edicoes.left()') == 3)
    fill(pg, 'Texto do botão', 'Fazer encomenda'); fill(pg, 'Frase do rodapé (opcional)', 'CNPJ 00.000.000/0001-00')
    pg.set_input_files('.sp-pick:has-text("Escolher logotipo") input', {'name': 'logo.png', 'mimeType': 'image/png', 'buffer': PNG})
    pg.wait_for_selector('#st-panel-say:has-text("Logotipo aplicado")')
    check('contato, botão, rodapé e logotipo aparecem no site', pg.get_attribute('.site-hero .site-button', 'href') == 'https://wa.me/5514999990000' and pg.text_content('.site-hero .site-button').strip() == 'Fazer encomenda' and 'CNPJ' in pg.text_content('.site-foot') and pg.locator('.site-logo').count() >= 1 and pg.locator('.site-float').count() == 1)
    tab(pg, 'google')
    fill(pg, 'Título (até 70 letras)', 'Padaria Nova em Bauru')
    check('prévia do Google acompanha o que foi escrito', 'Padaria Nova em Bauru' in pg.inner_text('.sp-google'))
    shot(pg, 'e2-google')
    pg.focus('#sp-tab-google'); pg.keyboard.press('ArrowRight')
    check('abas funcionam pelo teclado', pg.get_attribute('#sp-tab-estilo', 'aria-selected') == 'true' and pg.evaluate("document.activeElement.id") == 'sp-tab-estilo')
    pg.keyboard.press('Escape')
    check('Esc fecha o painel e devolve o foco', not pg.is_visible('#st-panel') and pg.evaluate("document.activeElement.className").find('st-custom') >= 0)
    tab(pg, 'fotos')
    pg.set_input_files('.sp-pick:has-text("Incluir fotos na galeria") input', [{'name': f'{i}.png', 'mimeType': 'image/png', 'buffer': PNG} for i in range(3)])
    pg.wait_for_selector('#st-panel-say:has-text("3 fotos incluídas")')
    gallery = next(s for s in project(pg)['sections'] if s['type'] == 'gallery')
    check('várias fotos entram na galeria de uma vez', len(gallery['imgs']) == 3 and all(x.startswith(('data:image/webp', 'data:image/jpeg')) for x in gallery['imgs']))
    pg.click('#st-panel-close')

    print('\nVersões e tamanhos de tela')
    pg.click('[data-a="mais"]'); pg.click('[data-a="versoes"]'); pg.click('text=Guardar a versão atual')
    kept = project(pg)
    tab(pg, 'estilo'); pg.click('button:text-is("Surpreenda-me")'); pg.click('#st-panel-close')
    check('estilo sorteado é diferente do atual', project(pg)['design']['label'] != kept['design']['label'])
    pg.click('[data-a="mais"]'); pg.click('[data-a="versoes"]'); shot(pg, 'e3-versoes')
    pg.locator('.st-versions button:text-is("Voltar para esta")').first.click()
    check('voltar para uma versão guardada', project(pg) == kept)
    sizes = {}
    for name in ['celular', 'tablet', 'computador']:
        pg.click(f'[data-size="{name}"]'); pg.wait_for_timeout(150)
        sizes[name] = pg.evaluate("[document.getElementById('builder-preview').offsetWidth, document.getElementById('builder-preview').getBoundingClientRect().width, document.documentElement.scrollWidth <= innerWidth]")
    check('ver como celular, tablet e computador sem vazar da tela', [v[0] for v in sizes.values()] == [390, 820, 1280] and all(v[1] <= 391 and v[2] for v in sizes.values()), sizes)
    pg.click('[data-size="computador"]')
    pg.click('[aria-label="Ver em tela cheia"]')
    check('tela cheia esconde a conversa e Esc volta', not pg.is_visible('#builder-prompt'))
    pg.keyboard.press('Escape')
    check('depois da tela cheia a conversa volta', pg.is_visible('#builder-prompt'))
    pg.reload(); pg.click('#st-menu'); pg.click('.st-chat')
    pg.wait_for_selector('#builder-preview .preview-title')
    check('tudo continua depois de recarregar a página', project(pg) == kept, diff(project(pg), kept))

    print('\nProjetos, cópias e pedido para a equipe')
    with pg.expect_download() as d: pg.click('[data-a="mais"]'); pg.click('[data-a="baixar"]')
    saved = d.value.path(); content = open(saved, encoding='utf-8').read()
    check('cópia do projeto tem o nome do site', d.value.suggested_filename == 'padaria-nova.lks.json', d.value.suggested_filename)
    pg.click('#st-menu'); pg.click('.st-row-menu summary'); pg.click('.st-row-menu[open] button:text-is("Duplicar")')
    until(pg, "document.querySelectorAll('.st-chat').length === 2")
    tab(pg, 'google'); fill(pg, 'Título (até 70 letras)', 'Outro'); pg.click('#st-panel-close')
    pg.click('#st-menu'); pg.locator('.st-row-menu summary').first.click(); pg.click('.st-row-menu[open] button:text-is("Renomear")')
    pg.fill('.st-rename', 'Padaria da filial'); pg.keyboard.press('Enter')
    check('duplicar e renomear projeto', pg.locator('.st-chat strong').all_inner_texts() == ['Padaria da filial', 'Padaria Nova'])
    with pg.expect_download() as d: pg.click('#st-backup')
    backup = d.value.path()
    pg.locator('.st-chat').nth(1).click()
    check('mudar a cópia não muda o original', project(pg)['seo']['title'] == 'Padaria Nova em Bauru')
    check('o site não é mais enviado por e-mail', pg.locator('[data-a="enviar"]').count() == 0)
    code = pg.evaluate('LKS.arquivo.code(LKS.estudio.project())')
    check('o código do projeto vai sem as fotos', code.startswith('LKS1:') and len(code) < 40000, len(code))

    print('\nOutro aparelho')
    other = br.new_context(viewport={'width': 1280, 'height': 800}, locale='pt-BR'); other.set_default_timeout(8000)
    other.route('https://images.pexels.com/**', lambda r: r.fulfill(content_type='image/png', body=PNG))
    o = open_studio(other, errors, '203.0.113.22')
    o.click('#st-paste'); o.fill('#st-code', 'qualquer coisa'); o.click('button:text-is("Abrir projeto")')
    check('código errado explica o problema', 'não é um projeto' in o.inner_text('.st-dialog .sp-error'))
    o.fill('#st-code', 'Pedido da Maria\n' + code); o.click('button:text-is("Abrir projeto")')
    o.wait_for_selector('#builder-preview .preview-title')
    a, b = project(o), json.loads(json.dumps(kept))
    for x in (a, b):
        x['logo'] = x['icon'] = None
        for s in x['sections']: s['img'] = None; s['imgs'] = [None] * len(s['imgs'])
    check('a equipe abre pelo código o mesmo site do cliente', a == b, diff(a, b))
    o.set_input_files('#st-open', saved); until(o, "document.querySelectorAll('.st-chat').length === 2")
    check('abrir o arquivo recupera o projeto com as fotos', project(o) == kept, diff(project(o), kept))
    o.set_input_files('#st-open', backup); until(o, "document.querySelectorAll('.st-chat').length === 4")
    check('o backup recupera todas as conversas com os nomes', 'Padaria da filial' in o.inner_text('#st-list') and 'IA' in o.inner_text('.st-memory summary'))
    names = o.locator('.st-chat strong').all_inner_texts(); o.set_input_files('#st-open', backup); until(o, "document.body.innerText.includes('já estava neste aparelho')")
    o.set_input_files('#st-open', saved); until(o, "document.body.innerText.includes('Este projeto já estava neste aparelho')")
    check('importar de novo não duplica nem troca nada', sorted(o.locator('.st-chat strong').all_inner_texts()) == sorted(names) and project(o) == kept, o.locator('.st-chat strong').all_inner_texts())
    r = other.new_page(); r.goto(o.url.split('#')[0].rstrip('/') + '/recuperar'); r.wait_for_selector('#rc-save', state='visible')
    with r.expect_download() as d: r.click('#rc-save')
    rescued = json.load(open(d.value.path(), encoding='utf-8')); check('a página de resgate baixa tudo o que está guardado', len(rescued['chats']) == 4 and 'com site' in r.inner_text('main') or 'baixado' in r.inner_text('#rc-say'), r.inner_text('#rc-say'))
    third = br.new_context(viewport={'width': 390, 'height': 800}, locale='pt-BR'); third.set_default_timeout(8000); e2 = third.new_page(); e2.goto(r.url); until(e2, "document.getElementById('rc-say').textContent.includes('Nenhum projeto')")
    check('sem projetos, a página de resgate diz a verdade', e2.is_hidden('#rc-save') and e2.evaluate('document.documentElement.scrollWidth - innerWidth') <= 0)
    n = open_studio(third, errors, '203.0.113.23'); n.click('#st-menu'); n.set_input_files('#st-open', d.value.path()); until(n, "document.querySelectorAll('.st-chat').length === 4"); check('o arquivo do resgate abre em outro endereço com tudo', True); third.close(); r.close()
    o.set_input_files('#st-open', {'name': 'x.json', 'mimeType': 'application/json', 'buffer': b'{"a":'})
    until(o, "document.getElementById('st-note').textContent.includes('não é um projeto')")
    evil = json.loads(content)['project']
    evil['title'] = ATTACK; evil['logo'] = None; evil['sections'][0]['body'] = ATTACK; evil['note'] = '</script>' + ATTACK; evil['seo'] = {'title': '"><script>window.hacked=1</script>', 'description': ATTACK}
    evil['contact']['address'] = '</script><script>window.hacked=1</script>'
    o.set_input_files('#st-open', {'name': 'x.json', 'mimeType': 'application/json', 'buffer': json.dumps({'project': evil}).encode()})
    until(o, "LKS.estudio.project().title.includes('onerror')")
    o.wait_for_timeout(300)
    check('arquivo malicioso vira só texto', o.evaluate("window.hacked") is None and ATTACK in o.text_content('#builder-preview .preview-title'), o.text_content('#builder-preview .preview-title'))
    bad_html = o.evaluate("LKS.arquivo.html(LKS.estudio.project())")
    until(o, "document.querySelectorAll('.st-chat').length === 5")

    print('\nSite exportado')
    o.locator('.st-chat').last.click()
    o.evaluate("async () => { LKS.painel.close(); }")
    good = pg.evaluate("LKS.arquivo.html(LKS.estudio.project())")
    folder = tempfile.mkdtemp()
    for name, html in [('site', good), ('ataque', bad_html)]:
        with open(f'{folder}/{name}.html', 'w', encoding='utf-8') as f: f.write(html)
    live = br.new_context(viewport={'width': 390, 'height': 844}); live.set_default_timeout(5000)
    asked, problems = [], []
    live.route(re.compile('^https?://'), lambda r: (asked.append(r.request.url), r.fulfill(content_type='image/png', body=PNG)))
    s = live.new_page(); s.on('pageerror', lambda e: problems.append(str(e))); s.on('console', lambda m: problems.append(m.text) if m.type == 'error' else None)
    s.goto(f'file://{folder}/site.html'); s.wait_for_timeout(400)
    check('o site exportado abre sozinho, com o mesmo visual e sem depender da LKS', not problems and all('images.pexels.com' in u for u in asked) and s.get_attribute('.preview-title img', 'alt') == 'Padaria Nova' and s.evaluate("getComputedStyle(document.querySelector('.site')).backgroundColor") == pg.evaluate("getComputedStyle(document.getElementById('builder-preview')).backgroundColor"), (problems, s.inner_text('.preview-title'), s.evaluate("getComputedStyle(document.querySelector('.site')).backgroundColor"), pg.evaluate("getComputedStyle(document.getElementById('builder-preview')).backgroundColor")))
    fonts = s.evaluate("(async () => { await document.fonts.ready; return [...document.fonts].map(f => f.family + ' ' + f.status) })()")
    check('as letras vão dentro do arquivo', any('loaded' in f for f in fonts) and 'data:font/' in good, fonts)
    check('título, descrição, ícone e dados do negócio para o Google', s.title() == 'Padaria Nova em Bauru' and s.get_attribute('meta[name=description]', 'content') and s.locator('link[rel=icon]').count() == 1 and json.loads(s.text_content('script[type="application/ld+json"]'))['telephone'] == '+5514999990000')
    check('uma página por vez', not s.is_visible('.preview-form') and s.is_visible('.site-hero'))
    s.locator('[data-page-link]').nth(1).evaluate('b => b.click()'); s.wait_for_timeout(200)
    check('o menu troca de página e o botão voltar funciona', s.is_visible('.preview-form') and not s.is_visible('.site-hero'), s.evaluate("[...document.querySelectorAll('[data-section]')].map(e => [e.dataset.type, e.dataset.page, e.hidden, e.offsetHeight])"))
    s.evaluate("window.open = u => { window.sent = u }")
    s.locator('.site-form input').first.fill('João & Maria'); s.locator('.site-form [type=submit]').click()
    check('o formulário abre o WhatsApp do negócio com a mensagem', s.evaluate("window.sent || ''").startswith('https://wa.me/5514999990000?text=') and 'Jo%C3%A3o%20%26%20Maria' in s.evaluate("window.sent"), s.evaluate("window.sent"))
    s.go_back(); s.wait_for_timeout(200)
    check('voltar do navegador mostra a página anterior', s.is_visible('.site-hero'))
    check('cabe no celular', s.evaluate("document.documentElement.scrollWidth <= innerWidth"))
    if os.environ.get('E2E_SHOTS'): s.screenshot(path=os.environ['E2E_SHOTS'] + '/e4-exportado.png', full_page=True)
    s.goto(f'file://{folder}/ataque.html'); s.wait_for_timeout(300)
    check('texto malicioso não vira código no site exportado', s.evaluate("window.hacked") is None and ATTACK in s.text_content('.preview-title'), (s.evaluate('window.hacked'), s.text_content('.preview-title')))

    print('\nEspera, cancelamento e conversas antigas')
    pg2 = open_studio(ctx, errors, '203.0.113.23')
    held = []
    pg2.route('**/api/builder', lambda r: held.append(r))
    pg2.fill('#builder-prompt', IDEA); pg2.click('#builder-start')
    pg2.wait_for_selector('.st-busy:has-text("Preparando as perguntas")')
    pg2.click('#builder-start.is-stop')
    pg2.wait_for_selector('#bchat-options button:text-is("Tentar de novo")')
    check('cancelar para a espera e permite tentar de novo', 'Cancelado' in pg2.inner_text('#bchat-log') and pg2.locator('.st-busy').count() == 0)
    held[0].abort(); pg2.unroute('**/api/builder')
    old = json.loads(content)['project']
    for k in ['pages', 'contact', 'seo', 'cta', 'logo', 'icon', 'float', 'note', 'suggested']: old.pop(k, None)
    old['contact'] = {'whatsapp': '14999990000'}
    old['sections'] = [{k: v for k, v in s.items() if k in ('type', 'heading', 'body', 'items', 'photo', 'photos', 'faq', 'layout', 'tone')} for s in old['sections'] if s['type'] in ('hero', 'catalog', 'faq')]
    pg2.evaluate("""async p => { await LKS.memoria.put({ id: 'antiga', title: 'Conversa antiga', at: Date.now() + 1e6, msgs: [{ mine: true, text: 'Oi' }, { mine: false, text: 'Pronto' }], questions: [], index: 0, answers: [],
        project: p, siteAt: 2, version: 1, edits: { 0: 'Título que eu editei' }, photos: { 0: 'data:image/png;base64,iVBORw0KGgo=' }, previous: null }) }""", old)
    pg2.reload(); pg2.click('#st-menu'); pg2.click('.st-chat:has-text("Conversa antiga")')
    pg2.wait_for_selector('#builder-preview .preview-title')
    moved = project(pg2)
    check('conversa da versão anterior abre com edição e foto', pg2.inner_text('#builder-preview .preview-title') == 'Título que eu editei' and moved['sections'][0]['img'] == 'data:image/png;base64,iVBORw0KGgo=', moved['title'])

    print('\nMudança pela IA')
    pg2.route('**/api/builder', lambda r: held.append(r)); held.clear()
    pg2.fill('#builder-prompt', 'Mude a cor'); pg2.click('#builder-start')
    pg2.wait_for_selector('.st-busy:has-text("Fazendo a mudança")')
    until(pg2, "Boolean(document.querySelector('.st-busy'))"); pg2.wait_for_timeout(200)
    pg2.evaluate("LKS.estudio.change(p => { p.sections.splice(1, 1); })")
    held[0].continue_()
    pg2.wait_for_selector('#bchat-options button:text-is("Tentar de novo")')
    check('se o cliente mexer nas seções durante a espera, a mudança não cai no lugar errado', 'reorganizou as seções' in pg2.inner_text('#bchat-log-after') and len(project(pg2)['sections']) == 2)
    pg2.unroute('**/api/builder')
    mode('edit-refuse'); pg2.click('#bchat-options button:text-is("Tentar de novo")')
    until(pg2, "document.getElementById('bchat-log-after').textContent.includes('Isso não dá para fazer')"); mode('ok')
    check('pedido impossível: a IA explica e o site não muda', project(pg2)['title'] == moved['title'] and pg2.locator('#bchat-options button:text-is("Desfazer a mudança")').count() == 0)

    print('\nMinha conta')
    pg2.goto(B + '#conta'); pg2.wait_for_timeout(300)
    check('visitante não vê "Sair" nem e-mail de conta', not pg2.is_visible('text=Sair da conta') and pg2.is_visible('#view-conta'))
    pg2.click('#acc-tab-armazenamento'); pg2.click('#acc-erase'); pg2.click('.st-ask button:text-is("Apagar tudo")')
    pg2.wait_for_selector('.st-toast', state='attached')
    check('apagar tudo limpa conversas e memória do aparelho', pg2.evaluate("(async () => (await LKS.memoria.all()).length + LKS.memoria.facts().length)()") == 0)
    check('nenhum erro de console', not errors, errors[:4])
    br.close()

print(f'\n{sum(results)} passaram, {len(results) - sum(results)} falharam')
sys.exit(0 if all(results) else 1)
