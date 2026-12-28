"""A jornada inteira de um cliente novo, em ordem e só pela tela: do primeiro acesso até administrar o site publicado.
Banco, login, e-mail de confirmação e hospedagem são os programas de verdade, neste computador. IA, fotos e Mercado Pago são SIMULADOS."""
import re
from playwright.sync_api import sync_playwright
from tela import *

SAY = "t => document.querySelector('.pb-say').textContent.includes(t)"
EMAIL = 'cliente@teste.dev'
def say(pg, text): until(pg, "t => document.getElementById('lks-auth-status').textContent.includes(t)", text)

with Plataforma(LKS_TESTE_CONFIRMA='1') as P, sync_playwright() as pw:
    b = pw.chromium.launch()
    pg = page(b, P)
    # construtor, sem conta
    pg.evaluate("location.hash='builder'"); pg.wait_for_selector('#builder-prompt', state='visible')
    pg.fill('#builder-prompt', N.IDEA); pg.click('#builder-start'); N.question(pg, 'Qual cor')
    pg.fill('#builder-prompt', 'não sei'); pg.keyboard.press('Enter'); N.question(pg, 'catálogo')
    check('descreve o negócio, a IA pergunta, e quem não sabe recebe recomendação', 'Recomendo azul' in pg.locator('.st-log .is-ai').last.inner_text())
    pg.click('#bchat-options button:has-text("Sim")'); N.question(pg, 'O que mais'); pg.click('#bchat-options button:has-text("Pular")')
    N.store(pg, name='Forno da Vila', address='Rua das Flores, 10')
    pg.wait_for_selector('#builder-preview .preview-title')
    check('o site aparece na prévia com os dados do cliente', pg.inner_text('#builder-preview .preview-title') == 'Forno da Vila')
    # mudança pela conversa e à mão
    pg.fill('#builder-prompt', 'mude as cores para azul e mostre como encomendar'); pg.keyboard.press('Enter'); pg.wait_for_selector('#builder-preview .preview-steps')
    check('a mudança pedida na conversa aparece no site', 'Como encomendar' in pg.inner_text('#builder-preview'))
    pg.evaluate("LKS.estudio.change(p => { p.title = 'Forno da Vila'; p.sections[0].heading = 'Pão quente toda manhã'; })")
    # publicar pede conta; a conta precisa do link do e-mail
    pg.click('[data-a="publicar"]'); pg.wait_for_selector('#lks-auth-form', state='visible')
    pg.click('#lks-auth-register'); pg.fill('#lks-auth-name', 'Cliente'); pg.fill('#lks-auth-email', EMAIL); pg.fill('#lks-auth-password', SENHA); pg.click('#lks-auth-register'); say(pg, 'Enviamos um link')
    pg.fill('#lks-auth-password', SENHA); pg.evaluate("document.getElementById('lks-auth-name-row').hidden = true"); pg.click('#lks-auth-login'); say(pg, 'Confirme seu e-mail')
    check('sem confirmar o e-mail, a conta não abre', pg.is_visible('#lks-auth-form'))
    mail = P.cmd('mails')[-1]; link = re.search(r'href="([^"]+)"', mail).group(1).replace('&amp;', '&')
    check('o e-mail de confirmação chega ao cliente', EMAIL in mail and 'signup' in link, link)
    tab2 = pg.context.new_page(); tab2.problems = []; tab2.on('pageerror', lambda e: tab2.problems.append(str(e))); tab2.goto(link); say(tab2, 'E-mail confirmado')
    check('o link do e-mail abre a conta', tab2.inner_text('#lks-account-detail') == EMAIL and 'access_token' not in tab2.url, tab2.url)
    check('e mostra onde está o site que ele criou', 'Projetos' in tab2.inner_text('#lks-auth-status'), tab2.inner_text('#lks-auth-status')); shot(tab2, 'jornada-confirmado')
    tab2.close()
    pg.fill('#lks-auth-password', SENHA); pg.click('#lks-auth-login'); pg.wait_for_selector('#pb-slug')
    check('ao entrar, volta sozinho para a publicação', pg.evaluate('location.hash') == '#builder')
    # endereço e preço
    pg.fill('#pb-slug', 'forno-da-vila'); until(pg, "() => document.querySelector('.pb').textContent.includes('Livre: ')"); pg.click('text=Usar este endereço'); pg.wait_for_selector('.pb-url')
    text = pg.inner_text('.pb'); check('os preços aparecem antes de pagar', all(x in text for x in ['R$ 59,90', 'R$ 14,90 por mês', 'R$ 149,90 por ano', 'Pagar R$ 74,80']))
    live = P.site('forno-da-vila'); web = b.new_context(viewport={'width': 1280, 'height': 800}).new_page(); web.route('https://images.pexels.com/**', lambda r: r.fulfill(body=N.PNG, content_type='image/png'))
    # pagamento recusado e depois aprovado, com a tela fechada
    pg.click('.pb button:has-text("Pagar R$ 74,80")'); pg.wait_for_selector('.pb-pix')
    P.cmd('payLast', {'status': 'rejected'}); P.cmd('queue')
    check('pagamento recusado não publica', web.goto(live).status == 404 and P.cmd('sql', 'select status from public.lks_sites') == 'aguardando_pagamento')
    pg.close(); P.cmd('payLast', {}); P.cmd('queue')
    check('aprovado, publica sozinho com o celular fechado', P.cmd('sql', 'select status from public.lks_sites') == 'publicado')
    check('a cobrança é igual ao valor mostrado', P.cmd('sql', "select amount_cents from public.lks_orders where status='aprovado'") == '7480')
    # outro aparelho, sem conta
    ok = web.goto(live).status == 200; check('o site abre em outro aparelho, sem conta na LKS', ok and 'Pão quente toda manhã' in web.content() and 'Forno da Vila' in web.title(), web.title())
    check('o contato do cliente funciona no site', web.locator('a[href*="5514999990000"]').count() > 0); [(web.evaluate('y => scrollTo(0, y)', y), web.wait_for_timeout(150)) for y in range(0, web.evaluate('document.body.scrollHeight'), 500)]; web.evaluate('scrollTo(0, 0)'); web.wait_for_timeout(900); shot(web, 'jornada-site')
    # volta em outro aparelho e administra
    other = page(b, P); login(other, EMAIL); tab(other); other.wait_for_selector('.pl-badge.is-publicado')
    check('o cliente volta e encontra o site e o endereço', 'Forno da Vila' in other.inner_text('.pl-card'))
    other.click('.pl-card >> text=Abrir'); other.wait_for_selector('#builder-preview .preview-title', state='visible')
    other.evaluate("LKS.estudio.change(p => { p.sections[0].heading = 'Aberto aos domingos'; })"); other.click('[data-a="publicar"]')
    other.locator('button:has-text("Atualizar o site no ar")').click(); until(other, SAY, 'Seu site está no ar', limit=30); web.wait_for_timeout(5200); web.reload()
    check('a mudança feita depois chega ao site publicado', 'Aberto aos domingos' in web.content())
    bad = [m for x in (tab2, other, pg) for m in x.problems]; check('nenhum erro no navegador', not bad, bad)
    b.close()
finish()
