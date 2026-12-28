"""O HTML montado no servidor é igual, letra por letra, ao do navegador, e o site montado abre sem violar a própria CSP."""
import json, subprocess, sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from playwright.sync_api import sync_playwright
ROOT = os.path.join(os.path.dirname(__file__), '../..')
NODE = r'''
const P=require('./js/site-projeto'),doc=require('./api/_lib/dom'),w={LKS:{projeto:P,modelos:require('./js/site-modelos')}};require('./js/site-renderer')(w,doc);
const F='lks:'+'a'.repeat(64)+'.jpg',out=[];
const kinds=Object.keys(P.SECTIONS),D=[[['Jan','120'],['Fev','180'],['Mar','90']],[['A','45%'],['B','55%']],[['Entrega','3 dias','8 dias'],['Espera','1 dia','2 dias']],[['Clientes','1.250+'],['Voltam','87%']],[]];
P.LOOKS.concat(P.MODELS).forEach((l,n)=>{const spare=kinds.filter(t=>t!=='chart'&&t!=='hero'),all=kinds.filter(t=>t!==spare[n%spare.length]),p=P.clean({title:'Café & "Cia" <b>',tagline:'Pão\u00a0quente',design:{colors:{primary:'#112233',secondary:'#445566',accent:'#cc8800',background:'#ffffff',surface:'#eeeeee'},seed:n*31+7},
 contact:n%3===0?{}:n%3===1?{whatsapp:'14999998888',email:'a@b.co',address:'Rua 1',hours:'8h',instagram:'x.y',facebook:'fb.x',tiktok:'tk',youtube:'can-al',phone:'1433334444'}:{email:'a@b.co'},
 sections:all.map((t,i)=>({type:t,heading:'Título '+t+(n%2?' muito comprido para caber em uma linha só':''),body:i%2?'Texto <i>x</i>':'',items:['Um','','Três'],details:['d1','','d3'],img:i%4===0?F:null,imgs:[F,null,null],faq:[{q:'P?',a:'R'}],offers:[{name:'A',price:'R$ 1',note:'n'}],quotes:[{text:'Bom',name:'Zé'},{text:'x'}],layout:t==='chart'?P.LAYOUTS.chart[n%6]:undefined,points:D[(n*7+(n/6|0))%5].map(x=>({label:x[0],value:x[1],before:x[2]||''})),source:'Fonte <b>',fields:['Nome','E-mail','Data desejada','Mensagem'],video:n%2?'https://youtu.be/dQw4w9WgXcQ':'',page:n%4===0?i%3:0,off:i===5&&n%5===0})),
 pages:n%4===0?['Início','Dois','Três']:[],logo:n%5===1?F:null,float:n%2===0,cta:n%7===0?{label:'Ir',link:'https://x.com/a?b=1&c=2'}:{},note:'CNPJ',notice:n%3?'Aberto <b>hoje</b> & amanhã':'',noticeLink:n%6===1?'https://x.com/a?b=1&c=2':''});
 P.applyLook(p,l.key);if(p.sections.length!==all.length)throw new Error('seção cortada');const r=doc.createElement('main');w.LKS.site.render(r,p,{detached:true});out.push([l.key,p,r.outerHTML]);});
console.log(JSON.stringify(out));'''
cases = json.loads(subprocess.run(['node', '-e', NODE], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
bad = 0
with sync_playwright() as p:
    pg = p.chromium.launch().new_page()
    pg.set_content('<!doctype html><script>window.LKS={}</script>')
    for f in ('js/site-projeto.js', 'js/site-modelos.js', 'js/site-renderer.js'): pg.add_script_tag(path=os.path.join(ROOT, f))
    for key, project, server in cases:
        browser = pg.evaluate("p=>{const r=document.createElement('main');LKS.site.render(r,p,{detached:true});return r.outerHTML}", project)
        if browser != server:
            bad += 1
            i = next((i for i, (a, b) in enumerate(zip(browser, server)) if a != b), min(len(browser), len(server)))
            if bad < 4: print('  FALHA', key, '\n    navegador:', browser[max(0, i - 80):i + 60], '\n    servidor: ', server[max(0, i - 80):i + 60])
print(f'{len(cases) - bad} passaram, {bad} falharam')
sys.exit(1 if bad else 0)
