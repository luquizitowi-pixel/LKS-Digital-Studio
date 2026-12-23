"""Loja virtual pela tela: o lojista cadastra e configura, um visitante sem conta compra pelo celular, paga por Pix (código conferido, sem dinheiro) e acompanha; o lojista atende."""
import re, urllib.request
from playwright.sync_api import sync_playwright
from tela import *

with Plataforma() as P, sync_playwright() as pw:
    b = pw.chromium.launch(); P.cmd('signUp', 'ana@teste.dev')
    pg = page(b, P); new_site(pg); login(pg, 'ana@teste.dev')
    pg.evaluate("""() => { LKS.estudio.change(p => { p.sections.push(LKS.projeto.cleanSection({ type: 'store', heading: 'Nossa loja', body: 'Peça por aqui.', offers: [{ name: 'Bolo de milho', price: 'R$ 25,50', note: 'Inteiro' }] }, p.sections.length)); }); location.hash = 'builder'; }""")
    pg.wait_for_selector('#builder-preview .preview-store', state='attached')
    note = pg.text_content('#builder-preview .preview-store'); check('no editor a loja aparece como prévia, com aviso claro', 'Bolo de milho' in note and 'Prévia da loja' in note)
    check('na prévia não há botão de compra que não funcione', pg.locator('#builder-preview .preview-store button').count() == 0)
    tab(pg); pg.click('#pl-projetos >> text=Salvar na conta'); until(pg, "() => document.querySelector('#pl-projetos .pl-say').textContent === 'Projeto salvo na conta.'", limit=15)
    pid = P.cmd('sql', 'select id from public.lks_projects')
    pg.click('.pl-actions >> text=Loja'); pg.wait_for_selector('#sj-chave')
    say = "t => document.querySelector('.sj .pb-say').textContent.includes(t)"
    check('diz o que falta para vender', 'publique o site' in pg.inner_text('.sj .pb-warn') and 'cadastre um produto' in pg.inner_text('.sj .pb-warn'))
    pg.fill('#sj-chave', '111.111.111-11'); pg.fill('#sj-dono', 'Ana Lima'); pg.fill('#sj-cidade', 'Bauru'); pg.click('text=Salvar configurações'); until(pg, say, 'chave Pix não vale'); check('chave Pix errada é recusada e nada se perde', pg.input_value('#sj-dono') == 'Ana Lima')
    pg.fill('#sj-chave', '529.982.247-25'); pg.check('text=Faço entrega'); pg.fill('#sj-frete', '7,00'); pg.fill('#sj-aviso', 'Entregamos em Bauru.'); shot(pg, 'loja-config'); pg.click('text=Salvar configurações'); until(pg, say, 'Configurações salvas'); check('configurações guardadas', pg.input_value('#sj-frete') == '7,00' and pg.input_value('#sj-chave') == '52998224725')
    pg.click('.sj-tab >> text=Produtos'); pg.click('text=Trazer o produto do projeto'); until(pg, say, 'Produtos trazidos'); check('traz o produto do projeto com o preço', 'R$ 25,50' in pg.inner_text('.sj .pl-card'))
    pg.click('text=Cadastrar produto'); pg.fill('#sj-nome', 'Pão de queijo'); pg.fill('#sj-preco', 'caro'); pg.click('button:text-is("Salvar produto")'); until(pg, say, 'Escreva o preço'); pg.fill('#sj-preco', '1.234,56'); pg.fill('#sj-estoque', '2'); pg.fill('#sj-categoria', 'Salgados'); pg.fill('#sj-descricao', 'Pacote com 10')
    pg.set_input_files('#sj-foto', {'name': 'p.png', 'mimeType': 'image/png', 'buffer': N.PNG}); until(pg, "() => document.querySelector('.sj').textContent.includes('Foto nova escolhida')"); pg.click('button:text-is("Salvar produto")'); until(pg, say, 'Produto salvo', limit=15)
    card = pg.inner_text('.sj .pl-card:has-text("Pão de queijo")'); check('produto com foto, preço e estoque', 'R$ 1.234,56' in card and '2 em estoque' in card and 'Sem foto' not in card, card); shot(pg, 'loja-produtos')
    pg.click('.sj .pl-card:has-text("Pão de queijo") >> text=Editar'); check('editar traz os dados de volta', pg.input_value('#sj-preco') == '1234,56' and 'já tem foto' in pg.inner_text('.sj-form')); pg.fill('#sj-preco', '12,50'); pg.click('button:text-is("Salvar produto")'); until(pg, say, 'Produto salvo')
    pg.click('.sj .pl-card:has-text("Bolo") >> text=Editar'); pg.fill('#sj-categoria', 'Bolos'); pg.click('button:text-is("Salvar produto")'); until(pg, say, 'Produto salvo')
    check('painel da loja sem rolagem lateral', pg.evaluate("(() => { const x = document.querySelector('.sj .st-dialog-body'); return x.scrollWidth <= x.clientWidth })()")); pg.click('.sj [aria-label=Fechar]')
    P.cmd('sql', f"update public.lks_sites set slug='doces-ana' where project_id='{pid}'"); P.cmd('pay', pid)
    token = pg.evaluate("async id => { await LKS.nuvem.api('POST', 'publicacao', { acao: 'publicar', id }); }", pid); P.cmd('queue')
    check('site publicado', P.cmd('sql', f"select status from public.lks_sites where project_id='{pid}'") == 'publicado', P.cmd('sql', f"select error_code from public.lks_deployments where project_id='{pid}'"))

    # visitante, sem conta
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, permissions=['clipboard-read', 'clipboard-write']); v = ctx.new_page(); v.set_default_timeout(10000); bad = []
    v.on('console', lambda m: bad.append(m.text) if m.type == 'error' and '409' not in m.text and '404' not in m.text and '400' not in m.text and 'ERR_FAILED' not in m.text else None); v.on('pageerror', lambda e: bad.append(str(e))); v.route('https://images.pexels.com/**', lambda r: r.fulfill(body=N.PNG, content_type='image/png'))
    v.goto(P.site('doces-ana')); v.wait_for_selector('.site-shop .site-tile'); check('vitrine abre sem login', v.locator('.site-shop .site-tile').count() == 2 and 'Entregamos em Bauru.' in v.inner_text('.site-shop'))
    check('foto do produto carrega', v.evaluate("async () => { const i = document.querySelector('.site-shop img'); i.scrollIntoView(); await i.decode(); return i.naturalWidth > 0 }"))
    check('avisa que são as últimas unidades', 'Últimas 2 unidades' in v.inner_text('.site-shop')); check('loja sem rolagem lateral', overflow(v) <= 0); v.locator('.site-shop').scroll_into_view_if_needed(); shot(v, 'loja-vitrine')
    v.click('.site-shop-groups >> text=Bolos'); check('categoria filtra', v.locator('.site-shop .site-tile').count() == 1); v.click('.site-shop-groups >> text=Todos')
    add = v.locator('[aria-label="Colocar na sacola: Pão de queijo"]'); add.click(); add.click(); add.click(); check('não passa do estoque', 'Não há mais unidades' in v.inner_text('.site-shop-say') and 'Ver sacola (2) · R$ 25,00' in v.inner_text('.site-shop-bar'), v.inner_text('.site-shop-bar'))
    v.click('[aria-label="Colocar na sacola: Bolo de milho"]'); v.reload(); v.wait_for_selector('.site-shop-bar'); check('sacola continua depois de recarregar', '(3) · R$ 50,50' in v.inner_text('.site-shop-bar'))
    v.click('.site-shop-bar'); v.click('[aria-label="Tirar uma unidade de Pão de queijo"]'); check('muda a quantidade e mantém o foco', 'R$ 38,00' in v.inner_text('.site-total') and v.evaluate("document.activeElement.getAttribute('aria-label')") == 'Tirar uma unidade de Pão de queijo'); shot(v, 'loja-sacola')
    v.click('.site-shop-box button:text-is("Continuar")'); v.fill('.site-shop-box [name=nome]', 'Carlos Prado'); v.fill('.site-shop-box [name=celular]', '123'); v.click('.site-shop-box button:text-is("Enviar pedido")'); v.wait_for_function("() => document.querySelector('.site-shop-error').textContent"); check('celular errado é explicado sem perder o que foi escrito', v.input_value('.site-shop-box [name=nome]') == 'Carlos Prado', v.inner_text('.site-shop-error'))
    check('retirada não pede endereço', not v.is_visible('.site-shop-box [name=endereco]')); v.check('text=Quero receber em casa'); check('entrega soma o frete', 'R$ 45,00' in v.inner_text('.site-total') and v.is_visible('.site-shop-box [name=endereco]')); v.fill('.site-shop-box [name=celular]', '14 99876-5432'); v.fill('.site-shop-box [name=endereco]', 'Rua Sete, 10, Centro, Bauru'); shot(v, 'loja-fechar')
    cut = {'n': 0}
    def lose(r):
        cut['n'] += 1
        if cut['n'] == 1:   # o servidor recebeu, a resposta se perdeu
            urllib.request.urlopen(urllib.request.Request(f"http://127.0.0.1:{P.info['hosting']}/loja/pedido", r.request.post_data.encode(), {'Content-Type': 'application/json', 'Host': r.request.headers['origin'].split('//')[1] if 'origin' in r.request.headers else P.site('doces-ana').split('/')[2]})).read(); r.abort()
        else: r.continue_()
    v.route('**/loja/pedido', lose); v.click('.site-shop-box button:text-is("Enviar pedido")'); v.wait_for_function("() => document.querySelector('.site-shop-error').textContent.includes('Sem conexão')"); v.click('.site-shop-box button:text-is("Enviar pedido")'); v.wait_for_selector('.site-pix')
    check('internet cai no envio: tocar de novo não faz dois pedidos', P.cmd('sql', 'select count(*) from public.lks_shop_orders') == '1' and P.cmd('sql', "select stock from public.lks_products where name='Pão de queijo'") == '1')
    code = v.input_value('.site-pix'); check('Pix do lojista com o valor certo', '011152998224725' in code and '540545.00' in code and re.search(r'6304[0-9A-F]{4}$', code), code); check('QR Code desenhado', v.evaluate("(() => { const c = document.querySelector('.site-pix-qr'); return c.width > 100 && new Set(c.getContext('2d').getImageData(0, 0, c.width, c.height).data).size > 1 })()"))
    v.click('.site-shop-box button:has-text("Copiar o código Pix")'); check('copia o código', v.evaluate('navigator.clipboard.readText()') == code); shot(v, 'loja-pedido')
    v.click('.site-shop-box button:has-text("Copiar o link do pedido")'); link = v.evaluate('navigator.clipboard.readText()'); v.click('.site-shop-close'); check('sacola esvaziou', not v.is_visible('.site-shop-bar'))

    # a vitrine fica 20 s guardada na hospedagem; uma tentativa de compra a renova
    renew = lambda: v.evaluate("fetch('/loja/pedido', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then(r => r.status)")
    # lojista atende
    pg.click('.pl-actions >> text=Loja'); pg.wait_for_selector('.sj .pl-card'); text = pg.inner_text('.sj .pl-card'); check('pedido chega ao lojista com os dados da entrega', all(t in text for t in ('Carlos Prado', '1 x Pão de queijo', 'Rua Sete, 10', 'R$ 45,00', 'Aguardando pagamento')), text); shot(pg, 'loja-pedidos')
    check('WhatsApp do comprador', pg.get_attribute('.sj .pl-card a', 'href').startswith('https://wa.me/5514998765432?text=')); check('explica que o Pix se confere no banco', 'Nunca confie só no comprovante' in pg.inner_text('.sj'))
    pg.click('text=Já recebi o pagamento'); until(pg, say, 'Situação do pedido atualizada')
    o = ctx.new_page(); o.goto(link); o.wait_for_selector('.site-order-status'); check('link do pedido mostra a situação nova em outra aba', 'Pagamento confirmado' in o.inner_text('.site-order-status') and o.locator('.site-pix').count() == 0)
    pg.click('.sj >> text=Cancelar pedido'); pg.click('dialog[open] >> button:text-is("Cancelar pedido") >> nth=-1'); until(pg, say, 'Pedido cancelado'); check('cancelar devolve o estoque', P.cmd('sql', "select stock from public.lks_products where name='Pão de queijo'") == '2')
    pg.click('.sj-tab >> text=Configurações'); pg.uncheck('text=Loja aberta'); pg.click('text=Salvar configurações'); until(pg, say, 'Configurações salvas'); renew(); v.reload(); v.wait_for_selector('.site-shop .site-tile')
    check('loja fechada avisa e não vende', 'fechada no momento' in v.inner_text('.site-shop') and v.locator('.site-shop .site-tile button').count() == 0)
    P.cmd('sql', 'update public.lks_products set active=false'); renew(); v.reload(); v.wait_for_function("() => !document.querySelector('.preview-store')"); check('sem produtos a seção e o link do menu somem', v.locator('[data-go=store]').count() == 0)
    check('site do lojista sem erro no navegador', not bad, str(bad[:3])); check('painel sem erro no navegador', not pg.problems, str(pg.problems[:3])); b.close()
finish()
