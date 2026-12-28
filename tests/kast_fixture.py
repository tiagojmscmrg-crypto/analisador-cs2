"""Perfil SINTÉTICO para exercitar o KAST pelo caminho real do servidor (indice.json, rp/deb_<k>.json, rp/rp_<k>.json).

perfil(base, partidas) grava o perfil em <base>/AnalisadorCS2; cada partida é dict(k, deb={tabela: linhas}, rp=None,
linha={campos do índice}). dados(base, nome) lê pelo servidor (servidor._dados), com LOCALAPPDATA = base.
Nenhum dado real: nomes e SteamIDs inventados (76561190000000xxx)."""
import json
import os
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, RAIZ)


def sid(i):
    return f'7656119000000{i:04d}'


def jogadores(nomes_meu, nomes_adv, eu=None, k=1, rounds=None):
    """Linhas do placar: o primeiro do meu time é o dono (eu) se `eu` não for dado."""
    eu = eu or nomes_meu[0]
    out = []
    for i, n in enumerate(list(nomes_meu) + list(nomes_adv)):
        p = dict(partida=k, steamid=sid(i + 1), nome=n, eu=n == eu, time='meu' if n in nomes_meu else 'inimigo', kast=0, kast_pct=0, ini_cegados=0)
        if rounds is not None:
            p['rounds'] = rounds
        out.append(p)
    return out


def notas(placar, rounds, detalhe='', k=1):
    return [dict(partida=k, round=r, steamid=p['steamid'], nome=p['nome'], eu=p['eu'], detalhe=detalhe) for r in rounds for p in placar]


def perfil(base, partidas):
    from app.versao import DEB
    pasta = os.path.join(base, 'AnalisadorCS2')
    os.makedirs(os.path.join(pasta, 'rp'), exist_ok=True)
    demos = {}
    for i, p in enumerate(partidas):
        k = p['k']
        json.dump(p['deb'], open(os.path.join(pasta, 'rp', f'deb_{k}.json'), 'w', encoding='utf8'))
        if p.get('rp') is not None:
            json.dump(p['rp'], open(os.path.join(pasta, 'rp', f'rp_{k}.json'), 'w', encoding='utf8'))
        linha = dict(partida=k, mapa='Mirage', radar='de_mirage', placar='13-9', rounds=2, resultado='Vitória', data=f'0{i + 1}/12', ano=2026,
                     ts=1767225600 + 86400 * i, kast_rounds=1, kills=1, deaths=1, dano=100, adr=50, hs=0)
        linha.update(p.get('linha') or {})
        demos[f'sintetica-{k}'] = dict(k=k, pro=False, motor=1, estado='ok', deb=DEB, linha=linha)
    json.dump({'demos': demos}, open(os.path.join(pasta, 'indice.json'), 'w', encoding='utf8'))
    json.dump({'steam_id': sid(1)}, open(os.path.join(pasta, 'config.json'), 'w', encoding='utf8'))
    return pasta


def dados(base, nome):
    """Conjunto servido (o mesmo de /api/dados/<nome>), lido pelo servidor com o perfil de `base`."""
    from app import servidor
    os.environ['LOCALAPPDATA'] = base
    servidor._CACHE_DEB.clear()
    for c in ('_CACHE', '_CACHE_DADOS'):
        if isinstance(getattr(servidor, c, None), dict):
            getattr(servidor, c).clear()
    return json.loads(json.dumps(servidor._dados(nome), default=str))
