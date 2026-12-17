"""SYNQ Central 1.2.1 — Replay reproduzível por round, medições de tempo robustas e dados auxiliares malformados."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import test_synq_dados as _base  # noqa: E402
from app import synq  # noqa: E402


def evento(E, **kw):
    E['v'].append([kw.get(c, '') for c in E['c']])


class Replay(unittest.TestCase):
    setUp = _base.Dados.setUp
    central = _base.Dados.central
    mudar = _base.Dados.mudar

    def rp(self, func):
        self.mudar('rp', func)
        return self.central()

    def assertSemReplay(self, c, motivo):
        self.assertFalse(c['tem_replay'])
        self.assertIn(motivo, c['replay_motivo'])
        self.assertEqual(c['replay_rounds'], [])
        self.assertTrue(all(a['replay'] is False for a in c['rounds']))
        self.assertEqual(len(c['rounds']), 4)   # a Central continua inteira

    def test_valido(self):
        c = self.central()
        self.assertTrue(c['tem_replay'])
        self.assertEqual(c['replay_rounds'], [1, 2, 3, 4])
        self.assertTrue(all(a['replay'] for a in c['rounds']))

    def test_arquivo_vazio_e_ilegivel(self):
        f = self.root / 'rp' / 'rp_1.json'
        f.write_text('', encoding='utf8')
        self.assertSemReplay(self.central(), 'ilegível')
        f.write_text('{"partida": 1, "tabelas": ', encoding='utf8')
        self.assertSemReplay(self.central(), 'ilegível')

    def test_ausente(self):
        (self.root / 'rp' / 'rp_1.json').unlink()
        self.assertSemReplay(self.central(), 'não encontrado')

    def test_quadros_vazios_e_outra_partida(self):
        self.assertSemReplay(self.rp(lambda d: d.update(quadros=[])), 'sem quadros')
        self.setUp()
        self.assertSemReplay(self.rp(lambda d: d.update(partida=999)), 'outra partida')
        self.setUp()
        self.assertSemReplay(self.rp(lambda d: d.update(partida=2)), 'outra partida')

    def test_partida_como_texto_e_igual(self):
        self.assertTrue(self.rp(lambda d: d.update(partida='1'))['tem_replay'])

    def test_quadros_so_de_outro_round(self):
        c = self.rp(lambda d: d.update(quadros=[q for q in d['quadros'] if q[0] == 2]))
        self.assertTrue(c['tem_replay'])
        self.assertEqual(c['replay_rounds'], [2])
        self.assertEqual([a['replay'] for a in c['rounds']], [False, True, False, False])

    def test_segmentos_invalidos_tiram_so_o_round(self):
        def ed(d):
            for q in d['quadros']:
                if q[0] == 1:
                    q[4] = 0                      # dt = 0
                if q[0] == 3:
                    q[6] = q[6][:-1]              # ys menor que xs
                if q[0] == 4:
                    q[5], q[6], q[7], q[8] = [], [], [], []
        c = self.rp(ed)
        self.assertEqual(c['replay_rounds'], [2])

    def test_segmento_quebrado_tira_o_replay_inteiro(self):   # o player lançaria exceção (xs não é lista)
        def ed(d):
            d['quadros'][0][5] = None
        self.assertSemReplay(self.rp(ed), 'malformados')

    def test_tabela_do_player_ausente(self):
        self.assertSemReplay(self.rp(lambda d: d['tabelas'].pop('replay_traj')), 'incompleto')

    def test_formato_antigo_com_replay_frames(self):
        def ed(d):
            d.pop('quadros')
            d['tabelas']['replay_frames'] = {'c': ['r', 'p', 'tm', 't', 'x', 'y', 'yaw', 'hp'], 'v': [[3, 0, 2, 0.0, 300, 500, 0, 100], [3, 0, 2, 0.25, 300, 500, 0, 100]]}
        c = self.rp(ed)
        self.assertTrue(c['tem_replay'])
        self.assertEqual(c['replay_rounds'], [3])

    def test_sem_posicao_nao_descarta_replay(self):
        def ed(d):
            E = d['tabelas']['replay_eventos']
            E['v'] = []
        c = self.rp(ed)
        self.assertTrue(c['tem_replay'])
        self.assertTrue(all(e['pos'] is None for a in c['rounds'] for e in a['eventos']))
        self.assertTrue(all(a['replay'] for a in c['rounds']))


class Medicoes(unittest.TestCase):
    setUp = _base.Dados.setUp
    central = _base.Dados.central
    mudar = _base.Dados.mudar

    def eventos(self, *lst):
        def ed(d):
            for kw in lst:
                evento(d['tabelas']['replay_eventos'], **kw)
        self.mudar('rp', ed)
        return self.central()['relogio']['observado']

    def test_par_valido(self):
        o = self.eventos(dict(r=1, t=40.0, tipo='plant'), dict(r=1, t=81.0, tipo='explode'))
        self.assertEqual((o['plant_explosao_n'], o['plant_explosao_s'], o['plant_explosao_eventos_invalidos'], o['plant_explosao_rounds_rejeitados']), (1, 41.0, 0, 0))

    def test_pares_invalidos_descartados(self):
        o = self.eventos(
            dict(r='', t=40, tipo='plant'), dict(r='', t=81, tipo='explode'),        # sem round
            dict(r=1.5, t=40, tipo='plant'),                                          # round fracionário
            dict(r=9, t=40, tipo='plant'), dict(r=9, t=81, tipo='explode'),           # round que não existe na partida
            dict(r=2, t=41, tipo='plant'), dict(r=2, t=2, tipo='explode'),            # invertido
            dict(r=3, t=40, tipo='plant'), dict(r=3, t=45, tipo='plant'), dict(r=3, t=81, tipo='explode'),   # plant repetido
            dict(r=4, t=40, tipo='plant'), dict(r=4, t=81, tipo='explode'), dict(r=4, t=82, tipo='explode'),  # explosão repetida
            dict(r=1, t='', tipo='plant'), dict(r=1, t=-3, tipo='explode'),          # sem tempo / negativo
        )
        self.assertEqual(o['plant_explosao_n'], 0)
        self.assertIsNone(o['plant_explosao_s'])
        # unidades diferentes: 7 EVENTOS inválidos (sem round, fracionário, round inexistente, sem tempo, negativo) e
        # 3 ROUNDS rejeitados (R2 invertido, R3 com plant repetido, R4 com explosão repetida)
        self.assertEqual((o['plant_explosao_eventos_invalidos'], o['plant_explosao_rounds_rejeitados']), (7, 3))

    def test_plant_sem_explosao_nao_e_medicao(self):
        o = self.eventos(dict(r=1, t=40, tipo='plant'))
        self.assertEqual((o['plant_explosao_n'], o['plant_explosao_eventos_invalidos'], o['plant_explosao_rounds_rejeitados']), (0, 0, 0))

    def test_fim_do_round_zero_e_desconhecido(self):
        def ed(d):
            c = d['rounds_deb']['c']
            for v in d['rounds_deb']['v']:
                if v[c.index('r')] in (1, 2):
                    v[c.index('t_fim')] = 0
                if v[c.index('r')] == 2:
                    v[c.index('motivo')] = 'time_ran_out'
        self.mudar('deb', ed)
        c = self.central()
        self.assertEqual([a['t_fim'] for a in c['rounds']][:2], [None, None])
        o = c['relogio']['observado']
        self.assertEqual((o['rounds_n'], o['rounds_com_fim_n'], o['round_por_tempo_n']), (4, 1, 0))   # R3 é o único com fim (o R4 da fixture já vem sem fim)
        self.assertIsNone(c['relogio']['oficial']['round_s'])

    def test_linhas_malformadas_nao_derrubam_a_central(self):
        def ed(d):
            K = d['kills_all']
            K['v'].append([1 if c == 'partida' else dict(r='', t='x', a='Você', v='Rival 1', valida=True)[c] for c in K['c']])
            R = d['rounds_deb']
            R['v'].append([1 if c == 'partida' else dict(r='?', lado='CT', ganhou='', motivo='', t_fim='', plant='')[c] for c in R['c']])
        self.mudar('deb', ed)
        c = self.central()
        self.assertEqual([a['r'] for a in c['rounds']], [1, 2, 3, 4])

    def test_falha_na_referencia_nao_derruba_a_central(self):
        orig = synq.referencia_relogio
        synq.referencia_relogio = lambda *a, **k: (_ for _ in ()).throw(RuntimeError('teste'))
        try:
            c = self.central()
        finally:
            synq.referencia_relogio = orig
        self.assertIsNone(c['relogio']['oficial']['round_s'])
        self.assertIn('indisponível', c['relogio']['origem'])


if __name__ == '__main__':
    unittest.main(verbosity=1)
