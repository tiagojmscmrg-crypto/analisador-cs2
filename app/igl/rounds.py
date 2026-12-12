"""Modelo de round do módulo IGL, montado a partir do que o analisador já grava.

Fontes (sem reler a demo):
- rp/deb_<k>.json: rounds_deb (lado, resultado, motivo, plant, compra), kills_all (sequência de mortes,
  troca/trocado pelo critério do programa), placar (elenco com SteamID e time).
- rp/rp_<k>.json: replay_eventos (posição do plant, para saber o bombsite).

Identidade: os eventos gravados trazem o nome do jogador; o elenco do placar liga nome -> SteamID.
Nomes repetidos na mesma partida são detectados e deixam a partida marcada (confiança menor).
"""
import json
import os

from .confiab import VERSAO

TEMPO_ROUND = 115.0   # 1:55 de round regular no CS2 (MR12)
TEMPO_C4 = 40.0       # C4 explode 40 s depois do plant
TROCA_S = 5.0         # janela de troca do programa (mesma do Debrief)

_CACHE = {}


def _b(v):
    return v is True or str(v).lower() in ('true', '1', 'sim')


def _n(v):
    try:
        f = float(v)
        return f if f == f else None
    except (TypeError, ValueError):
        return None


def _rp_plants(pasta, k):
    """(round -> (x, y)) do plant, lido do replay; vazio se o arquivo não existir."""
    f = os.path.join(pasta, 'rp', f'rp_{k}.json')
    try:
        d = json.load(open(f, encoding='utf-8'))
    except (OSError, ValueError):
        return {}, None
    t = (d.get('tabelas') or {}).get('replay_eventos') or {}
    c = t.get('c') or []
    if not c:
        return {}, d.get('radar')
    ix = {n: i for i, n in enumerate(c)}
    out = {}
    for v in t.get('v') or []:
        if v[ix['tipo']] == 'plant':
            out[int(v[ix['r']])] = (_n(v[ix['x']]), _n(v[ix['y']]))
    return out, d.get('radar')


def _site(radar, xy):
    if not xy or not radar:
        return None
    try:
        from ..motor import lugares
        nm = lugares.nome(radar, xy[0], xy[1]) or ''
    except Exception:
        return None
    s = nm.lower()
    if 'bombsite a' in s or s in ('a', 'site a', 'a site'):
        return 'A'
    if 'bombsite b' in s or s in ('b', 'site b', 'b site'):
        return 'B'
    return nm or None


def partida(k, deb, pasta, p=None):
    """Rounds da partida `k` no modelo do IGL. `deb` é o conteúdo de deb_<k>.json; `p` a linha da partida."""
    try:
        mt = os.path.getmtime(os.path.join(pasta, 'rp', f'deb_{k}.json'))
    except OSError:
        mt = None
    chave = (VERSAO, int(k), mt)
    if mt is not None and _CACHE.get(int(k), (None,))[0] == chave:
        return _CACHE[int(k)][1]
    out = _monta(int(k), deb, pasta, p or {})
    if mt is not None:
        _CACHE[int(k)] = (chave, out)
    return out


def _monta(k, deb, pasta, p):
    placar = [x for x in deb.get('placar', []) if int(x.get('partida', k)) == k]
    time, sid, avisos = {}, {}, []
    for x in placar:
        nm = x.get('nome')
        if nm in time:
            avisos.append(f'nome repetido no elenco: {nm}')
        time[nm] = 'meu' if x.get('time') == 'meu' else 'adv'
        sid[nm] = str(x.get('steamid') or '')
    n_meu = sum(1 for v in time.values() if v == 'meu') or None
    n_adv = sum(1 for v in time.values() if v == 'adv') or None
    if n_meu != 5 or n_adv != 5:
        avisos.append(f'elenco com {n_meu or "?"} x {n_adv or "?"} jogadores: entradas e saídas no meio da partida não são acompanhadas')
    kills = {}
    for x in deb.get('kills_all', []):
        if int(x.get('partida', k)) != k or not _b(x.get('valida', True)) or _b(x.get('pos_round')):
            continue
        kills.setdefault(int(x['r']), []).append(x)
    plants, radar = _rp_plants(pasta, k)
    radar = radar or p.get('radar')
    rounds = []
    for rd in deb.get('rounds_deb', []):
        if int(rd.get('partida', k)) != k:
            continue
        r = int(rd['r'])
        ks = sorted(kills.get(r, []), key=lambda x: _n(x.get('t')) or 0)
        plant_t = _n(rd.get('plant'))
        plant_time = time.get(rd.get('plant_quem')) if rd.get('plant_quem') else None
        if plant_t is not None and plant_time is None:
            plant_time = 'meu' if rd.get('lado') == 'TR' else 'adv'  # só o lado TR planta
        meu, adv = n_meu or 5, n_adv or 5
        estados = [dict(meu=meu, adv=adv, t=0.0, pos_plant=False)]
        mortes = []
        desconhecidos = 0
        for x in ks:
            t = _n(x.get('t')) or 0.0
            tv = time.get(x.get('v'))
            if tv is None:
                desconhecidos += 1
                continue
            if tv == 'meu':
                meu -= 1
            else:
                adv -= 1
            mortes.append(dict(t=t, vitima=x.get('v'), vitima_sid=sid.get(x.get('v'), ''), time_vitima=tv,
                               matador=x.get('a'), matador_sid=sid.get(x.get('a'), ''), time_matador=time.get(x.get('a')),
                               abertura=_b(x.get('abertura')), troca=_b(x.get('troca')), trocado=_b(x.get('trocado'))))
            estados.append(dict(meu=max(meu, 0), adv=max(adv, 0), t=t, pos_plant=plant_t is not None and t >= plant_t))
            if meu <= 0 or adv <= 0:
                break
        # troca/trocado recalculados aqui pela mesma regra (5 s), para não depender de flags gravadas por versões antigas
        for m in mortes:
            m['troca'] = any(d['matador'] == m['vitima'] and d['vitima'] != m['matador'] and 0 <= m['t'] - d['t'] <= TROCA_S
                             and d['time_vitima'] == m['time_matador'] for d in mortes)
            m['trocado'] = any(d['vitima'] == m['matador'] and 0 < d['t'] - m['t'] <= TROCA_S for d in mortes)
        vivos_plant = None
        if plant_t is not None:
            e = [s for s in estados if s['t'] <= plant_t][-1]
            vivos_plant = (e['meu'], e['adv'])
        rounds.append(dict(
            partida=k, r=r, mapa=p.get('mapa', ''), data=p.get('data', ''), ts=p.get('ts'), lado=rd.get('lado'),
            ganhou=_b(rd.get('ganhou')), motivo=rd.get('motivo') or '', t_fim=_n(rd.get('t_fim')),
            compra_meu=rd.get('compra_meu') or None, compra_adv=rd.get('compra_adv') or None,
            plant_t=plant_t, plant_time=plant_time, site=_site(radar, plants.get(r)) if plant_t is not None else None,
            vivos_plant=vivos_plant, defuse_t=_n(rd.get('defuse')),
            estados=estados, mortes=mortes, eventos_sem_time=desconhecidos))
    return dict(partida=k, mapa=p.get('mapa', ''), data=p.get('data', ''), ts=p.get('ts'), placar=p.get('placar', ''),
                rounds=rounds, avisos=avisos, elenco=[dict(nome=n, steamid=sid[n], time=time[n]) for n in time])


def vivos_no_fim(rd):
    e = rd['estados'][-1]
    return e['meu'], e['adv']
