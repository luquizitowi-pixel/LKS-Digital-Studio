"""Construtor, prévia, preços e Pix no navegador. Uso: node tests/e2e-servers.js & python3 tests/e2e_construtor.py"""
import json, os, re, subprocess, sys, urllib.request
from playwright.sync_api import sync_playwright
from navegador import B, IDEA, MODE, PNG, check, create, question, results, shot, store, until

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
    ctx.set_default_timeout(10000)
    ctx.route('https://images.pexels.com/**', lambda r: r.fulfill(content_type='image/png', body=PNG))  # o CSP continua valendo
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    pg.goto(B + '#builder')
    pg.click('#intro-skip')

    print('\nConstrutor')
    check('tela nova cobre o site da LKS, sem o menu antigo', pg.evaluate("(() => { const b = document.getElementById('view-builder').getBoundingClientRect(); return [b.x, b.y, b.width, b.height] })()") == [0, 0, 390, 844] and not pg.is_visible('#site-header') and not pg.is_visible('.lks-bar') and pg.is_visible('#st-hello'))
    shot(pg, '0-inicio')
    check('botão bloqueado sem descrição', pg.is_disabled('#builder-start'))
    sent = []
    pg.on('request', lambda q: sent.append(q.post_data_json) if q.url.endswith('/api/builder') else None)
    pg.fill('#builder-prompt', IDEA)
    pg.click('#builder-start')
    question(pg, 'Qual cor')
    check('a ideia do cliente aparece na conversa', IDEA in pg.inner_text('#bchat-log'))
    shot(pg, '1-pergunta')
    pg.fill('#builder-prompt', 'Azul bem escuro'); pg.keyboard.press('Enter')
    question(pg, 'catálogo')
    pg.click('#bchat-options button:has-text("Sim")')
    question(pg, 'O que mais')
    pg.click('#bchat-options button:has-text("Sobre nós")'); pg.click('#bchat-options button:has-text("Galeria")')
    shot(pg, '2-opcoes')
    pg.click('#bchat-options button:has-text("Continuar")')
    pg.wait_for_selector('#loja-phone')
    check('antes de criar, pede os dados da loja', 'dados da sua loja' in pg.inner_text('#bchat-log') and pg.locator('#bchat-options button:has-text("Pular")').count() == 0)
    pg.click('.st-store button[type=submit]')
    check('sem telefone e cidade não cria, e diz o que falta', 'com DDD' in pg.inner_text('#loja-phone-erro') and 'cidade' in pg.inner_text('#loja-city-erro') and pg.evaluate("document.activeElement.id") == 'loja-phone')
    pg.fill('#loja-phone', '999990000'); pg.fill('#loja-email', 'errado'); pg.fill('#loja-city', 'Bauru, SP'); pg.click('.st-store button[type=submit]')
    check('número sem DDD e e-mail errado são recusados', pg.is_visible('#loja-phone-erro') and pg.is_visible('#loja-email-erro') and not pg.is_visible('#loja-city-erro'))
    check('formulário cabe na tela do celular', pg.evaluate("(() => { const f = document.querySelector('.st-store'); return f.scrollWidth <= f.clientWidth && document.documentElement.scrollWidth <= innerWidth })()")); shot(pg, '2b-dados')
    store(pg, email='contato@padarianova.com.br', address='Rua das Flores, 10', instagram='@padarianova', hours='seg a sab 6h às 20h')
    pg.wait_for_selector('#builder-preview .preview-title')
    got = [a['answer'] for a in sent[-1]['answers']]
    check('respostas digitadas, por botão e múltiplas vão para a IA', got[:3] == ['Azul bem escuro', 'Sim', 'Sobre nós, Galeria'], got)
    check('gera e mostra a prévia', pg.inner_text('.preview-title') == 'Site de teste' and pg.locator('.preview-section').count() == 4)
    check('identidade e catálogo aparecem no site', pg.evaluate("getComputedStyle(document.getElementById('builder-preview')).backgroundColor") == 'rgb(251, 245, 234)' and pg.locator('.preview-catalog .site-tile').count() == 2)
    check('a IA explica a identidade escolhida', 'pão saindo do forno' in pg.inner_text('#bchat-log'))
    until(pg, "document.querySelectorAll('#builder-preview img.site-photo').length === 3")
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
    pg.click('#st-back'); pg.wait_for_selector('#view-inicio h1')
    check('botão voltar leva à tela inicial da LKS', pg.is_visible('#view-inicio h1') and not pg.is_visible('#view-builder') and pg.is_visible('#site-header'))
    pg.go_back()
    check('ao entrar de novo, a conversa e o site continuam', pg.is_visible('.preview-title'))
    pg.click('[data-a="fotos"]')
    check('lista todos os espaços de foto', pg.locator('.sp-photos li').count() == 3)
    pg.set_input_files('.sp-photos li:first-child input', {'name': 'minha.png', 'mimeType': 'image/png', 'buffer': PNG})
    pg.wait_for_selector('#st-panel-say:has-text("Foto trocada: Capa")')
    check('a foto do cliente entra na capa sem sair do aparelho', pg.get_attribute('.site-hero img', 'src').startswith('data:image/jpeg'))
    pg.set_input_files('.sp-photos li:first-child input', {'name': 'x.png', 'mimeType': 'image/png', 'buffer': b'nada'})
    pg.wait_for_selector('#st-panel-say:has-text("Não foi possível abrir")')
    check('arquivo inválido mantém a foto anterior', pg.get_attribute('.site-hero img', 'src').startswith('data:image/jpeg'))
    pg.click('#st-panel-close')
    pg.click('[data-a="editar"]')
    pg.fill('.preview-title', 'Padaria Nova')
    pg.click('[data-a="editar"]')
    check('edição manual é salva e contada', pg.inner_text('.preview-title') == 'Padaria Nova' and '4 restantes' in pg.inner_text('[data-a="editar"]'))

    print('\nPreços e Pix')
    pg.click('[data-a="publicar"]')
    plans = pg.inner_text('.lks-plans')
    shot(pg, '4-publicar')
    check('mostra os três preços oficiais', plans.count('R$ 29,90 para publicar, uma única vez') == 2 and all(v in plans for v in ['R$ 12,00 por mês', 'R$ 79,90 por ano']), plans)
    old = re.search(r'19,90|24,90|49,90|69,80|R\$ 5(?!\d)', plans)
    check('nenhum preço antigo na tela', not old, plans)
    for option, value, label in [('publicar', '41.90', 'R$ 41,90'), ('dominio', '109.80', 'R$ 109,80'), ('ano', '79.90', 'R$ 79,90'), ('mes', '12.00', 'R$ 12,00')]:
        button = f'[data-opcao="{option}"]'
        text = pg.inner_text(button)
        pg.click(button)
        code = pg.input_value('.lks-pix textarea')
        check(f'{option}: botão, pedido e código Pix cobram {label}',
              label in text and label in pg.inner_text('.lks-pix h3') and pix_fields(code)['54'] == value, (text, code))
        until(pg, "!document.querySelector('.lks-pix canvas').hidden")
        check(f'{option}: código Pix íntegro (CRC) e com QR', crc(code[:-4]) == code[-4:] and pg.evaluate("document.querySelector('.lks-pix canvas').width") > 100, code)
    pg.click('.lks-pix button:has-text("Já paguei")')
    pg.wait_for_selector('#view-builder', state='hidden', timeout=5000); pg.wait_for_selector('#support-form', state='visible', timeout=5000)  # a troca de aba é animada
    message = pg.input_value('#f-message')
    check('ir ao suporte fecha a tela cheia', not pg.is_visible('#view-builder') and pg.is_visible('#acc-ajuda'))
    check('"Já paguei" leva pedido e valor ao suporte', pg.input_value('#f-service') == 'Pagamento e publicação' and 'Mensalidade (R$ 12,00)' in message and 'Padaria Nova' in message, message)
    check('a equipe recebe a identidade visual para publicar igual', 'Identidade: Nature & Organic; cores #4b2e20' in message, message)
    check('a equipe recebe contatos e fotos usadas', 'WhatsApp: (14) 99999-0000' in message and '(Pexels)' in message and 'Fotos próprias do cliente: Capa' in message, message)

    print('\nMemória e conversas')
    pg.goto(B + '#builder'); pg.reload()
    check('ao recarregar, começa uma conversa nova', pg.is_visible('#st-hello') and not pg.is_visible('#builder-preview'))
    check('menu de conversas fechado não recebe foco', pg.evaluate("document.getElementById('st-side').inert") and not pg.is_visible('.st-chat'))
    pg.click('#st-menu'); pg.wait_for_selector('.st-chat'); pg.wait_for_timeout(300)
    check('o menu lista a conversa com o nome do site', 'Padaria Nova' in pg.inner_text('.st-chat') and 'site criado' in pg.inner_text('.st-chat'))
    pg.click('.st-memory summary')
    check('mostra o que a IA lembra do cliente', 'Tem uma padaria em Bauru' in pg.inner_text('#st-facts'))
    shot(pg, '5-conversas')
    pg.click('.st-chat'); pg.wait_for_selector('#builder-preview .preview-title')
    check('reabre a conversa com o site, a edição e a foto trocada', IDEA in pg.inner_text('#bchat-log') and pg.inner_text('.preview-title') == 'Padaria Nova')
    until(pg, "(document.querySelector('.site-hero img') || {src: ''}).src.startsWith('data:image/jpeg')")

    chat = []
    pg.on('request', lambda q: chat.append(q.post_data_json) if q.url.endswith('/api/conversa') else None)
    def talk(text):
        pg.fill('#builder-prompt', text); pg.click('#builder-start')
        until(pg, "t => { const m = document.querySelectorAll('.st-log .is-ai'); return m.length && m[m.length - 1].textContent.includes(t) && !document.querySelector('.st-busy') }", 'Entendi: ' + text)
    talk('Gostei muito')
    check('a conversa continua abaixo do site, com o histórico', 'Entendi: Gostei muito' in pg.inner_text('#bchat-log-after') and any(IDEA == m['text'] for m in chat[-1]['history']) and chat[-1]['stage'] == 'criado')
    pg.fill('#builder-prompt', 'Mude a cor para azul'); pg.click('#builder-start')
    pg.wait_for_selector('#bchat-options button:has-text("Desfazer a mudança")')
    edit = sent[-1]
    check('pedido na conversa muda o site pronto, sem criar outro', pg.inner_text('.preview-title') == 'Padaria Azul' and pg.locator('.preview-steps').count() == 1 and 'Deixei o site azul' in pg.inner_text('#bchat-log-after'))
    check('a IA recebe o pedido completo e nenhuma foto', edit['step'] == 'edit' and edit['request'] == 'Pedido completo: Mude a cor para azul' and 'data:image' not in json.dumps(edit) and 'pexels' not in json.dumps(edit))
    check('a foto do cliente continua depois da mudança', pg.get_attribute('.site-hero img', 'src').startswith('data:image/jpeg'))
    pg.click('#bchat-options button:has-text("Desfazer a mudança")')
    check('desfazer a mudança da IA volta o site e as edições', pg.inner_text('.preview-title') == 'Padaria Nova' and pg.locator('.preview-steps').count() == 0)
    talk('Quero uma nova versão')
    pg.click('#bchat-options button:has-text("Criar nova versão")')
    pg.wait_for_selector('#bchat-options button:has-text("Voltar para a versão anterior")')
    check('nova versão leva o pedido de mudança e mantém os contatos', 'nova versão' in sent[-1]['answers'][0]['answer'] and pg.inner_text('.preview-title') == 'Site de teste' and '99999-0000' in pg.inner_text('.site-contact'), sent[-1])
    pg.click('#bchat-options button:has-text("Voltar para a versão anterior")')
    check('dá para voltar à versão anterior, com as edições', pg.inner_text('.preview-title') == 'Padaria Nova' and pg.locator('#builder-preview .preview-title').count() == 1)

    print('\nAnexos e voz')
    pg.click('.st-head [data-new-chat]')
    check('nova conversa limpa a tela', pg.is_visible('#st-hello') and not pg.is_visible('#builder-preview'))
    pg.click('#st-plus')
    check('o botão + oferece foto na hora, imagem e arquivo', pg.locator('.st-plus-menu label').all_inner_texts() == ['Tirar foto', 'Escolher imagem', 'Anexar arquivo'] and pg.get_attribute('#st-camera', 'capture') == 'environment')
    shot(pg, '6-anexos')
    pg.set_input_files('#st-image', {'name': 'logo.png', 'mimeType': 'image/png', 'buffer': PNG})
    pg.wait_for_selector('#st-tray img')
    pg.set_input_files('#st-file', {'name': 'cardapio.txt', 'mimeType': 'text/plain', 'buffer': 'Pão R$ 1'.encode()})
    pg.wait_for_selector('#st-tray li:nth-child(2)')
    pg.set_input_files('#st-file', {'name': 'x.docx', 'mimeType': 'application/msword', 'buffer': b'x'})
    until(pg, "document.getElementById('builder-status').textContent.includes('Word')")
    check('arquivo não aceito explica o que fazer e mantém os outros', pg.locator('#st-tray li').count() == 2)
    talk('Olhe meu logo')
    check('imagem e arquivo vão para a IA', [f['kind'] for f in chat[-1]['attachments']] == ['image', 'text'] and chat[-1]['attachments'][0]['data'].startswith('/9j/') and chat[-1]['memory'] == ['Tem uma padaria em Bauru'], chat[-1])
    talk('Lembra do logo?')
    check('depois, só a nota do anexo é reenviada', chat[-1]['attachments'] == [] and 'Nota do anexo 1' in chat[-1]['history'][0]['text'])
    check('Enter não envia mensagem vazia', pg.is_disabled('#builder-start'))
    pg.click('#st-menu'); pg.wait_for_timeout(300)
    pg.click('.st-list li:has([aria-current]) summary'); pg.click('.st-row-menu[open] button:has-text("Apagar")')
    pg.click('.st-ask button:has-text("Cancelar")')
    check('apagar pede confirmação e dá para cancelar', pg.locator('.st-chat').count() == 2)
    pg.click('.st-list li:has([aria-current]) summary'); pg.click('.st-row-menu[open] button:has-text("Apagar")')
    pg.click('.st-ask button:has-text("Apagar")')
    until(pg, "document.querySelectorAll('.st-chat').length === 1")
    pg.keyboard.press('Escape'); pg.wait_for_selector('#st-side', state='hidden')
    check('apagar a conversa e fechar o menu com Esc', pg.is_visible('#st-hello') and not pg.is_visible('.st-chat'))
    voice = ctx.new_page()
    voice.on('pageerror', lambda e: errors.append(str(e)))
    voice.add_init_script("""window.starts = 0; window.webkitSpeechRecognition = window.SpeechRecognition = class {
        start() { window.starts++; const said = ['quero um site', 'para minha loja'][window.starts - 1];
          setTimeout(() => { if (said) this.onresult({ results: [[{ transcript: said }]] }); }, 30);
          if (window.starts < 3) setTimeout(() => this.onend(), 60); }
        stop() { this.onend(); } }""")
    voice.goto(B + '#builder'); voice.click('#intro-skip')
    voice.click('#st-mic'); until(voice, "() => window.starts === 3")
    check('a voz vira texto no campo, frase por frase', voice.input_value('#builder-prompt') == 'quero um site para minha loja' and voice.get_attribute('#st-mic', 'aria-pressed') == 'true', voice.input_value('#builder-prompt'))
    voice.click('#st-mic')
    check('tocar de novo para a gravação e mantém o texto', voice.get_attribute('#st-mic', 'aria-pressed') == 'false' and not voice.is_disabled('#builder-start'))
    policy = voice.request.get(B).headers['permissions-policy']
    check('microfone e câmera liberados só para o próprio site', 'microphone=(self)' in policy and 'camera=(self)' in policy, policy)
    voice.close()

    pg.evaluate("localStorage.setItem('lksEdicoes', '5')")
    pg.goto(B + '#builder'); pg.reload()
    create(pg)
    pg.click('[data-a="editar"]')
    until(pg, "!document.querySelector('.lks-plans').hidden")
    check('fim das edições grátis mostra os planos, com a hospedagem de R$ 12,00', 'R$ 12,00 por mês' in pg.inner_text('.lks-plans') and 'edições de texto grátis acabaram' in pg.inner_text('.lks-preview-actions'))
    check('nenhum erro de console', not errors, errors)

    print('\nPedido longo')
    pg.close(); pg = ctx.new_page(); pg.set_extra_http_headers({'x-real-ip': '203.0.113.77'})
    pg.on('pageerror', lambda e: errors.append(str(e)))
    calls = []; pg.on('request', lambda q: calls.append(q.post_data_json) if '/api/' in q.url and q.method == 'POST' else None)
    pg.goto(B + '#builder'); pg.click('#intro-skip')
    body = ['Quero um site para minha padaria em Bauru.', 'FATO quero um site com forno a lenha', 'Telefone (14) 3333-4444'] + [f'linha {i} com um detalhe do site' for i in range(19997)]
    paste = "t => { const i = document.getElementById('builder-prompt'), d = new DataTransfer(), at = performance.now(); i.focus(); i.select(); d.setData('text/plain', t); i.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); return performance.now() - at }"
    took = pg.evaluate(paste, '\n'.join(body + ['mais uma'])); check('colar 20.000 linhas não trava a tela', took < 3000 and len(pg.input_value('#builder-prompt')) > 500000, took)
    check('conta as linhas enquanto escreve', '20.001 de 20.000' in pg.inner_text('#builder-status'))
    pg.click('#builder-start'); check('acima de 20.000 linhas avisa e guarda o texto', 'O máximo é 20.000 linhas' in pg.inner_text('#builder-status') and len(pg.input_value('#builder-prompt')) > 500000 and not calls)
    pg.evaluate(paste, '\n'.join(body)); pg.click('#builder-start'); question(pg, 'Qual cor')
    check('20.000 linhas são aceitas e lidas uma vez só', [c.get('step') for c in calls] == ['resumo', None, 'questions'] and len(calls[0]['message']) > 500000 and 'forno a lenha' in calls[1]['message'] and len(calls[1]['message']) <= 12000 and 'forno a lenha' in calls[2]['prompt'])
    check('a mensagem longa aparece recolhida', pg.locator('.st-long').count() == 1 and '20.000 linhas' in pg.inner_text('.st-long summary') and 'linha 19996' not in pg.inner_text('#bchat-log'))
    pg.click('.st-long summary'); until(pg, "document.querySelector('.st-long pre').textContent.includes('linha 19996')"); shot(pg, '8-longo'); pg.click('.st-long summary')
    pg.fill('#builder-prompt', 'não sei'); pg.keyboard.press('Enter'); question(pg, 'catálogo')
    check('quem não sabe recebe uma recomendação antes da próxima pergunta', 'Recomendo azul, que passa confiança.' in pg.locator('.st-log .is-ai').last.inner_text())
    pg.click('#bchat-options button:has-text("Pular")')
    for text in ['O que mais']: question(pg, text); pg.click('#bchat-options button:has-text("Pular")')
    pg.wait_for_selector('#loja-phone'); check('o telefone escrito no pedido já vem preenchido', pg.input_value('#loja-phone') == '(14) 3333-4444')
    pg.fill('#loja-name', 'Forno da Vila'); pg.uncheck('#loja-whatsapp'); pg.fill('#loja-city', 'Bauru, SP'); pg.click('.st-store button[type=submit]'); pg.wait_for_selector('#builder-preview .preview-title')
    made = [c for c in calls if 'answers' in c][-1]['answers'][0]['answer']
    check('a recomendação aceita segue para a criação do site', 'Recomendo azul' in made and 'não sei' in made, made)
    check('o nome da loja vira o nome do site, e o botão liga para ela', pg.inner_text('.preview-title') == 'Forno da Vila' and pg.get_attribute('.site-hero a.site-button', 'href') == 'tel:+551433334444')
    check('nenhum erro na página com o pedido longo', not errors, errors)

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
    for text in ['sensação', 'catálogo', 'mais alguma coisa']:
        question(pg, text); pg.click('#bchat-options button:has-text("Pular")')
    store(pg)
    pg.wait_for_selector('#bchat-options button:has-text("Tentar de novo")')
    shot(pg, '7-falha')
    check('falha ao criar mostra aviso', 'Não foi possível gerar' in pg.inner_text('#bchat-log'))
    urllib.request.urlopen(MODE + 'ok').read()
    pg.click('#bchat-options button:has-text("Tentar de novo")')
    pg.wait_for_selector('#builder-preview .preview-title')
    check('"Tentar de novo" cria o site sem repetir as perguntas', pg.locator('.preview-section').count() == 4 and '99999-0000' in pg.inner_text('.site-contact'))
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
                return { ok: Boolean(LKS.projeto.clean(p)), scroll: document.documentElement.scrollWidth > innerWidth, wide, look: site.className };
            }""", project)
            looks.add(found['look'])
            if not found['ok'] or found['scroll'] or found['wide']: problems.append((width, project['title'], found))
    check(f'{len(projects)} identidades sorteadas cabem no celular e no computador, sem erros', not problems, problems[:3])
    check('as identidades são diferentes entre si', len(looks) >= len(projects) * 0.95, len(looks))
    br.close()

print(f'\n{sum(results)} passaram, {len(results) - sum(results)} falharam')
sys.exit(0 if all(results) else 1)
