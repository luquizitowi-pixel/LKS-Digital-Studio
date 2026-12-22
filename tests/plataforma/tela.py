"""Funções comuns dos testes de tela da plataforma."""
import base64, hashlib, hmac, json, os, struct, subprocess, sys, time, urllib.request
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import navegador as N
from navegador import check, until, shot, results

HERE = os.path.dirname(os.path.abspath(__file__))
SENHA = 'senha-de-teste-1'


class Plataforma:
    def __init__(self, **env): self.env = {**os.environ, **env}

    def __enter__(self):
        self.proc = subprocess.Popen(['node', os.path.join(HERE, 'servidor.js')], env=self.env, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
        self.info = json.loads(self.proc.stdout.readline())
        self.url = f"http://localhost:{self.info['port']}/"
        return self

    def __exit__(self, *_):
        self.proc.stdin.close()
        self.proc.wait(20)

    def cmd(self, cmd, arg=None):
        req = urllib.request.Request(f"http://127.0.0.1:{self.info['control']}/", json.dumps({'cmd': cmd, 'arg': arg}).encode())
        return json.load(urllib.request.urlopen(req, timeout=60))

    def site(self, slug): return f"http://{slug}.{self.info['domain']}:{self.info['hosting']}/"


def page(browser, P, width=390, height=844):
    ctx = browser.new_context(viewport={'width': width, 'height': height}, accept_downloads=True)
    ctx.set_default_timeout(10000)
    pg = ctx.new_page()
    pg.problems = []
    pg.on('pageerror', lambda e: pg.problems.append('erro: ' + str(e)))
    pg.on('console', lambda m: pg.problems.append(m.text) if m.type == 'error' and 'Failed to load resource' not in m.text else None)
    pg.route('https://images.pexels.com/**', lambda r: r.fulfill(body=N.PNG, content_type='image/png'))
    ctx.add_init_script("sessionStorage.setItem('lks-intro-seen', '1')")
    pg.goto(P.url)
    return pg


def login(pg, email):
    pg.evaluate("location.hash='conta'")
    pg.wait_for_selector('#lks-auth-form:not([hidden])')
    pg.fill('#lks-auth-email', email)
    pg.fill('#lks-auth-password', SENHA)
    pg.click('#lks-auth-login')
    until(pg, "e => document.getElementById('lks-account-detail').textContent === e", email)


def totp(secret):
    """O código que o aplicativo do celular mostraria agora (RFC 6238)."""
    h = hmac.new(base64.b32decode(secret), struct.pack('>Q', int(time.time() // 30)), hashlib.sha1).digest(); at = h[19] & 15
    return '%06d' % ((struct.unpack('>I', h[at:at + 4])[0] & 0x7fffffff) % 1000000)


def tab(pg):
    pg.evaluate("location.hash='conta'")
    pg.click('#acc-tab-projetos')


def new_site(pg):
    pg.evaluate("location.hash='builder'")
    pg.wait_for_selector('#builder-prompt', state='visible')
    N.create(pg)


def overflow(pg): return pg.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
def finish():
    print(f'{sum(results)} passaram, {len(results) - sum(results)} falharam')
    sys.exit(0 if all(results) else 1)
