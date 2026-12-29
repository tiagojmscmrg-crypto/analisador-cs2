"""P2 etapa 7.3 — nenhuma tela filtra ou grava dados por um nome de jogador fixo no código (a variável legada foi
removida). O dono dos dados vem sempre do placar da partida (`eu`), nunca de um texto no código."""
import glob
import os
import re
import unittest

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PADROES = [re.compile(r"\bk\.a === '[^'$]+'"), re.compile(r"\bjogador: '[^']+'"), re.compile(r"\b(?:k|x|l)\.(?:a|v|matador|vitima) === '[^']+'")]


class SemNomeFixo(unittest.TestCase):
    def test_telas(self):
        achados = []
        for f in glob.glob(os.path.join(RAIZ, 'web', '**', '*.js'), recursive=True):
            if f.endswith('d3.min.js'):
                continue
            for i, l in enumerate(open(f, encoding='utf-8'), 1):
                if any(p.search(l) for p in PADROES):
                    achados.append(f'{os.path.relpath(f, RAIZ)}:{i}')
        self.assertEqual(achados, [])

    def test_tentativa_de_treino_usa_o_placar(self):
        t = open(os.path.join(RAIZ, 'web', 'js', 'onda17.js'), encoding='utf-8').read()
        self.assertIn('jogador: (window.csTroca && window.csTroca.euDe(T.partida))', t)


if __name__ == '__main__':
    unittest.main()
