"""Copie para tests/ na branch synq-central-1 e execute python tests/test_synq_revisao.py."""
import json, tempfile, unittest, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import synq_fixture as F
from app import synq

class Revisao(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(F.monta(tmp.name))
        self.ix = json.loads((self.root/'indice.json').read_text(encoding='utf8'))

    def central(self):
        return synq.central(self.ix, str(self.root), F.EU, k=1)

    def mudar(self, arq, func):
        p = self.root/'rp'/f'{arq}_1.json'
        data = json.loads(p.read_text(encoding='utf8'))
        func(data)
        p.write_text(json.dumps(data), encoding='utf8')

    def test_eventos_proximos(self):
        def editar(d):
            ev = d['tabelas']['replay_eventos']
            falso = dict(r=1, tipo='kill', t=10.48, a='Aliado 2', v='Rival 2', ox=111, oy=222, x=333, y=444)
            ev['v'].insert(0, [falso[c] for c in ev['c']])
        self.mudar('rp', editar)
        self.assertEqual(self.central()['rounds'][0]['eventos'][0].get('pos'), [480,410])

    def test_outros_participantes(self):
        def editar(d):
            ev = d['tabelas']['replay_eventos']
            ev['v'][0][ev['c'].index('a')] = 'Aliado 2'
        self.mudar('rp', editar)
        self.assertIsNone(self.central()['rounds'][0]['eventos'][0].get('pos'))

    def duplicar(self):
        self.mudar('deb',lambda d: d['placar']['v'][1].__setitem__(2,'Você'))

    def test_repetido_sem_falsos_zeros(self):
        self.duplicar()
        c = self.central()
        self.assertEqual(c['estatisticas']['rounds_com_abate']['den'],0)

    def test_repetido_sem_padrao_inventado(self):
        self.duplicar()
        caso=next(x for x in self.central()['casos'] if x['id']=='sem_abate')
        self.assertEqual(caso['rounds'],[])

    def test_repetido_fora_da_media(self):
        self.duplicar()
        self.assertEqual([x['partida'] for x in self.central()['evolucao'] if x.get('rounds_com_abate') is not None],[2])

if __name__=='__main__':
    unittest.main(verbosity=2)
