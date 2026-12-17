"""Testes propostos para a Central 1.2. Executar na pasta tests da branch."""
import unittest, sys, copy, shutil
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import test_synq_dados as base

class Limites(unittest.TestCase):
    setUp = base.Dados.setUp
    central = base.Dados.central
    mudar = base.Dados.mudar

    def test_limite_temporal_inclusivo(self):
        def alterar(d):
            ev=d['tabelas']['replay_eventos']
            ev['v'][0][ev['c'].index('t')]=10.55
        self.mudar('rp',alterar)
        self.assertEqual(self.central()['rounds'][0]['eventos'][0]['pos'],[480,410])

    def test_fora_limite_temporal(self):
        def alterar(d):
            ev=d['tabelas']['replay_eventos']
            ev['v'][0][ev['c'].index('t')]=10.551
        self.mudar('rp',alterar)
        self.assertIsNone(self.central()['rounds'][0]['eventos'][0]['pos'])

    def test_autor_sem_equipe(self):
        def alterar(d):
            pl=d['placar']
            pl['v'][3][pl['c'].index('time')]=''
        self.mudar('deb',alterar)
        c=self.central()
        self.assertEqual(c['rounds'][2]['eventos'][0]['troca_estado'],'incerto')
        self.assertNotIn(3,next(x for x in c['casos'] if x['id']=='morte_sem_troca')['rounds'])

    def test_troca_em_cinco_segundos(self):
        def alterar(d):
            ev=d['kills_all']
            ev['v'][1][ev['c'].index('t')]=12.1
            ev['v'][2][ev['c'].index('t')]=17.1
        self.mudar('deb',alterar)
        self.assertEqual(self.central()['rounds'][1]['eventos'][0]['troca_estado'],'houve')

    def test_serie_todas_as_partidas(self):
        # Requisito atual da interface. Se a janela for intencional,
        # testar paginação e explicitar o recorte na interface.
        for k in range(3,32):
            item=copy.deepcopy(self.ix['demos']['sintetica-2'])
            item['k']=item['linha']['partida']=k
            item['linha']['ts']+=k
            self.ix['demos'][f'sintetica-{k}']=item
            shutil.copyfile(self.root/'rp'/'deb_2.json',self.root/'rp'/f'deb_{k}.json')
        self.assertEqual([v['partida'] for v in self.central()['evolucao']],list(range(1,32)))

if __name__=='__main__':
    unittest.main(verbosity=2)
