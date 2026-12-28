"""P2 etapa 3.1 — a identidade de evento que a Central devolve é a do kills_all servido (servidor._deb), não uma
reconstruída: com e sem o campo `partida` nas tabelas (partidas antigas). Perfil sintético; e, com CS2_DADOS_REAIS
apontando para uma CÓPIA dos dados, as partidas reais também.

Para cada morte de cada jogador selecionável, o `id_evento` e o estado de troca da Central são comparados com os da
linha servida (mesma partida, round, tempo e vítima): `troca_verificavel` (estado) e `trocado`/`vingada_sem_par`
(marca estatística)."""
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import synq_fixture as F  # noqa: E402
from app import servidor, synq  # noqa: E402

MAPA = synq.ESTADO_CENTRAL


def servido(pasta, ks):
    """kills_all como o servidor o entrega, para os arquivos deb_<k> da pasta."""
    servidor._CACHE_DEB.clear()
    pd0, pt0 = servidor.config.pasta_dados, servidor.analisador.partidas
    servidor.config.pasta_dados = lambda: pasta
    servidor.analisador.partidas = lambda: [dict(partida=k) for k in ks]
    try:
        return servidor._deb('kills_all')
    finally:
        servidor.config.pasta_dados, servidor.analisador.partidas = pd0, pt0
        servidor._CACHE_DEB.clear()


def compara(tc, pasta, ix, meu, ks):
    sv = servido(pasta, ks)
    idx = {}
    for x in sv:
        idx.setdefault((int(x['partida']), int(x['r']), float(x['t']), x['v']), []).append(x)
    n = 0
    for k in ks:
        c = synq.central(ix, pasta, meu, k=k)
        if c.get('partida') is None or c['partida'].get('id') != k:
            continue
        T = synq._deb(pasta, k)
        js = synq.jogadores(T, next((d.get('linha') for d in ix['demos'].values() if int(d.get('k', -1)) == k), {}), meu)
        for j in js:
            if not synq.selecionavel(j):
                continue
            for rd in synq.rounds_do_jogador(T, js, j['id'], k) or []:
                for e in rd['eventos']:
                    if e['tipo'] != 'morte':
                        continue
                    xs = idx.get((k, rd['r'], float(e['t']), e['vitima'])) or []
                    tc.assertEqual(len(xs), 1, (k, rd['r'], e['t']))
                    x = xs[0]
                    tc.assertEqual(e['id_evento'], x['id_evento'], (k, rd['r'], e['t']))
                    tc.assertEqual(e['troca_estado'], MAPA[x['troca_verificavel']], (x['id_evento'], x['troca_verificavel']))
                    est = 'trocada' if x['trocado'] else 'vingada_sem_par' if x['vingada_sem_par'] else 'nao_trocada'
                    tc.assertEqual(e['troca_estatistica'], est, x['id_evento'])
                    n += 1
    return n


class Identidade(unittest.TestCase):
    def monta(self, sem_partida):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        pasta = F.monta(tmp.name)
        if sem_partida:
            for k in (1, 2):
                p = os.path.join(pasta, 'rp', f'deb_{k}.json')
                d = json.load(open(p, encoding='utf8'))
                for t in ('kills_all', 'placar'):
                    c = d[t]['c']
                    if 'partida' in c:
                        i = c.index('partida')
                        d[t] = dict(c=c[:i] + c[i + 1:], v=[v[:i] + v[i + 1:] for v in d[t]['v']])
                json.dump(d, open(p, 'w', encoding='utf8'))
        ix = json.load(open(os.path.join(pasta, 'indice.json'), encoding='utf8'))
        return pasta, ix

    def test_com_campo_partida(self):
        pasta, ix = self.monta(False)
        self.assertGreater(compara(self, pasta, ix, F.EU, (1, 2)), 3)

    def test_partidas_antigas_sem_campo_partida(self):
        pasta, ix = self.monta(True)
        sv = servido(pasta, (1, 2))
        self.assertTrue(all(isinstance(x['partida'], int) and x['id_evento'].startswith(f"{x['partida']}:") for x in sv))
        self.assertEqual({x['partida'] for x in sv}, {1, 2})   # antes: tudo na partida 0, rounds de jogos diferentes juntos
        self.assertGreater(compara(self, pasta, ix, F.EU, (1, 2)), 3)

    def test_tempos_invalidos_mesma_leitura_no_servidor_e_na_central(self):
        # CR 3.1: texto 'inf'/'nan'/'1_0', booleano e NaN são tempo inválido nos dois lados (antes o servidor lia
        # True como 1,0 e '1_0' como 10,0 e a Central não: ordens e id_evento diferentes)
        for sem_partida in (False, True):
            with self.subTest(sem_partida=sem_partida):
                pasta, ix = self.monta(sem_partida)
                p = os.path.join(pasta, 'rp', 'deb_1.json')
                d = json.load(open(p, encoding='utf8'))
                K = d['kills_all']
                for t, a, v in (('inf', 'Rival 2', 'Aliado 3'), (True, 'Aliado 2', 'Rival 2'), ('1_0', 'Rival 1', 'Aliado 4'), (float('nan'), 'Aliado 3', 'Rival 3')):
                    K['v'].append([1 if c == 'partida' else dict(r=4, t=t, a=a, v=v, valida=True).get(c) for c in K['c']])
                K['v'].append([1 if c == 'partida' else dict(r=4, t=12.0, a='Rival 1', v='Você', valida=True).get(c) for c in K['c']])
                json.dump(d, open(p, 'w', encoding='utf8'))
                self.assertGreater(compara(self, pasta, ix, F.EU, (1, 2)), 3)

    @unittest.skipUnless(os.environ.get('CS2_DADOS_REAIS'), 'defina CS2_DADOS_REAIS com uma CÓPIA dos dados')
    def test_dados_reais(self):
        pasta = os.environ['CS2_DADOS_REAIS']
        ix = json.load(open(os.path.join(pasta, 'indice.json'), encoding='utf8'))
        cfg = json.load(open(os.path.join(pasta, 'config.json'), encoding='utf8'))
        ks = sorted(int(d['k']) for d in ix['demos'].values() if d.get('k') is not None and os.path.exists(os.path.join(pasta, 'rp', f"deb_{d['k']}.json")))
        n = compara(self, pasta, ix, cfg['steam_id'], ks)
        print(f'\n  dados reais: {n} mortes comparadas com o kills_all servido')
        self.assertGreater(n, 2000)


if __name__ == '__main__':
    unittest.main()
