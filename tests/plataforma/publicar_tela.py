"""Do site criado com a IA até o endereço no ar, só pela tela: conta, endereço, pagamento, publicação, atualização, falha e retirada."""
from playwright.sync_api import sync_playwright
from tela import *

SAY = "t => document.querySelector('.pb-say').textContent.includes(t)"
with Plataforma() as P, sync_playwright() as pw:
    b = pw.chromium.launch()
    pg = page(b, P)
    P.cmd('signUp', 'ana@teste.dev')
    new_site(pg)
    pg.click('[data-a="publicar"]'); pg.wait_for_selector('#lks-auth-form', state='visible')
    check('sem conta, publicar pede para entrar', 'para publicar' in pg.inner_text('#lks-auth-status'))
    pg.fill('#lks-auth-email', 'ana@teste.dev'); pg.fill('#lks-auth-password', SENHA); pg.click('#lks-auth-login')
    pg.wait_for_selector('#pb-slug')
    check('depois de entrar, volta para o site e abre a publicação', pg.evaluate("location.hash") == '#builder')
    go = pg.locator('.pb-block button.btn-primary', has_text='Publicar agora')
    check('botão desligado e diz o que falta', go.is_disabled() and 'escolher o endereço e pagar o plano' in pg.inner_text('.pb'))
    pg.fill('#pb-slug', 'admin'); until(pg, "() => document.querySelector('.pb').textContent.includes('reservado')"); check('nome reservado avisa na hora', True)
    pg.fill('#pb-slug', 'Padaria São José'); until(pg, "() => document.querySelector('.pb').textContent.includes('Livre: padaria-sao-jose.')"); shot(pg, 'pub-endereco')
    pg.click('text=Usar este endereço'); pg.wait_for_selector('.pb-url')
    check('endereço guardado', 'padaria-sao-jose.' in pg.inner_text('.pb-url'))
    check('sem rolagem lateral no celular', overflow(pg) <= 0 and pg.evaluate("(() => { const b = document.querySelector('.pb .st-dialog-body'); return b.scrollWidth <= b.clientWidth })()"))
    text = pg.inner_text('.pb'); check('preços e aviso do plano', 'R$ 29,90' in text and 'R$ 12,00 por mês' in text and 'R$ 79,90 por ano' in text and 'Pagar R$ 41,90' in text)
    pg.check('input[value=dominio]'); check('troca de plano muda o valor', pg.locator('.pb button:has-text("Pagar R$ 109,80")').count() == 1 and 'R$ 29,90 para publicar, uma única vez, e R$ 79,90 por ano' in pg.inner_text('.pb')); pg.check('input[value=mensal]')
    pg.click('.pb button:has-text("Pagar R$ 41,90")'); pg.wait_for_url('**/pagar/**'); check('vai para a página do provedor', pg.title() == 'Checkout simulado')
    # volta sem pagar
    pg.goto(P.url + '#conta'); tab(pg); until(pg, "() => document.querySelector('.pl-badge.is-aguardando_pagamento')"); check('projeto fica aguardando pagamento', True)
    pg.click('.pl-actions >> text=Publicação'); pg.wait_for_selector('text=Já paguei, conferir'); pg.click('text=Já paguei, conferir')
    until(pg, SAY, 'ainda não confirmou'); check('sem pagamento, conferir não libera', pg.locator('button:has-text("Publicar agora")').is_disabled())
    # paga; o aviso se perde e a volta do cliente confere
    back = P.cmd('payLast', {'notify': False}); pg.goto(back); pg.wait_for_selector('.pb', state='visible')
    until(pg, "() => document.querySelector('.pl-badge.is-publicado') && document.querySelector('.pb')", limit=25)
    check('pagamento confirmado publica sozinho', 'Abrir o site no ar' in pg.inner_text('.pb')); check('endereço da volta é limpo', '?' not in pg.url); shot(pg, 'pub-no-ar')
    link = pg.get_attribute('.pb a.btn-primary', 'href')
    site = b.new_context(viewport={'width': 390, 'height': 844}).new_page(); bad = []
    site.on('console', lambda m: bad.append(m.text) if m.type == 'error' else None); site.on('pageerror', lambda e: bad.append(str(e)))
    site.route('https://images.pexels.com/**', lambda r: r.fulfill(body=N.PNG, content_type='image/png'))
    site.goto(link); check('site abre no endereço, com estilo e sem erro', site.locator('.site h2, .site h3').count() > 1 and site.evaluate("getComputedStyle(document.querySelector('.site')).getPropertyValue('--site-primary') !== '' || getComputedStyle(document.querySelector('.site')).backgroundColor !== 'rgba(0, 0, 0, 0)'") and not bad, bad)
    if N.SHOTS: site.screenshot(path=N.SHOTS + '/pub-site.png')
    check('site publicado sem rolagem lateral', overflow(site) <= 0)
    check('versão igual: botão de atualizar desligado', pg.locator('button:has-text("Atualizar o site no ar")').is_disabled())
    pg.click('[aria-label="Fechar"]')

    # atualização
    pg.click('.pl-card >> text=Abrir'); pg.wait_for_selector('#builder-preview .preview-title', state='visible')
    check('plano pago libera as edições', pg.inner_text('[data-a="editar"]') == 'Editar textos')
    pg.evaluate("LKS.estudio.change(p => { p.sections[0].heading = 'Título novo no ar'; p.notice = 'Aberto no feriado'; p.sections.splice(1, 0, LKS.projeto.cleanSection({ type: 'video', heading: 'Vídeo', body: 'x', video: 'https://youtu.be/dQw4w9WgXcQ' }, 0)); })"); pg.click('[data-a="publicar"]')
    upd = pg.locator('button:has-text("Atualizar o site no ar")'); upd.wait_for(); check('avisa que há mudanças não publicadas', not upd.is_disabled() and 'Há mudanças' in pg.inner_text('.pb'))
    pg.click('text=Ver o que mudou'); pg.wait_for_selector('.pb .pl-changes'); check('mostra o que mudou desde a versão no ar', 'Seção "Título novo no ar": textos' in pg.inner_text('.pb .pl-changes'), pg.inner_text('.pb .pl-changes'))
    site.reload(); check('site no ar não muda antes de atualizar', 'Título novo no ar' not in site.content())
    P.cmd('fault', '/file/'); upd.click(); until(pg, "() => document.querySelector('.pb').textContent.includes('Tentando de novo sozinho')", limit=20)
    check('falha da hospedagem aparece e o site antigo segue', site.reload().status == 200); shot(pg, 'pub-andamento')
    P.cmd('fault'); P.cmd('sql', "update public.lks_deployments set next_attempt_at=now() where status='na_fila'")
    until(pg, SAY, 'Seu site está no ar', limit=30); site.wait_for_timeout(5200); site.reload(); check('atualização chega ao site', 'Título novo no ar' in site.content() and site.inner_text('.site-notice') == 'Aberto no feriado')
    site.route('https://www.youtube-nocookie.com/**', lambda r: r.fulfill(body='<!doctype html><title>player</title>', content_type='text/html')); bad.clear()
    site.click('.site-play'); site.wait_for_timeout(300)
    check('vídeo toca no site publicado sem esbarrar na política de segurança', any('youtube-nocookie.com/embed/dQw4w9WgXcQ' in f.url for f in site.frames) and not bad, bad)
    pg.click('summary:has-text("Publicações")'); check('histórico com as publicações', pg.locator('.pb-history li').count() >= 2); shot(pg, 'pub-historico')
    pg.click('text=Voltar a esta'); until(pg, SAY, 'Seu site está no ar', limit=30); site.wait_for_timeout(5200); site.reload(); check('volta para a versão anterior', 'Título novo no ar' not in site.content())
    # tirar do ar
    pg.click('text=Tirar do ar'); pg.click('.st-ask .btn-primary'); until(pg, SAY, 'saiu do ar'); site.wait_for_timeout(5200); check('tirar do ar funciona', site.goto(link).status == 404)
    # publicação continua com a tela fechada
    pg.locator('button:has-text("Publicar agora")').click(); until(pg, "() => document.querySelector('.pb-steps')"); pg.click('.pb [aria-label="Fechar"]'); P.cmd('queue')
    check('com a janela fechada, a fila termina', P.cmd('sql', 'select status from public.lks_sites') == 'publicado')
    # suspenso
    P.cmd('sql', "select public.lks_take_down(project_id, null, 'equipe', 'suspender', 'teste') from public.lks_sites"); pg.click('[data-a="publicar"]'); pg.wait_for_selector('.pb-warn')
    check('suspenso explica e trava', 'suspenso pela equipe' in pg.inner_text('.pb') and pg.locator('button:has-text("Atualizar o site no ar")').is_disabled())
    wide = page(b, P, 1280, 800); login(wide, 'ana@teste.dev'); tab(wide); wide.click('.pl-actions >> text=Publicação'); wide.wait_for_selector('.pb-block'); shot(wide, 'pub-desktop')
    check('nenhum erro no navegador', not pg.problems and not wide.problems, pg.problems + wide.problems)
    b.close()
finish()
