"""Execute no repositório com python tests/test_synq_rev4.py."""
import unittest
import test_synq_dados as base
from app import synq

class Revisao(unittest.TestCase):
    setUp = base.Dados.setUp
    central = base.Dados.central
    mudar = base.Dados.mudar

    def test_linha_nula(self):
        self.mudar('rp', lambda d: d['tabelas']['replay_tiros']['v'].append(None))
        self.assertFalse(self.central()['tem_replay'], 'rpPacote tenta indexar a linha nula')

    def test_tabela_extra(self):
        self.mudar('rp', lambda d: d['tabelas'].update(extra=None))
        self.assertFalse(self.central()['tem_replay'], 'rpPacote percorre TODAS as tabelas')

    def test_plant_negativo(self):
        def alterar(d):
            t = d['rounds_deb']
            t['v'][0][t['c'].index('plant')] = -1
        self.mudar('deb', alterar)
        self.assertEqual(self.central()['rounds'][0]['plant']['estado'], 'incerto')

    def test_timeout_sem_round(self):
        ref = synq.referencia_relogio({'rounds_deb': [dict(r='?', motivo='time_ran_out', t_fim=115)]})
        self.assertIsNone(ref['oficial']['round_s'])

if __name__ == '__main__':
    unittest.main()
