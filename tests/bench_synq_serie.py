"""Tempo de resposta da Central SYNQ com 10, 100 e 500 partidas SINTÉTICAS (não roda no CI).

Cada partida: 24 rounds (troca de lado no 13), 10 jogadores, ~7 abates por round e uma tabela de enchimento para o
deb_<k>.json ficar perto do tamanho real (~800 KB). Mede a Central chamada direto (sem HTTP):
- sem cache: limpa os caches antes de cada chamada (equivale à referência ajustes-12.patch, que relê tudo);
- fria: primeira chamada com cache vazio; morna: trocar lado, jogador e partida; depois de mudar 1 arquivo.
Uso: python tests/bench_synq_serie.py [10 100 500]
"""
import json
import os
import random
import statistics
import sys
import tempfile
import time

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from app import synq  # noqa: E402

EU = '76561190000000001'
NOMES = ['Você', 'A2', 'A3', 'A4', 'A5', 'R1', 'R2', 'R3', 'R4', 'R5']
SIDS = [EU] + [f'7656119000000{i:04d}' for i in range(2, 11)]


def tab(cols, rows):
    return {'c': cols, 'v': [[r.get(c, '') for c in cols] for r in rows]}


def deb(k, rnd):
    rounds, kills = [], []
    for r in range(1, 25):
        lado = 'CT' if r <= 12 else 'TR'
        g = rnd.random() < 0.5
        rounds.append(dict(partida=k, r=r, lado=lado, ganhou=g, motivo='ct_killed' if g else 't_killed', t_fim=round(rnd.uniform(40, 114), 2), plant=''))
        vivos = list(range(10))
        t = rnd.uniform(5, 20)
        for _ in range(rnd.randint(4, 9)):
            a, v = rnd.sample(vivos, 2)
            if (a < 5) == (v < 5):
                continue
            vivos.remove(v)
            t += rnd.uniform(0.3, 8)
            kills.append(dict(partida=k, r=r, t=round(t, 2), a=NOMES[a], v=NOMES[v], valida=True))
            if len(vivos) < 3:
                break
    placar = [dict(partida=k, steamid=SIDS[i], nome=NOMES[i], eu=i == 0, time='meu' if i < 5 else 'inimigo',
                   kills=sum(1 for x in kills if x['a'] == NOMES[i]), deaths=sum(1 for x in kills if x['v'] == NOMES[i])) for i in range(10)]
    enche = [[rnd.random() for _ in range(12)] for _ in range(2600)]   # ~800 KB como num deb real
    return {'placar': tab(['partida', 'steamid', 'nome', 'eu', 'time', 'kills', 'deaths'], placar),
            'rounds_deb': tab(['partida', 'r', 'lado', 'ganhou', 'motivo', 't_fim', 'plant'], rounds),
            'kills_all': tab(['partida', 'r', 't', 'a', 'v', 'valida'], kills),
            'enchimento': {'c': [f'c{i}' for i in range(12)], 'v': enche}}


def perfil(base, n):
    pasta = os.path.join(base, 'AnalisadorCS2')
    os.makedirs(os.path.join(pasta, 'rp'))
    rnd = random.Random(n)
    demos = {}
    for k in range(1, n + 1):
        with open(os.path.join(pasta, 'rp', f'deb_{k}.json'), 'w', encoding='utf8') as f:
            json.dump(deb(k, rnd), f)
        demos[f'd{k}'] = dict(k=k, estado='ok', linha=dict(partida=k, mapa='Mirage', radar='de_mirage', data='01/12', ano=2026, ts=1000 + k, placar='13-11'))
    return pasta, {'demos': demos}


def mede(f, rep=3):
    ts = []
    for _ in range(rep):
        t = time.perf_counter()
        f()
        ts.append(time.perf_counter() - t)
    return statistics.median(ts)


def limpa():
    synq._RESUMOS.clear()
    synq._LIDOS.clear()


def roda(n):
    with tempfile.TemporaryDirectory() as base:
        pasta, ix = perfil(base, n)
        tam = statistics.mean(os.path.getsize(os.path.join(pasta, 'rp', f)) for f in os.listdir(os.path.join(pasta, 'rp')))
        limpa()
        sem = mede(lambda: (limpa(), synq.central(ix, pasta, EU, k=n)))
        limpa()
        t = time.perf_counter()
        c = synq.central(ix, pasta, EU, k=n)
        fria = time.perf_counter() - t
        assert len(c['evolucao']) == n, (len(c['evolucao']), n)
        lado = mede(lambda: synq.central(ix, pasta, EU, k=n, lado='CT'))
        jog = mede(lambda: synq.central(ix, pasta, EU, k=n, sid=SIDS[7]))
        outra = mede(lambda: synq.central(ix, pasta, EU, k=1))
        f = os.path.join(pasta, 'rp', f'deb_{n // 2 or 1}.json')
        st = os.stat(f)
        os.utime(f, ns=(st.st_atime_ns, st.st_mtime_ns + 1_000_000))
        t = time.perf_counter()
        synq.central(ix, pasta, EU, k=n)
        mudou = time.perf_counter() - t
        print(f'{n:>4} partidas (deb ~{tam / 1024:.0f} KB): sem cache {sem * 1000:7.0f} ms | fria {fria * 1000:7.0f} ms | '
              f'lado {lado * 1000:5.0f} ms | jogador {jog * 1000:5.0f} ms | outra partida {outra * 1000:5.0f} ms | 1 arquivo mudou {mudou * 1000:5.0f} ms')


if __name__ == '__main__':
    for n in [int(x) for x in sys.argv[1:]] or [10, 100, 500]:
        roda(n)
