"""SYNQ Central 1.2 — limites de tempo, trocas sem equipe conhecida e série completa (perfil sintético)."""
import copy
import os
import shutil
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import synq_fixture as F  # noqa: E402
import test_synq_dados as _base  # noqa: E402  (importado como módulo: a classe Dados não roda de novo aqui)
from app import synq  # noqa: E402


class Limites(unittest.TestCase):
    setUp = _base.Dados.setUp
    central = _base.Dados.central
    mudar = _base.Dados.mudar
    kill = _base.Dados.kill
    ev = _base.Dados.ev

    def t_replay(self, t):
        def ed(d):
            E = d['tabelas']['replay_eventos']
            E['v'][0][E['c'].index('t')] = t
        self.mudar('rp', ed)
        return self.central()['rounds'][0]['eventos'][0]['pos']

    # posição: |Δt| ≤ 0,05 s inclusive, sem arredondar (abate original em 10,5 s)
    def test_borda_superior_e_inferior(self):
        for t, esperado in ((10.55, [480, 410]), (10.45, [480, 410]), (10.5, [480, 410]), (10.551, None), (10.449, None)):
            with self.subTest(t=t):
                self.assertEqual(self.t_replay(t), esperado)

    def test_tempo_nao_e_arredondado(self):
        def ed(d):
            K = d['kills_all']
            K['v'][0][K['c'].index('t')] = 10.123456
        self.mudar('deb', ed)
        self.assertEqual(self.central()['rounds'][0]['eventos'][0]['t'], 10.123456)

    # troca: regra canônica, [0, 5] s. Morte de Você em R3 aos 8,0 s por Rival 1; Aliado 2 abate Rival 1 em 8,0 + Δ
    def troca(self, delta):
        def ed(d):
            K = d['kills_all']
            for v in K['v']:
                if v[K['c'].index('r')] == 3 and v[K['c'].index('v')] == 'Rival 1':
                    v[K['c'].index('t')] = 8.0 + delta
        self.mudar('deb', ed)
        return self.ev(self.central(), 3, 'morte')['troca_estado']

    def test_janela_de_troca(self):
        # Δ = 0: a estatística (P1) inclui o mesmo instante, mas sem tick a ordem não está comprovada: o estado
        # verificável fica desconhecido (3.1) e a marca histórica 'trocada' vai em troca_estatistica
        for delta, esperado in ((0.0, 'incerto'), (4.999, 'houve'), (5.0, 'houve'), (5.001, 'nao_houve')):
            with self.subTest(delta=delta):
                self.setUp()
                self.assertEqual(self.troca(delta), esperado)

    def test_mesmo_instante_nao_comprova_ordem(self):
        self.troca(0.0)
        e = self.ev(self.central(), 3, 'morte')
        self.assertEqual((e['troca_estado'], e['troca_estatistica'], e['troca_motivos']), ('incerto', 'trocada', ['ordem não comprovada']))
        # 3.2: a Central mostra as relações da camada verificável (nenhuma aqui); a histórica fica em troca_historica
        self.assertIsNone(e['troca'])
        self.assertEqual(e['troca_historica']['estado'], 'trocada')
        self.assertIsNotNone(e['troca_historica']['vingada_por'])

    def test_troca_5s_com_decimais(self):   # 12,1 → 17,1 dá 5,000000000000002 em ponto flutuante
        self.kill(4, 12.1, 'Rival 1', 'Você')
        self.kill(4, 17.1, 'Aliado 2', 'Rival 1')
        self.assertEqual(self.ev(self.central(), 4, 'morte')['troca_estado'], 'houve')

    # equipes desconhecidas
    def sem_equipe(self, linha):
        def ed(d):
            d['placar']['v'][linha][d['placar']['c'].index('time')] = ''
        self.mudar('deb', ed)

    def test_autor_sem_equipe_incerto_e_morte_preservada(self):
        self.sem_equipe(3)   # Rival 1
        c = self.central()
        m = self.ev(c, 3, 'morte')
        self.assertEqual(m['troca_estado'], 'incerto')
        self.assertTrue(c['rounds'][2]['morreu'])
        caso = next(x for x in c['casos'] if x['id'] == 'morte_sem_troca')
        self.assertNotIn(3, caso['rounds'])
        self.assertEqual(caso['den'], 3)   # só a morte incerta sai da base; os outros rounds continuam
        self.assertEqual(c['estatisticas']['sobrevivencia']['den'], 4)

    def test_vitima_sem_equipe(self):
        self.sem_equipe(0)   # Você
        c = self.central()
        self.assertEqual(self.ev(c, 3, 'morte')['troca_estado'], 'incerto')
        self.assertTrue(all(a['lado'] is None for a in c['rounds']))

    def test_mundo_suicidio_e_aliado_nao_se_aplicam(self):
        # matador ausente sem evidência de mundo: desconhecido, não "não aplicável" (3.1, caso real 13:10:0)
        self.kill(4, 10.0, '', 'Você')
        e = self.ev(self.central(), 4, 'morte')
        self.assertEqual((e['troca_estado'], e['troca_motivos']), ('incerto', ['matador ausente']))
        self.setUp()
        self.kill(4, 10.0, 'Você', 'Você')
        self.assertEqual(self.ev(self.central(), 4, 'morte')['troca_estado'], 'nao_aplicavel')
        self.setUp()
        self.kill(4, 10.0, 'Aliado 3', 'Você')
        self.assertEqual(self.ev(self.central(), 4, 'morte')['troca_estado'], 'nao_aplicavel')

    # série
    def multiplica(self, n):
        for k in range(3, n + 1):
            item = copy.deepcopy(self.ix['demos']['sintetica-2'])
            item['k'] = item['linha']['partida'] = k
            item['linha']['ts'] += k
            self.ix['demos'][f'sintetica-{k}'] = item
            shutil.copyfile(self.root / 'rp' / 'deb_2.json', self.root / 'rp' / f'deb_{k}.json')

    def test_serie_completa_com_exemplo_e_resumo_ponderado(self):
        self.multiplica(45)
        c = self.central()
        self.assertEqual([x['partida'] for x in c['evolucao']], list(range(1, 46)))
        R = c['evolucao_resumo']
        self.assertEqual((R['partidas'], R['validas'], R['ultima_valida']), (45, 45, 45))
        self.assertEqual((R['num'], R['den']), (sum(x['rounds_com_abate'] for x in c['evolucao']), sum(x['rounds_com_abate_den'] for x in c['evolucao'])))
        self.assertNotIn(901, [x['partida'] for x in c['evolucao']])

    def test_jogador_filtrado_antes_do_limite(self):
        self.multiplica(40)
        # Rival 1 só existe nas partidas 1 e 2 quando as outras não o têm
        for k in range(3, 41):
            def ed(d):
                d['placar']['v'][3][1] = '76561190000009999'
            self.mudar('deb', ed, k=k)
        serie = synq.evolucao(self.ix, str(self.root), F.R1, limite=30)
        self.assertEqual([x['partida'] for x in serie], [1, 2])

    def test_ultima_valida_ignora_partida_sem_cobertura(self):
        self.mudar('deb', lambda d: d['placar']['v'][1].__setitem__(2, 'Você novo'), k=2)   # nome repetido na partida 2
        c = self.central()
        self.assertEqual([x['partida'] for x in c['evolucao']], [1, 2])
        self.assertIsNone(c['evolucao'][1]['rounds_com_abate'])
        self.assertEqual(c['evolucao_resumo']['ultima_valida'], 1)
        self.assertEqual(c['evolucao_resumo']['sem_cobertura'], 1)

    def test_cache_invalida_quando_a_fonte_muda(self):
        a = self.central()['evolucao'][0]['abates']
        f = self.root / 'rp' / 'deb_1.json'
        st = f.stat()
        self.mudar('deb', lambda d: d['kills_all']['v'].append([1 if c == 'partida' else dict(r=1, t=50.0, a='Você', v='Rival 2', valida=True)[c] for c in d['kills_all']['c']]))
        os.utime(f, ns=(st.st_atime_ns, st.st_mtime_ns + 1_000_000))
        self.assertEqual(self.central()['evolucao'][0]['abates'], a + 1)

    def test_cache_nao_grava_nos_dados(self):
        antes = {p.name: p.read_bytes() for p in (self.root / 'rp').iterdir()}
        self.central()
        self.central(lado='CT')
        self.assertEqual({p.name: p.read_bytes() for p in (self.root / 'rp').iterdir()}, antes)


if __name__ == '__main__':
    unittest.main(verbosity=1)
