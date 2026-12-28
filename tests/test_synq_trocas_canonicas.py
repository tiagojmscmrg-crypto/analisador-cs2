"""P2 etapa 3 — a Central lê a troca só do contrato canônico (correcoes.corrige_troca → estat.trocas.classifica).

Categorias da morte: trocada por colega vivo, auto-vingança póstuma, abate póstumo de colega, autoria incerta,
vingada sem par, não trocada, não aplicável e desconhecida. Paridade com a regra canônica em rounds aleatórios
e a tabela compartilhada pelo cache nunca é alterada. Perfil sintético (nenhum dado pessoal)."""
import copy
import json
import random
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import synq_fixture as F  # noqa: E402
from app import synq  # noqa: E402
from app.correcoes import corrige_troca  # noqa: E402


class Categorias(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(F.monta(tmp.name))
        self.ix = json.loads((self.root / 'indice.json').read_text(encoding='utf8'))

    def central(self, **kw):
        return synq.central(self.ix, str(self.root), F.EU, k=kw.pop('k', 1), **kw)

    def mudar(self, func, k=1):
        p = self.root / 'rp' / f'deb_{k}.json'
        d = json.loads(p.read_text(encoding='utf8'))
        func(d)
        p.write_text(json.dumps(d), encoding='utf8')

    def kills(self, *ks):
        self.mudar(lambda d: d['kills_all']['v'].extend([[1 if c == 'partida' else dict(r=r, t=t, a=a, v=v, valida=True)[c] for c in d['kills_all']['c']]
                                                        for r, t, a, v in ks]))

    def kills_ext(self, *ks):
        """Eliminações com colunas extras (tick, seq, pos_round, valida ausente): dicts completos."""
        def ed(d):
            K = d['kills_all']
            for kw in ks:
                for c in kw:
                    if c not in K['c']:
                        K['c'].append(c)
                        for v in K['v']:
                            v.append(None)
            K['v'].extend([[1 if c == 'partida' else kw.get(c) for c in K['c']] for kw in ks])
        self.mudar(ed)

    # --- P2 etapa 3.2: relações verificáveis, ordem por tick, identidade ausente e eventos pós-round ---
    def test_relacoes_verificaveis_quando_o_tick_decide_contra_a_lista(self):
        self.kills_ext(dict(r=4, t=10.0, a='Rival 1', v='Você', valida=True, tick=100), dict(r=4, t=10.0, a='Rival 1', v='Aliado 3', valida=True, tick=99),
                       dict(r=4, t=12.0, a='Aliado 2', v='Rival 1', valida=True, tick=101))
        e = self.morte(self.central())
        self.assertEqual((e['troca_estado'], e['troca']['por'], e['troca']['evento'], e['troca']['autoria'], e['troca']['ordem_comprovada']),
                         ('houve', 'Aliado 2', '1:4:3', 'colega_vivo', True))
        self.assertIsNone(e['troca_sem_par'])
        self.assertEqual((e['troca_historica']['estado'], e['troca_historica']['vingada_por']), ('vingada_sem_par', None))

    def test_vingada_sem_par_verificavel_com_par_comprovado(self):
        self.kills_ext(dict(r=4, t=10.0, a='Rival 1', v='Você', valida=True, tick=99), dict(r=4, t=10.0, a='Rival 1', v='Aliado 3', valida=True, tick=100),
                       dict(r=4, t=12.0, a='Aliado 2', v='Rival 1', valida=True, tick=101))
        e = self.morte(self.central())
        self.assertEqual((e['troca_estado'], e['troca']), ('vingada_sem_par', None))
        self.assertEqual(e['troca_sem_par'], dict(t=12.0, por='Aliado 2', evento='1:4:3', pareada_com='1:4:2', motivos=[]))
        self.assertEqual(e['troca_historica']['estado'], 'vingada_sem_par')   # aqui a lista concorda com o tick

    def test_mesmo_tick_com_sequencia_comprova_a_ordem(self):
        self.kills_ext(dict(r=4, t=10.0, a='Rival 1', v='Você', valida=True, tick=100, seq=1), dict(r=4, t=10.0, a='Aliado 2', v='Rival 1', valida=True, tick=100, seq=2))
        t = self.morte(self.central())['troca']
        self.assertEqual((t['dt'], t['ordem'], t['ordem_comprovada']), (0.0, 'tick e sequência', True))

    def test_vitima_nan_pode_ser_o_assassino(self):
        self.kills_ext(dict(r=4, t=20.0, a='Rival 1', v='Você', valida=True), dict(r=4, t=22.0, a='Aliado 2', v=float('nan'), valida=True))
        e = self.morte(self.central())
        self.assertEqual((e['troca_estado'], e['troca_motivos']), ('incerto', ['vítima ausente']))

    def test_valida_e_pos_round_como_numero_ou_texto(self):
        # CR 3.2: valida 0/'0' e pos_round 1/'1' têm a mesma leitura lógica do resto do aplicativo (synq._bool, IGL)
        for extra in (dict(valida=0), dict(valida='0'), dict(valida=True, pos_round=1), dict(valida=True, pos_round='1')):
            with self.subTest(**{k: repr(v) for k, v in extra.items()}):
                self.setUp()
                self.kills_ext(dict(r=4, t=10.0, a='Rival 1', v='Você', **extra), dict(r=4, t=12.0, a='Você', v='Rival 2', **extra))
                rd = next(a for a in self.central()['rounds'] if a['r'] == 4)
                self.assertEqual((rd['morreu'], rd['abates'], rd['eventos']), (False, 0, []))

    def test_trocada_sem_resposta_unica(self):
        # CR 3.2: trocada em todo mundo, mas o abate de resposta depende de quem é a vítima ausente: troca=None
        self.kills_ext(dict(r=4, t=10.0, a='Rival 1', v='Você', valida=True), dict(r=4, t=11.0, a='Aliado 3', v=None, valida=True),
                       dict(r=4, t=12.0, a='Aliado 2', v='Rival 1', valida=True))
        e = self.morte(self.central())
        self.assertEqual((e['troca_estado'], e['troca'], e['troca_sem_par']), ('houve', None, None))

    def test_evento_pos_round_fora_dos_indicadores(self):
        for extra in (dict(valida=True), dict()):
            with self.subTest(**{'valida': extra.get('valida', 'ausente')}):
                self.setUp()
                self.kills_ext(dict(r=4, t=10.0, a='Rival 1', v='Você', pos_round=True, **extra), dict(r=4, t=12.0, a='Você', v='Rival 2', pos_round=True, **extra))
                rd = next(a for a in self.central()['rounds'] if a['r'] == 4)
                self.assertEqual((rd['morreu'], rd['abates'], rd['eventos']), (False, 0, []))

    def morte(self, c, r=4):
        return next(e for e in next(a for a in c['rounds'] if a['r'] == r)['eventos'] if e['tipo'] == 'morte')

    def caso(self, c):
        return next(x for x in c['casos'] if x['id'] == 'morte_sem_troca')

    def test_colega_vivo(self):
        self.kills((4, 20.0, 'Rival 1', 'Você'), (4, 22.5, 'Aliado 2', 'Rival 1'))
        c = self.central()
        e = self.morte(c)
        self.assertEqual(e['troca_estado'], 'houve')
        self.assertEqual({x: e['troca'][x] for x in ('t', 'por', 'dt', 'autoria', 'postumo', 'ordem_comprovada')},
                         dict(t=22.5, por='Aliado 2', dt=2.5, autoria='colega_vivo', postumo=False, ordem_comprovada=True))
        self.assertEqual(e['troca']['evento'], '1:4:2')   # identidade estável do contrato (posição no round, inválida incluída)
        self.assertNotIn(4, self.caso(c)['rounds'])

    def test_auto_vinganca_postuma(self):
        self.kills((4, 20.0, 'Rival 1', 'Você'), (4, 21.2, 'Você', 'Rival 1'))   # granada depois da morte
        e = self.morte(self.central())
        self.assertEqual((e['troca_estado'], e['troca']['autoria'], e['troca']['postumo']), ('houve', 'auto_vinganca_postuma', True))

    def test_auto_vinganca_no_mesmo_tempo_sem_tick_e_desconhecida(self):
        self.kills((4, 20.0, 'Rival 1', 'Você'), (4, 20.0, 'Você', 'Rival 1'))
        c = self.central()
        e = self.morte(c)
        self.assertEqual((e['troca_estado'], e['troca_estatistica'], e['troca_motivos']), ('incerto', 'trocada', ['ordem não comprovada']))
        self.assertIsNone(e['troca'])   # 3.2: sem relação verificável; a histórica fica em troca_historica
        self.assertEqual(e['troca_historica']['estado'], 'trocada')
        self.assertNotIn(4, self.caso(c)['rounds'])

    def test_abate_postumo_de_colega(self):
        self.kills((4, 17.0, 'Rival 1', 'Aliado 2'), (4, 20.0, 'Rival 1', 'Você'), (4, 21.0, 'Aliado 2', 'Rival 1'))
        e = self.morte(self.central())
        self.assertEqual((e['troca_estado'], e['troca']['autoria'], e['troca']['postumo'], e['troca']['por']),
                         ('houve', 'colega_ja_morto', True, 'Aliado 2'))

    def test_autoria_incerta_morte_do_autor_no_mesmo_tempo_nas_duas_ordens(self):
        # caso real 9:13:1 / 9:13:2 / 9:13:3: o autor da troca morre no mesmo tempo registrado, sem tick; a troca tem
        # dt comprovado (2 s), só a autoria fica incerta
        for ordem in ((4, 22.0, 'Aliado 2', 'Rival 1'), (4, 22.0, 'Rival 2', 'Aliado 2')), ((4, 22.0, 'Rival 2', 'Aliado 2'), (4, 22.0, 'Aliado 2', 'Rival 1')):
            with self.subTest(ordem=[x[2] for x in ordem]):
                self.setUp()
                self.kills((4, 20.0, 'Rival 1', 'Você'), *ordem)
                c = self.central()
                e = self.morte(c)
                self.assertEqual((e['troca_estado'], e['troca']['autoria'], e['troca']['postumo'], e['troca']['motivos']),
                                 ('houve', 'incerta', None, ['ordem não comprovada']))
                self.assertNotIn(4, self.caso(c)['rounds'])   # continua trocada pela regra: só a autoria fica incerta

    def test_vingada_sem_par(self):
        self.kills((4, 18.0, 'Rival 1', 'Você'), (4, 20.0, 'Rival 1', 'Aliado 3'), (4, 21.0, 'Aliado 2', 'Rival 1'))
        c = self.central()
        e = self.morte(c)
        self.assertEqual((e['troca_estado'], e['troca'], e['troca_estatistica']), ('vingada_sem_par', None, 'vingada_sem_par'))
        self.assertEqual(e['troca_sem_par'], dict(t=21.0, por='Aliado 2', evento='1:4:3', pareada_com='1:4:2', motivos=[]))
        # 3.1: estatisticamente não trocada, mas não é evidência de falta de apoio: fora da base, em categoria própria
        cs = self.caso(c)
        self.assertNotIn(4, cs['rounds'])
        self.assertEqual(cs['fora'].get('vingada_sem_par'), 1)
        self.assertEqual((cs['por_morte']['vingadas_sem_par'], cs['por_morte']['num']), (1, 1))

    def test_nao_trocada(self):
        self.kills((4, 20.0, 'Rival 1', 'Você'), (4, 25.01, 'Aliado 2', 'Rival 1'))
        c = self.central()
        e = self.morte(c)
        self.assertEqual((e['troca_estado'], e['troca'], e['troca_sem_par']), ('nao_houve', None, None))
        self.assertIn(4, self.caso(c)['rounds'])

    def test_desconhecida_fica_fora_da_base_e_nao_vira_negativo(self):
        def sem_equipe(d):
            d['placar']['v'][2][d['placar']['c'].index('time')] = ''   # Aliado 3 sem equipe
        self.mudar(sem_equipe)
        self.kills((4, 20.0, 'Rival 1', 'Você'), (4, 21.0, 'Aliado 3', 'Rival 1'))
        c = self.central()
        self.assertEqual(self.morte(c)['troca_estado'], 'incerto')
        self.assertNotIn(4, self.caso(c)['rounds'])
        self.assertEqual(self.caso(c)['sem_cobertura'], 1)
        self.assertEqual(self.morte(c)['troca_motivos'], ['equipe desconhecida'])

    def sem_equipe(self, linha):
        def ed(d):
            d['placar']['v'][linha][d['placar']['c'].index('time')] = ''
        self.mudar(ed)

    def test_quem_troca_sem_equipe_nunca_vira_positivo_nem_negativo(self):
        # CR: o canônico trata time vazio como 'adv'; a Central não pode ler daí um "houve" nem um "vingada sem par"
        self.sem_equipe(2)   # Aliado 3 sem equipe
        self.kills((4, 18.0, 'Rival 1', 'Você'), (4, 20.0, 'Rival 1', 'Aliado 2'), (4, 21.0, 'Aliado 3', 'Rival 1'))
        c = self.central()
        self.assertEqual(self.morte(c)['troca_estado'], 'incerto')
        self.assertNotIn(4, self.caso(c)['rounds'])

    def test_morte_disputada_com_vitima_sem_equipe_e_incerta(self):
        # a outra morte que disputaria o mesmo abate é de alguém sem equipe: não dá para saber quem leva o par
        self.sem_equipe(2)
        self.kills((4, 18.0, 'Rival 1', 'Você'), (4, 20.0, 'Rival 1', 'Aliado 3'), (4, 21.0, 'Aliado 2', 'Rival 1'))
        self.assertEqual(self.morte(self.central())['troca_estado'], 'incerto')

    def test_rotulos_de_time_fora_do_padrao_ficam_desconhecidos(self):
        # CR: a Central aceita rótulos relativos ao dono (CT/T); o canônico só reconhece 'meu'. Divisões diferentes → incerto
        def ed(d):
            P = d['placar']; ci = P['c'].index('time')
            for v in P['v']:
                v[ci] = 'CT' if v[ci] == 'meu' else 'T'
        self.mudar(ed)
        self.kills((4, 20.0, 'Rival 1', 'Você'), (4, 21.0, 'Aliado 2', 'Rival 1'))
        c = self.central()
        self.assertIsNone(c['rounds'][3]['cobertura'])   # as equipes da Central continuam conhecidas (rótulo do dono)
        self.assertEqual(self.morte(c)['troca_estado'], 'incerto')
        self.assertNotIn(4, self.caso(c)['rounds'])

    def test_tres_rotulos_fora_do_padrao_nao_presumem_equipe(self):
        # CR 3.1 (decisão 3): com três rótulos (ou mistura com 'meu'/'inimigo'), a Central não deduz equipe do rótulo
        def ed(d):
            P = d['placar']; ci = P['c'].index('time')
            for n, v in enumerate(P['v']):
                v[ci] = ('CT', 'T', 'X')[n % 3]
        self.mudar(ed)
        T = synq._deb(str(self.root), 1)
        js = synq.jogadores(T, {}, F.EU)
        self.assertTrue(all(j['equipe'] is None for j in js), [j['equipe'] for j in js])

    def test_nome_repetido_nao_deixa_a_partida_inteira_incerta(self):
        # CR: um nome repetido (dois "Aliado 3") é tratado morte a morte, não pela divisão de equipes da partida
        def ed(d):
            P = d['placar']; d2 = list(P['v'][2]); d2[P['c'].index('steamid')] = '76561190000000009'; P['v'].append(d2)
        self.mudar(ed)
        self.kills((4, 20.0, 'Rival 1', 'Você'), (4, 22.5, 'Aliado 2', 'Rival 1'))
        e = self.morte(self.central())
        self.assertEqual((e['troca_estado'], e['troca']['autoria']), ('houve', 'colega_vivo'))

    def test_mesmo_tempo_com_a_linha_da_troca_antes_da_morte(self):
        # CR: no mesmo tempo, sem tick, a regra (P1) só pareia a troca listada depois da morte; listada antes, fica não
        # trocada na estatística, mas a Central diz que a ordem não está comprovada
        self.kills((4, 20.0, 'Aliado 2', 'Rival 1'), (4, 20.0, 'Rival 1', 'Você'))
        c = self.central()
        e = self.morte(c)
        # 3.1: a classificação depende da ordem: desconhecida, qualquer que seja a ordem da lista
        self.assertEqual((e['troca_estado'], e['troca_estatistica'], e['troca_motivos']), ('incerto', 'nao_trocada', ['ordem não comprovada']))
        self.assertNotIn(4, self.caso(c)['rounds'])

    def test_morte_com_tempo_invalido_nao_vira_round_sem_morte(self):
        # CR 3.1 (2ª rodada): NaN/inf é tempo inválido, mas a morte existe: o round tem morte, a troca é desconhecida e a
        # primeira morte do round também (antes o round virava "sem morte" e entrava na base)
        for t in (float('nan'), float('inf'), 'inf'):
            with self.subTest(t=t):
                self.setUp()
                self.kills((4, t, 'Rival 1', 'Você'))
                c = self.central()
                rd = next(a for a in c['rounds'] if a['r'] == 4)
                self.assertEqual((rd['morreu'], rd['morte_sem_tempo'], rd['ordem_incerta']), (True, True, True))
                self.assertFalse([e for e in rd['eventos'] if e['tipo'] == 'morte'])
                self.assertNotIn(4, self.caso(c)['rounds'])
                pm = next(x for x in c['casos'] if x['id'] == 'primeira_morte')
                self.assertNotIn(4, pm['rounds'])
                self.assertEqual(self.caso(c)['sem_cobertura'], 1)

    def test_abate_com_tempo_invalido_conta(self):
        self.kills((4, float('nan'), 'Você', 'Rival 2'))
        rd = next(a for a in self.central()['rounds'] if a['r'] == 4)
        self.assertEqual((rd['abates'], rd['ordem_incerta']), (1, True))

    def test_nao_aplicavel_preservado(self):
        self.kills((4, 20.0, 'Aliado 2', 'Você'), (4, 21.0, 'Rival 1', 'Aliado 2'))
        c = self.central()
        self.assertEqual(self.morte(c)['troca_estado'], 'nao_aplicavel')
        cs = self.caso(c)
        self.assertNotIn(4, cs['rounds'])
        # 3.1: fora da base (antes contava como round avaliável sem o caso)
        den_sem = cs['den']
        self.assertEqual(cs['fora'].get('nao_aplicavel'), 1)
        self.setUp()
        self.assertEqual(self.caso(self.central())['den'], den_sem + 1)   # o mesmo round sem morte conta na base
        self.assertEqual(self.caso(c)['por_morte']['nao_aplicaveis'], 1)

    def test_por_morte_separa_desconhecidas(self):
        self.kills((4, 20.0, 'Rival 1', 'Você'), (4, 20.0, 'Aliado 2', 'Rival 1'))
        pm = self.caso(self.central())['por_morte']
        self.assertEqual(pm['desconhecidas'], 1)
        self.assertNotIn('incerto', pm)

    def test_central_nao_tem_regra_propria(self):
        src = Path(synq.__file__).read_text(encoding='utf8')
        self.assertIn('corrige_troca(', src)
        self.assertNotIn('_ate(float(x', src)          # o filtro antigo (0, 5] s da Central
        for antigo in ('_par_nao_verificavel', '_mesma_divisao', '_mesmo_tempo_antes'):   # 3.1: regras de confiabilidade só no contrato
            self.assertNotIn(antigo, src)
        self.assertEqual(synq.JANELA_TROCA, 5.0)


def _T(kills):
    pl = [dict(partida=7, steamid=f'7656119000000{i:04d}', nome=f'P{i}', time='meu' if i < 5 else 'adv') for i in range(10)]
    cols = ['partida', 'steamid', 'nome', 'time']
    kc = ['partida', 'r', 't', 'a', 'v', 'valida']
    return {'placar': {'c': cols, 'v': [[p[c] for c in cols] for p in pl]},
            'rounds_deb': {'c': ['r', 'lado', 'ganhou', 'motivo', 't_fim', 'plant'], 'v': [[r, 'CT', True, 't_killed', 115.0, ''] for r in range(1, 41)]},
            'kills_all': {'c': kc, 'v': [[x[c] for c in kc] for x in kills]}}


class Paridade(unittest.TestCase):
    def test_rounds_aleatorios_iguais_a_regra_canonica(self):
        rnd = random.Random(20261227)
        kills = []
        for r in range(1, 41):
            vivos, t = list(range(10)), 0.0
            for _ in range(rnd.randint(2, 9)):
                if len(vivos) < 2:
                    break
                v = rnd.choice(vivos)
                ini = [p for p in vivos if (p < 5) != (v < 5)]
                a = rnd.choice(ini or vivos) if rnd.random() > 0.12 else rnd.choice(range(10))   # às vezes póstumo/aliado
                t = round(t + rnd.choice((0.0, 0.0, 0.5, 1.0, 2.3, 4.0, 5.0, 5.01, 7.0)), 2)
                kills.append(dict(partida=7, r=r, t=t, a=f'P{a}', v=f'P{v}', valida=True))
                vivos.remove(v)
        T = _T(kills)
        antes = copy.deepcopy(T)
        oraculo = [dict(x) for x in kills]
        corrige_troca(oraculo, [dict(p) for p in synq._tab(T['placar'])], 5.0)
        ofi = {(x['r'], x['t'], x['v']): x for x in oraculo}
        js = synq.jogadores(T, {'foco': None}, '76561190000000000')
        n, dif, cat = 0, [], {}
        for j in js:
            for rd in synq.rounds_do_jogador(T, js, j['id']) or []:
                for e in rd['eventos']:
                    if e['tipo'] != 'morte':
                        continue
                    x = ofi[(rd['r'], e['t'], e['vitima'])]
                    esperado = synq.ESTADO_CENTRAL[x['troca_verificavel']]
                    est = 'trocada' if x['trocado'] else ('vingada_sem_par' if x['vingada_sem_par'] else 'nao_trocada')
                    if e['troca_estatistica'] != est:
                        dif.append((rd['r'], e['t'], 'estatística', e['troca_estatistica'], est))
                    n += 1
                    cat[e['troca_estado']] = cat.get(e['troca_estado'], 0) + 1
                    if e['troca_estado'] != esperado:
                        dif.append((rd['r'], e['t'], e['troca_estado'], esperado))
                    elif esperado == 'houve' and (e['troca']['evento'] != x['vingada_por']['evento'] or e['troca']['dt'] != x['vingada_por']['dt']):
                        dif.append((rd['r'], e['t'], 'relação', e['troca'], x['vingada_por']))
        self.assertEqual(dif, [])
        self.assertTrue(n > 150 and all(cat.get(k) for k in ('houve', 'vingada_sem_par', 'nao_houve', 'nao_aplicavel', 'incerto')), (n, cat))
        self.assertEqual(T, antes, 'a Central não altera a tabela compartilhada pelo cache')


if __name__ == '__main__':
    unittest.main()
