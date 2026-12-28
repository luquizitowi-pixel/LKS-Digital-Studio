"""Pela tela, como o cliente e a equipe fariam: renovação automática, cancelamento, devolução, preços, dados e fim da conta. Mercado Pago simulado."""
import io, zipfile
from playwright.sync_api import sync_playwright
from tela import *

SAY = "t => document.querySelector('.pb-say').textContent.includes(t)"
ADM = "t => document.getElementById('ad-say').textContent.includes(t)"
def body(a, text): until(a, "t => document.getElementById('ad-body').textContent.includes(t)", text, limit=15)
def plain(pg, where): return pg.inner_text(where).replace('\xa0', ' ')
def yes(pg): pg.click('.st-ask .btn-primary')

with Plataforma(LKS_RENOVACAO_CARTAO='1') as P, sync_playwright() as pw:
    b = pw.chromium.launch()
    for e in ['ana@teste.dev', 'dona@teste.dev']: P.cmd('signUp', e)
    P.cmd('sql', "insert into public.lks_admins (user_id, role) select id, 'proprietario' from auth.users where email='dona@teste.dev'"); secret = P.cmd('panel', 'dona@teste.dev'); P.cmd('sql', "delete from public.lks_rate where key like 'codigo:%'")
    a = page(b, P, 1280, 900); a.goto(P.url + 'admin'); a.wait_for_selector('#ad-login', state='visible'); a.fill('#ad-email', 'dona@teste.dev'); a.fill('#ad-password', SENHA); a.click('#ad-login button'); a.wait_for_selector('#ad-code', state='visible'); a.fill('#ad-digits', totp(secret)); a.press('#ad-digits', 'Enter'); body(a, 'Resumo do mês')
    # preços
    a.click('#ad-nav a[href="#precos"]'); body(a, 'Salvar preços'); check('preços atuais aparecem', a.input_value('#preco-publicacao') == '59.90' and a.input_value('#preco-mes') == '14.90' and a.input_value('#preco-ano') == '149.90')
    a.fill('#preco-mes', '15.50'); a.click('text=Salvar preços'); check('mudar preço pede confirmação com os valores', 'R$ 15,50 por mês' in plain(a, '.st-ask')); yes(a); until(a, ADM, 'Preços salvos'); shot(a, 'precos')
    pg = page(b, P); login(pg, 'ana@teste.dev'); new_site(pg); pg.click('[data-a="publicar"]'); pg.wait_for_selector('#pb-slug'); pg.fill('#pb-slug', 'flor-bela'); until(pg, "() => document.querySelector('.pb').textContent.includes('Livre: ')"); pg.click('text=Usar este endereço'); pg.wait_for_selector('.pb-url'); pg.wait_for_selector('.pb-plans'); check('a tela do cliente mostra o preço novo', 'R$ 15,50 por mês' in pg.inner_text('.pb') and 'Pagar R$ 75,40' in pg.inner_text('.pb'))
    a.fill('#preco-mes', '14.90'); a.click('text=Salvar preços'); yes(a); until(a, "() => document.getElementById('ad-body').textContent.replace(/\\u00a0/g, ' ').includes('R$ 74,80')")
    pg.click('.pb button:has-text("Pagar R$ 75,40")'); until(pg, "() => document.querySelector('.pb').textContent.includes('O preço mudou enquanto')"); check('preço mudou com a tela aberta: não leva ao pagamento e mostra o valor novo', pg.locator('.pb-pix').count() == 0 and pg.locator('.pb button:has-text("Pagar R$ 74,80")').count() == 1)
    pg.reload(); pg.wait_for_function('() => LKS.estudio.chats().length'); pg.evaluate("document.querySelector('#st-list button').click()"); pg.wait_for_selector('#builder-preview .preview-title'); pg.click('[data-a="publicar"]'); pg.wait_for_selector('.pb-pix')
    # paga e publica
    check('sem plano, não oferece renovação nem cancelamento', 'Cancelar plano' not in pg.inner_text('.pb') and 'Ligar renovação' not in pg.inner_text('.pb'))
    check('reabrir mostra o Pix com o preço novo', 'Pague R$ 74,80 com Pix' in pg.inner_text('.pb-pix')); P.cmd('payLast', {}); until(pg, "() => document.querySelector('.pl-badge.is-publicado') && document.querySelector('.pb')", limit=25)
    # renovação automática
    pg.click('summary:has-text("Ligar renovação automática")'); until(pg, "() => document.getElementById('pb-payer-mensal').value === 'ana@teste.dev'"); check('diz quando, quanto e que hoje não paga nada', 'R$ 14,90 por mês' in pg.inner_text('.pb-help') and 'Hoje você não paga nada' in pg.inner_text('.pb-help')); shot(pg, 'renovar')
    pg.fill('#pb-payer-mensal', 'recusado@mp.com'); pg.click('text=Ligar no Mercado Pago'); until(pg, SAY, 'não aceitou ligar a renovação'); check('e-mail recusado explica', True)
    pg.evaluate("document.querySelector('.pb-help').open = true"); pg.fill('#pb-payer-mensal', 'ana@mp.com'); pg.click('text=Ligar no Mercado Pago'); pg.wait_for_url('**/pagar/**'); check('vai para a página do provedor', True)
    pg.goto(P.cmd('authorizeLast')); until(pg, SAY, 'Renovação automática ligada', limit=20); check('na volta, aparece ligada', 'Próxima cobrança em' in pg.inner_text('.pb')); shot(pg, 'renovacao-ligada')
    a.click('#ad-nav a[href="#assinaturas"]'); body(a, 'ana@teste.dev'); check('a equipe vê a assinatura e a previsão do mês', 'R$ 14,90' in plain(a, '#ad-body')); shot(a, 'assinaturas')
    pg.click('text=Desligar renovação automática'); yes(pg); until(pg, SAY, 'Não haverá cobrança automática'); check('desligar funciona', 'Ligar renovação automática' in pg.inner_text('.pb'))
    # cancelar o plano e voltar atrás
    pg.click('.pb button:has-text("Cancelar plano")'); check('explica até quando fica no ar', 'continua no ar até' in pg.inner_text('.st-ask')); yes(pg); until(pg, SAY, 'Plano cancelado'); check('mostra que foi cancelado', 'Você cancelou este plano' in pg.inner_text('.pb')); shot(pg, 'cancelado')
    a.evaluate("location.hash='projetos'"); body(a, 'ana@teste.dev'); a.select_option('#ad-filter', 'cancelados'); until(a, "() => document.getElementById('ad-say').textContent === ''"); body(a, 'ana@teste.dev'); check('filtro de cancelados', True); a.select_option('#ad-filter', 'vencidos'); body(a, 'Nada encontrado'); check('filtro de inadimplentes', True)
    pg.click('text=Voltar atrás no cancelamento'); until(pg, SAY, 'Cancelamento desfeito'); check('voltar atrás', 'Cancelar plano' in pg.inner_text('.pb'))
    # baixar os arquivos
    with pg.expect_download() as d: pg.click('.pb button:has-text("Baixar os arquivos do site")')
    z = zipfile.ZipFile(io.BytesIO(open(d.value.path(), 'rb').read())); names = z.namelist(); check('zip íntegro, com página e estilos', z.testzip() is None and 'index.html' in names and any(n.endswith('.css') for n in names) and d.value.suggested_filename.endswith('.zip'), names)
    # devolução
    pg.evaluate("document.querySelectorAll('.pb-history').forEach(d => d.open = true)"); pg.click('.pb button:has-text("Pedir devolução")'); pg.fill('#pb-why', 'Mudei de ideia'); shot(pg, 'devolucao-pedir'); yes(pg); until(pg, SAY, 'Pedido enviado'); check('pedido aparece em análise', 'em análise' in pg.text_content('.pb'))
    a.click('#ad-nav a[href="#devolucoes"]'); body(a, 'Mudei de ideia'); check('a equipe vê o motivo e o prazo de 7 dias', 'até 7 dias' in a.inner_text('#ad-body')); shot(a, 'devolucoes')
    a.click('button:has-text("74,80")'); yes(a); check('devolver exige motivo', a.locator('.st-ask').count() == 1); a.fill('#ad-reason', 'pedido no prazo'); yes(a); body(a, 'Nada encontrado'); check('devolvido some da lista de espera', True)
    a.evaluate("location.hash='projetos'"); body(a, 'ana@teste.dev'); a.click('td .lks-link'); body(a, 'Dinheiro que pode ser devolvido'); check('projeto mostra renovações e nada mais a devolver', 'Nada para devolver' in a.inner_text('#ad-body') and 'Renovação automática' in a.inner_text('#ad-body')); shot(a, 'projeto-devolvido')
    pg.click('.pb [aria-label="Fechar"]'); pg.click('.pl-actions >> text=Publicação'); pg.wait_for_selector('.pb'); until(pg, "() => document.querySelector('.pb').textContent.includes('Devolução aprovada')"); check('o cliente vê a devolução aprovada', True); pg.click('.pb [aria-label="Fechar"]')
    # conta
    pg.click('#acc-tab-perfil'); pg.wait_for_selector('#p-nome', state='visible'); until(pg, "() => document.getElementById('p-nome').value"); shot(pg, 'conta-dados'); pg.fill('#p-nome', 'Ana Flor'); pg.click('#c-perfil-salvar'); until(pg, "() => document.getElementById('lks-account-name').textContent === 'Ana Flor'"); check('nome novo aparece no topo', pg.inner_text('#lks-account-name') == 'Ana Flor')
    pg.click('#acc-tab-seguranca'); pg.fill('#lks-me-old', 'errada-errada'); pg.fill('#lks-me-new', 'senha-nova-de-teste'); pg.click('#lks-me-password button'); until(pg, "() => document.getElementById('lks-me-say').textContent.includes('senha atual está errada')"); check('senha atual errada não troca', True)
    pg.fill('#lks-me-old', SENHA); pg.click('#lks-me-password button'); until(pg, "() => document.getElementById('lks-me-say').textContent === 'Senha trocada.'"); check('troca a senha', True); check('sem rolagem lateral', overflow(pg) <= 0)
    pg.click('#acc-tab-privacidade'); pg.click('#lks-me-close'); pg.fill('#lks-me-proof', SENHA); yes(pg); until(pg, "() => document.querySelector('.st-ask .sp-error').textContent.includes('Senha incorreta')"); check('apagar com a senha antiga é recusado', P.cmd('sql', "select count(*) from auth.users where email='ana@teste.dev'") == '1'); shot(pg, 'conta-apagar')
    pg.fill('#lks-me-proof', 'senha-nova-de-teste'); yes(pg); until(pg, "() => document.getElementById('lks-auth-status').textContent.includes('Sua conta foi apagada')", limit=20); check('conta apagada', P.cmd('sql', "select count(*) from auth.users where email='ana@teste.dev'") == '0' and pg.is_visible('#lks-auth-form')); shot(pg, 'conta-apagada')
    # celular
    m = []
    a.set_viewport_size({'width': 390, 'height': 844})
    for h in ['precos', 'assinaturas', 'devolucoes']:
        a.evaluate("h => location.hash = h", h); until(a, "() => document.getElementById('ad-say').textContent === '' && document.getElementById('ad-body').children.length")
        if overflow(a) > 0: m.append(h)
        shot(a, 'cel-' + h)
    check('telas novas do painel cabem no celular', not m, m)
    bad = [x for p in (pg, a) for x in p.problems]; check('nenhum erro no navegador', not bad, bad)
    b.close()
finish()
