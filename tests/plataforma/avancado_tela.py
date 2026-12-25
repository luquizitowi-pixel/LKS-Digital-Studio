"""Modo avançado do construtor: ver o código, mudar com proteção, desfazer, guardar versões e recuperar."""
from playwright.sync_api import sync_playwright
from tela import *

SAID = "t => document.querySelector('.st-code [role=status]').textContent.includes(t)"
def view(pg, k): pg.select_option('#code-view', k)
def opened(pg): pg.click('[data-a="mais"]'); pg.click('[data-a="avancado"]'); pg.wait_for_selector('.st-code textarea')
def unlock(pg): pg.click('text=Liberar edição'); pg.click('.st-ask .btn-primary')
SIZE = "() => getComputedStyle(document.querySelector('#builder-preview .preview-title')).letterSpacing"

with Plataforma() as P, sync_playwright() as pw:
    b = pw.chromium.launch(); pg = page(b, P); new_site(pg); area = '.st-code textarea'
    opened(pg); check('começa travado', pg.evaluate("document.querySelector('.st-code textarea').readOnly") and pg.is_hidden('text=Aplicar no site')); shot(pg, 'codigo')
    view(pg, 'html'); until(pg, "() => document.querySelector('.st-code textarea').value.includes('<!DOCTYPE html>') || document.querySelector('.st-code textarea').value.includes('<!doctype html>')"); check('mostra o HTML com os estilos e o script separados', 'estilos.css' in pg.input_value(area) and 'site.js' in pg.input_value(area)); shot(pg, 'codigo-html')
    view(pg, 'estilos'); until(pg, "() => document.querySelector('.st-code textarea').value.includes('.site')"); view(pg, 'script'); until(pg, "() => document.querySelector('.st-code textarea').value.length > 200 && !document.querySelector('.st-code textarea').value.includes('Carregando')"); check('mostra o CSS e o JavaScript', True)
    check('leitura não oferece edição', pg.is_hidden('text=Liberar edição')); view(pg, 'css'); unlock(pg); until(pg, "() => !document.querySelector('.st-code textarea').readOnly"); check('depois de confirmar, libera', True)
    before = pg.evaluate(SIZE); pg.fill(area, '.preview-title{letter-spacing:7px !important}'); pg.click('text=Aplicar no site'); until(pg, SAID, 'Aplicado'); check('o CSS muda a prévia', pg.evaluate(SIZE) == '7px' and before != '7px', pg.evaluate(SIZE)); shot(pg, 'codigo-aplicado')
    pg.fill(area, 'body{position:fixed}'); pg.click('text=Aplicar no site'); until(pg, SAID, 'Não apliquei: position'); check('CSS perigoso é recusado e o texto fica para corrigir', pg.input_value(area) == 'body{position:fixed}' and pg.evaluate(SIZE) == '7px')
    pg.select_option('#code-view', 'dados'); pg.wait_for_selector('.st-ask'); pg.click('.st-ask .btn-ghost'); check('avisa antes de perder o que foi digitado', pg.input_value(area) == 'body{position:fixed}'); pg.select_option('#code-view', 'dados'); pg.click('.st-ask .btn-primary')
    until(pg, "() => document.querySelector('.st-code textarea').value.startsWith('{')"); data = json.loads(pg.input_value(area)); check('dados do site em JSON, sem fotos gigantes', len(pg.input_value(area)) < 60000 and data['title'])
    pg.fill(area, '{"title": "x",}'); pg.click('text=Aplicar no site'); until(pg, SAID, 'O JSON tem um erro'); pg.fill(area, '{"title": "x"}'); pg.click('text=Aplicar no site'); until(pg, SAID, 'Faltam partes obrigatórias'); check('JSON errado ou incompleto não quebra o site', pg.evaluate("LKS.estudio.project().sections.length") == len(data['sections']))
    data['sections'][0]['heading'] = 'Mudado pelo código <script>alert(1)</script>'; pg.fill(area, json.dumps(data, ensure_ascii=False)); pg.click('text=Aplicar no site'); until(pg, SAID, 'Aplicado'); check('dados mudam o site, e código vira só texto', 'Mudado pelo código' in pg.inner_text('#builder-preview') and pg.locator('#builder-preview script').count() == 0)
    pg.click('.st-code [aria-label="Fechar"]'); pg.wait_for_selector('.st-code', state='detached'); pg.click('[aria-label="Desfazer"]'); check('desfazer volta os dados', 'Mudado pelo código' not in pg.inner_text('#builder-preview')); pg.click('[aria-label="Desfazer"]'); check('desfazer tira o CSS', pg.evaluate(SIZE) == before)
    # versões
    for i in range(24): pg.evaluate("i => { LKS.estudio.keep('Teste ' + i); LKS.estudio.change(p => { p.sections[0].heading = 'Versão ' + i; return p; }); }", i)
    pg.click('[data-a="mais"]'); pg.click('[data-a="versoes"]'); pg.wait_for_selector('.st-dialog'); check('guarda as 20 últimas versões', pg.evaluate("LKS.estudio.current().versions.length") == 20, pg.evaluate("LKS.estudio.current().versions.length")); check('a tela diz 20', '20 últimas' in pg.inner_text('.st-dialog')); pg.click('.st-dialog [aria-label="Fechar"]')
    pg.wait_for_timeout(1500); pg.reload(); pg.wait_for_function('() => LKS.estudio.chats().length'); check('as versões continuam depois de recarregar', pg.evaluate("LKS.estudio.chats()[0].versions.length") == 20)
    pg.evaluate("document.querySelector('#st-list button').click()"); pg.wait_for_selector('#builder-preview .preview-title'); pg.evaluate('LKS.arquivo.team = false'); pg.click('[data-a="mais"]'); pg.click('[data-a="codigo"]'); until(pg, "() => document.querySelector('.lks-preview-actions [role=status]').textContent.includes('liberados junto com o plano')"); check('baixar os arquivos sem plano explica', True)
    check('sem rolagem lateral', overflow(pg) <= 0); check('nenhum erro no navegador', not pg.problems, pg.problems)
    b.close()
finish()
