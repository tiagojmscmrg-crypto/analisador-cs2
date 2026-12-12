"""Estados numéricos do round (vivos do seu time x do adversário) — fonte única para IGL e Estudar.

Começa no tamanho do elenco de cada lado; cada morte com o time da vítima conhecido tira um vivo daquele lado
(inclusive suicídio e team kill: o jogador saiu do round). Morte de vítima desconhecida ou ambígua não muda a contagem
e é contada à parte. Para quando um dos lados chega a zero.
"""


def estados(mortes, n_meu=5, n_adv=5, plant_t=None):
    """`mortes`: em ordem, cada uma com 't' e 'tv' ('meu'|'adv'|None). Devolve (estados, desconhecidos, usadas)."""
    meu, adv = n_meu or 5, n_adv or 5
    out = [dict(meu=meu, adv=adv, t=0.0, pos_plant=False)]
    desc, usadas = 0, []
    for m in mortes:
        if m.get('tv') is None:
            desc += 1
            continue
        if m['tv'] == 'meu':
            meu -= 1
        else:
            adv -= 1
        usadas.append(m)
        out.append(dict(meu=max(meu, 0), adv=max(adv, 0), t=m['t'], pos_plant=plant_t is not None and m['t'] >= plant_t))
        if meu <= 0 or adv <= 0:
            break
    return out, desc, usadas
