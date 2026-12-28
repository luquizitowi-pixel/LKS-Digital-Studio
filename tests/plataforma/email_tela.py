"""Troca do e-mail de entrada, com os links de confirmação enviados pelo login real para uma caixa de teste."""
from playwright.sync_api import sync_playwright
from tela import *

with Plataforma(LKS_TESTE_CONFIRMA='1') as P, sync_playwright() as pw:
    b = pw.chromium.launch(); pg = page(b, P); pg.evaluate("location.hash='conta'"); pg.click('#lks-auth-register'); pg.fill('#lks-auth-name', 'Ana'); pg.fill('#lks-auth-email', 'ana@teste.dev'); pg.fill('#lks-auth-password', SENHA); pg.click('#lks-auth-register'); until(pg, "() => document.getElementById('lks-auth-status').textContent.includes('Enviamos um link')"); P.cmd('sql', 'update auth.users set email_confirmed_at = now()'); pg.reload(); login(pg, 'ana@teste.dev'); until(pg, "() => document.getElementById('c-desde').textContent !== '...'"); pg.click('#acc-tab-perfil')
    pg.click('#c-email-trocar'); pg.fill('#acc-ask-0', 'nova@teste.dev'); pg.fill('#acc-ask-1', 'senha-errada-x'); pg.click('.acc-dialog .btn-primary'); until(pg, "() => document.querySelector('.acc-dialog .sp-error').textContent.includes('senha atual está errada')"); check('pede a senha certa', True)
    pg.fill('#acc-ask-1', SENHA); pg.click('.acc-dialog .btn-primary'); until(pg, "() => document.getElementById('c-email-texto').textContent.includes('nova@teste.dev')"); check('até confirmar, continua o e-mail antigo', pg.inner_text('#lks-account-detail') == 'ana@teste.dev')
    links = [m.split('href="')[1].split('"')[0].replace('&amp;', '&') for m in P.cmd('mails') if 'href="' in m and 'email_change' in m]; check('chega um link em cada e-mail', len(links) == 2, len(links))
    for link in links: pg.goto(link); pg.wait_for_timeout(700)
    pg.goto(P.url + '#conta'); pg.reload(); until(pg, "() => document.getElementById('lks-account-detail').textContent === 'nova@teste.dev'", limit=15); check('depois dos dois links, o e-mail muda', P.cmd('sql', 'select email from auth.users') == 'nova@teste.dev'); check('nenhum erro no navegador', not pg.problems, pg.problems[:4])
    pg = page(b, P); login(pg, 'nova@teste.dev')
    # links vencidos: cada um diz a saída certa, sem mostrar o código nem o texto do servidor
    old = lambda q, kind: (q.goto(P.url + '?conta=' + kind + '#error=access_denied&error_code=otp_expired&error_description=Email+link+SEGREDO'), until(q, "() => /venceu/.test(document.getElementById('lks-auth-status').textContent)"), q.inner_text('#lks-auth-status'))[2]
    said = old(pg, 'email'); check('troca de e-mail vencida manda conferir o Perfil, não a senha', 'Perfil' in said and 'Esqueci' not in said, said); check('e a pessoa continua dentro', pg.inner_text('#lks-account-detail') == 'nova@teste.dev')
    out = page(b, P)
    for kind, part in (('email', 'Entre na conta'), ('senha', 'Esqueci a senha'), ('confirmada', 'já estar confirmada')):
        said = old(out, kind); check('link vencido, sem estar na conta: ' + kind, part in said and 'SEGREDO' not in said and 'otp_' not in said and 'error' not in out.url, said)
    b.close()
finish()
