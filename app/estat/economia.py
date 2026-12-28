"""Classificação única de compra do time no round.

Fonte preferida (desde a 0.1.46): `eco_jog`, equipamento (current_equip_value) e caixa de cada jogador no instante em
que o tempo de compra termina (evento buytime_ended), média por time — OBSERVADO. Sem ela, a tabela `economia`
(0,5 s depois do freeze, quando parte do time ainda compra). Sem nenhuma, a classificação gravada no Debrief.

Classes (limites editáveis nas configurações do IGL):
- pistol: primeiro round de cada metade;
- eco: equipamento médio abaixo de `eco`;
- full: equipamento médio a partir de `full`;
- entre os dois: force quando sobrou pouco dinheiro (caixa médio abaixo de `caixa_force`), senão semi (half buy:
  compra parcial guardando dinheiro). Assim nem toda compra inferior vira eco ou force.
"""
LIMITES = dict(eco=1500, full=3500, caixa_force=1000)
ROTULO = dict(pistol='Pistol', eco='Eco', semi='Half buy', force='Force buy', full='Full buy')


def classe(eq_medio, caixa_medio, pistol=False, lim=None):
    L = dict(LIMITES, **(lim or {}))
    if pistol:
        return 'pistol'
    if eq_medio is None:
        return None
    if eq_medio < L['eco']:
        return 'eco'
    if eq_medio >= L['full']:
        return 'full'
    if caixa_medio is not None and caixa_medio < L['caixa_force']:
        return 'force'
    return 'semi'


def pistolas(n_rounds):
    return {1, 13} if n_rounds <= 30 else {1, 16}


def por_time(economia, eco_jog, placar, k, n_rounds, lim=None):
    """Compra de cada time em cada round: {(r, 'meu'|'adv'): dict(classe, eq, caixa, instante, n, incerta)}.

    Instante preferido: FIM DO TEMPO DE COMPRA (eco_jog: equipamento e caixa de cada jogador no evento buytime_ended,
    OBSERVADO). Sem ele, 0,5 s depois do fim do freeze (tabela economia, OBSERVADO), quando parte do time ainda pode
    estar comprando. `incerta` = as duas leituras existem e dão classes diferentes, ou faltam jogadores no fim da compra.
    """
    from .ids import equipe, norm
    pist = pistolas(n_rounds)
    # equipe desconhecida (rótulo vazio ou fora do padrão) fica fora das duas médias, nunca entra como adversário
    tm = {norm(x.get('nome')): equipe(x.get('time')) for x in placar if int(x.get('partida', k)) == int(k)}
    cedo = {}
    for e in economia or []:
        if int(e.get('partida', k)) != int(k):
            continue
        try:
            cedo[(int(e['r']), e.get('time'))] = (float(e['eq']), float(e['dinheiro']))
        except (TypeError, ValueError, KeyError):
            pass
    fim = {}
    for e in eco_jog or []:
        if int(e.get('partida', k)) != int(k):
            continue
        lado = tm.get(norm(e.get('nome')))
        if lado is None:
            continue
        try:
            fim.setdefault((int(e['r']), lado), []).append((float(e['eq_fim']), float(e['saldo'])))
        except (TypeError, ValueError, KeyError):
            pass
    out = {}
    for ch in set(cedo) | set(fim):
        r = ch[0]
        c0 = classe(cedo[ch][0], cedo[ch][1], r in pist, lim) if ch in cedo else None
        if ch in fim:
            xs = fim[ch]
            eq, cx = sum(x[0] for x in xs) / len(xs), sum(x[1] for x in xs) / len(xs)
            c1 = classe(eq, cx, r in pist, lim)
            out[ch] = dict(classe=c1, eq=round(eq), caixa=round(cx), instante='fim do tempo de compra', n=len(xs),
                           incerta=(c0 is not None and c0 != c1), classe_05s=c0)
        else:
            out[ch] = dict(classe=c0, eq=round(cedo[ch][0]), caixa=round(cedo[ch][1]), instante='0,5 s após o freeze', n=None, incerta=False, classe_05s=c0)
    return out
