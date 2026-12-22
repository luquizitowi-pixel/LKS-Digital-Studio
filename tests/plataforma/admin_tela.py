"""Painel da equipe e domínio próprio pela tela, com contas de verdade no login local."""
from playwright.sync_api import sync_playwright
from tela import *

def enter(pg, email):
    pg.fill('#ad-email', email); pg.fill('#ad-password', SENHA); pg.click('#ad-login button')
def ready(pg, text): until(pg, "t => document.getElementById('ad-body').textContent.includes(t)", text)

with Plataforma() as P, sync_playwright() as pw:
    b = pw.chromium.launch()
    for e in ['ana@teste.dev', 'equipe@teste.dev']: P.cmd('signUp', e)
    P.cmd('sql', "insert into public.lks_admins (user_id) select id from auth.users where email='equipe@teste.dev'")
    # cliente com plano de domínio
    pg = page(b, P); login(pg, 'ana@teste.dev'); new_site(pg); pg.click('[data-a="publicar"]'); pg.wait_for_selector('#pb-slug'); pg.fill('#pb-slug', 'flor-bela'); until(pg, "() => document.querySelector('.pb').textContent.includes('Livre: ')"); pg.click('text=Usar este endereço'); pg.wait_for_selector('.pb-url')
    check('sem plano de domínio, a parte 4 não aparece', '4. Domínio próprio' not in pg.inner_text('.pb'))
    pid = P.cmd('sql', 'select id from public.lks_projects'); P.cmd('pay', pid); P.cmd('sql', "update public.lks_sites set plan='dominio'")
    pg.click('.pb [aria-label="Fechar"]'); pg.click('[data-a="publicar"]'); pg.wait_for_selector('#pb-domain')
    pg.fill('#pb-domain', 'nada'); pg.click('text=Consultar'); until(pg, "() => document.querySelector('.pb').textContent.includes('não é válido')"); check('domínio inválido explica', True)
    pg.fill('#pb-domain', 'https://florbela.com.br/'); pg.click('text=Consultar'); pg.wait_for_selector('text=Já registrei, ligar ao site')
    check('raiz vira www com explicação', 'O site vai abrir em www.florbela.com.br' in pg.inner_text('.pb')); pg.click('text=Já registrei, ligar ao site'); pg.wait_for_selector('.pb-record')
    text = pg.inner_text('.pb-domain'); check('mostra os dois registros de DNS', '_lks-verificacao.www.florbela.com.br' in text and 'lks=' in text and 'CNAME' in text); check('domínio sem rolagem lateral', overflow(pg) <= 0 and pg.evaluate("(() => { const b = document.querySelector('.pb .st-dialog-body'); return b.scrollWidth <= b.clientWidth })()"))
    pg.locator('.pb-domain').scroll_into_view_if_needed(); shot(pg, 'pub-dominio')
    pg.click('text=Verificar agora'); until(pg, "() => document.querySelector('.pb-domain').textContent.includes('Ainda não encontramos o registro TXT')"); check('verificar sem DNS explica o que falta', True)
    pg.locator('button:has-text("Publicar agora")').click(); until(pg, "() => document.querySelector('.pb-say').textContent.includes('Seu site está no ar')", limit=30)
    P.cmd('dns'); pg.click('text=Verificar agora'); until(pg, "() => document.querySelector('.pb-domain .pl-badge').textContent === 'Emitindo certificado'"); check('com o DNS certo passa para o certificado', True)
    P.cmd('certificado'); pg.wait_for_timeout(5200); pg.click('text=Verificar agora'); until(pg, "() => document.querySelector('.pb-domain .pl-badge').textContent === 'Ativo com SSL'"); check('domínio ativo', pg.locator('text=Abrir www.florbela.com.br').count() == 1); shot(pg, 'pub-dominio-ativo')
    # quem não é da equipe
    c = page(b, P); c.goto(P.url + 'admin'); c.wait_for_selector('#ad-login', state='visible'); enter(c, 'ana@teste.dev'); until(c, "() => document.getElementById('ad-say').classList.contains('is-bad')")
    check('cliente não entra no painel', c.inner_text('#ad-body') == '' and 'Total' not in c.inner_text('body'), c.inner_text('#ad-say'))
    # equipe
    a = page(b, P, 1280, 900); a.goto(P.url + 'admin'); a.wait_for_selector('#ad-login', state='visible'); enter(a, 'equipe@teste.dev'); ready(a, 'Resumo do mês')
    text = a.inner_text('#ad-body'); check('resumo separa medido e estimado', 'Medido pela LKS' in text and 'Custo estimado' in text and 'Cloudflare R2' in text); shot(a, 'admin-resumo')
    a.click('#ad-nav >> text=Projetos'); ready(a, 'ana@teste.dev'); a.fill('#ad-search', 'nao-existe'); a.click('text=Buscar >> nth=-1'); ready(a, 'Nada encontrado'); a.fill('#ad-search', 'flor-bela'); a.press('#ad-search', 'Enter'); ready(a, 'ana@teste.dev'); check('busca por endereço', True)
    a.select_option('#ad-filter', 'suspensos'); ready(a, 'Nada encontrado'); a.select_option('#ad-filter', 'no_ar'); ready(a, 'ana@teste.dev'); check('filtros', True); shot(a, 'admin-projetos')
    a.click('td .lks-link'); ready(a, 'Código do projeto'); check('detalhes com publicações e domínio', 'www.florbela.com.br' in a.inner_text('#ad-body') and 'Publicada' in a.inner_text('#ad-body')); shot(a, 'admin-projeto')
    a.click('button:has-text("Suspender")'); a.click('.st-ask .btn-primary'); check('suspender exige motivo', a.locator('.st-ask').count() == 1); a.fill('#ad-reason', 'conteúdo denunciado'); a.click('.st-ask .btn-primary'); ready(a, 'Motivo da suspensão'); pg.wait_for_timeout(5200)
    v = b.new_context().new_page(); link = P.site('flor-bela'); check('site suspenso fora do ar', v.goto(link).status == 503)
    a.click('button:has-text("Reativar")'); until(a, "() => document.getElementById('ad-say').textContent === 'Site reativado.'"); pg.wait_for_timeout(5200); check('reativado volta', v.goto(link).status == 200)
    a.click('button:has-text("Tentar publicar de novo")'); a.click('.st-ask .btn-primary'); until(a, "() => document.getElementById('ad-say').textContent.length && !document.getElementById('ad-say').textContent.includes('Aguarde')"); check('publicar pela equipe', not a.locator('#ad-say.is-bad').count(), a.inner_text('#ad-say')); P.cmd('queue')
    a.click('button:has-text("Tirar do ar")'); a.fill('#ad-reason', 'pedido por telefone'); a.click('.st-ask .btn-primary'); until(a, "() => document.getElementById('ad-say').textContent === 'Site fora do ar.'"); pg.wait_for_timeout(5200); check('tirar do ar', v.goto(link).status == 404)
    a.click('button:has-text("Conferir pagamento")'); until(a, "() => document.getElementById('ad-say').textContent.includes('conferido')"); check('conferir pagamento', True)
    for tab, text in [('Clientes', 'ana@teste.dev'), ('Pagamentos', 'Pagamentos'), ('Publicações', 'Publicada'), ('Domínios', 'www.florbela.com.br'), ('Eventos', 'conteúdo denunciado')]:
        a.click(f'#ad-nav >> text={tab}'); ready(a, text)
    check('todas as seções abrem', 'Negado' in a.inner_text('#ad-body'))
    m = page(b, P); m.goto(P.url + 'admin'); m.wait_for_selector('#ad-login', state='visible'); enter(m, 'equipe@teste.dev'); ready(m, 'Resumo do mês'); wide = []
    for h in ['resumo', 'projetos', 'clientes', 'pagamentos', 'publicacoes', 'dominios', 'eventos', 'projeto/' + pid]:
        m.evaluate("h => location.hash = h", h); until(m, "() => document.getElementById('ad-say').textContent === '' && document.getElementById('ad-body').children.length")
        if overflow(m) > 0: wide.append(h)
    check('painel no celular sem rolagem lateral', not wide, wide); shot(m, 'admin-celular')
    a.click('#ad-out'); a.wait_for_selector('#ad-login', state='visible'); check('sair limpa a tela', a.inner_text('#ad-body') == '')
    check('nenhum erro no navegador', not (pg.problems + a.problems + m.problems), pg.problems + a.problems + m.problems)
    b.close()
finish()
