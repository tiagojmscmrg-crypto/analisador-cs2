"""Confiabilidade das análises do módulo IGL.

Toda métrica sai daqui com quatro coisas separadas, que não são a mesma coisa:
- qualidade do dado: a origem (OBSERVADO, CALCULADO, INFERIDO, MANUAL, IA, INDISPONÍVEL) e a cobertura;
- quantidade de observações: n, numerador e denominador;
- incerteza estatística: intervalo de Wilson de 95% (proporções);
- confiança na interpretação tática: só para leituras INFERIDAS (por padrão 'não se aplica').
Valor desconhecido é None (INDISPONÍVEL), nunca zero.
"""
from ..estat.prop import wilson

VERSAO = 'igl-2'

OBSERVADO, CALCULADO, INFERIDO, MANUAL, IA, INDISPONIVEL = 'OBSERVADO', 'CALCULADO', 'INFERIDO', 'MANUAL', 'IA', 'INDISPONÍVEL'

# ajustados pelas configurações do IGL a cada consulta
PARAM = {'minimo': 5, 'multiplo': 3}


def confianca(n, minimo=None):
    """Nível pela QUANTIDADE de observações: abaixo do mínimo é baixa; com `multiplo`× o mínimo, alta."""
    minimo = minimo or PARAM['minimo']
    if n is None or n <= 0:
        return 'nenhuma'
    if n < minimo:
        return 'baixa'
    if n < minimo * PARAM['multiplo']:
        return 'moderada'
    return 'alta'


def metrica(chave, nome, valor, *, origem=CALCULADO, metodo='', n=None, unidade='', minimo=None,
            limitacoes=None, evidencias=None, num=None, den=None, explicacao='', cobertura=None, interpretacao=None):
    """Uma métrica auditável. `valor` None => INDISPONÍVEL (e a origem passa a ser essa)."""
    if valor is None:
        origem = INDISPONIVEL
    return dict(chave=chave, nome=nome, valor=valor, unidade=unidade, origem=origem, metodo=metodo,
                versao=VERSAO, n=n, num=num, den=den, confianca=confianca(n, minimo) if valor is not None else 'nenhuma',
                ic=None, cobertura=cobertura,
                interpretacao=interpretacao or ('moderada' if origem == INFERIDO else 'não se aplica'),
                limitacoes=list(limitacoes or []), evidencias=list(evidencias or []), explicacao=explicacao)


def taxa(chave, nome, num, den, **kw):
    """Proporção num/den em %, com intervalo de Wilson de 95%. Sem casos (den = 0) é INDISPONÍVEL, não 0%."""
    v = round(100.0 * num / den, 1) if den else None
    m = metrica(chave, nome, v, unidade='%', n=den, num=num, den=den, **kw)
    m['ic'] = wilson(num, den) if den else None
    if den:
        m['limitacoes'].append('Intervalo de 95% (Wilson) supõe rounds independentes; rounds da mesma partida não são, então a incerteza real é maior.')
    return m


def indisponivel(chave, nome, motivo):
    return metrica(chave, nome, None, metodo='', limitacoes=[motivo])


def evidencia(k, r, t=None, texto='', t2=None):
    """Um momento da demo que sustenta uma conclusão (partida, round, segundo do round; t2 = segundo evento ligado)."""
    e = dict(partida=int(k), r=int(r), t=None if t is None else round(float(t), 2), texto=texto)
    if t2 is not None:
        e['t2'] = round(float(t2), 2)
    return e
