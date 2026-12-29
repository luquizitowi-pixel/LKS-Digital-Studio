"""O site liga em partes (js/partes.js). Depois de abrir ou recarregar uma página, os testes esperam o aviso
de "tudo ligado" (html.lks-pronto) antes de conferir. Nenhuma verificação muda; importar este arquivo basta."""
import time
from playwright.sync_api import Page

LIGANDO = "!!document.querySelector('script[data-parte]') && !document.documentElement.classList.contains('lks-pronto')"


def _esperar(original):
    def chamada(pg, *args, **kwargs):
        resposta = original(pg, *args, **kwargs)
        fim = time.time() + 15
        try:
            while pg.evaluate(LIGANDO):
                if time.time() > fim: raise AssertionError('o site não terminou de ligar em 15 segundos')
                time.sleep(0.02)
        except AssertionError:
            raise
        except Exception:
            pass  # a página trocou no meio (redirecionamento): o teste seguinte espera o que precisa
        return resposta
    return chamada


Page.goto = _esperar(Page.goto)
Page.reload = _esperar(Page.reload)
