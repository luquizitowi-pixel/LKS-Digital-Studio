"""Painel da equipe e domínio próprio pela tela, com contas de verdade no login local."""
from playwright.sync_api import sync_playwright
from tela import *

def enter(pg, email):
    pg.fill('#ad-email', email); pg.fill('#ad-password', SENHA); pg.click('#ad-login button')
def ready(pg, text): until(pg, "t => document.getElementById('ad-body').textContent.includes(t)", text)

with Plataforma() as P, sync_playwright() as pw:
    b = pw.chromium.launch()
    for e in ['ana@teste.dev', 'equipe@teste.dev', 'beto@teste.dev']: P.cmd('signUp', e)
    P.cmd('sql', "insert into public.lks_admins (user_id, role) select id, 'proprietario' from auth.users where email='equipe@teste.dev'")
    # cliente com plano de domínio
    pg = page(b, P); login(pg, 'ana@teste.dev'); new_site(pg); pg.click('[data-a="publicar"]'); pg.wait_for_selector('#pb-slug'); pg.fill('#pb-slug', 'flor-bela'); until(pg, "() => document.querySelector('.pb').textContent.includes('Livre: ')"); pg.click('text=Usar este endereço'); pg.wait_for_selector('.pb-url')
    check('sem plano de domínio, a parte 4 não aparece', '4. Domínio próprio' not in pg.inner_text('.pb'))
    pid = P.cmd('sql', 'select id from public.lks_projects'); P.cmd('pay', pid); P.cmd('sql', "update public.lks_sites set plan='dominio'")
    pg.click('.pb [aria-label="Fechar"]'); pg.click('[data-a="publicar"]'); pg.wait_for_selector('#pb-domain')
    pg.fill('#pb-domain', 'nada'); pg.click('text=Consultar'); until(pg, "() => document.querySelector('.pb').textContent.includes('não é válido')"); check('domínio inválido explica', True)
    pg.fill('#pb-domain', 'https://florbela.com.br/'); pg.click('text=Consultar'); pg.wait_for_selector('text=Já registrei, ligar ao site')
    text = pg.inner_text('.pb'); check('ensina a registrar no nome do cliente', 'Como registrar florbela.com.br no seu nome' in text and pg.get_attribute('.pb-help a', 'href') == 'https://registro.br/' and 'Pedir para a LKS registrar' in text); pg.locator('.pb-help').scroll_into_view_if_needed(); shot(pg, 'pub-dominio-registrar')
    check('raiz vira www com explicação', 'O site vai abrir em www.florbela.com.br' in pg.inner_text('.pb')); pg.click('text=Já registrei, ligar ao site'); pg.wait_for_selector('.pb-record')
    text = pg.inner_text('.pb-domain'); check('mostra os dois registros de DNS', '_lks-verificacao.www.florbela.com.br' in text and 'lks=' in text and 'CNAME' in text and pg.locator('.pb-record dd').nth(1).inner_text() == '_lks-verificacao.www'); pg.click('text=Passo a passo para criar os registros'); check('passo a passo do DNS', 'conferimos sozinhos' in pg.inner_text('.pb-domain')); check('domínio sem rolagem lateral', overflow(pg) <= 0 and pg.evaluate("(() => { const b = document.querySelector('.pb .st-dialog-body'); return b.scrollWidth <= b.clientWidth })()"))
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
    # conferência e equipe
    P.cmd('sql', "update public.lks_rate set started_at = now() - interval '20 minutes' where key = 'fila-viva'")
    a.click('#ad-nav >> text=Pronto para vender'); ready(a, 'Hospedagem dos clientes'); text = a.inner_text('#ad-body')
    check('conferência diz o que falta e o que fazer', 'Ainda não dá para vender. Falta resolver: Fila automática.' in text and 'A fila parou há 20 minutos' in text and 'O que fazer: Na Cloudflare, abra o Worker' in text and text.count('Funcionando') >= 7, text[:600]); shot(a, 'admin-pronto-falta')
    P.cmd('queue'); a.click('text=Testar tudo de novo'); ready(a, 'Tudo o que é obrigatório responde'); check('testar de novo mostra a fila de volta e o item com atenção', 'veja os itens com atenção: Contas e banco de dados' in a.inner_text('#ad-body')); shot(a, 'admin-pronto')
    a.click('text=Enviar e-mail de teste'); until(a, "() => document.getElementById('ad-say').textContent.includes('Enviado para o seu e-mail')"); check('e-mail de teste', True)
    a.click('#ad-nav a[href="#equipe"]'); ready(a, 'Incluir na equipe'); a.fill('#ad-member', 'ninguem@teste.dev'); a.click('text=Incluir na equipe'); until(a, "() => document.getElementById('ad-say').textContent.includes('Não há conta confirmada')"); check('incluir quem não tem conta explica', True)
    a.fill('#ad-member', 'beto@teste.dev'); a.select_option('#ad-role', 'suporte'); a.click('text=Incluir na equipe'); ready(a, 'beto@teste.dev'); check('incluiu na equipe', a.locator('tbody tr').count() == 2); shot(a, 'admin-equipe')
    a.select_option('[aria-label="Função de equipe@teste.dev"]', 'suporte'); a.click('.st-ask .btn-primary'); until(a, "() => document.getElementById('ad-say').textContent.includes('pelo menos um proprietário')"); check('último proprietário protegido', True)
    s = page(b, P); s.goto(P.url + 'admin'); s.wait_for_selector('#ad-login', state='visible'); enter(s, 'beto@teste.dev'); ready(s, 'ana@teste.dev')
    check('suporte só vê o que pode', s.locator('#ad-nav a').all_inner_texts() == ['Projetos', 'Clientes', 'Publicações', 'Domínios'], s.locator('#ad-nav a').all_inner_texts())
    s.evaluate("h => location.hash = h", 'projeto/' + pid); ready(s, 'Código do projeto'); names = s.locator('.ad-actions button').all_inner_texts(); check('suporte não tem botão de suspender', 'Suspender' not in names and 'Tirar do ar' not in names and 'Conferir pagamento' in names, names)
    s.evaluate("() => location.hash = 'equipe'"); ready(s, 'Projetos'); check('endereço proibido volta para os projetos', 'Incluir na equipe' not in s.inner_text('#ad-body'))
    for h in ['pronto', 'equipe']:
        m.evaluate("h => location.hash = h", h); ready(m, 'Testar tudo de novo' if h == 'pronto' else 'Incluir na equipe'); shot(m, 'admin-cel-' + h); check('celular sem rolagem lateral: ' + h, overflow(m) <= 0)
    a.select_option('[aria-label="Função de beto@teste.dev"]', ''); a.click('.st-ask .btn-primary'); until(a, "() => document.querySelectorAll('tbody tr').length === 1"); s.reload(); until(s, "() => !document.getElementById('ad-login').hidden"); check('quem saiu da equipe perde o acesso', s.inner_text('#ad-body') == '')
    a.click('#ad-out'); a.wait_for_selector('#ad-login', state='visible'); check('sair limpa a tela', a.inner_text('#ad-body') == '')
    check('nenhum erro no navegador', not (pg.problems + a.problems + m.problems + s.problems), pg.problems + a.problems + m.problems + s.problems)
    b.close()
finish()
