"""P2 etapa 7.2 — migração tática do IGL para a camada verificável (perfil SINTÉTICO, modelo de rounds do IGL).

As avaliações táticas (taxas e categorias de trocas, funções dos jogadores, mapas de calor, killfeed do Academy e dos
snapshots) leem só a camada verificável (rounds.verificavel → fato_troca, com a cobertura do round). Os indicadores
históricos (regra do placar) e o estudo de sensibilidade das janelas ficam à parte e iguais. A falta de informação
nunca vira falta de troca nem penaliza o jogador."""
import os
import sys
import unittest
from unittest import mock

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
sys.path.insert(0, AQUI)
sys.path.insert(0, RAIZ)
from test_trocas_camadas import DIVERGENTE, PARCIAL  # noqa: E402
from test_trocas_cobertura import Base  # noqa: E402
from app.igl import analise, rounds  # noqa: E402

POSTUMA = [dict(t=10.0, tick=100, a='B', v='A1'), dict(t=11.0, tick=110, a='A1', v='B', arma='hegrenade')]   # A1 morto elimina B (granada)


class IGL(Base):
    NOMES = (('A1', 'A2', 'A3'), ('B', 'R2'))

    def modelo(self, kills, extra=None):
        self.monta(kills, extra or {})
        rounds._CACHE.clear()
        self.addCleanup(rounds._CACHE.clear)
        return rounds.partida(1, None, os.path.join(self.tmp.name, 'AnalisadorCS2'))

    def mortes(self, m):
        return {x['vitima']: x for rd in m['rounds'] for x in rd['mortes']}

    def test_camadas_divergentes_separadas(self):
        M = self.mortes(self.modelo(DIVERGENTE))
        # histórico (regra do placar, ordem da lista) preservado; tático pela fonte
        self.assertEqual((M['A1']['trocado'], M['A1']['vingada_sem_par'], M['A3']['trocado']), (False, True, True))
        self.assertEqual((M['A1']['troca_estado'], M['A1']['troca_autoria'], M['A3']['troca_estado']), ('houve', 'colega_vivo', 'vingada_sem_par'))
        self.assertEqual((analise.categoria(M['A1']), analise.categoria(M['A3'])), ('apoio', 'vingada_sem_par'))
        T = analise.taticas(self.modelo(DIVERGENTE)['rounds'])
        q = {x['chave']: x for x in T['metricas']}
        self.assertEqual((q['tat_trocadas']['num'], q['tat_trocadas']['den']), (1, 1))    # a vingada sem par fica fora da base
        self.assertEqual((q['tat_apoio']['num'], q['tat_kills_troca']['num'], q['tat_kills_troca']['den']), (1, 1, 1))
        self.assertTrue(all(x.get('alvo') is None for x in T['metricas']))               # sem objetivo: não gera prioridade
        c = {x['chave']: x for x in T['categorias']}
        self.assertEqual((c['apoio']['n'], c['vingada_sem_par']['n'], c['sem_troca']['n']), (1, 1, 0))
        ev = c['apoio']['evidencias'][0]
        self.assertEqual((ev['partida'], ev['r'], ev['t'], ev['t2']), (1, 1, 10.0, 12.0))      # abre no Replay nas duas pontas

    def test_historicos_e_sensibilidade_inalterados(self):
        m = self.modelo(DIVERGENTE)
        T = analise.trades(m['rounds'])
        h = {x['chave']: x for x in T['metricas']}
        self.assertEqual((h['trocadas']['num'], h['trocadas']['den'], h['kills_troca']['num']), (1, 2, 1))   # regra do placar
        self.assertEqual({x['janela'] for x in T['impacto']} >= {3.0, 5.0, 7.0}, True)
        self.assertIn('taticas', T)
        self.assertIn('regra estatística do placar', h['trocadas']['metodo'])

    def test_lacuna_nao_penaliza(self):
        M = self.mortes(self.modelo(PARCIAL, {'R2': dict(kills=1)}))
        self.assertEqual(M['A3']['troca_estado'], 'incerto')
        self.assertEqual(analise.categoria(M['A3']), 'desconhecida')
        self.assertFalse(rounds.sem_troca(M['A3']))                      # não vira morte isolada sem troca no calor
        self.assertFalse(rounds.conhecida(M['A3']))                      # fora da base das funções
        self.assertEqual(M['A1']['troca_estado'], 'vingada_sem_par')
        T = analise.taticas(self.modelo(PARCIAL, {'R2': dict(kills=1)})['rounds'])
        q = {x['chave']: x for x in T['metricas']}
        self.assertEqual(q['tat_trocadas']['den'], 0)                    # nenhuma troca conhecida: indisponível, não 0%
        self.assertIsNone(q['tat_trocadas']['valor'])
        ev = next(x for x in T['categorias'] if x['chave'] == 'desconhecida')['evidencias'][0]
        self.assertIn('não é erro do jogador', ev['texto'])

    def test_postuma_nao_e_apoio_nem_acao_de_trocar(self):
        M = self.mortes(self.modelo(POSTUMA))
        a1, b = M['A1'], M['B']
        self.assertEqual((a1['troca_estado'], a1['troca_autoria']), ('houve', 'auto_vinganca_postuma'))
        self.assertEqual(analise.categoria(a1), 'auto_vinganca_postuma')
        self.assertFalse(rounds.apoio(a1))
        self.assertTrue(rounds.trade_kill(b))                            # o killfeed marca (troca): é troca comprovada
        self.assertFalse(rounds.trade_kill_em_jogo(b))                   # mas não é a ação de trocar (funções, calor)
        T = analise.taticas(self.modelo(POSTUMA)['rounds'])
        q = {x['chave']: x for x in T['metricas']}
        self.assertEqual((q['tat_trocadas']['num'], q['tat_apoio']['num']), (1, 0))

    def test_sem_contrato_fica_desconhecido(self):
        with mock.patch('app.synq._canonico', side_effect=RuntimeError('x')):
            m = self.modelo(DIVERGENTE)
        self.assertTrue(any('sem o contrato de trocas' in a for a in m['avisos']))
        M = self.mortes(m)
        self.assertEqual({x['troca_estado'] for x in M.values()}, {'incerto'})
        self.assertEqual({x['vinga_estado'] for x in M.values()}, {'incerto'})
        self.assertEqual(M['A3']['trocado'], True)                       # o histórico continua
        self.assertEqual(analise.taticas(m['rounds'])['metricas'][0]['den'], 0)

    def test_contrato_le_as_tabelas_cruas_como_o_servidor(self):
        # revisão interna: uma linha de outra partida (ou que não é registro) deixa a cobertura parcial no servidor e na
        # Central; o IGL tem de ver o mesmo estado (desconhecida), nunca 'sem troca'
        self.monta([dict(t=10.0, a='B', v='A1'), dict(t=11.0, a='A2', v='B'), dict(t=30.0, a='R2', v='A3')], {})
        import json
        f = os.path.join(self.tmp.name, 'AnalisadorCS2', 'rp', 'deb_1.json')
        T = json.load(open(f, encoding='utf8'))
        T['kills_all'].append(dict(partida=2, r=1, t=5.0, a='X', v='Y', valida=True))
        json.dump(T, open(f, 'w', encoding='utf8'))
        rounds._CACHE.clear()
        from app import servidor, synq
        servidor._CACHE_DEB.clear()
        M = self.mortes(rounds.partida(1, None, os.path.join(self.tmp.name, 'AnalisadorCS2')))
        srv = {x['v']: x['troca_fato']['estado'] for x in servidor._dados('kills_all')}
        can = {x['v']: x['troca_fato']['estado'] for x in synq._canonico(T, 1)}
        self.assertEqual({v: M[v]['troca_estado'] for v in ('A1', 'A3')}, {v: can[v] for v in ('A1', 'A3')})
        self.assertEqual({v: M[v]['troca_estado'] for v in ('A1', 'A3')}, {v: srv[v] for v in ('A1', 'A3')})
        self.assertNotEqual(M['A3']['troca_estado'], 'nao_houve')

    def test_autoria_incerta_fora_da_base_do_apoio_e_do_trader(self):
        # revisão interna: R2 elimina A2 e A2 elimina B no mesmo tick — não dá para afirmar se A2 estava vivo
        K = [dict(t=10.0, tick=100, a='B', v='A1'), dict(t=11.0, tick=110, a='R2', v='A2'), dict(t=11.0, tick=110, a='A2', v='B')]
        M = self.mortes(self.modelo(K))
        a1, b = M['A1'], M['B']
        self.assertEqual((a1['troca_estado'], a1['troca_autoria']), ('houve', 'incerta'))
        self.assertFalse(rounds.apoio_conhecido(a1))                      # fora da base do apoio
        self.assertFalse(rounds.trade_kill_em_jogo(b))                    # não afirma a ação de trocar
        self.assertFalse(rounds.trade_kill_conhecida(b))                  # e fica fora da base do Trader
        T = analise.taticas(self.modelo(K)['rounds'])
        q = {x['chave']: x for x in T['metricas']}
        self.assertEqual((q['tat_apoio']['num'], q['tat_apoio']['den']), (0, 1))   # só a morte de A2 (sem troca)
        self.assertEqual((q['tat_trocadas']['num'], q['tat_trocadas']['den']), (1, 2))
        self.assertEqual((T['base'], T['base_apoio']), (2, 1))           # a tela mostra as duas bases
        self.assertIn('autoria conhecida', ' '.join(q['tat_apoio']['limitacoes']))

    def test_funcoes_com_deb_malformado(self):
        from app.igl import funcoes
        import json
        self.monta(DIVERGENTE, {})
        f = os.path.join(self.tmp.name, 'AnalisadorCS2', 'rp', 'deb_1.json')
        T = json.load(open(f, encoding='utf8'))
        T['tabelas'] = None
        json.dump(T, open(f, 'w', encoding='utf8'))
        rounds._CACHE.clear()
        out = funcoes.analisa([dict(partida=1, mapa='Mirage')], os.path.join(self.tmp.name, 'AnalisadorCS2'))
        self.assertTrue(isinstance(out, list))
        self.assertEqual(rounds.tabelas(dict(placar=[1], tabelas=dict(placar=[2])))['placar'], [1])   # o topo, como o servidor
        self.assertEqual(rounds.tabelas(dict(tabelas=dict(placar=[2])))['placar'], [2])               # formato antigo
        self.assertEqual(rounds.tabelas('x'), {})

    def test_textos_no_vocabulario_unico(self):
        import re
        t = open(os.path.join(RAIZ, 'app', 'igl', 'analise.py'), encoding='utf-8').read()
        for ruim in ('vingaram um colega', 'depois de morto', 'já morto,', 'e vingou', 'vingou {', 'não é apoio de colega'):
            self.assertNotIn(ruim, t)
        self.assertIsNone(re.search(r'já morto\b', t))


if __name__ == '__main__':
    unittest.main()
