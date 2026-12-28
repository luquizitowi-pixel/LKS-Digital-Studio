"""Painel da equipe e domínio próprio pela tela, com contas de verdade no login local."""
from playwright.sync_api import sync_playwright
from tela import *

keys = {}
def password(pg, email):
    pg.fill('#ad-email', email); pg.fill('#ad-password', SENHA); pg.click('#ad-login button')
def digits(pg, email, field='#ad-digits'):
    P.cmd('sql', "delete from public.lks_rate where key like 'codigo:%'")  # o mesmo código não serve duas vezes em 2 minutos
    pg.fill(field, totp(keys[email])); pg.press(field, 'Enter')
def enter(pg, email):
    """Entra como a pessoa faria: senha e código do celular, cadastrado no primeiro acesso."""
    password(pg, email); pg.wait_for_selector('#ad-code', state='visible')
    if email not in keys: pg.wait_for_selector('#ad-new', state='visible'); until(pg, "() => document.getElementById('ad-key').textContent"); keys[email] = pg.inner_text('#ad-key')
    digits(pg, email)
def ready(pg, text): until(pg, "t => document.getElementById('ad-body').textContent.includes(t)", text)

with Plataforma() as P, sync_playwright() as pw:
    b = pw.chromium.launch()
    for e in ['ana@teste.dev', 'equipe@teste.dev', 'beto@teste.dev']: P.cmd('signUp', e)
    P.cmd('sql', "insert into public.lks_admins (user_id, role) select id, 'proprietario' from auth.users where email='equipe@teste.dev'")
    # cliente com plano de domínio
    pg = page(b, P); login(pg, 'ana@teste.dev'); new_site(pg); pg.click('[data-a="publicar"]'); pg.wait_for_selector('#pb-slug'); pg.fill('#pb-slug', 'flor-bela'); until(pg, "() => document.querySelector('.pb').textContent.includes('Livre: ')"); pg.click('text=Usar este endereço'); pg.wait_for_selector('.pb-url')
    check('sem plano de domínio, a parte 4 não aparece', '4. Domínio próprio' not in pg.inner_text('.pb'))
    pid = P.cmd('sql', 'select id from public.lks_projects'); P.cmd('pay', pid); P.cmd('sql', "update public.lks_sites set domain_until=now()+interval '1 year'")
    pg.click('.pb [aria-label="Fechar"]'); pg.click('[data-a="publicar"]'); pg.wait_for_selector('#pb-domain')
    pg.fill('#pb-domain', 'nada'); pg.click('text=Consultar'); until(pg, "() => document.querySelector('.pb').textContent.includes('não é válido')"); check('domínio inválido explica', True)
    pg.fill('#pb-domain', 'https://florbela.com.br/'); pg.click('text=Consultar'); pg.wait_for_selector('text=Já registrei, ligar ao site')
    text = pg.inner_text('.pb'); check('ensina a registrar no nome do cliente', 'Como registrar florbela.com.br no seu nome' in text and pg.get_attribute('.pb-help:has(a) a', 'href') == 'https://registro.br/' and 'Pedir para a LKS registrar' in text); pg.locator('.pb-help:has(a)').scroll_into_view_if_needed(); shot(pg, 'pub-dominio-registrar')
    check('raiz vira www com explicação', 'O site vai abrir em www.florbela.com.br' in pg.inner_text('.pb')); pg.click('text=Já registrei, ligar ao site'); until(pg, "() => (document.querySelector('.pb-domain') || document.body).textContent.includes('ainda não aparece como registrado')"); check('compra ainda não confirmada é explicada', pg.locator('.pb-record').count() == 0)
    P.cmd('registrar'); pg.click('.pb-domain button:has-text("Verificar agora")'); pg.wait_for_selector('.pb-record')
    text = pg.inner_text('.pb-domain'); check('mostra os dois servidores DNS', 'ana.ns.cloudflare.com' in text and 'rui.ns.cloudflare.com' in text and 'TXT' not in text and pg.locator('.pb-record dd').count() == 2); pg.click('text=Passo a passo para trocar os servidores'); check('passo a passo do DNS', 'conferimos sozinhos' in pg.inner_text('.pb-domain')); check('domínio sem rolagem lateral', overflow(pg) <= 0 and pg.evaluate("(() => { const b = document.querySelector('.pb .st-dialog-body'); return b.scrollWidth <= b.clientWidth })()"))
    pg.locator('.pb-domain').scroll_into_view_if_needed(); shot(pg, 'pub-dominio')
    pg.click('.pb-domain button:has-text("Verificar agora")'); until(pg, "() => document.querySelector('.pb-domain').textContent.includes('Ainda não vimos a troca dos servidores DNS')"); check('verificar sem DNS explica o que falta', True)
    pg.locator('button:has-text("Publicar agora")').click(); until(pg, "() => document.querySelector('.pb-say').textContent.includes('Seu site está no ar')", limit=30)
    P.cmd('dns'); pg.click('.pb-domain button:has-text("Verificar agora")'); until(pg, "() => document.querySelector('.pb-domain').textContent.includes('A troca apareceu')"); check('com a troca feita avisa que falta só a rede', True)
    P.cmd('certificado'); pg.click('.pb-domain button:has-text("Verificar agora")'); pg.wait_for_timeout(5400); pg.click('.pb-domain button:has-text("Verificar agora")') if pg.locator('.pb-domain button:has-text("Verificar agora")').count() else None; until(pg, "() => document.querySelector('.pb-domain .pl-badge').textContent === 'Ativo com SSL'"); check('domínio ativo', pg.locator('text=Abrir www.florbela.com.br').count() == 1); shot(pg, 'pub-dominio-ativo')
    # pedido de registro no nome do cliente
    pg.fill('#pb-domain', 'rosabela.com.br'); pg.click('text=Consultar'); pg.click('button:has-text("Pedir para a LKS registrar")'); pg.wait_for_selector('#pb-h-nome'); check('CPF não pede responsável', pg.is_hidden('#pb-h-responsavel'))
    for k, val in [('nome', 'Ana Rosa Lima'), ('documento', '11.222.333/0001-81'), ('responsavel', 'Ana Rosa Lima'), ('telefone', '(14) 99999-0000'), ('endereco', 'Rua das Flores, 10, Centro, Bauru, SP'), ('cep', '17010-000')]: pg.fill('#pb-h-' + k, val)
    check('CNPJ pede responsável', pg.is_visible('#pb-h-responsavel')); check('formulário do titular sem rolagem lateral', overflow(pg) <= 0); pg.locator('.pb-holder').scroll_into_view_if_needed(); shot(pg, 'pub-titular')
    pg.fill('#pb-h-documento', '529.982.247-26'); pg.click('text=Enviar pedido de registro'); until(pg, "() => (document.querySelector('.pb-holder .pb-warn') || {}).textContent === 'O CPF ou CNPJ não está certo. Confira os números.'"); check('CPF errado explica e não perde o que foi digitado', pg.input_value('#pb-h-nome') == 'Ana Rosa Lima')
    pg.fill('#pb-h-documento', '529.982.247-25'); pg.click('text=Enviar pedido de registro'); until(pg, "() => document.querySelector('.pb').textContent.includes('no nome do titular que você informou')"); check('pedido enviado', '52998224725' not in pg.inner_text('.pb'))
    # quem não é da equipe
    c = page(b, P); c.goto(P.url + 'admin'); c.wait_for_selector('#ad-login', state='visible'); password(c, 'ana@teste.dev'); until(c, "() => document.getElementById('ad-say').classList.contains('is-bad')")
    check('cliente não entra no painel', c.inner_text('#ad-body') == '' and 'Total' not in c.inner_text('body'), c.inner_text('#ad-say'))
    # equipe
    a = page(b, P, 1280, 900); a.goto(P.url + 'admin'); a.wait_for_selector('#ad-login', state='visible'); password(a, 'equipe@teste.dev')
    a.wait_for_selector('#ad-new', state='visible'); until(a, "() => document.getElementById('ad-qr').naturalWidth > 100"); shot(a, 'admin-celular-novo')
    check('primeiro acesso ensina a cadastrar o celular, sem mostrar nada do painel', 'Google Authenticator' in a.inner_text('#ad-new') and a.is_hidden('#ad-nav') and a.inner_text('#ad-body') == '')
    keys['equipe@teste.dev'] = a.inner_text('#ad-key'); a.click('#ad-copy'); until(a, "() => /Chave (copiada|selecionada)/.test(document.getElementById('ad-say').textContent)")
    a.fill('#ad-digits', '000 000'); a.press('#ad-digits', 'Enter'); until(a, "() => document.getElementById('ad-say').textContent.includes('Código errado')"); check('código errado explica e não abre', a.is_hidden('#ad-nav'))
    digits(a, 'equipe@teste.dev'); ready(a, 'Resumo do mês'); check('a chave some da tela depois de cadastrar', a.inner_text('#ad-key') == '' and a.is_hidden('#ad-code'))
    text = a.inner_text('#ad-body'); check('resumo separa medido e estimado', 'Medido pela LKS' in text and 'Custo estimado' in text and 'Limites dos planos grátis' in text and 'Arquivos dos sites' in text and 'Sem resposta' not in text); shot(a, 'admin-resumo')
    a.click('#ad-nav >> text=Projetos'); ready(a, 'ana@teste.dev'); a.fill('#ad-search', 'nao-existe'); a.click('text=Buscar >> nth=-1'); ready(a, 'Nada encontrado'); a.fill('#ad-search', 'flor-bela'); a.press('#ad-search', 'Enter'); ready(a, 'ana@teste.dev'); check('busca por endereço', True)
    a.select_option('#ad-filter', 'suspensos'); ready(a, 'Nada encontrado'); a.select_option('#ad-filter', 'no_ar'); ready(a, 'ana@teste.dev'); check('filtros', True); shot(a, 'admin-projetos')
    a.click('td .lks-link'); ready(a, 'Código do projeto'); check('detalhes com publicações e domínio', 'www.florbela.com.br' in a.inner_text('#ad-body') and 'Publicada' in a.inner_text('#ad-body')); shot(a, 'admin-projeto')
    a.click('button:has-text("Suspender")'); a.click('.st-ask .btn-primary'); check('suspender exige motivo', a.locator('.st-ask').count() == 1); a.fill('#ad-reason', 'conteúdo denunciado'); a.click('.st-ask .btn-primary'); ready(a, 'Motivo da suspensão'); pg.wait_for_timeout(5200)
    v = b.new_context().new_page(); link = P.site('flor-bela'); check('site suspenso fora do ar', v.goto(link).status == 503)
    check('avisa que reativar devolve a versão antiga', 'Reativar devolve a versão' in a.inner_text('#ad-body'))
    P.cmd('sql', f"select public.lks_review_ask(owner_id, project_id, 'Já arrumei <b>tudo</b>') from public.lks_sites where project_id='{pid}'"); a.click('#ad-nav a[href="#revisoes"]'); ready(a, 'Conferir a correção'); a.click('text=Conferir a correção'); ready(a, 'Textos do site')
    text = a.inner_text('#ad-body'); check('a revisão mostra motivo, mensagem e textos, sem executar nada', 'conteúdo denunciado' in text and 'Já arrumei <b>tudo</b>' in text and 'Aceitar e publicar esta versão' in text and overflow(a) <= 0); shot(a, 'admin-revisao')
    a.click('text=Ainda falta corrigir'); a.fill('#ad-reason', 'Falta trocar a foto'); a.click('.st-ask .btn-primary'); until(a, "() => document.getElementById('ad-say').textContent === 'Resposta enviada.'"); check('recusar responde e mantém suspenso', P.cmd('sql', f"select status from public.lks_sites where project_id='{pid}'") == 'suspenso')
    P.cmd('sql', f"select public.lks_review_ask(owner_id, project_id, 'Agora sim') from public.lks_sites where project_id='{pid}'"); a.click('#ad-nav a[href="#resumo"]'); ready(a, 'Resumo do mês'); a.click('#ad-nav a[href="#revisoes"]'); ready(a, 'Agora sim')
    a.click('text=Conferir a correção'); ready(a, 'Textos do site'); a.click('text=Aceitar e publicar esta versão'); a.click('.st-ask .btn-primary'); until(a, "() => document.getElementById('ad-say').textContent === 'Correção aceita.'"); pg.wait_for_timeout(5200); check('aceitar devolve o site ao ar', v.goto(link).status == 200)
    a.evaluate("h => location.hash = h", 'projeto/' + pid); ready(a, 'Código do projeto'); a.click('button:has-text("Suspender")'); a.fill('#ad-reason', 'de novo'); a.click('.st-ask .btn-primary'); ready(a, 'Motivo da suspensão')
    a.click('button:has-text("Reativar")'); until(a, "() => document.getElementById('ad-say').textContent === 'Site reativado.'"); pg.wait_for_timeout(5200); check('reativado volta', v.goto(link).status == 200)
    a.click('button:has-text("Tentar publicar de novo")'); a.click('.st-ask .btn-primary'); until(a, "() => document.getElementById('ad-say').textContent.length && !document.getElementById('ad-say').textContent.includes('Aguarde')"); check('publicar pela equipe', not a.locator('#ad-say.is-bad').count(), a.inner_text('#ad-say')); P.cmd('queue')
    a.click('button:has-text("Tirar do ar")'); a.fill('#ad-reason', 'pedido por telefone'); a.click('.st-ask .btn-primary'); until(a, "() => document.getElementById('ad-say').textContent === 'Site fora do ar.'"); pg.wait_for_timeout(5200); check('tirar do ar', v.goto(link).status == 404)
    a.click('button:has-text("Conferir pagamento")'); until(a, "() => document.getElementById('ad-say').textContent.includes('conferido')"); check('conferir pagamento', True)
    for tab, text in [('Clientes', 'ana@teste.dev'), ('Pagamentos', 'Pagamentos'), ('Publicações', 'Publicada'), ('Domínios', 'www.florbela.com.br'), ('Eventos', 'conteúdo denunciado')]:
        a.click(f'#ad-nav >> text={tab}'); ready(a, text)
    ready(a, 'Negado'); check('todas as seções abrem', a.locator('#ad-nav [aria-current]').inner_text() == 'Eventos')
    a.click('#ad-nav >> text=Domínios'); ready(a, 'www.rosabela.com.br'); check('dados do titular não aparecem sem pedir', '52998224725' not in a.inner_text('#ad-body')); a.click('text=Ver titular'); ready(a, '52998224725'); check('proprietário vê os dados para registrar', 'Ana Rosa Lima' in a.inner_text('#ad-body') and '17010000' in a.inner_text('#ad-body')); shot(a, 'admin-titular')
    m = page(b, P); m.goto(P.url + 'admin'); m.wait_for_selector('#ad-login', state='visible'); password(m, 'equipe@teste.dev'); m.wait_for_selector('#ad-code', state='visible'); check('no segundo acesso só pede o código', m.is_hidden('#ad-new')); shot(m, 'admin-cel-codigo'); digits(m, 'equipe@teste.dev'); ready(m, 'Resumo do mês'); wide = []
    for h in ['resumo', 'projetos', 'clientes', 'pagamentos', 'publicacoes', 'dominios', 'ia', 'eventos', 'acessos', 'projeto/' + pid]:
        m.evaluate("h => location.hash = h", h); until(m, "() => document.getElementById('ad-say').textContent === '' && document.getElementById('ad-body').children.length")
        if overflow(m) > 0: wide.append(h)
    check('painel no celular sem rolagem lateral', not wide, wide); shot(m, 'admin-celular')
    # conferência e equipe
    P.cmd('sql', "update public.lks_rate set started_at = now() - interval '20 minutes' where key = 'fila-viva'")
    P.cmd('sql', "select public.lks_backup_add(jsonb_build_object('name', 'teste', 'ok', true, 'started_at', now(), 'bytes', 1000, 'detail', jsonb_build_object('arquivos', 3)))")
    a.click('#ad-nav >> text=Pronto para vender'); ready(a, 'Hospedagem dos clientes'); text = a.inner_text('#ad-body')
    check('conferência diz o que falta e o que fazer', 'Ainda não dá para vender. Falta resolver: Fila automática.' in text and 'A fila parou há 20 minutos' in text and 'O que fazer: Na Cloudflare, abra o Worker' in text and text.count('Funcionando') >= 7, text[:600]); shot(a, 'admin-pronto-falta')
    P.cmd('queue'); a.click('text=Testar tudo de novo'); ready(a, 'Tudo o que é obrigatório responde'); check('testar de novo mostra a fila de volta e o item com atenção', 'veja os itens com atenção: Contas e banco de dados' in a.inner_text('#ad-body')); shot(a, 'admin-pronto')
    a.click('text=Enviar e-mail de teste'); until(a, "() => document.getElementById('ad-say').textContent.includes('Enviado para o seu e-mail')"); check('e-mail de teste', True)
    a.click('#ad-nav a[href="#equipe"]'); ready(a, 'Incluir na equipe'); a.fill('#ad-member', 'ninguem@teste.dev'); a.click('text=Incluir na equipe'); until(a, "() => document.getElementById('ad-say').textContent.includes('Não há conta confirmada')"); check('incluir quem não tem conta explica', True)
    a.fill('#ad-member', 'beto@teste.dev'); a.select_option('#ad-role', 'suporte'); a.click('text=Incluir na equipe'); ready(a, 'beto@teste.dev'); check('incluiu na equipe', a.locator('tbody tr').count() == 2); shot(a, 'admin-equipe')
    a.select_option('[aria-label="Função de equipe@teste.dev"]', 'suporte'); a.click('.st-ask .btn-primary'); until(a, "() => document.getElementById('ad-say').textContent.includes('pelo menos um proprietário')"); check('último proprietário protegido', True)
    s = page(b, P); s.goto(P.url + 'admin'); s.wait_for_selector('#ad-login', state='visible'); enter(s, 'beto@teste.dev'); ready(s, 'ana@teste.dev')
    check('suporte só vê o que pode', s.locator('#ad-nav a').all_inner_texts() == ['Projetos', 'Clientes', 'Publicações', 'Domínios', 'Acessos'], s.locator('#ad-nav a').all_inner_texts())
    s.evaluate("h => location.hash = h", 'projeto/' + pid); ready(s, 'Código do projeto'); names = s.locator('.ad-actions button').all_inner_texts(); check('suporte não tem botão de suspender', 'Suspender' not in names and 'Tirar do ar' not in names and 'Conferir pagamento' in names, names)
    s.evaluate("() => location.hash = 'equipe'"); ready(s, 'Projetos'); check('endereço proibido volta para os projetos', 'Incluir na equipe' not in s.inner_text('#ad-body'))
    for h in ['pronto', 'equipe']:
        m.evaluate("h => location.hash = h", h); ready(m, 'Testar tudo de novo' if h == 'pronto' else 'Incluir na equipe'); shot(m, 'admin-cel-' + h); check('celular sem rolagem lateral: ' + h, overflow(m) <= 0)
    # IA: gasto, limites, pausa, bloqueio
    a.click('#ad-nav a[href="#ia"]'); ready(a, 'Gasto do mês'); text = a.inner_text('#ad-body'); shot(a, 'admin-ia'); shot(m, 'admin-cel-ia')
    check('aba IA mostra gasto, tipos e o que é estimativa', 'Site' in text and 'claude-haiku-5-5' in text and '(estimativa)' in text and 'A fatura da Anthropic é a palavra final' in text)
    a.fill('#ia-month_usd', '7.5'); a.click('text=Salvar limites'); until(a, "() => document.getElementById('ad-say').textContent.includes('Limites salvos')"); check('muda o orçamento', float(P.cmd('sql', 'select month_usd from public.lks_ai_config')) == 7.5 and 'de US$ 7,50' in a.inner_text('#ad-body'))
    P.cmd('sql', "update public.lks_panel_sessions set confirmed_at = now() - interval '20 minutes'"); a.click('text=Pausar a IA'); a.click('.st-ask .btn-primary'); a.wait_for_selector('#ad-again'); shot(a, 'admin-confirmar')
    check('ação crítica pede o código de novo', P.cmd('sql', 'select enabled from public.lks_ai_config') == 't'); a.fill('#ad-again', '000000'); a.press('#ad-again', 'Enter'); until(a, "() => document.querySelector('.st-ask .is-bad').textContent.includes('Código errado')")
    digits(a, 'equipe@teste.dev', '#ad-again'); ready(a, 'A IA está pausada'); check('com o código certo, continua de onde parou', P.cmd('sql', 'select enabled from public.lks_ai_config') == 'f')
    a.click('text=Religar a IA'); until(a, "() => document.getElementById('ad-say').textContent === 'IA religada.'"); P.cmd('sql', "insert into public.lks_ai_bans (who, until, hits) values ('ip:abcdef123456', now() + interval '1 hour', 31)")
    a.click('#ad-nav a[href="#equipe"]'); ready(a, 'Incluir na equipe'); a.click('#ad-nav a[href="#ia"]'); ready(a, 'Visitante'); a.click('.ad-list button:text-is("Liberar")'); until(a, "() => document.getElementById('ad-say').textContent === 'Liberado.'"); check('libera quem foi bloqueado', P.cmd('sql', 'select count(*) from public.lks_ai_bans') == '0')
    # acessos e celular
    a.click('#ad-nav a[href="#acessos"]'); ready(a, 'Este aparelho'); row = a.locator('tbody tr', has_text='beto@teste.dev'); check('lista os acessos com aparelho', 'Chrome no Linux' in row.inner_text(), row.inner_text()); shot(a, 'admin-acessos')
    row.get_by_text('Encerrar', exact=True).click(); until(a, "() => document.getElementById('ad-say').textContent === 'Acesso encerrado.'"); s.evaluate("() => location.hash = 'clientes'"); s.wait_for_selector('#ad-code', state='visible'); check('o acesso encerrado fecha a tela e limpa os dados', s.inner_text('#ad-body') == '' and 'acesso venceu' in s.inner_text('#ad-say'))
    digits(s, 'beto@teste.dev'); until(s, "() => document.getElementById('ad-say').textContent.includes('Entre na sua conta')"); check('acesso encerrado exige entrar de novo com a senha', s.is_visible('#ad-login')); enter(s, 'beto@teste.dev'); s.wait_for_selector('#ad-nav', state='visible')
    a.click('#ad-nav a[href="#equipe"]'); ready(a, 'Incluir na equipe'); a.locator('tbody tr', has_text='beto@teste.dev').get_by_text('Zerar celular').click(); a.click('.st-ask .btn-primary'); until(a, "() => document.getElementById('ad-say').textContent === 'Celular zerado.'"); check('zera o celular perdido', 'Ainda não cadastrou' in a.locator('tbody tr', has_text='beto@teste.dev').inner_text())
    a.select_option('[aria-label="Função de beto@teste.dev"]', ''); a.click('.st-ask .btn-primary'); until(a, "() => document.querySelectorAll('tbody tr').length === 1"); s.reload(); until(s, "() => !document.getElementById('ad-login').hidden"); check('quem saiu da equipe perde o acesso', s.inner_text('#ad-body') == '')
    a.click('#ad-out'); a.wait_for_selector('#ad-login', state='visible'); check('sair limpa a tela', a.inner_text('#ad-body') == '')
    check('nenhum erro no navegador', not (pg.problems + a.problems + m.problems + s.problems), pg.problems + a.problems + m.problems + s.problems)
    b.close()
finish()
