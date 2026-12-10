"""Procura demos novas nas pastas do jogador, analisa uma por uma e guarda o resultado.

Uma demo já analisada não é analisada de novo (reconhecida pelo tamanho e pelo começo do arquivo),
mesmo que mude de nome ou de pasta. Depois de analisada, a demo pode ser apagada.
"""
import datetime
import hashlib
import json
import os
import re
import shutil
import tempfile
import threading
import time
import traceback
import zipfile

from . import config
from .versao import CORRECOES, DEB, MOTOR, PARTES_V

ESTADO = {'rodando': False, 'atual': '', 'feitas': 0, 'total': 0, 'erros': [], 'msg': '', 'fim': None, 't0': None, 'tempos': [], 'fila': []}
_trava = threading.Lock()


def _idx_arq():
    return os.path.join(config.pasta_dados(), 'indice.json')


def ler_indice():
    try:
        ix = json.load(open(_idx_arq(), encoding='utf-8'))
    except (OSError, ValueError):
        return {'demos': {}, 'prox': 1, 'prox_pro': 902}  # 901 = demo de exemplo que vem com o programa
    # 0.1.9: uma falha no Coach marcava a partida inteira como erro; ela continua analisada
    for d in ix['demos'].values():
        if d.get('estado') == 'erro' and d.get('linha') and d.get('k'):
            d['estado'] = 'ok'
            d.pop('erro', None)
    return ix


def _salva_indice(ix):
    tmp = _idx_arq() + '.tmp'
    json.dump(ix, open(tmp, 'w', encoding='utf-8'), ensure_ascii=False)
    os.replace(tmp, _idx_arq())


def assinatura(caminho):
    tam = os.path.getsize(caminho)
    h = hashlib.sha1()
    with open(caminho, 'rb') as f:
        h.update(f.read(1 << 20))
    return f'{tam}-{h.hexdigest()[:16]}'


def _lista(pasta):
    out = []
    if not pasta or not os.path.isdir(pasta):
        return out
    for raiz, _, arqs in os.walk(pasta):
        for a in arqs:
            # só a demo em si: os .dem.info que o CS2 cria ao lado não contam
            if a.lower().endswith(('.dem', '.zip')):
                p = os.path.join(raiz, a)
                try:
                    if time.time() - os.path.getmtime(p) < 90:  # ainda sendo baixada pelo jogo
                        continue
                except OSError:
                    continue
                out.append(p)
    return sorted(out, key=os.path.getmtime)


def _dems_do_zip(z, destino):
    out = []
    with zipfile.ZipFile(z) as zf:
        for n in zf.namelist():
            if n.lower().endswith('.dem'):
                p = os.path.join(destino, os.path.basename(n))
                with zf.open(n) as a, open(p, 'wb') as b:
                    shutil.copyfileobj(a, b)
                out.append(p)
    return out


def _partes_velhas(d):
    """Partes da demo com versão antiga numa partida com o núcleo do Debrief em dia.
    Partidas feitas antes das versões por parte (deb == 8, sem 'partes') contam como versão 1 em todas."""
    base = 1 if int(d.get('deb') or 0) >= DEB else 0
    pv = d.get('partes') or {}
    return [n for n, v in PARTES_V.items() if int(pv.get(n, base)) < v]


def _falta_deb(d):
    return d.get('estado') == 'ok' and not d.get('pro') and not d.get('exemplo') and d.get('motor', 0) >= MOTOR \
        and (int(d.get('deb') or 0) < DEB or _partes_velhas(d)) and d.get('deb_tent', 0) < CORRECOES \
        and (d.get('linha') or {}).get('kills') is not None  # só partidas em que o jogador está


def _faz_deb(ent, dem, sid):
    """Debrief e Treino de decisões da partida; se falhar, a partida continua na lista sem eles.
    Com o núcleo em dia, relê da demo só as partes que mudaram de versão."""
    from .motor import debrief
    so = _partes_velhas(ent) if int(ent.get('deb') or 0) >= DEB and dem else None
    try:
        res = debrief.gera(ent['k'], dem, sid, so=so)
        ent['linha'].update(res['extra'])
        ent['deb'] = DEB
        if res.get('partes'):
            ent['partes'] = res['partes']
        ent['deb_tent'] = 0
        ent.pop('deb_erro', None)
        return None
    except Exception as e:
        ent['deb_tent'] = ent.get('deb_tent', 0) + 1
        ent['deb_erro'] = str(e)[:200]
        traceback.print_exc()
        return str(e)


def pendentes():
    """Demos que ainda não foram analisadas (ou foram com um motor antigo)."""
    c = config.ler()
    ix = ler_indice()
    out, vistas = [], set()
    for pro, pasta in [(False, c['pasta_demos']), (False, config.pasta_importadas() if c.get('importar_downloads') else ''), (True, c['pasta_pro'])]:
        for a in _lista(pasta):
            try:
                s = assinatura(a)
            except OSError:
                continue
            if s in vistas:  # a mesma demo em duas pastas conta uma vez
                continue
            vistas.add(s)
            d = ix['demos'].get(s)
            if not d or (d.get('motor', 0) < MOTOR and d.get('estado') == 'ok') or (d.get('estado') == 'erro' and d.get('correcoes', 0) < CORRECOES) \
                    or (d.get('estado') == 'ok' and d.get('pro') and not d.get('verif_eu')) \
                    or (d.get('estado') == 'ok' and not d.get('pro') and not d.get('coach') and d.get('coach_tent', 0) < CORRECOES and c['steam_id']) \
                    or (_falta_deb(d) and c['steam_id']):  # partida sem o Coach ou sem o Debrief
                out.append((a, s, pro))
    return out


def analisar_tudo():
    if not _trava.acquire(blocking=False):
        return False
    try:
        importar_downloads()
    except Exception:
        traceback.print_exc()
    ESTADO.update(rodando=True, feitas=0, total=0, atual='Procurando demos novas…', msg='', fila=[], tempos=[])
    threading.Thread(target=_trabalho, daemon=True).start()
    return True


def _trabalho():
    from .motor import pacote, jogadas_gera
    try:
        c = config.ler()
        dados = config.pasta_dados()
        os.chdir(dados)
        fila = pendentes()

        def _recente(x):
            try:
                return -os.path.getmtime(x[0])
            except OSError:
                return 0
        fila.sort(key=lambda x: (x[2], _recente(x)))  # suas partidas mais recentes primeiro; profissionais depois
        ESTADO.update(rodando=True, feitas=0, total=len(fila), erros=[], msg='', fim=None, t0=time.time(), tempos=[],
                      fila=[{'arquivo': os.path.basename(a), 'estado': 'fila', 'pro': pro} for a, _, pro in fila])
        ix = ler_indice()
        teve_pro = False
        for n_, (arq, sig, pro) in enumerate(fila):
            ESTADO['atual'] = os.path.basename(arq)
            ESTADO['fila'][n_]['estado'] = 'analisando'
            t_ini = time.time()
            tmpdir = None
            try:
                dems = [arq]
                if arq.lower().endswith('.zip'):
                    tmpdir = tempfile.mkdtemp(prefix='cs2zip')
                    dems = _dems_do_zip(arq, tmpdir)
                antigo0 = ix['demos'].get(sig, {})
                if antigo0.get('estado') == 'ok' and not antigo0.get('pro') and antigo0.get('motor', 0) >= MOTOR and c['steam_id'] \
                        and os.path.exists(f"rp/rp_{antigo0['k']}.json"):
                    # partida já analisada: só acrescenta o que falta (Coach, Debrief); se falhar, a partida continua na lista
                    ESTADO['fila'][n_].update(estado='ok', mapa=antigo0['linha'].get('mapa'), placar=antigo0['linha'].get('placar'))
                    if not antigo0.get('coach') and antigo0.get('coach_tent', 0) < CORRECOES:
                        ESTADO['atual'] = os.path.basename(arq) + ' (Coach)'
                        try:
                            if len(dems) == 1:
                                pacote.completa_coach(dems[0], antigo0['k'], c['steam_id'])
                            antigo0['coach'] = True
                        except Exception as e:
                            antigo0['coach_tent'] = CORRECOES
                            antigo0['coach_erro'] = str(e)[:200]
                            ESTADO['fila'][n_].update(estado='erro', erro='Coach: ' + str(e)[:150])
                            traceback.print_exc()
                        _salva_indice(ix)
                    if _falta_deb(antigo0):
                        ESTADO['atual'] = os.path.basename(arq) + ' (Debrief)'
                        err = _faz_deb(antigo0, dems[0] if len(dems) == 1 else None, c['steam_id'])
                        if err:
                            ESTADO['fila'][n_].update(estado='erro', erro='Debrief: ' + err[:150])
                        _salva_indice(ix)
                    ESTADO['feitas'] += 1
                    ESTADO['tempos'].append(round(time.time() - t_ini, 1))
                    continue
                for dem in dems:
                    # o jogador está na demo? então é partida dele, mesmo que esteja na pasta de profissionais
                    if pro and c['steam_id']:
                        _, times_, _ = pacote.info_demo(dem)
                        if any(c['steam_id'] in t['ids'] for t in times_.values()):
                            pro = False
                            ESTADO['fila'][n_]['pro'] = False
                    antigo = ix['demos'].get(sig, {})
                    k = antigo.get('k') if antigo.get('k') and bool(antigo.get('pro')) == pro else None
                    if antigo.get('k') and not k:  # mudou de tipo: apaga o pacote antigo
                        import glob as _g
                        for f_ in [f"rp/pro/compacto_{antigo['k']}.json", f"rp/rp_{antigo['k']}.json", f"rp/pro/vencedores_{antigo['k']}.json"] + _g.glob(f"rp/pro/p{antigo['k']}_*.csv"):
                            try:
                                os.remove(f_)
                            except OSError:
                                pass
                        teve_pro = True  # refaz a lista de jogadas sem ela
                    if not k:
                        k = ix['prox_pro'] if pro else ix['prox']
                        ix['prox_pro' if pro else 'prox'] = k + 1
                    evento = os.path.splitext(os.path.basename(arq))[0] if pro else ''
                    linha = pacote.analisa(dem, k, sid=c['steam_id'] or None, pro=pro, evento=evento)
                    dt = datetime.datetime.fromtimestamp(os.path.getmtime(arq))
                    linha.update(arquivo=os.path.basename(arq), data=dt.strftime('%d/%m'), ano=dt.year, data_aprox=False, ts=int(dt.timestamp()),
                                 analisada=datetime.datetime.now().isoformat(timespec='seconds'))
                    ix['demos'][sig] = dict(k=k, pro=pro, motor=MOTOR, estado='ok', linha=linha, verif_eu=True, coach=not pro)
                    if not pro and c['steam_id'] and linha.get('kills') is not None:
                        ESTADO['atual'] = os.path.basename(arq) + ' (Debrief)'
                        _faz_deb(ix['demos'][sig], dem, c['steam_id'])
                    teve_pro = teve_pro or pro
                    _salva_indice(ix)
                ESTADO['fila'][n_].update(estado='ok', mapa=linha.get('mapa'), placar=linha.get('placar'))
            except BaseException as e:  # segue com as outras demos (inclui falhas internas do leitor de demos)
                if isinstance(e, (KeyboardInterrupt, SystemExit)):
                    raise
                ESTADO['fila'][n_].update(estado='erro', erro=str(e)[:200])
                ix['demos'][sig] = dict(ix['demos'].get(sig, {}), pro=pro, motor=MOTOR, correcoes=CORRECOES, estado='erro', arquivo=os.path.basename(arq), erro=str(e)[:300])
                ESTADO['erros'].append(f'{os.path.basename(arq)}: {e}')
                traceback.print_exc()
                _salva_indice(ix)
            finally:
                if tmpdir:
                    shutil.rmtree(tmpdir, ignore_errors=True)
                from .motor import leitor
                leitor.fechar()  # libera a demo lida (eventos e tabela de ticks) antes da próxima
            ESTADO['feitas'] += 1
            ESTADO['tempos'].append(round(time.time() - t_ini, 1))
        if teve_pro or not os.path.exists('jogadas.json'):
            ESTADO['atual'] = 'Classificando as jogadas das demos profissionais'
            demos = [dict(k=d['k'], mapa=d['linha']['mapa'], radar=d['linha']['radar'], evento=d['linha'].get('evento', ''),
                          times=d['linha']['times'], foco=d['linha']['foco'], adv=d['linha']['adv'], placar=d['linha']['placar'],
                          rounds=d['linha']['rounds'])
                     for d in ix['demos'].values() if d.get('pro') and d.get('estado') == 'ok']
            jogadas_gera.gera_todas(demos, 'jogadas.json')
        ESTADO['msg'] = f"{ESTADO['feitas']} demo(s) analisada(s)" if fila else 'Nenhuma demo nova'
    except BaseException as e:
        ESTADO['msg'] = f'Erro: {e}'[:300]
        traceback.print_exc()
    finally:
        ESTADO.update(rodando=False, atual='', fim=datetime.datetime.now().isoformat(timespec='seconds'))
        _trava.release()


# ---------- dados para o painel ----------
def _ordem(r):
    """Ordem da partida no tempo: o número no nome da demo do CS2 (match730_<número>_...) sempre cresce."""
    import re
    m = re.match(r'match730_(\d+)_', str(r.get('arquivo', '')))
    return (0, int(m.group(1))) if m else (1, _ts(r))


def _ts(r):
    if r.get('ts'):
        return r['ts']
    try:
        d, m = str(r.get('data', '')).split('/')
        return int(datetime.datetime(int(r.get('ano') or 2000), int(m), int(d)).timestamp())
    except (ValueError, TypeError):
        return 0


def partidas():
    """Partidas do jogador da mais antiga para a mais nova. Arquivo copiado perde a data original:
    nesse caso a data é estimada pela partida seguinte (marcada com data_aprox)."""
    ix = ler_indice()
    ok = [d for d in ix['demos'].values() if d.get('estado') == 'ok' and not d.get('pro')]
    if any(not d.get('exemplo') for d in ok):  # a partida de exemplo some quando chega a primeira partida de verdade
        ok = [d for d in ok if not d.get('exemplo')]
    P = sorted([dict(d['linha'], deb_v=int(d.get('deb') or 0), deb_atual=int(d.get('deb') or 0) >= DEB and not _partes_velhas(d)) for d in ok], key=_ordem)
    menor = None
    for r in reversed(P):
        t = _ts(r)
        if menor is not None and t > menor + 3600 and _ordem(r)[0] == 0:
            t = menor
            dt = datetime.datetime.fromtimestamp(t)
            r.update(data=dt.strftime('%d/%m'), ano=dt.year, data_aprox=True)
        r['ts'] = t
        if t and not r.get('data'):
            dt = datetime.datetime.fromtimestamp(t)
            r.update(data=dt.strftime('%d/%m'), ano=dt.year)
        menor = t if menor is None else min(menor, t)
    for i, r in enumerate(P):
        r['ordem'] = i + 1
        r.setdefault('modo', 'competitiva')
        if r.get('kast_rounds') is not None and r.get('rounds'):
            r['kast_pct'] = round(100 * r['kast_rounds'] / r['rounds'], 1)
    return P


def replays_pro():
    ix = ler_indice()
    out = []
    for d in ix['demos'].values():
        if d.get('estado') != 'ok' or not d.get('pro'):
            continue
        L = d['linha']
        v, dd = L['placar'].split('-')
        out.append(dict(k=d['k'], mapa=L['mapa'], rotulo=f"{L['foco']} {v} x {dd} {L['adv']}" + (f" · {L['evento']}" if L.get('evento') else ''),
                        foco=L['foco'], adv=L['adv'], taticas=[]))
    return sorted(out, key=lambda r: r['k'])


def erros():
    ix = ler_indice()
    return [dict(arquivo=d.get('arquivo', '?'), erro=d.get('erro', '')) for d in ix['demos'].values() if d.get('estado') == 'erro']


EXEMPLO = 'exemplo'


def instalar_exemplo():
    """Copia a partida de exemplo (nomes trocados) para a pasta de dados, para ver o programa antes de ter demos."""
    from .motor.recursos import recurso
    pasta = config.pasta_dados()
    os.makedirs(os.path.join(pasta, 'rp'), exist_ok=True)
    ent = json.load(open(recurso('exemplo', 'entrada.json'), encoding='utf-8'))
    k = ent['k']
    shutil.copy(recurso('exemplo', 'rp.json'), os.path.join(pasta, 'rp', f'rp_{k}.json'))
    shutil.copy(recurso('exemplo', 'deb.json'), os.path.join(pasta, 'rp', f'deb_{k}.json'))
    ent.update(estado='ok', exemplo=True, deb=DEB, motor=MOTOR, deb_tent=0)
    ix = ler_indice()
    ix['demos'][EXEMPLO] = ent
    _salva_indice(ix)
    return True


def remover_exemplo():
    pasta = config.pasta_dados()
    ix = ler_indice()
    ent = ix['demos'].pop(EXEMPLO, None)
    _salva_indice(ix)
    if ent:
        for n in ('rp', 'deb'):
            try:
                os.remove(os.path.join(pasta, 'rp', f"{n}_{ent['k']}.json"))
            except OSError:
                pass
    return True


# ---------------------------------------------------------------- demos baixadas no navegador (FACEIT, Gamers Club…)
EXT_IMPORT = ('.dem', '.dem.gz', '.dem.zst', '.dem.bz2', '.zip')


def _importaveis():
    """Demos na pasta Downloads dos últimos 30 dias que ainda não foram trazidas."""
    c = config.ler()
    if not c.get('importar_downloads'):
        return []
    pasta = config.pasta_downloads()
    reg = os.path.join(config.pasta_dados(), 'importados.json')
    try:
        feitos = json.load(open(reg, encoding='utf-8'))
    except (OSError, ValueError):
        feitos = {}
    out = []
    try:
        nomes = os.listdir(pasta)
    except OSError:
        return []
    for n in nomes:
        if not n.lower().endswith(EXT_IMPORT):
            continue
        p = os.path.join(pasta, n)
        try:
            st = os.stat(p)
        except OSError:
            continue
        if st.st_size < 1_000_000 or time.time() - st.st_mtime > 30 * 86400 or time.time() - st.st_mtime < 20:
            continue
        chave = f'{n}|{st.st_size}'
        if chave not in feitos:
            out.append((p, chave))
    return out


def importar_downloads():
    novos = _importaveis()
    if not novos:
        return 0
    reg = os.path.join(config.pasta_dados(), 'importados.json')
    try:
        feitos = json.load(open(reg, encoding='utf-8'))
    except (OSError, ValueError):
        feitos = {}
    destino = config.pasta_importadas()
    n = 0
    for p, chave in novos:
        nome = os.path.basename(p)
        base = re.sub(r'\.(gz|zst|bz2)$', '', nome, flags=re.I)
        try:
            if nome.lower().endswith('.zip'):
                with zipfile.ZipFile(p) as zf:
                    if not any(x.lower().endswith('.dem') for x in zf.namelist()):
                        feitos[chave] = 'sem demo'
                        continue
                n += len(_dems_do_zip(p, destino))
            elif nome.lower().endswith('.gz'):
                import gzip
                with gzip.open(p, 'rb') as a, open(os.path.join(destino, base), 'wb') as b:
                    shutil.copyfileobj(a, b)
                n += 1
            elif nome.lower().endswith('.bz2'):
                import bz2
                with bz2.open(p, 'rb') as a, open(os.path.join(destino, base), 'wb') as b:
                    shutil.copyfileobj(a, b)
                n += 1
            elif nome.lower().endswith('.zst'):
                import zstandard
                with open(p, 'rb') as a, open(os.path.join(destino, base), 'wb') as b:
                    zstandard.ZstdDecompressor().copy_stream(a, b)
                n += 1
            else:
                shutil.copy2(p, os.path.join(destino, base))
                n += 1
            feitos[chave] = time.strftime('%Y-%m-%d %H:%M')
            mt = os.path.getmtime(p)  # a data da demo é a do download (o arquivo extraído nasce "agora")
            for q in os.listdir(destino):
                qp = os.path.join(destino, q)
                if time.time() - os.path.getmtime(qp) < 600:
                    os.utime(qp, (mt, mt))
        except Exception as e:  # arquivo corrompido ou formato sem suporte: não tenta de novo
            feitos[chave] = f'erro: {e}'[:200]
    tmp = reg + '.tmp'
    json.dump(feitos, open(tmp, 'w', encoding='utf-8'), ensure_ascii=False)
    os.replace(tmp, reg)
    return n


def tem_novidade():
    """Usado pelo vigia em segundo plano: há demo nova para trazer ou analisar?"""
    try:
        return bool(_importaveis()) or bool(pendentes())
    except Exception:
        return False
