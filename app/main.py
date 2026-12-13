"""Analisador CS2: abre o painel numa janela própria, analisa as demos novas e se atualiza pelo GitHub."""
import os
import sys
import threading
import time
import webbrowser

if __package__ in (None, ''):  # rodando como script / dentro do .exe
    sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    __package__ = 'app'

from app import analisador, atualizador, config, servidor  # noqa: E402
from app.versao import VERSAO  # noqa: E402


def main():
    log = os.path.join(config.pasta_dados(), 'registro.txt')
    try:
        sys.stdout = sys.stderr = open(log, 'a', encoding='utf-8', buffering=1)
    except OSError:
        pass
    print(f'--- Analisador CS2 {VERSAO} · {time.strftime("%Y-%m-%d %H:%M:%S")}')
    srv, porta = servidor.iniciar()
    url = f'http://127.0.0.1:{porta}/'
    if '--teste-restauracao' in sys.argv:  # só em ambiente isolado (Windows Sandbox / máquina de teste)
        from app.igl import teste_isolado
        ok = teste_isolado.restauracao(url)
        sys.stdout.flush()
        os._exit(0 if ok else 1)
    if '--teste' in sys.argv:  # usado pelo GitHub para conferir o executável montado
        import urllib.request
        from app.motor import pacote, jogadas_gera  # noqa: F401  (confere que o motor carrega)
        for u in ['', 'api/estado', 'api/dados/replays_pro', 'api/dados/rp_901', 'web/js/replay3.js', 'radar/de_nuke.png', 'recursos/icones.json']:
            with urllib.request.urlopen(url + u, timeout=20) as r:
                print('TESTE', u or '/', r.status, len(r.read()))
        from app.motor.recursos import recurso
        assert os.path.exists(recurso('exemplo', 'rp.json')), 'falta a partida de exemplo'
        print('TESTE exemplo ok')
        import json as _j
        for u in ['api/igl', 'api/igl/config', 'api/igl/playbook', 'api/igl/academy/historico', 'api/igl/academy/partidas', 'api/igl/backup',
                  'api/igl/academy2/opcoes', 'api/igl/academy2/evolucao', 'api/igl/mapa/partidas', 'api/igl/regioes?radar=de_mirage',
                  'api/igl/mapa/calor?camada=lista', 'api/igl/navegavel/andares?radar=de_nuke', 'api/igl/validacao/alternativas']:
            with urllib.request.urlopen(url + u, timeout=60) as r:
                d = _j.loads(r.read())
                assert not (isinstance(d, dict) and d.get('erro')), f'{u}: {d.get("erro")}'
                print('TESTE', u, r.status)
        with urllib.request.urlopen(url + 'api/igl/backup', timeout=60) as r:
            b = _j.loads(r.read())
        with urllib.request.urlopen(url + 'api/dados/partidas', timeout=60) as r:
            n_p = len(_j.loads(r.read()) or [])
        print(f"TESTE dados partidas={n_p} estrategias={len(b.get('estrategias') or [])} lixeira={len(b.get('excluidas') or [])} "
              f"vinculos={len(b.get('rounds') or {})} tentativas={len(b.get('tentativas') or [])} config={'sim' if b.get('config') else 'padrão'}")
        import webview as _wv  # noqa: F401
        import polars  # noqa: F401  (o leitor de demos precisa dele)
        import pyarrow  # noqa: F401
        from app.igl import regioes as _rg
        _sob = _rg.sobreposicoes([dict(id='a', poligono=[[0, 0], [10, 0], [10, 10], [0, 10]]), dict(id='b', poligono=[[5, 5], [15, 5], [15, 15], [5, 15]])])
        print('TESTE shapely', 'ok' if _sob else 'AUSENTE')
        print('TESTE OK')
        sys.stdout.flush()
        os._exit(0)
    c = config.ler()
    threading.Thread(target=atualizador.verificar, daemon=True).start()
    if c['steam_id'] and (c['pasta_demos'] or c['pasta_pro']):
        analisador.analisar_tudo()  # já configurado: analisa o que chegou de novo

    def vigia():  # demos novas enquanto o programa está aberto (jogo ou pasta Downloads): analisa sozinho
        while True:
            time.sleep(120)
            try:
                cc = config.ler()
                if cc['steam_id'] and not analisador.ESTADO['rodando'] and analisador.tem_novidade():
                    analisador.analisar_tudo()
            except Exception as e:
                print('vigia:', e)
    threading.Thread(target=vigia, daemon=True).start()
    try:
        import webview
        kw = dict(width=1440, height=920, min_size=(900, 600), background_color='#0B0D10')
        try:  # abre sempre maximizada
            w = webview.create_window(f'Analisador CS2 {VERSAO}', url, maximized=True, **kw)
        except TypeError:  # pywebview antigo, sem o parâmetro: maximiza assim que a janela aparecer
            w = webview.create_window(f'Analisador CS2 {VERSAO}', url, **kw)
            try:
                w.events.shown += lambda: w.maximize()
            except Exception:
                pass
        servidor.JANELA['w'] = w
        try:  # guarda o que o jogador marca na tela (metas, plano em 3 passos) entre uma abertura e outra
            webview.start(private_mode=False, storage_path=os.path.join(config.pasta_dados(), 'janela'))
        except TypeError:
            webview.start()
    except Exception as e:  # sem o componente de janela do Windows: usa o navegador
        print('janela própria indisponível:', e)
        webbrowser.open(url)
        while True:
            time.sleep(3600)
    srv.shutdown()


if __name__ == '__main__':
    main()
