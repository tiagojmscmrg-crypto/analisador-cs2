import unittest
import test_synq_dados as base

class Revisao121(unittest.TestCase):
    setUp = base.Dados.setUp
    central = base.Dados.central
    mudar = base.Dados.mudar

    def test_sem_quadros(self):
        self.mudar('rp',lambda d:d.update(quadros=[]))
        self.assertFalse(self.central()['tem_replay'])

    def test_replay_de_outra_partida(self):
        self.mudar('rp',lambda d:d.update(partida=999))
        self.assertFalse(self.central()['tem_replay'])

    def test_plant_sem_round(self):
        def ed(d):
            e=d['tabelas']['replay_eventos']
            e['v'].append([dict(t=40,tipo='plant').get(c,'') for c in e['c']])
        self.mudar('rp',ed)
        self.assertEqual(self.central()['relogio']['observado']['plant_explosao_n'],0)

    def test_explosao_antes_plant(self):
        def ed(d):
            e=d['tabelas']['replay_eventos']
            for tipo,t in [('plant',41),('explode',2)]:
                e['v'].append([dict(r=1,t=t,tipo=tipo).get(c,'') for c in e['c']])
        self.mudar('rp',ed)
        self.assertEqual(self.central()['relogio']['observado']['plant_explosao_n'],0)

if __name__ == '__main__':
    unittest.main()
