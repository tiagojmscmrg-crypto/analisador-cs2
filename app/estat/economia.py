"""Classificação única de compra do time no round.

Fonte preferida: tabela `economia` do analisador — valor do equipamento (current_equip_value do jogo) e dinheiro
em caixa de cada time, média por jogador, lidos da demo 0,5 s depois do fim do freeze (OBSERVADO).
Sem essa tabela, cai para a classificação gravada no Debrief (valor estimado pelos itens; CALCULADO).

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
