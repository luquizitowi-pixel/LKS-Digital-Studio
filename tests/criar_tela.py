"""Criar meu site: modo guiado (sem IA), equipe com coordenador, anexos, câmera, parar, rolagem e suporte. IA e câmera são simuladas aqui."""
import base64, sys
from playwright.sync_api import sync_playwright
from navegador import B, PNG, check, results, until

LAST = "[...document.querySelectorAll('#bchat-scroll .is-ai')].pop().innerText"


def open_page(browser, ia, width=390, **options):
    ctx = browser.new_context(viewport={'width': width, 'height': 844}, **options)
    ctx.set_default_timeout(15000)
    ctx.add_init_script("sessionStorage.setItem('lks-intro-seen', '1')")
    pg = ctx.new_page(); pg.problems, pg.calls = [], []
    pg.on('pageerror', lambda e: pg.problems.append(str(e)))
    pg.on('console', lambda m: pg.problems.append(m.text) if m.type == 'error' else None)
    pg.on('request', lambda r: pg.calls.append(r.url) if '/api/' in r.url and 'config' not in r.url and 'photos' not in r.url else None)
    ctx.route('https://images.pexels.com/**', lambda r: r.fulfill(content_type='image/png', body=PNG))
    ctx.route('**/api/publicacao?acao=config', lambda r: r.fulfill(json={'prices': {}, 'enabled': False, 'ia': ia}))
    pg.goto(B + '#builder'); until(pg, f"document.documentElement.classList.contains('vitrine') === {str(not ia).lower()}")
    return pg


def say(pg, text):
    n = pg.locator('#bchat-scroll .is-ai').count()
    pg.fill('#builder-prompt', text); pg.click('#builder-start')
    until(pg, "n => document.querySelectorAll('#bchat-scroll .is-ai').length > n", n)
    return pg.evaluate(LAST)


def project(pg): return pg.evaluate('LKS.projeto.copy(LKS.estudio.project())')


with sync_playwright() as pw:
    b = pw.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])

    print('\nModo guiado: do pedido ao site')
    pg = open_page(b, False)
    box = pg.evaluate("(() => { const r = document.getElementById('view-builder').getBoundingClientRect(); return [r.top, r.left, r.width, r.height]; })()")
    check('ocupa a tela inteira, com voltar, histórico e nova conversa', box == [0, 0, 390, 844] and all(pg.is_visible(s) for s in ('#st-back', '#st-menu', '.st-head [data-new-chat]')) and pg.is_hidden('.site-header') and pg.is_hidden('.lks-bar'), box)
    check('a tela diz que a IA está desligada', 'ainda não está ligada' in pg.inner_text('.st-guide') and 'sem inteligência artificial' in pg.inner_text('.st-legal'))
    check('pergunta o que falta, uma coisa por vez', 'Como o site vai se chamar' in say(pg, 'Quero um site para minha padaria em Bauru.') and 'Que visual combina' in say(pg, 'Pão da Vila'))
    pg.click('#bchat-options button:text-is("Elegante")'); pg.wait_for_selector('#builder-preview .site-hero')
    first = project(pg); check('o site nasce com nome, ramo e prévia', first['title'] == 'Pão da Vila' and len(first['sections']) >= 4 and pg.is_visible('.st-bar'))
    check('a ficha mostra o que cada uma decidiu', pg.locator('#st-team-list li strong').all_text_contents() == ['Web', 'Criativa', 'Construtora'])
    until(pg, "getComputedStyle(document.getElementById('bchat-options')).flexWrap === 'nowrap'"); check('as sugestões não tapam a prévia no celular', pg.evaluate("document.getElementById('bchat-options').offsetHeight") < 80)

    print('\nMudanças conversando')
    p0 = project(pg); say(pg, 'Trocar para azul'); p1 = project(pg)
    check('muda só as cores', p1['design']['colors'] != p0['design']['colors'] and p1['sections'] == p0['sections'] and p1['design']['model'] == p0['design']['model'])
    say(pg, 'Adicionar página de produtos'); check('cria a página', 'Produtos' in project(pg)['pages'])
    say(pg, 'Mude o título para "Pão quente às 6h"'); say(pg, 'meu whatsapp é (14) 99999-0000')
    before = project(pg); say(pg, 'Quero mudar completamente o visual'); after = project(pg)
    check('troca o visual inteiro sem perder textos, páginas e contatos', after['design']['model'] != before['design']['model'] and [s['heading'] for s in after['sections']] == [s['heading'] for s in before['sections']] and after['pages'] == before['pages'] and after['contact']['whatsapp'] == '14999990000')
    for ask, key in (('Quero algo minimalista', 'minimalista'), ('Agora futurista', 'futurista'), ('Quero parecido com uma revista digital', 'revista')):
        check(f'entende o estilo {key}', key in say(pg, ask))
    now = project(pg); refused = say(pg, 'Escreva um poema sobre fermentação'); check('o que não entende, diz que precisa da IA e não mexe no site', 'precisa da inteligência artificial' in refused and project(pg) == now)
    old = project(pg); say(pg, 'Tire o catálogo e quero mais animações'); check('tira seção e muda as animações', not any(s['type'] == 'catalog' for s in project(pg)['sections']) and project(pg)['design']['motion'] != old['design']['motion'])
    say(pg, 'desfazer'); check('desfazer pela conversa volta atrás', project(pg)['sections'] == old['sections'])
    check('cada mudança guarda a versão anterior', pg.evaluate('LKS.estudio.versions().length') >= 5)
    pg.click('[data-a="mais"]'); pg.click('[data-a="versoes"]'); n = pg.locator('.st-versions li').count(); pg.click('.st-versions li:last-child .btn'); pg.wait_for_selector('.st-dialog', state='detached')
    check('as versões aparecem e voltam', n >= 5 and project(pg)['design']['model'] == first['design']['model'])
    pg.click('[data-a="mais"]'); check('modo avançado, arquivos e cópia continuam lá', all(pg.is_visible(f'[data-a="{x}"]') for x in ('avancado', 'codigo', 'baixar', 'versoes'))); pg.click('[data-a="mais"]')
    title = project(pg)['title']; pg.wait_for_timeout(700); pg.reload(); pg.click('#st-menu'); pg.click('.st-chat'); pg.wait_for_selector('#builder-preview .site-hero')
    check('conversa, ficha e projeto voltam juntos depois de recarregar', project(pg)['title'] == title and pg.locator('#bchat-scroll .is-mine').count() > 8 and pg.locator('#st-team-list li').count() == 3)
    check('nada disso chamou a IA nem o e-mail', pg.calls == [], pg.calls)

    print('\nTipos de site')
    bad = []
    for ask in ('Restaurante japonês chamado Mizu, elegante', 'Loja virtual de roupas que se chama Lume, colorido', 'Portfólio de fotógrafa chamado Lente, minimalista', 'Landing page para curso que se chama Rota, moderno', 'Academia chamada Força, visual escuro', 'Clínica chamada Vida, acolhedor', 'Escola de idiomas chamada Fala, colorido', 'Imobiliária chamada Casa Certa, futurista', 'Página pessoal chamada Ana Lima, de revista', 'Empresa de consultoria chamada Norte, moderno'):
        pg.click('.st-head [data-new-chat]'); say(pg, ask); pg.wait_for_selector('#builder-preview .site-hero'); p = project(pg); bad.append((p['design']['model'], tuple(s['type'] for s in p['sections']), p['title']))
    check('dez tipos diferentes, cada um montado com uma mensagem só', len(bad) == 10 and all(x[2] not in ('Seu negócio', '') for x in bad), bad)
    check('visuais e estruturas variam', len({x[0] for x in bad}) >= 8 and len({x[1] for x in bad}) >= 5, bad)
    check('a loja virtual nasce com sacola', 'store' in bad[1][1])

    print('\nAnexos e câmera')
    pg.click('.st-head [data-new-chat]'); say(pg, 'Padaria chamada Trigo, elegante'); pg.wait_for_selector('#builder-preview .site-hero')
    pg.set_input_files('#st-image', {'name': 'capa.png', 'mimeType': 'image/png', 'buffer': PNG}); pg.wait_for_selector('#st-tray li img')
    pg.click('#st-tray li button'); check('o anexo aparece antes de enviar e pode ser tirado', pg.locator('#st-tray li').count() == 0)
    pg.set_input_files('#st-image', {'name': 'capa.png', 'mimeType': 'image/png', 'buffer': PNG}); pg.wait_for_selector('#st-tray li img')
    say(pg, 'Use esta foto na abertura'); check('a foto enviada entra no site', (project(pg)['sections'][0].get('img') or '').startswith('data:image/jpeg'))
    pg.set_input_files('#st-file', {'name': 'x.exe', 'mimeType': 'application/octet-stream', 'buffer': b'x'}); until(pg, "document.getElementById('builder-status').textContent.includes('Envie imagens')"); check('arquivo que não serve é recusado com explicação', True)
    check('nenhum erro no navegador', not pg.problems, pg.problems)
    wide = open_page(b, False, 1280); wide.click('#st-plus'); wide.click('.st-plus-menu label:has(#st-camera)'); wide.wait_for_selector('.st-shot video'); until(wide, "document.querySelector('.st-shot video').videoWidth > 0")
    wide.click('.st-shot .btn-primary'); wide.wait_for_selector('#st-tray li img'); check('no computador, tirar foto usa a câmera e vira anexo', wide.locator('.st-shot').count() == 0)
    wide.evaluate("() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(Object.assign(new Error('x'), { name: 'NotAllowedError' })); }"); wide.click('#st-plus'); wide.click('.st-plus-menu label:has(#st-camera)')
    until(wide, "document.getElementById('builder-status').textContent.includes('câmera está bloqueada')"); check('câmera negada oferece escolher imagem', 'Escolher imagem' in wide.inner_text('#builder-status'))
    quiet = open_page(b, False); quiet.evaluate("LKS.voz.supported = false"); quiet.click('#st-mic'); check('sem suporte a voz, explica a alternativa', 'microfone do teclado' in quiet.inner_text('#builder-status'))
    late = open_page(b, False); check('câmera e microfone não são pedidos ao abrir', late.evaluate("performance.getEntriesByType('resource').length > 0") and late.locator('.st-shot').count() == 0)

    print('\nCom a IA ligada (respostas simuladas): coordenador e equipe')
    ai, held, sent = open_page(b, True), [], []
    sheet = {'web': 'Padaria em Bauru', 'criativa': 'Tons de trigo', 'construtora': 'Página única'}
    reply = {'reply': 'Boa ideia.', 'action': 'conversar', 'request': '', 'notes': [], 'memory': [], 'team': sheet, 'sources': [{'url': 'https://exemplo.com/a', 'title': 'Guia'}, {'url': 'javascript:alert(1)', 'title': 'mau'}]}
    ai.route('**/api/conversa', lambda r: (sent.append(r.request.post_data_json), held.append(r)))
    ai.fill('#builder-prompt', 'Quero um site para minha padaria'); ai.click('#builder-start'); ai.wait_for_selector('.st-crew'); until(ai, "document.querySelector('.st-send').classList.contains('is-stop')")
    check('mostra quem está trabalhando e o botão vira interromper', ai.locator('.st-crew [aria-current]').all_inner_texts() == ['Web'] and ai.get_attribute('#builder-start', 'aria-label') == 'Interromper' and ai.is_enabled('#builder-start'))
    ai.fill('#builder-prompt', 'rascunho enquanto espera'); check('dá para escrever enquanto a IA trabalha', ai.input_value('#builder-prompt') == 'rascunho enquanto espera')
    ai.click('#builder-start'); until(ai, "!document.querySelector('.st-busy')"); check('interromper para na hora', ai.get_attribute('#builder-start', 'aria-label') == 'Enviar mensagem' and ai.is_visible('text=Tentar de novo'))
    ai.fill('#builder-prompt', ''); ai.click('text=Tentar de novo'); until(ai, "!!document.querySelector('.st-busy')"); ai.wait_for_timeout(300); held[-1].fulfill(json=reply); ai.wait_for_selector('.st-sources')
    check('uma mensagem, uma chamada só para a equipe inteira', len(sent) == 2 and not [u for u in ai.calls if 'builder' in u or '/chat' in u], ai.calls)
    check('fontes aparecem, e só endereços seguros', ai.locator('.st-sources a').evaluate_all('a => a.map(x => x.href)') == ['https://exemplo.com/a'])
    ai.unroute('**/api/conversa'); ai.route('**/api/conversa', lambda r: (sent.append(r.request.post_data_json), r.fulfill(json={**reply, 'sources': [], 'reply': 'Linha. ' * 120, 'team': {}})))
    for i in range(3): say(ai, f'mensagem {i}')
    check('a ficha segue junto na próxima mensagem', sent[-1]['team'] == sheet, sent[-1].get('team'))
    ai.evaluate("document.getElementById('bchat-scroll').scrollTop = 0"); until(ai, "!document.querySelector('.st-down').hidden"); ai.click('.st-down'); until(ai, "document.querySelector('.st-down').hidden"); check('quem subiu para ler tem um botão para voltar ao fim', ai.evaluate("(s => s.scrollHeight - s.scrollTop - s.clientHeight < 5)(document.getElementById('bchat-scroll'))"))
    ai.unroute('**/api/conversa'); ai.route('**/api/conversa', lambda r: r.fulfill(status=503, json={'error': {'code': 'not_configured', 'message': 'x'}}))
    ai.click('.st-head [data-new-chat]'); check('se a chave sair do servidor, continua no modo guiado', 'Como o site vai se chamar' in say(ai, 'Quero um site para minha academia'))

    print('\nDúvidas e modo certo')
    for ask, part in (('Quais serviços a LKS oferece?', 'landing pages'), ('Qual a diferença entre site e landing page?', 'uma página só'), ('Quanto custa colocar no ar?', 'Publicar no ar'), ('Como falo com o suporte?', 'Minha conta'), ('Meu site foi suspenso. O que isso significa?', 'não consigo reativar'), ('Por que o plano com domínio próprio não está ligado?', 'não consigo ligar'), ('Como troco os servidores DNS do meu domínio?', 'Alterar servidores DNS'), ('E se eu perder o celular com o código?', 'não consigo tirar'), ('Como peço devolução?', 'Pedir devolução'), ('Consigo usar um domínio?', 'suaempresa.com.br')):
        pg.click('.st-head [data-new-chat]'); check(f'responde: {ask}', part in say(pg, ask))
    pg.click('.st-head [data-new-chat]'); check('pedido de site em forma de pergunta não vira dúvida', 'vai se chamar' in say(pg, 'Vocês podem criar um site para minha padaria?'))
    off = open_page(b, True); off.route('**/api/publicacao?acao=config', lambda r: r.abort()); off.reload(); off.wait_for_timeout(300); check('se a consulta falhar, o site segue como estava', off.evaluate('LKS.vitrine()') is False)
    held = []; off.unroute('**/api/publicacao?acao=config'); off.route('**/api/publicacao?acao=config', lambda r: held.append(r)); off.reload(); off.evaluate("LKS.catalogo.show('folio')"); until(off, "!!document.querySelector('.ct-show')"); off.wait_for_timeout(200)
    held[0].fulfill(json={'ia': False}); until(off, 'LKS.vitrine()'); off.click('text=Usar este modelo'); until(off, "document.getElementById('bchat-options').innerText.includes('Fólio')"); check('resposta atrasada não perde o modelo escolhido', True)

    print('\nPedido completo em um site pronto: acabamento, cores e gráficos sem refazer o site')
    off = open_page(b, False)
    for t in ('Quero um site para minha academia', 'Aurora'): say(off, t)
    if not off.evaluate('!!LKS.estudio.project()'): say(off, 'pode criar')
    old = project(off); told = say(off, 'Deixe meu site mais sofisticado, adicione gráficos modernos na seção de resultados e utilize uma paleta azul-marinho com detalhes dourados.'); new = project(off)
    rest = [x for x in new['sections'] if x['type'] != 'chart']
    check('muda acabamento, cores e inclui gráfico no mesmo pedido', all(x in told for x in ('acabamento', 'azul-marinho com detalhes em dourado', 'gráficos')), told)
    check('textos, fotos, seções e modelo continuam', rest == old['sections'] and new['title'] == old['title'] and new['design']['model'] == old['design']['model'], (rest, old['sections']))
    check('o detalhe é dourado', new['design']['colors']['accent'] == '#c9a24b' and new['design']['colors'] != old['design']['colors'], new['design']['colors'])
    check('sem números, o gráfico é um exemplo avisado', next(x for x in new['sections'] if x['type'] == 'chart')['points'] == [] and off.locator('.site-chart.is-example .site-note').count() == 1)
    say(off, 'Coloque um gráfico: janeiro 120, fevereiro 180, março 150, abril 210 e maio 260'); graph = [x for x in project(off)['sections'] if x['type'] == 'chart']
    check('os números escritos entram no gráfico, sem criar outro', len(graph) == 1 and [x['value'] for x in graph[0]['points']] == ['120', '180', '150', '210', '260'] and graph[0]['layout'] == 'line' and off.locator('.site-chart.is-example').count() == 0, graph)
    say(off, 'Mude para gráfico de barras'); check('troca o formato do gráfico', off.locator('.site-chart.form-bars').count() == 1)
    check('nenhuma chamada paga e nenhum erro', not off.calls and not off.problems, (off.calls, off.problems))

    print('\nTamanhos de tela')
    for width in (320, 390, 768, 1280):
        pg.set_viewport_size({'width': width, 'height': 800}); pg.wait_for_timeout(80)
        check(f'{width} px: nada sobra na lateral', pg.evaluate('document.documentElement.scrollWidth <= innerWidth') and pg.evaluate("document.querySelector('.st-main').scrollWidth <= document.querySelector('.st-main').clientWidth + 1"))
    b.close()

print(f'{sum(results)} passaram, {len(results) - sum(results)} falharam')
sys.exit(0 if all(results) else 1)
