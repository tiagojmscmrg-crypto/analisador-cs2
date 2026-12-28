"""P2 etapa 5 — Debrief, causas de morte e Coach leem o fato canônico de troca (app/fato_troca.py), pelo caminho real
do servidor (servidor._dados), sobre o perfil SINTÉTICO de tests/trocas_telas_fixture.py.

Confere morte a morte: lances (t_troca / quem_troca), rounds (trocas / f_troca), momentos para rever (troca),
causas de morte (trocado, inclusive depois da troca de lado), momentos do Coach ("Trade do colega"), a separação das
duas camadas (gravado e histórico preservados ao lado), a correção sem o contrato, a idempotência e que a Central
usa a MESMA tradução."""
import copy
import os
import sys
import tempfile
import unittest
from unittest import mock

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
sys.path.insert(0, os.path.dirname(AQUI))
import trocas_telas_fixture as F  # noqa: E402
from app import fato_troca, servidor  # noqa: E402


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        F.monta(self.tmp.name)
        self.env = mock.patch.dict(os.environ, {'LOCALAPPDATA': self.tmp.name})
        self.env.start()
        servidor._CACHE_DEB.clear()
        servidor._CACHE_ALL.clear()
        servidor._CACHE_TREINO.clear()

    def tearDown(self):
        self.env.stop()
        servidor._CACHE_DEB.clear()
        servidor._CACHE_ALL.clear()
        servidor._CACHE_TREINO.clear()
        self.tmp.cleanup()

    def morte(self, r, vitima):
        c = [x for x in servidor._dados('kills_all') if int(x['r']) == r and x['v'] == vitima]
        self.assertEqual(len(c), 1, (r, vitima))
        return c[0]


class Contrato(Base):
    def test_fato_por_round(self):
        for r, (vit, est, aut, por) in F.ESPERADO.items():
            x = self.morte(r, vit)
            f = x['troca_fato']
            with self.subTest(r=r):
                self.assertEqual(f['estado'], est)
                self.assertEqual((f['troca'] or {}).get('autoria'), aut)
                self.assertEqual((f['troca'] or {}).get('por'), por)

    def test_postumas_sao_troca_estatistica_mas_nao_apoio(self):
        for r, vit in ((8, 'Você'), (9, 'Aliado 3')):
            x = self.morte(r, vit)
            self.assertEqual(x['troca_fato']['estatistica'], 'trocada', r)   # placar/totais preservados (D2)
            self.assertEqual(x['troca_fato']['troca']['autoria'], 'auto_vinganca_postuma', r)
            self.assertIs(x['vingada_por_verificavel']['apoio_colega'], False, r)

    def test_central_motivo_do_nao_se_aplica(self):
        import json
        from app import synq
        T = json.load(open(os.path.join(self.tmp.name, 'AnalisadorCS2', 'rp', 'deb_1.json'), encoding='utf8'))
        js = synq.jogadores(T, {}, F.EU)
        eu = next(j for j in js if j['id'] == F.EU)
        r14 = next(r for r in synq.rounds_do_jogador(T, js, eu['id']) if int(r['r']) == 14)
        e = next(e for e in r14['eventos'] if e['tipo'] == 'morte')
        self.assertEqual((e['troca_estado'], e['troca_motivos']), ('nao_aplicavel', ['eliminação por um colega (team kill)']))

    def test_central_usa_a_mesma_traducao(self):
        from app import synq
        self.assertIs(synq.ESTADO_CENTRAL, fato_troca.ESTADO)
        for n in ('_estatistica', '_autoria', '_troca_canonica', '_sem_par', '_historica'):
            self.assertIs(getattr(synq, n), getattr(fato_troca, {'_estatistica': 'estatistica', '_autoria': 'autoria', '_troca_canonica': 'troca',
                                                                 '_sem_par': 'sem_par', '_historica': 'historica'}[n]), n)


class Lances(Base):
    def lance(self, r, resultado='morreu'):
        c = [l for l in servidor._dados('lances') if int(l['r']) == r and l['resultado'] == resultado]
        self.assertEqual(len(c), 1, (r, resultado))
        return c[0]

    def test_troca_do_lance_e_canonica_com_gravado_ao_lado(self):
        CASO = {8: ('houve', 'auto_vinganca_postuma', 31.0, 'Você', 31.0), 10: ('vingada_sem_par', None, '', '', 21.0),
                11: ('nao_houve', None, '', '', ''), 12: ('incerto', None, '', '', ''), 13: ('houve', 'colega_ja_morto', 21.0, 'Aliado 2', 21.0),
                15: ('houve', 'colega_vivo', 42.0, 'Aliado 3', 42.0)}
        for r, (est, aut, tt, quem, grav) in CASO.items():
            l = self.lance(r)
            with self.subTest(r=r):
                self.assertEqual((l['troca_estado'], l['troca_autoria'], l['t_troca'], l['quem_troca']), (est, aut, tt, quem))
                self.assertEqual(l['t_troca_gravado'], grav)
                self.assertEqual(l['troca_fato']['estado'], est)

    def test_lance_vencido_le_a_morte_do_adversario(self):
        for r in range(1, 8):
            self.assertEqual(self.lance(r, 'venceu')['troca_estado'], 'nao_houve', r)

    def test_desfecho_da_abertura_pelo_fato(self):
        d = servidor._dados('decisoes')[0]
        self.assertEqual((d['desfecho_bom_gravado'], d['desfecho_bom']), (True, None))   # vingada sem par: desfecho não conhecido

    def test_rounds_e_decisoes(self):
        rd = {int(x['r']): x for x in servidor._dados('rounds_deb')}
        self.assertEqual((rd[10]['trocas_gravado'], rd[10]['trocas'], rd[10]['f_troca']), (1, 0, False))   # vingada sem par não é troca do lance
        self.assertEqual((rd[8]['trocas'], rd[13]['trocas'], rd[15]['trocas']), (1, 1, 1))
        self.assertEqual(rd[12]['trocas_incertas'], 1)
        d = servidor._dados('decisoes')[0]
        self.assertEqual((d['troca_gravado'], d['troca'], d['troca_estado'], d['quem_troca']), (True, False, 'vingada_sem_par', ''))

    def test_eliminacao_nao_localizada_fica_desconhecida(self):
        L = [dict(id='x', partida=1, r=11, t_elim=33.3, resultado='morreu', adv='Rival 1', t_troca=34.0, quem_troca='Aliado 2')]
        fato_troca.corrige_lances(L, servidor._dados('kills_all'), servidor._dados('placar'))
        self.assertEqual((L[0]['troca_estado'], L[0]['t_troca'], L[0]['quem_troca'], L[0]['t_troca_gravado']), ('incerto', '', '', 34.0))
        self.assertIn(fato_troca.NAO_LOCALIZADA, L[0]['troca_fato']['motivos'])

    def test_linha_sem_fato_fica_desconhecida(self):
        K = copy.deepcopy(servidor._dados('kills_all'))
        for x in K:
            x.pop('troca_fato', None)
        M = [dict(partida=1, round=11, t=20.0, assassino='Rival 1', trocado=False)]
        fato_troca.corrige_mortes_causa(M, K, servidor._dados('placar'))
        self.assertEqual((M[0]['trocado'], M[0]['troca_estado']), (None, 'incerto'))

    def test_lance_sem_partida_recebe_a_do_arquivo(self):
        import json
        p = os.path.join(self.tmp.name, 'AnalisadorCS2', 'rp', 'deb_1.json')
        d = json.load(open(p, encoding='utf8'))
        i = d['lances']['c'].index('partida')
        for v in d['lances']['v']:
            v[i] = ''
        json.dump(d, open(p, 'w', encoding='utf8'))
        servidor._CACHE_DEB.clear()
        self.assertEqual(self.lance(8)['troca_autoria'], 'auto_vinganca_postuma')

    def test_idempotente(self):
        L = copy.deepcopy(servidor._dados('lances'))
        fato_troca.corrige_lances(L, servidor._dados('kills_all'), servidor._dados('placar'))
        self.assertEqual(L, servidor._dados('lances'))


class Causas(Base):
    def mc(self, r):
        return next(m for m in servidor._dados('mortes_causa') if int(m['round']) == r)

    def test_trocado_canonico_tres_valores(self):
        CASO = {8: (True, 'houve', True), 10: (None, 'vingada_sem_par', True), 11: (False, 'nao_houve', False), 12: (None, 'incerto', False),
                13: (True, 'houve', True), 14: (None, 'nao_aplicavel', False), 15: (True, 'houve', False)}
        for r, (tr, est, grav) in CASO.items():
            m = self.mc(r)
            with self.subTest(r=r):
                self.assertEqual((m['trocado'], m['troca_estado'], m['trocado_gravado']), (tr, est, grav))

    def test_troca_de_lado_nao_muda_o_time(self):
        # R15 (depois da troca de lado no R8): o gravado dizia "não trocado" (time fixado pelo último tick)
        m = self.mc(15)
        self.assertEqual((m['trocado_gravado'], m['trocado'], m['troca_autoria']), (False, True, 'colega_vivo'))

    def test_historico_separado(self):
        self.assertIs(self.mc(10)['trocado_estatistica'], False)   # vingada sem par: nem troca nem falta de troca
        self.assertIs(self.mc(8)['trocado_estatistica'], True)

    def test_nota_sozinho_base_so_com_troca_conhecida(self):
        from app import analisador, notas
        L = notas.calcula(analisador.partidas(), servidor._deb)
        it = next(i for pi in L[0]['pilares'] for i in pi['itens'] if i['k'] == 'sozinho')
        # mortes com a troca conhecida: R8, R13, R15 (houve) e R11 (não houve); sozinho sem troca: R11 → 25%
        self.assertAlmostEqual(it['v'], 25.0, places=2)

    def test_foco_sozinho_so_com_falta_de_troca_comprovada(self):
        from app import notas
        ms = servidor._dados('mortes_causa')
        self.assertEqual(sorted(int(m['round']) for m in ms if notas.ONDE['sozinho'](m)), [11])   # R12 incerto e R14 team kill ficam fora


class Momentos(Base):
    def test_trade_do_colega(self):
        M = {(int(m['r']), m.get('cat_gravado')): m for m in servidor._dados('all_momentos')}
        for r in range(1, 8):
            m = M[(r, 'troca')]
            self.assertEqual((m['titulo'], m['cat'], m['troca_estado']), ('Trade do Aliado 2', 'troca', 'houve'), r)
        m = M[(16, 'troca')]   # colega errado no gravado: a morte vingada é a do Aliado 3
        self.assertEqual((m['titulo_gravado'], m['titulo']), ('Trade do Aliado 2', 'Trade do Aliado 3'))
        self.assertIn('Quando o Aliado 3 morreu', m['texto'])
        m = M[(17, 'troca')]   # sem troca pela regra: não afirma troca
        self.assertEqual((m['cat'], m['titulo'], m['troca_estado']), ('kill', 'Kill depois da morte do Aliado 2', 'nao_houve'))
        self.assertEqual(M[(8, None)]['titulo'], 'Posição exposta')   # outros momentos intactos

    def test_dois_abates_no_mesmo_instante(self):
        m = next(m for m in servidor._dados('all_momentos') if int(m['r']) == 18 and m.get('cat_gravado') == 'troca')
        self.assertEqual((m['titulo'], m['troca_estado']), ('Trade do Aliado 2', 'houve'))   # desempate pela vítima do texto gravado

    def test_sozinho_so_com_falta_de_troca_comprovada(self):
        M = {int(m['r']): m for m in servidor._dados('all_momentos') if m.get('cat_gravado', m.get('cat')) == 'sozinho'}
        self.assertEqual((M[11]['tipo'], M[11]['titulo'], M[11]['troca_estado']), ('erro', 'Sozinho no Meio', 'nao_houve'))
        self.assertIn('ninguém trocou', M[11]['texto'])
        for r, est in ((8, 'houve'), (10, 'vingada_sem_par'), (15, 'houve')):
            with self.subTest(r=r):
                self.assertEqual((M[r]['tipo'], M[r]['titulo'], M[r]['troca_estado'], M[r]['tipo_gravado']), ('neutro', 'Longe do time no Meio', est, 'erro'))
                self.assertNotIn('ninguém trocou', M[r]['texto'])
        self.assertIn('póstuma', M[8]['texto'])
        self.assertIn('não foi apoio de colega', M[8]['texto'])

    def test_treino_conta_so_sozinho_comprovado(self):
        T = servidor._treino()
        g = next((g for g in T['erros'] if g.get('cat') == 'sozinho'), None)
        self.assertIsNotNone(g)
        self.assertEqual(g['n'], 1)   # só o R11 (não trocada); R8, R10 e R15 não são "ninguém trocou"

    def test_idempotente_entre_leituras(self):
        a = copy.deepcopy(servidor._dados('all_momentos'))
        self.assertEqual(a, servidor._dados('all_momentos'))

    def test_postuma_propria_no_coach(self):
        x = dict(r=8, t=31.0, tipo='ok', cat='troca', titulo='Trade do Aliado 2', texto='Quando o Aliado 2 morreu, você matou Rival 1.', partida=1)
        fato_troca.corrige_momentos([x], servidor._dados('kills_all'), servidor._dados('placar'))
        self.assertEqual(x['titulo'], 'Troca póstuma da própria vítima (você)')
        self.assertIn('não foi apoio', x['texto'])


class SemContrato(Base):
    def test_sem_contrato_tudo_desconhecido(self):
        with mock.patch('app.correcoes.corrige_troca', side_effect=RuntimeError('x')):
            servidor._CACHE_DEB.clear()
            L = servidor._dados('lances')
            M = servidor._dados('mortes_causa')
            Mo = servidor._dados('all_momentos')
        self.assertTrue(all(l['t_troca'] == '' and l['troca_estado'] in ('incerto', None) for l in L))
        self.assertTrue(any(l['t_troca_gravado'] != '' for l in L))
        self.assertTrue(all(m['trocado'] is None and m['troca_estado'] == 'incerto' for m in M))
        self.assertTrue(all(m['cat'] != 'troca' for m in Mo))


if __name__ == '__main__':
    unittest.main()
