"""P2 etapa 7 (R7-A) — a identidade do ARQUIVO vem antes da normalização das linhas.

Um deb_1.json (ou rp_1.json) com o cabeçalho `partida=2` e linhas sem o campo não pode entrar na partida 1: nem no
servidor (kills_all, placar, KAST, exclusões), nem no Coach/treino, nem no Replay, nem nas assistências do KAST, nem
na Central, nem no IGL. Sem o cabeçalho (arquivos antigos) vale o número do arquivo, como sempre. Perfil SINTÉTICO,
pelo caminho real do servidor e dos consumidores."""
import json
import os
import sys
import tempfile
import unittest

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
sys.path.insert(0, AQUI)
sys.path.insert(0, RAIZ)
import kast_fixture as KF  # noqa: E402
from app import servidor, synq  # noqa: E402
from app.estat import ids  # noqa: E402
from app.igl import funcoes, rounds  # noqa: E402


def perfil(base, cab_deb, cab_rp, k=1):
    pl = KF.jogadores(('A1', 'A2'), ('B', 'R2'), rounds=1)
    for p in pl:
        p.pop('partida', None)
    deb = dict(placar=pl, kills_all=[dict(r=1, t=10.0, a='B', v='A1', valida=True), dict(r=1, t=11.0, a='A2', v='B', valida=True)],
               nota_rounds=[dict(round=1, steamid=p['steamid'], nome=p['nome'], eu=p['eu'], kills=0, morreu=False) for p in pl],
               rounds_deb=[dict(r=1, lado='CT', ganhou=True)])
    rp = dict(mapa='de_mirage', radar='de_mirage', escala=5.0, quadros=[[1, 0, 2, 0.0, 0.25, [0], [0], [0], [100]]],
              tabelas=dict(replay_jogadores=dict(c=['p', 'nome'], v=[[0, 'A1'], [1, 'A2']]),
                           replay_estado=dict(c=['r', 't', 'p', 'a', 'ar', 'hl', 'din', 'inv', 'c4', 'kit', 'arma'],
                                              v=[[1, 1.0, 0, 0, 100, 1, 800, '', 0, 0, 'ak47'], [1, 12.0, 0, 1, 100, 1, 800, '', 0, 0, 'ak47']]),
                           replay_momentos=dict(c=['r', 't', 'tipo', 'cat', 'titulo', 'texto'], v=[[1, 10.0, 'erro', 'sozinho', 'Sozinho', 'x']])))
    if cab_deb is not None:
        deb['partida'] = cab_deb
    if cab_rp is not None:
        rp['partida'] = cab_rp
    KF.perfil(base, [dict(k=k, deb=deb, rp=rp)])
    return deb


class Base(unittest.TestCase):
    CAB = (None, None)

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.deb = perfil(self.tmp.name, *self.CAB)
        self.env = os.environ.get('LOCALAPPDATA')
        os.environ['LOCALAPPDATA'] = self.tmp.name
        self.addCleanup(lambda: os.environ.__setitem__('LOCALAPPDATA', self.env) if self.env is not None else os.environ.pop('LOCALAPPDATA', None))
        for c in (servidor._CACHE_DEB, servidor._CACHE_ALL, servidor._CACHE_TREINO, servidor._ID_RP, rounds._CACHE, synq._LIDOS):
            c.clear()
        self.P = os.path.join(self.tmp.name, 'AnalisadorCS2')

    def central(self):
        T = synq._deb(self.P, 1)
        return T, (synq.rounds_do_jogador(T, synq.jogadores(T, {}, KF.sid(1)), KF.sid(1), 1) if T else [])


class OutraPartida(Base):
    CAB = (2, 2)

    def test_servidor(self):
        self.assertEqual([x for x in servidor._dados('kills_all') if ids.inteiro(x.get('partida')) == 1], [])
        self.assertEqual(servidor._dados('placar'), [])
        self.assertEqual(servidor._dados('kast_rounds'), [])
        ex = servidor._dados('exclusoes')
        self.assertIn(dict(partida=1, tabela='*', motivo=ids.OUTRA_PARTIDA), ex)
        self.assertIn(dict(partida=1, tabela='replay', motivo=ids.OUTRA_PARTIDA), ex)

    def test_coach_treino_e_replay(self):
        self.assertEqual(servidor._dados('all_momentos'), [])
        self.assertIsNone(servidor._dados('rp_1'))
        self.assertEqual(servidor._treino()['com_coach'], 0)
        self.assertFalse(synq.info_replay(self.P, 1)['ok'])

    def test_central(self):
        T, rs = self.central()
        self.assertIsNone(T)
        raw = json.load(open(os.path.join(self.P, 'rp', 'deb_1.json'), encoding='utf8'))
        self.assertEqual(synq._canonico(raw, 1), [])                       # mesmo recebendo o conteúdo direto
        self.assertEqual(synq.rounds_do_jogador(raw, synq.jogadores(raw, {}, KF.sid(1)), KF.sid(1), 1), [])

    def test_igl(self):
        m = rounds.partida(1, None, self.P)
        self.assertEqual(m['rounds'], [])
        self.assertTrue(any(ids.OUTRA_PARTIDA in a for a in m['avisos']))
        self.assertEqual(funcoes.analisa([dict(partida=1, mapa='Mirage')], self.P), [])


class DebSemCabecalhoReplayDeOutra(Base):
    CAB = (None, 2)   # o Debrief é da partida (antigo, sem cabeçalho); só o Replay é de outra

    def test_debrief_entra_replay_nao(self):
        self.assertEqual(len(servidor._dados('kills_all')), 2)
        self.assertEqual({ids.inteiro(x['partida']) for x in servidor._dados('kills_all')}, {1})
        self.assertIn(dict(partida=1, tabela='replay', motivo=ids.OUTRA_PARTIDA), servidor._dados('exclusoes'))
        self.assertEqual(servidor._dados('all_momentos'), [])
        self.assertIsNone(servidor._dados('rp_1'))
        # o KAST não usa as assistências do Replay de outra partida (mas calcula com o Debrief)
        self.assertTrue(servidor._dados('kast_rounds'))


class ReplayRegravado(Base):
    CAB = (None, 2)

    def test_cache_do_debrief_acompanha_o_replay(self):
        # revisão confirmatória: o conjunto do Debrief depende também do rp_<k>.json (exclusão e assistências do KAST)
        self.assertIn(dict(partida=1, tabela='replay', motivo=ids.OUTRA_PARTIDA), servidor._dados('exclusoes'))
        f = os.path.join(self.P, 'rp', 'rp_1.json')
        d = json.load(open(f, encoding='utf8'))
        d['partida'] = 1
        json.dump(d, open(f, 'w', encoding='utf8'))
        self.assertEqual(servidor._dados('exclusoes'), [])
        d['partida'] = 3
        json.dump(d, open(f, 'w', encoding='utf8'), indent=1)
        self.assertIn(dict(partida=1, tabela='replay', motivo=ids.OUTRA_PARTIDA), servidor._dados('exclusoes'))

    def test_mais_jogadas(self):
        from app import jogadas_rank
        jogadas_rank._CACHE.clear()
        self.assertIsNone(jogadas_rank._le(1, self.P))


class Compatibilidade(Base):
    CAB = (None, 1)   # arquivo antigo sem cabeçalho no deb; Replay com o cabeçalho certo

    def test_continua_como_antes(self):
        self.assertEqual(len(servidor._dados('kills_all')), 2)
        self.assertEqual(servidor._dados('exclusoes'), [])
        self.assertEqual(len(servidor._dados('all_momentos')), 1)
        self.assertIsNotNone(servidor._dados('rp_1'))
        T, rs = self.central()
        self.assertTrue(T and rs)
        m = rounds.partida(1, None, self.P)
        self.assertTrue(m['rounds'] and any(rd['mortes'] for rd in m['rounds']))
        self.assertFalse(any('ficou de fora' in a for a in m['avisos']))


class MesmaPartida(Base):
    CAB = ('1', 1)

    def test_cabecalho_igual_entra(self):
        self.assertEqual(len(servidor._dados('kills_all')), 2)
        self.assertEqual(servidor._dados('exclusoes'), [])


class CabecalhoIlegivel(Base):
    CAB = ('x', 'x')

    def test_fica_de_fora_com_o_motivo(self):
        self.assertEqual(servidor._dados('kills_all'), [])
        self.assertIn(dict(partida=1, tabela='*', motivo=ids.CABECALHO_ILEGIVEL), servidor._dados('exclusoes'))
        self.assertIsNone(servidor._dados('rp_1'))


if __name__ == '__main__':
    unittest.main()
