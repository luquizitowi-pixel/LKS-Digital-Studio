"""Painel da conta pela tela, com banco e login reais: perfil, foto, conexões, duas etapas, aparelhos, avisos, planos, dados e falhas. GitHub, e-mail e pagamento são simulados."""
import json
from playwright.sync_api import sync_playwright
from tela import *
from tela import page as open_page

# Com a máquina cheia, o Playwright repete o toque e rola até o botão. A rolagem suave do site deixaria esse movimento correndo durante as medidas.
def page(*a):
    pg = open_page(*a); quiet = "document.documentElement.style.scrollBehavior = 'auto'"
    pg.add_init_script("addEventListener('DOMContentLoaded', () => { " + quiet + " })"); pg.evaluate(quiet)
    return pg
def toast(pg, text): until(pg, "t => [...document.querySelectorAll('.st-toast')].some(n => n.textContent.includes(t) && n.checkVisibility())", text)
def go(pg, tab): pg.click('#acc-tab-' + tab); pg.wait_for_selector('#acc-' + tab, state='visible')
def yes(pg): pg.click('.st-ask .btn-primary')
def text(pg, sel): return pg.inner_text(sel)
def enter(pg, email=None):
    login(pg, email or 'ana@teste.dev'); until(pg, "() => document.getElementById('c-desde').textContent !== '...'")

with Plataforma() as P, sync_playwright() as pw:
    b = pw.chromium.launch()
    P.cmd('signUp', 'ana@teste.dev'); P.cmd('signUp', 'bia@teste.dev'); P.cmd('sql', "update auth.users set created_at = now() - interval '9 days'")
    pg = page(b, P); enter(pg)
    check('conta nova mostra zeros de verdade', pg.locator('#c-resumo strong').all_inner_texts() == ['0', '0', '0', 'Nenhum', '0', '0 bytes'] and text(pg, '#c-tipo') == 'Gratuito', pg.locator('#c-resumo strong').all_inner_texts())

    print('\nPerfil')
    go(pg, 'perfil'); check('salvar só acende quando algo muda', pg.is_disabled('#c-perfil-salvar') and pg.is_hidden('#c-foto-tirar'))
    pg.fill('#p-nome', 'Ana Flor'); pg.fill('#p-telefone', '(14) 99999-0000'); pg.fill('#p-cidade', 'Bauru'); pg.select_option('#p-fuso', 'America/Manaus'); check('avisa que não foi salvo', 'não salvas' in text(pg, '#c-perfil-aviso')); pg.wait_for_timeout(300); shot(pg, 'mc-perfil')
    check('Cancelar e Salvar ficam livres, sem nada por cima', all(pg.evaluate("s => { const r = document.querySelector(s).getBoundingClientRect(); return [.1, .5, .97].every(f => { const t = document.elementFromPoint(r.left + r.width * f, r.top + r.height / 2); return !!t && !!t.closest(s); }); }", s) for s in ('#c-perfil-cancelar', '#c-perfil-salvar')))
    pg.evaluate("scrollTo({ top: 400, behavior: 'instant' })"); pg.wait_for_timeout(900); at = pg.evaluate('scrollY'); pg.evaluate("document.querySelector('#acc-perfil h2').click()"); pg.wait_for_timeout(700); check('tocar na página não a faz rolar sozinha', abs(pg.evaluate('scrollY') - at) <= 3, [at, pg.evaluate('scrollY')])
    pg.click('#acc-tab-ajuda'); pg.click('.st-ask .btn-ghost'); check('trocar de seção com algo por salvar pergunta antes', pg.is_visible('#acc-perfil') and pg.input_value('#p-cidade') == 'Bauru')
    pg.click('#c-perfil-salvar'); toast(pg, 'Perfil salvo'); check('o nome muda no topo sem recarregar', text(pg, '#lks-account-name') == 'Ana Flor' and pg.is_disabled('#c-perfil-salvar'))
    pg.fill('#p-cidade', 'Outra'); pg.click('#c-perfil-cancelar'); check('cancelar volta ao que estava salvo', pg.input_value('#p-cidade') == 'Bauru')
    pg.fill('#p-nome', ''); pg.click('#c-perfil-salvar'); check('nome vazio explica', 'nome de exibição' in text(pg, '#c-perfil-erro')); pg.click('#c-perfil-cancelar')
    pg.fill('#p-telefone', '12'); pg.click('#c-perfil-salvar'); until(pg, "() => document.getElementById('c-perfil-erro').textContent.includes('telefone')"); check('telefone errado explica e mantém o texto', pg.input_value('#p-telefone') == '12'); pg.click('#c-perfil-cancelar')
    pg.set_input_files('#c-foto-arquivo', {'name': 'f.png', 'mimeType': 'image/png', 'buffer': N.PNG}); toast(pg, 'Foto alterada'); check('a foto aparece no topo', pg.is_visible('#c-foto-topo') and pg.evaluate("document.getElementById('c-foto-topo').naturalWidth") == 256)
    pg.set_input_files('#c-foto-arquivo', {'name': 'f.png', 'mimeType': 'image/png', 'buffer': b'isto nao e foto'}); toast(pg, 'Não foi possível abrir')
    go(pg, 'preferencias'); pg.click('label:has(input[value=claro])'); pg.click('label:has(input[value=grande])'); pg.wait_for_timeout(500)
    two = page(b, P, 1280, 900); enter(two); go(two, 'perfil')
    check('em outro aparelho: perfil, foto, cores e texto voltam', two.input_value('#p-cidade') == 'Bauru' and two.input_value('#p-telefone') == '14999990000' and two.is_visible('#c-foto-topo') and two.evaluate("document.documentElement.className.includes('claro') && document.documentElement.className.includes('texto-grande')"))
    bia = page(b, P); enter(bia, 'bia@teste.dev'); go(bia, 'perfil'); check('outra conta não vê nada disso', bia.input_value('#p-cidade') == '' and bia.is_hidden('#c-foto-topo') and not bia.evaluate("document.documentElement.classList.contains('claro')"))
    go(pg, 'preferencias'); pg.click('label:has(input[value=escuro])'); pg.click('label:has(input[value=normal])'); go(pg, 'perfil'); pg.click('#c-foto-tirar'); yes(pg); toast(pg, 'Foto retirada'); check('tirar a foto volta à inicial', pg.is_hidden('#c-foto-topo') and text(pg, '#acc-letter') == 'A')

    print('\nContas conectadas')
    go(pg, 'conexoes'); tags = {k: text(pg, f'[data-servico={k}] .acc-tag') for k in ('google', 'email', 'azure', 'github')}
    check('só o que está ligado no servidor pode ser conectado', tags == {'google': 'Disponível após configuração', 'email': 'Não conectado', 'azure': 'Disponível após configuração', 'github': 'Não conectada'} and pg.locator('[data-servico=google] button').count() == 0, tags); shot(pg, 'mc-conexoes')
    hub = '[data-servico=github] '
    pg.click(hub + '.btn'); yes(pg); pg.wait_for_selector('.st-toast:has-text("Conta conectada")'); pg.wait_for_selector(hub + '.acc-tag:text-is("Conectada")'); check('conecta de verdade pelo login e mostra qual conta', 'ana-dev' in text(pg, hub) and pg.is_visible('#acc-conexoes') and '?' not in pg.url, pg.url)
    check('a ficha de acesso ao GitHub não fica no navegador', 'ficha-do-github' not in pg.evaluate("JSON.stringify(localStorage)"))
    asked = P.cmd('github', {})['asked'][-1]; check('pede só o mínimo ao GitHub', asked['scope'] == 'user:email', asked['scope'])
    row = "select count(*) from auth.identities where provider='github'"; check('ligada à mesma conta, sem criar outra', P.cmd('sql', row) == '1' and P.cmd('sql', 'select count(*) from auth.users') == '2')
    go(bia, 'conexoes'); bia.click(hub + '.btn'); yes(bia); bia.wait_for_selector('.st-toast:has-text("já está ligada")'); bia.wait_for_selector(hub + '.acc-tag:text-is("Não conectada")'); check('conta de fora já usada por outra pessoa é recusada, e quem tentou continua dentro', text(bia, hub + '.acc-tag') == 'Não conectada' and text(bia, '#lks-account-detail') == 'bia@teste.dev')
    P.cmd('github', {'deny': True}); bia.click(hub + '.btn'); yes(bia); bia.wait_for_url('**/?conta=conectada**', wait_until='commit'); bia.wait_for_selector('.st-toast'); bia.wait_for_selector(hub + '.acc-tag:text-is("Não conectada")'); check('desistir na página do GitHub não derruba a conta', text(bia, '#lks-account-detail') == 'bia@teste.dev' and text(bia, hub + '.acc-tag') == 'Não conectada'); P.cmd('github', {'deny': False})
    pg.click(hub + 'button:has-text("Desconectar")'); yes(pg); toast(pg, 'GitHub desconectada'); check('desconectar tira de verdade', P.cmd('sql', row) == '0' and text(pg, hub + '.acc-tag') == 'Não conectada')
    mail = '[data-servico=email] '
    pg.click(mail + '.btn'); pg.fill('.acc-dialog input', 'errado'); pg.click('.acc-dialog .btn-primary'); until(pg, "() => document.querySelector('.acc-dialog .sp-error').textContent.includes('Confira o e-mail')"); pg.fill('.acc-dialog input', 'loja@exemplo.com'); pg.click('.acc-dialog .btn-primary'); pg.wait_for_selector('.acc-dialog input[inputmode=numeric]')
    pg.fill('.acc-dialog input', '000000'); pg.click('.acc-dialog .btn-primary'); until(pg, "() => document.querySelector('.acc-dialog .sp-error').textContent.includes('Código errado')"); code = P.cmd('sent')[-1]['subject'][-6:]; pg.fill('.acc-dialog input', code); pg.click('.acc-dialog .btn-primary'); toast(pg, 'loja@exemplo.com'); check('e-mail de avisos liga com o código', 'loja@exemplo.com' in text(pg, mail) and text(pg, mail + '.acc-tag') == 'Conectado')
    pg.click(mail + 'button:has-text("Desconectar")'); yes(pg); toast(pg, 'desconectado'); check('e desliga', text(pg, mail + '.acc-tag') == 'Não conectado')

    print('\nPlanos, projetos e avisos')
    site = "id => LKS.nuvem.api('POST','publicacao',{acao:'endereco',id,nome:'flor'}).then(() => LKS.nuvem.api('POST','pagamentos',{acao:'criar',id,plano:'mensal'}))"
    new_site(pg); pg.evaluate("LKS.nuvem.save(LKS.estudio.current())"); until(pg, "() => LKS.estudio.current().cloud && LKS.estudio.current().cloud.id"); pid = P.cmd('sql', 'select id from public.lks_projects'); pg.evaluate(site, pid); P.cmd('payLast', {}); P.cmd('queue')
    pg.evaluate("location.hash='conta'"); pg.reload(); until(pg, "() => document.querySelectorAll('#c-resumo strong').length && document.querySelectorAll('#c-resumo strong')[1].textContent === '1'", limit=15); go(pg, 'geral'); shot(pg, 'mc-geral'); check('a visão geral acompanha a publicação', text(pg, '#c-tipo') == '1 site com plano' and int(text(pg, '#c-novos')) >= 2)
    pg.click('#c-resumo button:has-text("Próximo vencimento")'); check('cada número leva à sua seção', pg.is_visible('#acc-planos') and 'Em dia' in text(pg, '#c-planos')); shot(pg, 'mc-planos')
    pg.click('#c-pagamentos button'); check('comprovante com os dados do pagamento', 'R$ 41,90' in text(pg, '.acc-receipt').replace('\xa0', ' ') and 'Número no Mercado Pago' in text(pg, '.acc-receipt'))
    with pg.expect_download() as d: pg.click('.acc-dialog .btn-primary')
    check('e baixa em arquivo', '41,90' in open(d.value.path(), encoding='utf8').read()); pg.keyboard.press('Escape')
    pg.click('#c-planos .btn'); pg.wait_for_selector('.pb[open]'); check('gerenciar abre a publicação de verdade', True); pg.keyboard.press('Escape')
    go(pg, 'projetos'); pg.click('#c-qr'); pg.wait_for_selector('canvas.acc-qr'); check('QR Code aponta para o site no ar', 'flor' in text(pg, '.acc-dialog .st-small') and pg.evaluate("document.querySelector('canvas.acc-qr').width") > 300); shot(pg, 'mc-qr')
    with pg.expect_download() as d: pg.click('.acc-dialog .btn-primary')
    check('e baixa como imagem', open(d.value.path(), 'rb').read(4) == b'\x89PNG'); pg.keyboard.press('Escape')
    go(pg, 'avisos'); check('os avisos contam o que aconteceu', 'Site no ar' in text(pg, '#c-avisos') and 'Pagamento confirmado' in text(pg, '#c-avisos') and 'Novo acesso' in text(pg, '#c-avisos')); shot(pg, 'mc-avisos')
    pg.click('#c-lidos'); until(pg, "() => document.getElementById('c-novos').hidden"); pg.click('label:has(#c-m-sites)'); toast(pg, 'Escolha salva'); pg.reload(); until(pg, "() => document.getElementById('c-desde').textContent !== '...'"); go(pg, 'avisos'); check('a escolha de e-mail continua e o essencial não desliga', not pg.is_checked('#c-m-sites') and pg.is_disabled('#c-m-essencial') and pg.is_hidden('#c-novos'))
    pg.click('#c-limpar'); yes(pg); until(pg, "() => document.getElementById('c-avisos').textContent.includes('Nenhum aviso')"); check('limpar esvazia', True)
    go(pg, 'armazenamento'); check('o espaço vem do servidor', 'de 200' in text(pg, '#c-espaco') and '1 de 20 projetos' in text(pg, '#c-espaco')); until(pg, "() => document.getElementById('c-aparelho').textContent !== 'Medindo...'")
    go(pg, 'privacidade')
    with pg.expect_download() as d: pg.click('#c-exportar')
    data = json.load(open(d.value.path(), encoding='utf8')); check('baixar os dados traz perfil, site e pagamento', data['conta']['perfil']['city'] == 'Bauru' and len(data['sites']) == 1 and len(data['conta']['pedidos']) == 1)

    print('\nSegurança')
    go(pg, 'seguranca'); before = pg.locator('#c-acessos li').count(); check('mostra os aparelhos com a conta aberta', before >= 2 and text(pg, '#c-acessos').count('Este aparelho') == 1, before)
    pg.click('#lks-auth-others'); yes(pg); toast(pg, 'só neste aparelho'); until(pg, "() => document.querySelectorAll('#c-acessos li').length === 1"); check('sair dos outros fecha os outros e mantém este', pg.is_hidden('#lks-auth-others'))
    pg.click('#c-etapas'); pg.wait_for_selector('.acc-dialog img.acc-qr'); pg.click('.acc-dialog summary'); secret = text(pg, '.acc-dialog code'); check('o desenho para o aplicativo aparece', pg.evaluate("document.querySelector('.acc-dialog img').naturalWidth") > 0); shot(pg, 'mc-etapas')
    pg.fill('.acc-dialog input', '000000'); pg.click('.acc-dialog .btn-primary'); until(pg, "() => document.querySelector('.acc-dialog .sp-error').textContent.includes('Código errado')"); check('código errado não liga', P.cmd('sql', 'select count(*) from public.lks_accounts where two_step') == '0')
    pg.fill('.acc-dialog input', totp(secret)); pg.click('.acc-dialog .btn-primary'); toast(pg, 'Código no celular ligado'); check('duas etapas ligadas, proteção forte', text(pg, '#c-etapas') == 'Desligar' and pg.evaluate("document.getElementById('c-selo').textContent") == 'Forte')
    pg.fill('#lks-me-old', SENHA); pg.fill('#lks-me-new', 'senha-nova-de-teste'); pg.click('#lks-me-password .btn'); until(pg, "() => document.getElementById('lks-me-say').textContent === 'Senha trocada.'"); check('trocar a senha não derruba quem já digitou o código', text(pg, '#c-etapas') == 'Desligar'); pg.evaluate("p => LKS.nuvem.api('GET', 'conta', { acao: 'ver' })", None)
    x = page(b, P); x.evaluate("location.hash='conta'"); x.wait_for_selector('#lks-auth-form:not([hidden])'); x.fill('#lks-auth-email', 'ana@teste.dev'); x.fill('#lks-auth-password', 'senha-nova-de-teste'); x.click('#lks-auth-login'); x.wait_for_selector('#lks-auth-step', state='visible'); x.wait_for_timeout(300); shot(x, 'mc-codigo')
    seen = "s => { const r = document.querySelector(s).getBoundingClientRect(), t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!t && !!t.closest(s); }"
    check('o campo do código fica à vista', x.evaluate(seen, '#lks-auth-step-code'))
    check('só com a senha, a conta não abre', text(x, '#lks-account-name') == 'Visitante' and x.is_hidden('#lks-auth-form') and x.is_hidden('#c-resumo')); x.reload(); x.wait_for_selector('#lks-auth-step', state='visible'); check('recarregar não pula o código', True)
    x.fill('#lks-auth-step-code', '111111'); x.click('#lks-auth-step .btn-primary'); until(x, "() => document.getElementById('lks-auth-status').textContent.includes('Código errado')"); x.fill('#lks-auth-step-code', totp(secret)); x.click('#lks-auth-step .btn-primary'); until(x, "() => document.getElementById('lks-account-name').textContent === 'Ana Flor'"); check('com o código, abre', True)
    go(x, 'seguranca'); x.click('#c-etapas'); x.fill('.acc-dialog input', totp(secret)); x.click('.acc-dialog .btn-primary'); toast(x, 'Código no celular desligado'); check('desligar também pede o código', text(x, '#c-etapas').startswith('Ligar') and P.cmd('sql', 'select count(*) from auth.mfa_factors') == '0')
    check('o histórico guarda o que mudou', 'Código no celular ligado' in text(x, '#c-historico') and 'Cópia dos dados baixada' in text(x, '#c-historico'))

    print('\nFalhas')
    x.context.set_offline(True); until(x, "() => document.getElementById('c-estado').textContent === 'Sem internet'"); go(x, 'perfil'); x.fill('#p-cidade', 'Lins'); x.click('#c-perfil-salvar'); until(x, "() => document.getElementById('c-perfil-erro').textContent.includes('Sem conexão')"); check('sem internet: explica e não perde o que foi escrito', x.input_value('#p-cidade') == 'Lins' and x.is_enabled('#c-perfil-salvar'))
    x.context.set_offline(False); x.click('#c-perfil-salvar'); toast(x, 'Perfil salvo'); check('com a internet de volta, salva', P.cmd('sql', "select city from public.lks_accounts where full_name = '' and city <> ''") == 'Lins')
    x.route('**/api/conta**', lambda r: r.fulfill(status=503, json={'error': {'code': 'unavailable', 'message': 'O serviço está fora do ar.'}})); x.reload(); x.wait_for_selector('#c-problema-rede:not([hidden])'); check('servidor fora do ar: diz e oferece tentar de novo, sem número inventado', x.locator('#c-resumo li').count() == 0 and 'fora do ar' in text(x, '#c-problema-rede')); shot(x, 'mc-falha')
    x.unroute('**/api/conta**'); x.click('#c-problema-rede button'); until(x, "() => document.getElementById('c-problema-rede').hidden && document.querySelectorAll('#c-resumo li').length"); check('tentar de novo resolve', True)
    hid = []
    for w in (390, 1280):
        x.set_viewport_size({'width': w, 'height': 860})
        for k in ('perfil', 'ajuda', 'geral', 'planos', 'seguranca'):
            x.evaluate("scrollTo({ top: 1e5, behavior: 'instant' })"); x.evaluate("k => document.getElementById('acc-tab-' + k).click()", k); x.wait_for_timeout(250)
            if not x.evaluate("k => { const r = document.querySelector('#acc-' + k + ' h2').getBoundingClientRect(), t = document.elementFromPoint(r.left + 5, r.top + r.height / 2); return r.top > 0 && r.bottom < innerHeight && !!t && t.closest('#acc-' + k) !== null; }", k): hid.append((w, k, x.evaluate("k => { const r = document.querySelector('#acc-' + k + ' h2').getBoundingClientRect(), t = document.elementFromPoint(r.left + 5, r.top + r.height / 2); return [r.top, scrollY, document.querySelector('.acc-tabs').getBoundingClientRect().bottom, t && t.outerHTML.slice(0, 120), document.querySelector('.account-page').dataset.secao, [...document.querySelectorAll('dialog[open]')].length]; }", k)))
    check('com a página rolada, a nova seção começa pelo título', not hid, hid)
    wide = []
    for w in (360, 390, 768, 1280):
        x.set_viewport_size({'width': w, 'height': 860})
        for k in ('geral', 'perfil', 'conexoes', 'seguranca', 'preferencias', 'avisos', 'planos', 'projetos', 'armazenamento', 'privacidade', 'ajuda'):
            go(x, k)
            if overflow(x) > 0: wide.append((w, k))
    check('nada sobra na lateral em nenhuma seção', not wide, wide)
    x.click('#acc-tab-geral'); x.click('#lks-auth-logout'); until(x, "() => document.getElementById('lks-account-name').textContent === 'Visitante'"); check('ao sair, nada da conta continua na tela', x.locator('.so-conta:visible').count() == 0 and x.is_hidden('#c-foto-topo'))
    bad = [m for q in (pg, two, bia, x) for m in q.problems]; check('nenhum erro no navegador', not bad, bad[:5])
    b.close()
finish()
