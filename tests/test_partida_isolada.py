"""P2 etapa 7.3 — normalização única da partida nas leituras diretas (IGL, estudo.py) e isolamento entre partidas.

estat.ids.da_partida é a regra do servidor (servidor._normaliza_partida) e da Central: campo ausente, vazio ou
ilegível vale a partida do arquivo; linha de outra partida fica de fora; o que não é registro fica de fora; nada é
alterado no conteúdo recebido. estat.ids.do_arquivo recusa um rp/deb de outra partida. Perfil SINTÉTICO."""
import copy
import json
import os
import sys
import tempfile
import unittest

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
sys.path.insert(0, AQUI)
sys.path.insert(0, RAIZ)
import kast_fixture as KF  # noqa: E402
from app.estat import ids  # noqa: E402

VALORES = [None, '', '  ', 1, '1', ' 1 ', 1.0, '1.0', 2, '2', 'x', '\x1f1', True, float('nan'), '٥', [1], {'a': 1}]


class Regra(unittest.TestCase):
    def test_da_partida_igual_ao_servidor_e_a_central(self):
        from app import servidor
        linhas = [dict(partida=v, i=i) for i, v in enumerate(VALORES)] + ['não é registro', None]
        a = ids.da_partida(copy.deepcopy(linhas), 1)
        b, ex = servidor._normaliza_partida(copy.deepcopy(linhas), 1, 'kills_all', [], preenche=True)
        self.assertEqual([x['i'] for x in a], [x['i'] for x in b])
        self.assertTrue(all(ids.inteiro(x['partida']) == 1 for x in a))
        self.assertTrue(all(ids.inteiro(x['partida']) == 1 for x in b))

    def test_nao_altera_o_recebido(self):
        linhas = [dict(partida=None), dict(partida='x'), dict(partida=1)]
        orig = copy.deepcopy(linhas)
        out = ids.da_partida(linhas, 1)
        self.assertEqual(linhas, orig)
        self.assertIs(out[2], linhas[2])
        self.assertEqual(ids.da_partida(None, 1), [])
        self.assertEqual(ids.da_partida('texto', 1), [])

    def test_do_arquivo(self):
        for v, ok in ((None, True), ('', True), (1, True), ('1', True), ('x', False), (2, False), ('2', False)):
            self.assertEqual(ids.do_arquivo(dict(partida=v), 1), ok, v)
        self.assertTrue(ids.do_arquivo({}, 1))
        self.assertFalse(ids.do_arquivo([], 1))


class Leituras(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        pl = KF.jogadores(('A1', 'A2', 'A3'), ('B', 'R2'), rounds=1)
        intruso = [dict(p, partida=2, nome='Intruso' + str(i), time='meu') for i, p in enumerate(pl[:1])]
        kills = [dict(partida=1, r=1, t=10.0, a='B', v='A1', valida=True),
                 dict(partida='x', r=1, t=11.0, a='A2', v='B', valida=True),          # ilegível: vale a do arquivo
                 dict(r=1, t=12.0, a='R2', v='A3', valida=True),                     # ausente: vale a do arquivo
                 dict(partida=2, r=1, t=13.0, a='A3', v='R2', valida=True),          # outra partida: fora
                 dict(partida=1, r='y', t=14.0, a='A3', v='R2', valida=True),        # round ilegível: fora
                 'lixo']
        self.deb = dict(placar=pl + intruso, kills_all=kills,
                        rounds_deb=[dict(partida=1, r=1, lado='CT', ganhou=True), dict(partida=2, r=1, lado='TR', ganhou=False),
                                    dict(partida=1, r='z', lado='TR', ganhou=False)])
        rp = dict(partida=1, mapa='de_mirage', radar='de_mirage', escala=5.0, quadros=[], tabelas={})
        KF.perfil(self.tmp.name, [dict(k=1, deb=self.deb, rp=rp)])
        self.pasta = os.path.join(self.tmp.name, 'AnalisadorCS2')

    def test_igl_rounds(self):
        from app.igl import rounds
        rounds._CACHE.clear()
        orig = copy.deepcopy(self.deb)
        m = rounds.partida(1, copy.deepcopy(self.deb), self.pasta)
        self.assertEqual(len(m['rounds']), 1)
        ts = [x['t'] for x in m['rounds'][0]['mortes']]
        self.assertEqual(ts, [10.0, 11.0, 12.0])
        self.assertNotIn('Intruso0', [x['nome'] for x in m['elenco']])
        self.assertEqual(self.deb, orig)
        # as relações verificáveis casam com as mesmas linhas (id_evento igual ao do servidor)
        self.assertTrue(all(x['id_evento'] and x['id_evento'].startswith('1:1:') for x in m['rounds'][0]['mortes']))
        rounds._CACHE.clear()

    def test_formato_com_tabelas(self):
        from app.igl import rounds
        rounds._CACHE.clear()
        m = rounds.partida(1, dict(tabelas=copy.deepcopy(self.deb)), self.pasta)
        self.assertEqual([x['t'] for x in m['rounds'][0]['mortes']], [10.0, 11.0, 12.0])
        rounds._CACHE.clear()

    def test_replay_de_outra_partida(self):
        from app.igl import replaydata
        f = os.path.join(self.pasta, 'rp', 'rp_1.json')
        json.dump(dict(partida=2, mapa='de_mirage', quadros=[], tabelas={}), open(f, 'w'))
        replaydata._C.clear()
        self.assertIsNone(replaydata.carrega(self.pasta, 1))
        from app import estudo
        estudo._RP.clear()
        estudo._TIROS.clear()
        self.assertIsNone(estudo._rp(1, self.pasta))
        self.assertEqual(estudo._tiros(1, self.pasta), {})
        self.assertIsNone(estudo.round_detalhe(1, 1, self.pasta))
        replaydata._C.clear()

    def test_funcoes_sem_placar_de_outra_partida(self):
        from app.igl import funcoes, rounds
        rounds._CACHE.clear()
        out = funcoes.analisa([dict(partida=1, mapa='Mirage')], self.pasta)
        self.assertNotIn('Intruso0', [p['nome'] for p in out])
        rounds._CACHE.clear()


if __name__ == '__main__':
    unittest.main()
