"""Motor estatístico único do programa (fonte de verdade de cada indicador compartilhado).

- ids.py       identidade dos jogadores (SteamID64 pelo elenco; nomes ambíguos não são associados)
- trocas.py    regra única de troca (trade kill / trade death), janela configurável e distribuição
- economia.py  classificação única de compra (pistol, eco, semi = half buy, force, full)
- kast.py      definição única do KAST (K, A, S, T verdadeiros, falsos ou desconhecidos; lê o contrato de trocas)
- prop.py      proporções com intervalo de Wilson de 95%

Telas e módulos devem usar estas funções em vez de recalcular por conta própria (ver docs/IGL_ARCHITECTURE.md).
"""
