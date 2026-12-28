"""Conta pela tela: cadastro, entrada, senha nova, senha nova de quem tem celular cadastrado e sair de todos os aparelhos."""
from playwright.sync_api import sync_playwright
from tela import *

def say(pg, text, limit=12): until(pg, "t => document.getElementById('lks-auth-status').textContent.includes(t)", text, limit=limit)
def fill(pg, email, senha): pg.fill('#lks-auth-email', email); pg.fill('#lks-auth-password', senha)

with Plataforma() as P, sync_playwright() as pw:
    b = pw.chromium.launch()
    pg = page(b, P); pg.evaluate("location.hash='conta'"); pg.wait_for_selector('#lks-auth-form:not([hidden])')
    fill(pg, 'ana@teste.dev', 'curta'); pg.click('#lks-auth-login'); say(pg, 'entre 8 e 128'); check('senha curta explica', True)
    fill(pg, 'ana@teste.dev', SENHA); pg.click('#lks-auth-login'); say(pg, 'E-mail ou senha incorretos'); check('não diz se o e-mail tem conta', True)
    pg.click('#lks-auth-register'); pg.fill('#lks-auth-name', 'Ana'); pg.click('#lks-auth-register'); say(pg, 'Conta criada'); check('cadastro entra na conta', pg.inner_text('#lks-account-detail') == 'ana@teste.dev' and pg.inner_text('#lks-account-name') == 'Ana')
    check('o perfil nasce junto', P.cmd('sql', 'select count(*) from public.profiles') == '1')
    check('a inicial aparece no topo', pg.inner_text('#acc-letter') == 'A')
    # Google: o botão só existe quando o servidor de login diz que está ligado
    off = page(b, P); off.evaluate("location.hash='conta'"); off.wait_for_selector('#lks-auth-form:not([hidden])'); off.wait_for_timeout(400); check('sem Google ligado, o botão não aparece', off.is_hidden('#acc-google') and off.is_hidden('#acc-ways'))
    g = page(b, P); g.context.route('**/auth/v1/settings', lambda r: r.fulfill(json={'external': {'google': True}})); g.context.route('**/auth/v1/authorize**', lambda r: r.fulfill(body='google'))
    g.goto(P.url + '#conta'); g.reload(); g.wait_for_selector('#acc-google', state='visible'); shot(g, 'conta-google')
    with g.expect_request('**/auth/v1/authorize**') as went: g.click('#acc-google')
    check('o botão leva ao Google e pede para voltar à conta', 'provider=google' in went.value.url and 'conta%3Dgoogle' in went.value.url, went.value.url)
    g.goto(P.url + '?conta=google#error=access_denied&error_code=x'); g.wait_for_selector('#lks-auth-form:not([hidden])'); say(g, 'Não deu certo entrar com o Google'); check('desistir do Google explica', True)
    # sair de todos os aparelhos
    two = page(b, P); login(two, 'ana@teste.dev'); two.click('#acc-tab-seguranca'); check('sair de todos aparece para quem está na conta', two.is_visible('#lks-auth-everywhere')); shot(two, 'conta-seguranca')
    two.click('#lks-auth-everywhere'); two.click('.st-ask .btn-primary'); say(two, 'Você saiu da conta em todos os aparelhos'); check('sair de todos fecha neste aparelho', two.is_visible('#lks-auth-form') and two.is_hidden('#lks-auth-everywhere'))
    session = pg.evaluate("() => LKSAuth.getSession().then(s => fetch('/api/projetos?acao=listar', { headers: { Authorization: 'Bearer ' + s.access_token } })).then(r => r.status)"); check('o outro aparelho perde o acesso na hora', session == 401, session)
    # senha nova
    pg.goto(P.url + '?conta=senha' + P.cmd('recovery', 'ana@teste.dev')); pg.wait_for_selector('#lks-auth-new', state='visible'); say(pg, 'Escolha a senha nova')
    pg.fill('#lks-auth-new-password', 'outra-senha-de-teste'); pg.click('#lks-auth-new button'); say(pg, 'Senha nova salva'); check('troca a senha pelo link, sem pedir código a quem não cadastrou celular', pg.is_hidden('#lks-auth-code-row'))
    three = page(b, P); three.evaluate("location.hash='conta'"); three.wait_for_selector('#lks-auth-form:not([hidden])'); fill(three, 'ana@teste.dev', SENHA); three.click('#lks-auth-login'); say(three, 'incorretos'); fill(three, 'ana@teste.dev', 'outra-senha-de-teste'); three.click('#lks-auth-login'); say(three, 'Você entrou'); check('a senha velha não vale mais', True)
    # quem é da equipe: o link do e-mail sozinho não troca a senha
    P.cmd('signUp', 'dona@teste.dev'); P.cmd('sql', "insert into public.lks_admins (user_id, role) select id, 'proprietario' from auth.users where email='dona@teste.dev'"); secret = P.cmd('panel', 'dona@teste.dev')
    d = page(b, P); d.goto(P.url + '?conta=senha' + P.cmd('recovery', 'dona@teste.dev')); d.wait_for_selector('#lks-auth-new', state='visible'); d.fill('#lks-auth-new-password', 'senha-nova-da-dona'); d.click('#lks-auth-new button')
    d.wait_for_selector('#lks-auth-code', state='visible'); say(d, 'código do seu celular'); check('com celular cadastrado, o link do e-mail não basta', True); shot(d, 'conta-senha-codigo')
    d.fill('#lks-auth-code', '000000'); d.click('#lks-auth-new button'); say(d, 'Código errado'); d.fill('#lks-auth-code', totp(secret)); d.click('#lks-auth-new button'); say(d, 'Senha nova salva'); check('com o código a senha é trocada', d.is_hidden('#lks-auth-new'))
    expired = page(b, P); expired.goto(P.url + '?conta=senha#error=access_denied&error_code=otp_expired'); expired.wait_for_selector('#lks-auth-form:not([hidden])'); say(expired, 'expirou'); say(expired, 'Esqueci a senha'); check('link de senha vencido manda pedir outro', True)
    used = page(b, P); used.goto(P.url + '?conta=confirmada#error=access_denied&error_code=otp_expired'); used.wait_for_selector('#lks-auth-form:not([hidden])'); say(used, 'tente entrar normalmente')
    check('confirmação já usada orienta a entrar, sem falar em senha esquecida', 'Esqueci' not in used.inner_text('#lks-auth-status')); fill(used, 'ana@teste.dev', 'outra-senha-de-teste'); used.click('#lks-auth-login'); say(used, 'Você entrou'); check('e entrar funciona logo depois', True)
    bare = page(b, P); bare.goto(P.url + '?conta=confirmada'); bare.wait_for_selector('#lks-auth-form:not([hidden])'); say(bare, 'tente entrar normalmente'); check('confirmação aberta em outro aparelho também orienta a entrar', True)
    check('sem rolagem lateral', all(overflow(x) <= 0 for x in (pg, two, d)))
    bad = [m for x in (pg, two, three, d, expired, used, bare, off, g) for m in x.problems]; check('nenhum erro no navegador', not bad, bad)
    b.close()
finish()
