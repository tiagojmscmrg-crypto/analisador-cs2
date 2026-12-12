"""Proporções com incerteza.

Intervalo de Wilson de 95% para k sucessos em n tentativas. Limitação documentada: rounds da mesma partida não são
observações independentes (mesmo adversário, mesma economia encadeada), então o intervalo real tende a ser mais largo
que o calculado; ele serve para mostrar quando a amostra ainda não permite conclusão, não como teste formal.
"""
import math

Z95 = 1.959964


def wilson(k, n, z=Z95):
    if not n:
        return None
    p = k / n
    d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return round(100 * max(0.0, c - h), 1), round(100 * min(1.0, c + h), 1)
