"""Correções aplicadas na leitura de dados já gravados, para não exigir reanálise das partidas.

kills_all.troca (até a 0.1.43): a regra conferia se o *matador* tinha morrido antes, o que quase nunca é verdade,
e marcava só ~0,5% das eliminações como troca. A regra certa: a vítima desta eliminação tinha matado um colega
do matador há no máximo 5 s. O debrief já grava certo nas partidas novas; aqui as antigas são corrigidas na leitura.
"""
TROCA_S = 5.0


def corrige_troca(kills, placar):
    time = {}
    for x in placar:
        time[(int(x.get('partida', 0)), x.get('nome'))] = x.get('time')
    por_round = {}
    for i, x in enumerate(kills):
        por_round.setdefault((int(x.get('partida', 0)), int(x.get('r', 0))), []).append(x)
    for (k, r), ks in por_round.items():
        ks_t = [(float(x.get('t') or 0), x) for x in ks]
        for tq, q in ks_t:
            tm_a = time.get((k, q.get('a')))
            q['troca'] = bool(tm_a) and any(
                x.get('a') == q.get('v') and x.get('v') != q.get('a') and 0 <= tq - tx <= TROCA_S and time.get((k, x.get('v'))) == tm_a
                for tx, x in ks_t)
    return kills
