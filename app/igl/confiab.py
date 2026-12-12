"""Confiabilidade das análises do módulo IGL.

Toda métrica sai daqui com a origem do dado, o método, a versão do algoritmo, o tamanho da amostra,
a confiança e as limitações. Valor desconhecido é None (INDISPONÍVEL), nunca zero.
"""

VERSAO = 'igl-1'

OBSERVADO, CALCULADO, INFERIDO, MANUAL, IA, INDISPONIVEL = 'OBSERVADO', 'CALCULADO', 'INFERIDO', 'MANUAL', 'IA', 'INDISPONÍVEL'


def confianca(n, minimo=5):
    """Confiança pelo tamanho da amostra: abaixo do mínimo é baixa; com 3× o mínimo, alta."""
    if n is None or n <= 0:
        return 'nenhuma'
    if n < minimo:
        return 'baixa'
    if n < minimo * 3:
        return 'moderada'
    return 'alta'


def metrica(chave, nome, valor, *, origem=CALCULADO, metodo='', n=None, unidade='', minimo=5,
            limitacoes=None, evidencias=None, num=None, den=None, explicacao=''):
    """Uma métrica auditável. `valor` None => INDISPONÍVEL (e a origem passa a ser essa)."""
    if valor is None:
        origem = INDISPONIVEL
    return dict(chave=chave, nome=nome, valor=valor, unidade=unidade, origem=origem, metodo=metodo,
                versao=VERSAO, n=n, num=num, den=den, confianca=confianca(n, minimo) if valor is not None else 'nenhuma',
                limitacoes=list(limitacoes or []), evidencias=list(evidencias or []), explicacao=explicacao)


def taxa(chave, nome, num, den, **kw):
    """Proporção num/den em %. Sem casos (den = 0) é INDISPONÍVEL, não 0%."""
    v = round(100.0 * num / den, 1) if den else None
    return metrica(chave, nome, v, unidade='%', n=den, num=num, den=den, **kw)


def indisponivel(chave, nome, motivo):
    return metrica(chave, nome, None, metodo='', limitacoes=[motivo])


def evidencia(k, r, t=None, texto=''):
    """Um momento da demo que sustenta uma conclusão (partida, round, segundo do round)."""
    return dict(partida=int(k), r=int(r), t=None if t is None else round(float(t), 2), texto=texto)
