"""Correções aplicadas na leitura de dados já gravados, para não exigir reanálise das partidas.

kills_all.troca / trocado: recalculados pela regra única de troca (app/estat/trocas.py), com a janela das
configurações do IGL (padrão 5 s). Até a 0.1.43 a regra gravada conferia se o matador tinha morrido antes e marcava
só ~0,5% das eliminações; "trocado" contava qualquer morte do matador, até por colega ou pelo mundo.

rounds_deb.compra_meu / compra_adv e economia.tipo: reclassificados pela regra única de compra
(app/estat/economia.py) sobre o equipamento e o caixa observados na tabela economia. O valor gravado fica em
compra_meu_gravada / compra_adv_gravada / tipo_gravado.
"""
from .estat import economia as eco_e
from .estat import ids, trocas


def corrige_troca(kills, placar, janela=trocas.JANELA_PADRAO):
    els = {}
    por_round = {}
    for x in kills:
        por_round.setdefault((int(x.get('partida', 0)), int(x.get('r', 0))), []).append(x)
    for (k, r), ks in por_round.items():
        el = els.get(k) or els.setdefault(k, ids.elenco(placar, k))
        ms = []
        for x in sorted(ks, key=lambda x: float(x.get('t') or 0)):
            if x.get('valida') is False or str(x.get('valida')).lower() == 'false' or x.get('pos_round') is True or str(x.get('pos_round')).lower() == 'true':
                x['troca'] = x['trocado'] = False
                continue
            a, v = ids.norm(x.get('a')), ids.norm(x.get('v'))
            ms.append(dict(t=float(x.get('t') or 0), a=(el['sid'].get(a) or 'nome:' + a) if a else '', v=el['sid'].get(v) or 'nome:' + v,
                           ta=el['time'].get(a), tv=el['time'].get(v), ambigua=a in el['ambiguos'] or v in el['ambiguos'], _x=x))
        vistos = set()
        for m in trocas.classifica(ms, janela):
            m['_x']['troca'], m['_x']['trocado'] = bool(m['trade_kill']), bool(m['trade_death'])
            vistos.add(id(m['_x']))
        for m in ms:  # duplicadas: ficam sem troca
            if id(m['_x']) not in vistos:
                m['_x']['troca'] = m['_x']['trocado'] = False
    return kills


def corrige_compras(rounds_deb, economia, lim=None):
    if not economia:
        return
    n_por_k = {}
    for rd in rounds_deb:
        n_por_k[int(rd.get('partida', 0))] = n_por_k.get(int(rd.get('partida', 0)), 0) + 1
    cls = {}
    for e in economia:
        k, r = int(e.get('partida', 0)), int(e['r'])
        try:
            eq, cx = float(e.get('eq')), float(e.get('dinheiro'))
        except (TypeError, ValueError):
            continue
        c = eco_e.classe(eq, cx, r in eco_e.pistolas(n_por_k.get(k, 24)), lim)
        cls[(k, r, e.get('time'))] = c
        if 'tipo_gravado' not in e:
            e['tipo_gravado'] = e.get('tipo')
        e['tipo'] = c
    # "force ruim": force perdido seguido de eco do mesmo time (regra mantida da tela de Economia)
    idx = {(int(e.get('partida', 0)), int(e['r']), e.get('time')): e for e in economia}
    for (k, r, t), e in idx.items():
        nx = idx.get((k, r + 1, t))
        if e['tipo'] == 'force' and not (e.get('venceu') is True or str(e.get('venceu')).lower() == 'true') and nx and nx['tipo'] == 'eco':
            e['tipo'] = 'force_ruim'
    for rd in rounds_deb:
        k, r = int(rd.get('partida', 0)), int(rd['r'])
        for lado, t in (('compra_meu', 'meu'), ('compra_adv', 'adv')):
            c = cls.get((k, r, t))
            if c:
                if lado + '_gravada' not in rd:
                    rd[lado + '_gravada'] = rd.get(lado)
                rd[lado] = c
