"""Rotas /api/igl/mapa/*: controle de mapa, mapas de calor, padrões e ritmo (Fase 4)."""


def _g(q, n, padrao=''):
    v = q.get(n)
    v = (v or [''])[0] if isinstance(q.get(n), list) else v
    return v if v not in (None, '') else padrao


def api(metodo, rota, q, corpo, partidas, pasta):
    if rota == 'mapa/partidas':
        from . import modelos
        out, jog = [], {}
        for m in modelos(sorted(partidas, key=lambda p: -(p.get('ts') or 0)), pasta):
            for x in m['elenco']:
                if x['time'] == 'meu':
                    jog[x['nome']] = jog.get(x['nome'], 0) + 1
            if m.get('replay'):
                out.append(dict(partida=m['partida'], mapa=m['mapa'], data=m.get('data', ''), placar=m.get('placar', ''),
                                rounds=[dict(r=rd['r'], lado=rd['lado'], ganhou=rd['ganhou']) for rd in m['rounds']]))
        try:
            import json
            import os
            es = json.load(open(os.path.join(pasta, 'playbook', 'estrategias.json'), encoding='utf-8'))
        except (OSError, ValueError):
            es = []
        return dict(partidas=out, jogadores=[n for n, c in sorted(jog.items(), key=lambda kv: -kv[1]) if c >= 1],
                    estrategias=[dict(id=e['id'], nome=e.get('nome', ''), mapa=e.get('mapa', ''), lado=e.get('lado', '')) for e in es])
    if rota == 'mapa/controle':
        from . import espacial
        return espacial.linha_do_tempo(pasta, partidas, _g(q, 'k'), _g(q, 'r'), _g(q, 'perspectiva', 'time'))
    if rota == 'mapa/controle_medio':
        from . import espacial
        return espacial.controle_medio(pasta, partidas, _g(q, 'mapa'), _g(q, 'lado') or None, _g(q, 'perspectiva', 'time'))
    if rota == 'mapa/calor':
        from . import calor
        return calor.api(q, partidas, pasta)
    if rota.startswith('mapa/padroes'):
        from . import padroes
        return padroes.api(metodo, rota, q, corpo, partidas, pasta)
    if rota == 'mapa/ritmo':
        from . import ritmo
        return ritmo.api(q, partidas, pasta)
    return dict(erro=f'rota desconhecida: {rota}')
