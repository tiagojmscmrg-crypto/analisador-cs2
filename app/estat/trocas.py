"""Regra única de troca (trade) do programa.

Uma eliminação Q (A mata V) é TRADE KILL quando vinga uma morte anterior X do mesmo round em que:
- X foi uma eliminação válida de um colega de A por um adversário (não suicídio, não team kill);
- o matador de X é exatamente V (mesma identidade);
- a vítima de X é do time de A no round;
- 0 <= t(Q) - t(X) <= janela (padrão 5 s); mortes no mesmo instante valem se X veio antes na ordem dos eventos;
- X ainda não tinha sido vingada.
Se Q puder vingar várias mortes (V matou dois colegas de A), vinga só a MAIS RECENTE — a mesma regra do placar.
Essa morte X é a TRADE DEATH (morte trocada). Assim cada trade kill corresponde a exatamente uma trade death e as
duas contagens não se duplicam. As outras mortes do mesmo matador ficam como "mortes vingadas sem par" (contagem
separada, informativa).

Ficam fora: suicídio/morte pelo mundo, team kill, morte com vítima ou matador desconhecido ou ambíguo, eventos
duplicados (mesmo round, segundo, matador e vítima), mortes inválidas ou depois do fim do round (filtradas antes).
"""
JANELA_PADRAO = 5.0
JANELAS = (1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0)


def tipo(m):
    a, v, ta, tv = m.get('a'), m.get('v'), m.get('ta'), m.get('tv')
    if m.get('ambigua'):
        return 'desconhecido'
    if not a or a == v:
        return 'suicidio'
    if tv is None or ta is None:
        return 'desconhecido'
    if ta == tv:
        return 'team_kill'
    return 'inimigo'


def sem_duplicadas(mortes):
    vistos, out = set(), []
    for m in mortes:
        ch = (round(float(m.get('t') or 0), 2), m.get('a'), m.get('v'))
        if ch in vistos:
            continue
        vistos.add(ch)
        out.append(m)
    return out


def classifica(mortes, janela=JANELA_PADRAO):
    """`mortes`: um round, em ordem dos eventos; cada uma dict(t, a, v, ta, tv) com identidades já resolvidas.
    Acrescenta em cada uma: tipo, trade_kill, trade_death, par (índice da outra ponta), dt (s), vingada_sem_par."""
    ms = sem_duplicadas(mortes)
    for m in ms:
        m['tipo'] = tipo(m)
        m['trade_kill'] = m['trade_death'] = m['vingada_sem_par'] = False
        m['par'] = m['dt'] = None
    for i, q in enumerate(ms):
        if q['tipo'] != 'inimigo':
            continue
        tq = float(q['t'])
        cand = [j for j in range(i) if ms[j]['tipo'] == 'inimigo' and ms[j]['a'] == q['v'] and ms[j]['tv'] == q['ta']
                and 0 <= tq - float(ms[j]['t']) <= janela]
        livres = [j for j in cand if not ms[j]['trade_death']]
        if livres:
            j = max(livres, key=lambda j: (float(ms[j]['t']), j))
            ms[j]['trade_death'], ms[j]['par'], ms[j]['dt'] = True, i, round(tq - float(ms[j]['t']), 2)
            q['trade_kill'], q['par'], q['dt'] = True, j, ms[j]['dt']
            for o in livres:
                if o != j:
                    ms[o]['vingada_sem_par'] = True
    return ms


def distribuicao(dts, janela=JANELA_PADRAO):
    """Trocas por faixa de tempo entre a morte e a troca: até 1 s, 1–2, 2–3, 3–4, 4–5 e acima de 5 s (se a janela passar de 5)."""
    out = []
    for a in range(0, 5):
        if a >= janela:
            break
        b = min(a + 1, janela)
        n = sum(1 for d in dts if (d <= b if a == 0 else a < d <= b))
        out.append(dict(de=a, ate=b, rotulo=f'até {b:g} s' if a == 0 else f'{a}–{b:g} s', n=n))
    if janela > 5:
        out.append(dict(de=5, ate=janela, rotulo=f'acima de 5 s (até {janela:g})', n=sum(1 for d in dts if 5 < d <= janela)))
    return out
