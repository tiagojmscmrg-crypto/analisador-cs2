"""Versões por parte: só as partes que mudaram são refeitas; partidas antigas (deb 8, sem 'partes') contam como versão 1."""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from app import analisador  # noqa: E402
from app.versao import DEB, PARTES_V  # noqa: E402


def ent(**kw):
    e = dict(estado='ok', motor=99, deb=DEB, linha={'kills': 10})
    e.update(kw)
    return e


def main():
    esperado_antigo = sorted(n for n, v in PARTES_V.items() if v > 1)
    assert sorted(analisador._partes_velhas(ent())) == esperado_antigo, analisador._partes_velhas(ent())
    assert analisador._partes_velhas(ent(partes=dict(PARTES_V))) == []
    assert not analisador._falta_deb(ent(partes=dict(PARTES_V)))
    assert analisador._falta_deb(ent(deb=DEB - 1, partes=dict(PARTES_V)))  # núcleo velho: refaz tudo
    menos = dict(PARTES_V, granadas=PARTES_V['granadas'] - 1)
    assert analisador._partes_velhas(ent(partes=menos)) == ['granadas']
    assert not analisador._falta_deb(ent(partes=menos, pro=True))  # profissionais não têm Debrief
    assert sorted(analisador._partes_velhas(ent(deb=DEB - 1))) == sorted(PARTES_V)  # núcleo velho: todas as partes
    print('TESTE OK')


if __name__ == '__main__':
    main()
