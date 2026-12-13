"""IGL — Central Estratégica: serviços do módulo (ver docs/IGL_ARCHITECTURE.md)."""
from . import analise, rounds
from . import config as cfg_m
from .confiab import VERSAO


def modelos(partidas, pasta, cfg=None):
    """Modelo de rounds de cada partida (cache por partida, arquivos e parâmetros do modelo), em ordem cronológica."""
    import os
    cfg = cfg or cfg_m.carrega(pasta)
    out = []
    for p in partidas:
        k = int(p['partida'])
        if not os.path.exists(os.path.join(pasta, 'rp', f'deb_{k}.json')):
            continue
        try:
            out.append(rounds.partida(k, None, pasta, p, cfg))
        except Exception as e:  # uma partida com problema não derruba o módulo
            out.append(dict(partida=k, mapa=p.get('mapa', ''), data=p.get('data', ''), ts=p.get('ts'), rounds=[], avisos=[f'partida {k}: {e}'],
                            elenco=[], cobertura=None, ambiguos=[], bots=[], replay=False))
    return out


def _g(q, n):
    v = q.get(n)
    v = (v or [''])[0] if isinstance(v, list) else v
    return v or None


def qualidade(ms):
    """Qualidade dos dados por partida: identificação, cobertura do replay e avisos."""
    return [dict(partida=m['partida'], mapa=m['mapa'], data=m.get('data', ''), rounds=len(m['rounds']), cobertura=m.get('cobertura'),
                 replay=m.get('replay'), ambiguos=m.get('ambiguos', []), bots=m.get('bots', []), avisos=m.get('avisos', []),
                 compra_observada=sum(1 for r in m['rounds'] if r.get('compra_origem') == 'OBSERVADO'),
                 pp_cobertos=sum(1 for r in m['rounds'] if (r.get('pp') or {}).get('cobertura')),
                 plants=sum(1 for r in m['rounds'] if r.get('plant_t') is not None)) for m in ms]


def consulta(partidas, pasta, q):
    """Resposta da API do IGL para os filtros `q` (mapa, lado, ultimas, de, ate, momento, quebra)."""
    cfg = cfg_m.carrega(pasta)
    analise.configura(cfg)
    ms = modelos(partidas, pasta, cfg)
    ult = _g(q, 'ultimas')
    sel, rs = analise.filtra(ms, mapa=_g(q, 'mapa'), lado=_g(q, 'lado'), ultimas=int(ult) if ult and ult.isdigit() else None,
                             de=float(_g(q, 'de')) if _g(q, 'de') else None, ate=float(_g(q, 'ate')) if _g(q, 'ate') else None)
    momento = _g(q, 'momento') or 'todos'
    vg = analise.visao_geral(sel, rs)
    return dict(versao=VERSAO, filtros=dict(mapa=_g(q, 'mapa'), lado=_g(q, 'lado'), ultimas=ult, momento=momento),
                mapas=sorted({m['mapa'] for m in ms if m['mapa']}),
                partidas=[dict(partida=m['partida'], mapa=m['mapa'], data=m['data'], placar=m.get('placar', ''), rounds=len(m['rounds'])) for m in sel],
                visao=vg, situacoes=analise.situacoes(rs, momento), indicadores=analise.indicadores_numericos(rs, momento),
                vantagens=analise.vantagens(rs, _g(q, 'quebra')),
                tempo=analise.tempo(rs), posplant=analise.posplant(rs), economia=analise.economia(rs),
                matriz_economica=analise.matriz_economica(rs),
                auditoria_economica=[dict(item=a, origem=b, fonte=c) for a, b, c in analise.AUDITORIA_ECONOMICA],
                trades=analise.trades(rs), qualidade=qualidade(sel), config=cfg)


def api(metodo, rota, q, corpo, partidas, pasta):
    """Rotas /api/igl/<rota>. GET: config. POST: config (salvar), config/restaurar. Playbook e snapshots em módulos próprios."""
    if rota == 'config' and metodo == 'GET':
        return dict(config=cfg_m.carrega(pasta), padrao=cfg_m.PADRAO, afeta=cfg_m.AFETA)
    if rota == 'config' and metodo == 'POST':
        c, info = cfg_m.salva(pasta, corpo or {})
        return dict(config=c, **info)
    if rota == 'config/restaurar' and metodo == 'POST':
        return dict(config=cfg_m.restaura(pasta), restaurado=True)
    if rota.startswith('regioes'):
        from . import regioes
        return regioes.api(metodo, rota, q, corpo, pasta)
    if rota.startswith('validacao/'):
        from . import validacao
        return validacao.api(metodo, rota, q, corpo, partidas, pasta)
    if rota.startswith('navegavel/'):
        from . import navegavel
        return navegavel.api(metodo, rota, q, corpo, partidas, pasta)
    if rota.startswith('mapa/'):
        from . import mapa_api
        return mapa_api.api(metodo, rota, q, corpo, partidas, pasta)
    if rota.startswith('backup'):
        from . import backup
        return backup.api(metodo, rota, q, corpo, pasta)
    if rota.startswith('academy2/'):
        from . import academy2
        return academy2.api(metodo, rota, q, corpo, partidas, pasta)
    if rota.startswith('academy'):
        from . import academy
        return academy.api(metodo, rota, q, corpo, partidas, pasta)
    if rota.startswith('playbook'):
        from . import playbook
        return playbook.api(metodo, rota, q, corpo, partidas, pasta)
    if rota.startswith('snapshot'):
        from . import snapshot
        return snapshot.api(metodo, rota, q, corpo, partidas, pasta)
    return dict(erro=f'rota desconhecida: {rota}')
