"""Analisa uma demo e guarda tudo o que o painel usa (Replay 2D, placar, jogadas).

Depois disso a demo .dem pode ser apagada: o pacote fica na pasta de dados do programa.
Trabalha com a pasta de dados como diretório atual (rp/ e rp/pro/ ficam dentro dela).
"""
import json
import os
import shutil

import pandas as pd
from . import leitor

from . import momentos, replay, replay_extra, replay_v2
from .recursos import recurso

from .mapdata import MD  # noqa: E402
NOME_MAPA = {'de_dust2': 'Dust2', 'de_mirage': 'Mirage', 'de_inferno': 'Inferno', 'de_nuke': 'Nuke', 'de_ancient': 'Ancient',
             'de_anubis': 'Anubis', 'de_cache': 'Cache', 'de_vertigo': 'Vertigo', 'de_overpass': 'Overpass', 'de_train': 'Train',
             'de_cbble': 'Cobble'}


def num(v):
    if v == '' or v is None:
        return ''
    try:
        f = float(v)
    except ValueError:
        return v
    if f != f:
        return ''
    return int(f) if f == int(f) and 'e' not in str(v).lower() else round(f, 3)


def tab_df(df):
    df = df.fillna('')
    return {'c': list(df.columns), 'v': [[num(x) for x in row] for row in df.astype(str).values.tolist()]}


def info_demo(dem):
    """Mapa, os dois times (nome do clã e jogadores com Steam ID) e o vencedor de cada round."""
    p = leitor.abrir(dem)
    radar = p.parse_header()['map_name']
    fe = p.parse_event('round_freeze_end')
    tk = int(fe.tick.iloc[min(2, len(fe) - 1)])
    t = p.parse_ticks(['team_clan_name', 'team_num', 'name'], ticks=[tk])
    times = {}
    for tn, g in t.groupby('team_num'):
        if int(tn) not in (2, 3):
            continue
        nome = str(g.team_clan_name.iloc[0] or '').strip() or ('Time A' if int(tn) == 2 else 'Time B')
        times[nome] = {'nomes': sorted(str(n).strip() for n in g.name), 'ids': sorted(str(s) for s in g.steamid)}
    re_ = p.parse_event('round_end', other=['total_rounds_played'])
    re_ = re_[re_.winner.isin(['T', 'CT'])]
    venc = {int(r): w for r, w in zip(re_.total_rounds_played, re_.winner)}
    return radar, times, venc


def estatisticas(dem, sid):
    """Números básicos do jogador na partida (para a lista de partidas)."""
    p = leitor.abrir(dem)
    d = p.parse_event('player_death', other=['is_warmup_period'])
    d = d[~d.is_warmup_period.astype(bool)]
    h = p.parse_event('player_hurt', other=['is_warmup_period'])
    h = h[~h.is_warmup_period.astype(bool)]
    s = lambda c: d[c].astype(str) if c in d else pd.Series([''] * len(d))
    k = int(((s('attacker_steamid') == sid) & (s('user_steamid') != sid)).sum())
    de = int((s('user_steamid') == sid).sum())
    a = int((s('assister_steamid') == sid).sum())
    hs = int(((s('attacker_steamid') == sid) & d.headshot.astype(bool)).sum()) if 'headshot' in d else 0
    dano = 0
    if len(h) and 'attacker_steamid' in h:
        hh = h[(h.attacker_steamid.astype(str) == sid) & (h.user_steamid.astype(str) != sid)]
        dano = int(hh.dmg_health.clip(upper=100).sum())
    return dict(kills=k, deaths=de, assists=a, hs=hs, dano=dano)


def coach(dem, sid, pref):
    """Roda a análise do Coach e devolve as tabelas replay_momentos, replay_resumo e replay_prob."""
    momentos.ME = sid
    momentos.run(dem, pref)
    out = {}
    for s in ('momentos', 'resumo', 'prob'):
        p = f'{pref}_{s}.csv'
        out['replay_' + s] = pd.read_csv(p, dtype=str, keep_default_na=False) if os.path.exists(p) and os.path.getsize(p) > 2 else pd.DataFrame(columns=['r'])
    return out


def ler_json(caminho):
    """Lê um pacote; os gravados pela versão 0.1.4 usavam a codificação do Windows (cp1252) e são convertidos para UTF-8."""
    with open(caminho, 'rb') as f:
        b = f.read()
    try:
        return json.loads(b.decode('utf-8'))
    except UnicodeDecodeError:
        d = json.loads(b.decode('cp1252', errors='replace'))
        json.dump(d, open(caminho, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
        return d


def completa_coach(dem, k, sid):
    """Acrescenta o Coach a uma partida já analisada (sem refazer o Replay 2D)."""
    destino = f'rp/rp_{k}.json'
    d = ler_json(destino)
    os.makedirs('rp/tmp', exist_ok=True)
    try:
        for n, df in coach(dem, sid, f'rp/tmp/c{k}').items():
            d['tabelas'][n] = tab_df(df)
    finally:
        shutil.rmtree('rp/tmp', ignore_errors=True)
    json.dump(d, open(destino, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    return sum(len(d['tabelas'][n]['v']) for n in ('replay_momentos', 'replay_resumo'))


def analisa(dem, k, sid=None, pro=False, evento=''):
    """Gera rp/rp_<k>.json (ou rp/pro/compacto_<k>.json) e devolve a linha da partida."""
    radar, times, venc = info_demo(dem)
    if radar not in MD:  # mapa novo (ex.: Poseidon): o programa desenha o radar pela própria demo
        from . import mapa_novo
        mapa_novo.cria(dem, radar)
    pasta = 'rp/pro' if pro else 'rp/tmp'
    os.makedirs(pasta, exist_ok=True)
    pref = f'{pasta}/p{k}'
    replay.ME = sid or ''
    replay.main(dem, pref)
    replay_extra.main(dem, pref)
    replay_v2.main(dem, pref)
    json.dump({str(r): w for r, w in venc.items()}, open(f'{pasta}/vencedores_{k}.json', 'w', encoding='utf-8'))
    # time em foco: o do jogador (pelo Steam ID); numa demo profissional, o primeiro time
    nomes = list(times)
    foco = next((t for t in nomes if sid and sid in times[t]['ids']), None)
    eu_presente = foco is not None
    if not foco:
        foco = nomes[0]
    adv = next(t for t in nomes if t != foco)
    jg = pd.read_csv(pref + '_jogadores.csv')
    jg['nome'] = jg.nome.astype(str).str.strip()
    if not eu_presente:
        jg['eu'] = False
    fr = pd.read_csv(pref + '_frames.csv')
    ps_foco = set(jg[jg.nome.isin(times[foco]['nomes'])].p)
    lado = fr[fr.p.isin(ps_foco)].groupby('r').tm.first()
    rounds = pd.DataFrame({'r': lado.index, 'side': ['T' if t == 2 else 'CT' for t in lado.values],
                           'won': [str(venc.get(r) == ('T' if t == 2 else 'CT')) for r, t in zip(lado.index, lado.values)]})
    T = {}
    for s in ['eventos', 'jogadores', 'tiros', 'util', 'cegueira', 'traj', 'estado']:
        T['replay_' + s] = pd.read_csv(f'{pref}_{s}.csv', dtype=str, keep_default_na=False)
    T['replay_jogadores'] = jg[['p', 'nome', 'eu']].astype(str)
    if not eu_presente and 'eu' in T['replay_eventos']:
        T['replay_eventos']['eu'] = 'False'
    T['replay_rounds'] = rounds.astype(str)
    for s in ('momentos', 'resumo', 'prob'):
        T['replay_' + s] = pd.DataFrame(columns=['r'])
    if eu_presente:  # Coach: momentos-chave, veredito de cada round e chance de vitória
        try:
            T.update(coach(dem, sid, pref))
        except Exception as e:
            print('coach: falhou', e)
    for c in ['r', 'p', 'tm', 'x', 'y', 'yaw', 'hp']:
        fr[c] = pd.to_numeric(fr[c]).round().astype(int)
    tem_z = 'z' in fr.columns   # demos novas: altura opcional no índice 9 dos quadros (None quando morto/indisponível)
    if tem_z:
        fr['z'] = pd.to_numeric(fr['z'], errors='coerce')
    quadros = []
    for (r, pp), g in fr.sort_values(['r', 'p', 't']).groupby(['r', 'p'], sort=False):
        ts = g.t.values
        ini = 0
        for i in range(1, len(ts) + 1):
            if i == len(ts) or abs(ts[i] - ts[i - 1] - 0.25) > 1e-6 or g.tm.values[i] != g.tm.values[ini]:
                s = g.iloc[ini:i]
                q = [int(r), int(pp), int(s.tm.iloc[0]), round(float(s.t.iloc[0]), 2), 0.25,
                     s.x.tolist(), s.y.tolist(), s.yaw.tolist(), s.hp.tolist()]
                if tem_z:
                    q.append([None if pd.isna(z) else int(z) for z in s.z.tolist()])
                quadros.append(q)
                ini = i
    es = T['replay_estado']
    cols = [c for c in es.columns if c != 't']
    es = es.assign(_r=pd.to_numeric(es.r), _p=pd.to_numeric(es.p)).sort_values(['_r', '_p'], kind='stable')
    es['_k'] = es[cols].astype(str).agg('|'.join, axis=1)
    es = es[es._k != es.groupby(['_r', '_p'])._k.shift()].drop(columns=['_k', '_r', '_p'])
    T['replay_estado'] = es
    v = sum(1 for x in rounds.won if x == 'True')
    d = len(rounds) - v
    mapa = NOME_MAPA.get(radar, radar.replace('de_', '').capitalize())
    titulo = f'{foco} x {adv}' + (f' · {evento}' if evento else '')
    out = {'partida': k, 'mapa': mapa, 'radar': radar, 'escala': MD[radar]['scale'], 'v': 2, 'placar': f'{v}-{d}',
           'quadros': quadros, 'tabelas': {n: tab_df(dd) for n, dd in T.items()}}
    if pro:
        out.update(pro=True, times={'foco': foco, 'adv': adv}, titulo=titulo)
        destino = f'rp/pro/compacto_{k}.json'
    else:
        destino = f'rp/rp_{k}.json'
    json.dump(out, open(destino, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    if not pro:
        shutil.rmtree('rp/tmp', ignore_errors=True)  # os arquivos intermediários só servem para montar o pacote
    linha = dict(partida=k, mapa=mapa, radar=radar, placar=f'{v}-{d}', rounds=len(rounds),
                 resultado='Vitória' if v > d else 'Derrota' if v < d else 'Empate',
                 times={t: times[t]['nomes'] for t in nomes}, foco=foco, adv=adv, titulo=titulo, evento=evento)
    if sid and eu_presente and not pro:
        e = estatisticas(dem, sid)
        linha.update(e)
        linha['adr'] = round(e['dano'] / max(1, len(rounds)), 1)
        linha['kd'] = round(e['kills'] / max(1, e['deaths']), 2)
        linha['hs_pct'] = round(100 * e['hs'] / max(1, e['kills']), 1)
    return linha
