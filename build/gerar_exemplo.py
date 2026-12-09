"""Gera a partida de exemplo (build/exemplo) a partir de uma partida já analisada, com nomes e Steam IDs trocados.

Uso: python build/gerar_exemplo.py <pasta de dados> <k da partida>
"""
import json
import os
import re
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
K_NOVO = 9001


def main(pasta, k):
    ix = json.load(open(os.path.join(pasta, 'indice.json'), encoding='utf-8'))
    ent = next(v for v in ix['demos'].values() if str(v['k']) == str(k))
    rp = json.load(open(os.path.join(pasta, 'rp', f'rp_{k}.json'), encoding='utf-8'))
    deb = json.load(open(os.path.join(pasta, 'rp', f'deb_{k}.json'), encoding='utf-8'))
    jog = rp['tabelas']['replay_jogadores']['v']
    eu = next(v[1] for v in jog if str(v[2]) == 'True')
    times = ent['linha']['times']
    meu_t = next(t for t, ns in times.items() if eu in ns)
    nomes = {eu: 'Jogador'}
    a = r = 0
    for v in jog:
        n = v[1]
        if n == eu:
            continue
        if n in times.get(meu_t, []):
            a += 1
            nomes[n] = f'Aliado {a}'
        else:
            r += 1
            nomes[n] = f'Rival {r}'
    ordem = sorted(nomes, key=len, reverse=True)
    sids = {}

    def troca_txt(s):
        for n in ordem:
            if n in s:
                s = s.replace(n, nomes[n])
        s = re.sub(r'7656\d{13}', lambda m: sids.setdefault(m.group(0), f'7656119000000{len(sids) + 1:04d}'), s)
        s = re.sub(rf'\bL{k}\.', f'L{K_NOVO}.', s)
        return s

    def anda(o):
        if isinstance(o, dict):
            return {troca_txt(kk) if isinstance(kk, str) else kk: (K_NOVO if kk in ('partida', 'k') and str(vv) == str(k) else anda(vv)) for kk, vv in o.items()}
        if isinstance(o, list):
            return [anda(x) for x in o]
        if isinstance(o, str):
            return troca_txt(o)
        return o

    rp, deb, ent = anda(rp), anda(deb), anda(ent)
    ent['linha']['arquivo'] = 'exemplo.dem'
    ent['linha']['exemplo'] = True
    ent['exemplo'] = True
    ent['k'] = K_NOVO
    for nome, obj in [('rp.json', rp), ('deb.json', deb), ('entrada.json', ent)]:
        json.dump(obj, open(os.path.join(AQUI, 'exemplo', nome), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print('ok', nomes, len(sids))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
