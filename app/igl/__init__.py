"""IGL — Central Estratégica: serviços do módulo (ver docs/IGL_ARCHITECTURE.md)."""
import json
import os

from . import analise, rounds
from .confiab import VERSAO


def modelos(partidas, pasta):
    """Modelo de rounds de cada partida (cache por mtime do deb_<k>.json), em ordem cronológica."""
    out = []
    for p in partidas:
        k = int(p['partida'])
        f = os.path.join(pasta, 'rp', f'deb_{k}.json')
        if not os.path.exists(f):
            continue
        try:
            deb = None
            m = rounds._CACHE.get(k)
            if m and m[0] == (VERSAO, k, os.path.getmtime(f)):
                out.append(m[1])
                continue
            deb = json.load(open(f, encoding='utf-8'))
            out.append(rounds.partida(k, deb, pasta, p))
        except Exception as e:  # uma partida com problema não derruba o módulo
            out.append(dict(partida=k, mapa=p.get('mapa', ''), data=p.get('data', ''), ts=p.get('ts'), rounds=[], avisos=[f'partida {k}: {e}'], elenco=[]))
    return out


def consulta(partidas, pasta, q):
    """Resposta da API do IGL para os filtros `q` (mapa, lado, ultimas, de, ate, momento)."""
    ms = modelos(partidas, pasta)
    def g(n):
        v = (q.get(n) or [''])[0] if isinstance(q.get(n), list) else q.get(n)
        return v or None
    ult = g('ultimas')
    sel, rs = analise.filtra(ms, mapa=g('mapa'), lado=g('lado'), ultimas=int(ult) if ult and ult.isdigit() else None,
                             de=float(g('de')) if g('de') else None, ate=float(g('ate')) if g('ate') else None)
    momento = g('momento') or 'todos'
    vg = analise.visao_geral(sel, rs)
    return dict(versao=VERSAO, filtros=dict(mapa=g('mapa'), lado=g('lado'), ultimas=ult, momento=momento),
                mapas=sorted({m['mapa'] for m in ms if m['mapa']}),
                partidas=[dict(partida=m['partida'], mapa=m['mapa'], data=m['data'], placar=m.get('placar', ''), rounds=len(m['rounds'])) for m in sel],
                visao=vg, situacoes=analise.situacoes(rs, momento), indicadores=analise.indicadores_numericos(rs, momento),
                tempo=analise.tempo(rs), posplant=analise.posplant(rs), economia=analise.economia(rs), trades=analise.trades(rs))
