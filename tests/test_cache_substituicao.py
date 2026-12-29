"""P2 etapa 7 (R7-C) — coerência dos caches com o arquivo SUBSTITUÍDO (mesma data de modificação em ns).

Com os caches já preenchidos, deb_1.json e rp_1.json são trocados por outro conteúdo (tamanho diferente) com a data de
modificação preservada. Sem limpar nenhum cache, todos os consumidores têm de ver o conteúdo novo: o servidor
(Debrief, Coach/_all, treino, Replay servido), a Central, o IGL (modelo e replaydata), o estudo (_rp, _tiros) e
'Mais jogadas'. Todos usam estat.ids.assinatura (origem, data em ns, tamanho, índice e ctime). O conteúdo recebido
direto pelo modelo do IGL nunca sai do cache do arquivo. Perfil SINTÉTICO."""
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
from app import estudo, jogadas_rank, servidor, synq  # noqa: E402
from app.estat import ids  # noqa: E402
from app.igl import replaydata, rounds  # noqa: E402

EV = ['r', 't', 'tipo', 'x', 'y', 'ox', 'oy', 'a', 'v', 'arma', 'hs', 'dur', 'eu']
MOM = ['r', 't', 'tipo', 'cat', 'titulo', 'texto', 'corrigir', 'delta', 'x', 'y', 'rotulo']
EST = ['r', 't', 'p', 'a', 'ar', 'hl', 'din', 'inv', 'c4', 'kit', 'arma']


def rp_sintetico(cab, n_mom=1):
    return dict(partida=cab, mapa='de_mirage', radar='de_mirage', escala=5.0,
                quadros=[[1, 0, 3, 0.0, 0.25, [100.0, 110.0], [200.0, 210.0], [0, 0], [100, 100]],
                         [1, 1, 2, 0.0, 0.25, [300.0, 310.0], [400.0, 410.0], [0, 0], [100, 0]]],
                tabelas=dict(replay_jogadores=dict(c=['p', 'nome', 'eu'], v=[[0, 'A1', 'True'], [1, 'B', 'False']]),
                             replay_rounds=dict(c=['r', 'side', 'won'], v=[[1, 'CT', 'True']]),
                             replay_eventos=dict(c=EV, v=[[1, 10.0, 'kill', 300, 400, 100, 200, 'A1', 'B', 'ak47', 0, 0, 0]]),
                             replay_momentos=dict(c=MOM, v=[[1, 10.0 + i, 'erro', 'sozinho', 'Sozinho', 'x', '', 0, 0, 0, ''] for i in range(n_mom)]),
                             replay_estado=dict(c=EST, v=[[1, 1.0, 0, 1, 100, 1, 800, '', 0, 0, 'ak47']]),
                             replay_tiros=dict(c=['r', 't', 'p', 'tipo', 'v', 'dano'], v=[[1, 9.5, 0, 'tiro', '', 0], [1, 9.6, 0, 'acerto', 1, 27]])))


def deb_sintetico(cab, extra=0, t0=10.0):
    pl = KF.jogadores(('A1', 'A2'), ('B', 'R2'), rounds=1)
    for p in pl:
        p.pop('partida', None)
    k = [dict(r=1, t=t0, a='B', v='A1', valida=True), dict(r=1, t=11.0, a='A2', v='B', valida=True)]
    k += [dict(r=1, t=20.0 + i, a='R2', v='A2', valida=True) for i in range(extra)]
    d = dict(placar=pl, kills_all=k, rounds_deb=[dict(r=1, lado='CT', ganhou=True)],
             nota_rounds=[dict(round=1, steamid=p['steamid'], nome=p['nome'], eu=p['eu'], kills=0, morreu=False) for p in pl])
    if cab is not None:
        d['partida'] = cab
    return d


def substitui(f, d):
    """Grava d em f com outro tamanho e a MESMA data de modificação (ns)."""
    st = os.stat(f)
    antes = st.st_size
    json.dump(dict(d, _substituto='x' * 23), open(f, 'w', encoding='utf8'))   # outro tamanho, sempre
    os.utime(f, ns=(st.st_atime_ns, st.st_mtime_ns))
    assert os.stat(f).st_mtime_ns == st.st_mtime_ns and os.stat(f).st_size != antes


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        KF.perfil(self.tmp.name, [dict(k=1, deb=deb_sintetico(1), rp=rp_sintetico(1))])
        self.env = os.environ.get('LOCALAPPDATA')
        os.environ['LOCALAPPDATA'] = self.tmp.name
        self.addCleanup(lambda: os.environ.__setitem__('LOCALAPPDATA', self.env) if self.env is not None else os.environ.pop('LOCALAPPDATA', None))
        self.P = os.path.join(self.tmp.name, 'AnalisadorCS2')
        self.F = {n: os.path.join(self.P, 'rp', f'{n}_1.json') for n in ('deb', 'rp')}
        # caches vazios só no começo; depois o teste nunca limpa nada
        for c in (servidor._CACHE_DEB, servidor._CACHE_ALL, servidor._CACHE_TREINO, servidor._ID_RP, rounds._CACHE, synq._LIDOS,
                  replaydata._C, jogadas_rank._CACHE, estudo._RP, estudo._TIROS):
            c.clear()

    def preenche(self):
        v = dict(kills=len(servidor._dados('kills_all')), coach=len(servidor._dados('all_momentos')), treino=servidor._treino()['com_coach'],
                 rp=servidor._dados('rp_1') is not None, igl=sum(len(rd['mortes']) for rd in rounds.partida(1, None, self.P)['rounds']),
                 replaydata=replaydata.carrega(self.P, 1) is not None, central=synq._deb(self.P, 1) is not None,
                 estudo=estudo._rp(1, self.P) is not None, tiros=bool(estudo._tiros(1, self.P)), jogadas=jogadas_rank._le(1, self.P) is not None)
        self.assertEqual({k: x for k, x in v.items() if k != 'igl'}, dict(kills=2, coach=1, treino=1, rp=True, replaydata=True, central=True, estudo=True, tiros=True, jogadas=True))
        self.assertGreater(v['igl'], 0)
        return v


class OutraPartida(Base):
    def test_substituidos_por_outra_partida_com_a_mesma_data(self):
        self.preenche()
        substitui(self.F['deb'], deb_sintetico(2))
        substitui(self.F['rp'], rp_sintetico(2))
        self.assertEqual(servidor._dados('kills_all'), [])
        ex = servidor._dados('exclusoes')
        self.assertIn(dict(partida=1, tabela='*', motivo=ids.OUTRA_PARTIDA), ex)
        self.assertIn(dict(partida=1, tabela='replay', motivo=ids.OUTRA_PARTIDA), ex)
        self.assertIsNone(servidor._dados('rp_1'))
        self.assertEqual(servidor._dados('all_momentos'), [])
        self.assertEqual(servidor._treino()['com_coach'], 0)
        m = rounds.partida(1, None, self.P)
        self.assertEqual(m['rounds'], [])
        self.assertIsNone(replaydata.carrega(self.P, 1))
        self.assertIsNone(synq._deb(self.P, 1))
        self.assertIsNone(estudo._rp(1, self.P))
        self.assertEqual(estudo._tiros(1, self.P), {})
        self.assertIsNone(jogadas_rank._le(1, self.P))


class MesmaPartidaOutroConteudo(Base):
    def test_conteudo_novo_com_a_mesma_data(self):
        v = self.preenche()
        substitui(self.F['deb'], deb_sintetico(1, extra=1, t0=10.5))
        substitui(self.F['rp'], rp_sintetico(1, n_mom=3))
        self.assertEqual(len(servidor._dados('kills_all')), 3)
        self.assertEqual(len(servidor._dados('all_momentos')), 3)
        self.assertEqual([x['t'] for rd in rounds.partida(1, None, self.P)['rounds'] for x in rd['mortes']][:1], [10.5])
        self.assertEqual(len(synq._deb(self.P, 1)['kills_all']), 3)


class ConteudoDireto(Base):
    def test_deb_passado_nunca_vem_do_cache_do_arquivo(self):
        v = self.preenche()
        self.assertEqual(rounds.partida(1, deb_sintetico(2), self.P)['rounds'], [])
        self.assertEqual([x['t'] for rd in rounds.partida(1, deb_sintetico(1, t0=10.5), self.P)['rounds'] for x in rd['mortes']][:1], [10.5])
        # e o conteúdo direto não contamina o cache do arquivo
        self.assertEqual([x['t'] for rd in rounds.partida(1, None, self.P)['rounds'] for x in rd['mortes']][:1], [10.0])
        self.assertEqual(sum(len(rd['mortes']) for rd in rounds.partida(1, None, self.P)['rounds']), v['igl'])
        T = json.load(open(self.F['deb'], encoding='utf8'))
        T['partida'] = 2
        self.assertEqual(synq._canonico(T, 1), [])


class Assinatura(unittest.TestCase):
    def test_muda_com_tamanho_e_origem(self):
        with tempfile.TemporaryDirectory() as d:
            f, g = os.path.join(d, 'a.json'), os.path.join(d, 'b.json')
            open(f, 'w').write('{}')
            a = ids.assinatura(f)
            st = os.stat(f)
            open(f, 'w').write('{"x": 1}')
            os.utime(f, ns=(st.st_atime_ns, st.st_mtime_ns))
            self.assertNotEqual(ids.assinatura(f), a)
            open(g, 'w').write('{"x": 1}')
            os.utime(g, ns=(st.st_atime_ns, st.st_mtime_ns))
            self.assertNotEqual(ids.assinatura(g)[0], ids.assinatura(f)[0])
            self.assertIsNone(ids.assinatura(os.path.join(d, 'nao.json')))
            self.assertIsNone(ids.assinatura(None))


if __name__ == '__main__':
    unittest.main()
