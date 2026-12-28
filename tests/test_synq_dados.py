"""SYNQ Central 1.1 — casos de confiabilidade dos dados além de test_synq.py e test_synq_revisao.py (perfil sintético)."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import synq_fixture as F  # noqa: E402
from app import synq  # noqa: E402


class Dados(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(F.monta(tmp.name))
        self.ix = json.loads((self.root / 'indice.json').read_text(encoding='utf8'))

    def central(self, **kw):
        return synq.central(self.ix, str(self.root), F.EU, k=kw.pop('k', 1), **kw)

    def mudar(self, arq, func, k=1):
        p = self.root / 'rp' / f'{arq}_{k}.json'
        d = json.loads(p.read_text(encoding='utf8'))
        func(d)
        p.write_text(json.dumps(d), encoding='utf8')

    def kill(self, r, t, a, v, x=600, y=600, ox=620, oy=620, deb=True, rp=True):
        if deb:
            self.mudar('deb', lambda d: d['kills_all']['v'].append([1 if c == 'partida' else dict(r=r, t=t, a=a, v=v, valida=True)[c] for c in d['kills_all']['c']]))
        if rp:
            def ed(d):
                E = d['tabelas']['replay_eventos']
                E['v'].append([dict(r=r, t=t, tipo='kill', x=x, y=y, ox=ox, oy=oy, a=a, v=v)[c] for c in E['c']])
            self.mudar('rp', ed)

    def ev(self, c, r, tipo):
        return next(e for e in next(a for a in c['rounds'] if a['r'] == r)['eventos'] if e['tipo'] == tipo)

    # ---------------------------------------------------------------- posições
    def test_morte_usa_posicao_da_vitima(self):
        e = self.ev(self.central(), 2, 'morte')   # 2º evento do replay: x=510, y=400 (vítima)
        self.assertEqual(e['pos'], [510, 400])

    def test_abate_em_aliado_usa_posicao_do_autor_e_nao_conta(self):
        self.kill(1, 20.0, 'Você', 'Aliado 3', x=700, y=700, ox=10, oy=20)
        c = self.central()
        e = self.ev(c, 1, 'abate_aliado')
        self.assertEqual(e['pos'], [10, 20])
        self.assertEqual(c['rounds'][0]['abates'], 1)

    def test_coordenada_zero_e_valida_e_vazia_nao(self):
        self.kill(1, 20.0, 'Você', 'Rival 2', ox=0, oy=0)
        self.kill(1, 21.0, 'Você', 'Rival 1', ox='', oy='')
        self.kill(1, 22.0, 'Você', 'Rival 1', ox=2000, oy=10)
        evs = [e for e in self.central()['rounds'][0]['eventos'] if e['tipo'] == 'abate']
        self.assertEqual([e['pos'] for e in evs], [[480, 410], [0.0, 0.0], None, None])
        self.assertEqual([e['pos_motivo'] for e in evs[2:]], ['coordenada_invalida', 'coordenada_invalida'])

    def test_duas_correspondencias_nao_desenham(self):
        self.kill(1, 10.52, 'Você', 'Rival 1', deb=False)   # mesmo par, ±0,05 s, só no replay
        e = self.central()['rounds'][0]['eventos'][0]
        self.assertIsNone(e['pos'])
        self.assertEqual(e['pos_motivo'], 'correspondencia_ambigua')

    def test_eventos_simultaneos_de_outros_nao_capturam(self):
        self.kill(2, 30.25, 'Rival 1', 'Aliado 3', x=1, y=2)   # outra morte no mesmo instante
        self.assertEqual(self.ev(self.central(), 2, 'morte')['pos'], [510, 400])

    def test_sem_replay(self):
        (self.root / 'rp' / 'rp_1.json').unlink()
        c = self.central()
        self.assertFalse(c['tem_replay'])
        self.assertEqual({e['pos_motivo'] for a in c['rounds'] for e in a['eventos']}, {'sem_replay'})

    # ---------------------------------------------------------------- identidade e cobertura
    def test_steamid_vazio_nao_e_selecionavel(self):
        self.mudar('deb', lambda d: d['placar']['v'][3].__setitem__(1, ''))   # Rival 1 sem SteamID
        c = self.central(sid='')
        j = next(x for x in c['jogadores'] if x['nome'] == 'Rival 1')
        self.assertEqual(j['id_problema'], 'sem_steamid')
        self.assertFalse(next(x for x in c['jogadores'] if x['nome'] == 'Rival 1')['eu'])   # '' não casa com dono ''
        self.assertEqual(c['jogador'], F.EU)

    def test_dono_sem_steamid_nao_marca_jogador_vazio(self):
        self.mudar('deb', lambda d: d['placar']['v'][3].__setitem__(1, ''))
        T = synq._deb(str(self.root), 1)
        for p in T['placar']['v']:
            p[3] = False   # nenhuma linha marcada como "eu"
        js = synq.jogadores(T, {}, '')
        self.assertFalse(any(j['eu'] for j in js))

    def test_steamid_repetido(self):
        self.mudar('deb', lambda d: d['placar']['v'][4].__setitem__(1, F.R1))   # Rival 2 com o SteamID de Rival 1
        c = self.central(sid=F.R1)
        self.assertEqual(c['jogador'], F.EU)   # o pedido não é atendido: o SteamID não identifica uma pessoa
        self.assertEqual({j['id_problema'] for j in c['jogadores'] if j['id'] == F.R1}, {'steamid_repetido'})

    def test_vitima_com_apelido_ambiguo_entre_equipes(self):
        self.mudar('deb', lambda d: d['placar']['v'][2].__setitem__(2, 'Rival 1'))   # Aliado 3 passa a se chamar "Rival 1"
        c = self.central()
        r1 = c['rounds'][0]
        self.assertEqual((r1['abates'], r1['abates_incertos']), (0, 1))
        self.assertEqual(r1['eventos'][0]['tipo'], 'abate_incerto')
        rca = c['estatisticas']['rounds_com_abate']
        self.assertNotIn(1, next(x for x in c['casos'] if x['id'] == 'sem_abate')['rounds'])
        self.assertEqual(rca['incertos'], 1)

    def test_nome_repetido_preserva_lado_resultado_e_placar(self):
        self.mudar('deb', lambda d: d['placar']['v'][1].__setitem__(2, 'Você'))
        c = self.central()
        self.assertEqual([a['lado'] for a in c['rounds']], ['CT', 'CT', 'TR', 'TR'])
        self.assertEqual([a['resultado'] for a in c['rounds']], ['V', 'D', 'V', None])
        self.assertEqual(c['partida']['placar_equipe'], '2-1')
        E = c['estatisticas']
        self.assertIsNone(E['abates']['valor'])
        self.assertIn('nome repetido', E['abates']['indisponivel'])
        self.assertEqual(E['sobrevivencia']['den'], 0)
        self.assertTrue(E['sobrevivencia']['indisponivel'])
        self.assertEqual(E['vitorias']['num'], 2)
        self.assertTrue(all(x['den'] == 0 and x['rounds'] == [] for x in c['casos']))
        self.assertIsNone(c['conciliacao'])
        p1 = next(x for x in c['evolucao'] if x['partida'] == 1)
        self.assertIsNone(p1['rounds_com_abate'])
        self.assertTrue(p1['indisponivel'])

    def test_tabela_ausente_nao_e_round_sem_abate(self):
        self.mudar('deb', lambda d: d.pop('kills_all'))
        c = self.central()
        self.assertEqual(c['estatisticas']['rounds_com_abate']['den'], 0)
        self.assertIn('ausente', c['estatisticas']['rounds_com_abate']['indisponivel'])

    def test_tabela_vazia_e_round_legitimamente_sem_abate(self):
        self.mudar('deb', lambda d: d['kills_all'].__setitem__('v', []))
        c = self.central()
        self.assertEqual((c['estatisticas']['rounds_com_abate']['num'], c['estatisticas']['rounds_com_abate']['den']), (0, 4))
        self.assertEqual(next(x for x in c['casos'] if x['id'] == 'sem_abate')['rounds'], [1, 2, 3, 4])

    def test_equipe_desconhecida_nao_vira_adversario(self):
        def ed(d):
            ci = d['placar']['c'].index('time')
            d['placar']['v'][3][ci] = ''   # Rival 1 sem equipe
        self.mudar('deb', ed)
        c = self.central()
        j = next(x for x in c['jogadores'] if x['nome'] == 'Rival 1')
        self.assertIsNone(j['equipe'])
        self.assertEqual(c['rounds'][0]['eventos'][0]['tipo'], 'abate_incerto')   # a vítima não é presumida adversária
        c2 = self.central(sid=F.R1)
        self.assertIsNone(c2['partida']['placar_equipe'])
        self.assertTrue(all(a['lado'] is None and a['resultado'] is None for a in c2['rounds']))

    # ---------------------------------------------------------------- trocas
    def test_morte_por_aliado_nao_se_aplica_a_troca(self):
        self.kill(4, 10.0, 'Aliado 2', 'Você')
        self.kill(4, 11.0, 'Rival 1', 'Aliado 2')
        e = self.ev(self.central(), 4, 'morte')
        self.assertEqual(e['troca_estado'], 'nao_aplicavel')
        self.assertNotIn(4, next(x for x in self.central()['casos'] if x['id'] == 'morte_sem_troca')['rounds'])

    def test_abate_postumo_da_vitima_e_troca_estatistica_com_autoria_propria(self):
        # P2 (D2): a regra oficial conta o abate póstumo da própria vítima como troca estatística, com autoria explícita;
        # a Central não tem regra própria e mostra a mesma classificação, sem chamar de apoio de colega
        self.kill(4, 10.0, 'Rival 1', 'Você')
        self.kill(4, 11.0, 'Você', 'Rival 1')   # granada depois da morte
        e = self.ev(self.central(), 4, 'morte')
        self.assertEqual(e['troca_estado'], 'houve')
        self.assertEqual((e['troca']['autoria'], e['troca']['postumo'], e['troca']['por']), ('auto_vinganca_postuma', True, 'Você'))

    def test_troca_por_jogador_de_equipe_desconhecida_e_incerta(self):
        def ed(d):
            d['placar']['v'][2][d['placar']['c'].index('time')] = ''   # Aliado 3 sem equipe
        self.mudar('deb', ed)
        self.kill(4, 10.0, 'Rival 1', 'Você')
        self.kill(4, 12.0, 'Aliado 3', 'Rival 1')
        c = self.central()
        self.assertEqual(self.ev(c, 4, 'morte')['troca_estado'], 'incerto')
        caso = next(x for x in c['casos'] if x['id'] == 'morte_sem_troca')
        self.assertNotIn(4, caso['rounds'])
        self.assertEqual(caso['sem_cobertura'], 1)

    # ---------------------------------------------------------------- relógio e conciliação
    def test_referencia_de_relogio_medida_na_partida(self):
        ref = self.central()['relogio']
        self.assertIsNone(ref['oficial']['round_s'])   # nenhum round terminou por tempo na fixture
        self.mudar('deb', lambda d: d['rounds_deb']['v'][2].__setitem__(4, 'time_ran_out'))
        self.mudar('deb', lambda d: d['rounds_deb']['v'][2].__setitem__(5, 115.0))
        def ed(d):
            E = d['tabelas']['replay_eventos']
            for t, tipo in ((40.0, 'plant'), (81.0, 'explode')):
                E['v'].append([dict(r=1, t=t, tipo=tipo, x=1, y=1, ox='', oy='', a='', v='')[c] for c in E['c']])
        self.mudar('rp', ed)
        ref = self.central()['relogio']
        self.assertEqual(ref['oficial'], dict(round_s=115.0, bomba_s=None))   # 41 s observados não viram regra
        self.assertEqual((ref['observado']['plant_explosao_s'], ref['observado']['plant_explosao_n']), (41.0, 1))

    def test_rounds_por_tempo_divergentes_nao_dao_referencia(self):
        for i, t in ((1, 115.0), (2, 100.0)):
            self.mudar('deb', lambda d, i=i: d['rounds_deb']['v'][i].__setitem__(4, 'time_ran_out'))
            self.mudar('deb', lambda d, i=i, t=t: d['rounds_deb']['v'][i].__setitem__(5, t))
        self.assertIsNone(self.central()['relogio']['oficial']['round_s'])

    def test_conciliacao_bruta_e_ajustada(self):
        c = self.central()['conciliacao']
        self.assertEqual((c['placar_abates'], c['rounds_abates'], c['fora_do_round_abates'], c['diferenca_abates']), (2, 1, 1, 0))
        self.assertEqual((c['placar_mortes'], c['rounds_mortes'], c['fora_do_round_mortes'], c['diferenca_mortes']), (2, 2, 0, 0))

    def test_conciliacao_usa_a_mesma_exclusao_dos_rounds(self):
        # CR 3.2: valida 'não'/'nao'/' false' sai dos rounds e entra como fora do round (sem diferença fantasma)
        for val in ('não', 'nao', ' false', 0, '0'):
            with self.subTest(valida=val):
                self.setUp()
                def ed(d, val=val):
                    K = d['kills_all']; ci = K['c'].index('valida')
                    for v in K['v']:
                        if v[ci] is False:
                            v[ci] = val
                self.mudar('deb', ed)
                c = self.central()['conciliacao']
                self.assertEqual((c['rounds_abates'], c['fora_do_round_abates'], c['diferenca_abates']), (1, 1, 0))


if __name__ == '__main__':
    unittest.main(verbosity=1)
