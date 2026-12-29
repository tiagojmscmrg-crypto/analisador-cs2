"""Tudo o que precisa ler a demo de novo para as telas de partida: placar dos 10, nota por round, economia,
conselho de compra, granadas (efeito completo e lineups), mira, causa de cada morte, duelos por zona,
avistamento e trajetórias dos lances. Cada parte roda separada: se uma falhar, as outras continuam.
"""
import json
import math
import re
import traceback

import numpy as np
import pandas as pd

from . import efeito_gran as EG
from . import flash_efeito as FE
from . import troca as TC
from . import lugares
from .recursos import recurso
from .winprob import rounds_of

TR = 64
from .mapdata import MD  # noqa: E402
MAPA = {'de_dust2': 'Dust2', 'de_inferno': 'Inferno', 'de_cache': 'Cache', 'de_ancient': 'Ancient', 'de_nuke': 'Nuke',
        'de_mirage': 'Mirage', 'de_anubis': 'Anubis', 'de_overpass': 'Overpass', 'de_train': 'Train', 'de_vertigo': 'Vertigo'}



EQUIPES = (2, 3)   # team_num do CS2: 2 = TR, 3 = CT (0 e 1: sem time ou espectador)


def rotulo_equipes(a, b):
    """'meu', 'inimigo' ou 'desconhecido' para os team_num de um jogador (a) e do dono dos dados (b), lidos no mesmo
    instante. Sem os dois times conhecidos, a equipe fica desconhecida: nunca vira adversário (nem colega) por omissão."""
    def num(v):   # team_num exato (int ou numpy); booleano, fração, texto ou ausente: desconhecido
        if isinstance(v, bool):
            return None
        try:
            f = float(v)
        except (TypeError, ValueError):
            return None
        return int(f) if f.is_integer() else None
    a, b = num(a), num(b)
    if a not in EQUIPES or b not in EQUIPES:
        return 'desconhecido'
    return 'meu' if a == b else 'inimigo'


def rotulo_time(team, rounds, sid, me):
    """Equipe do jogador no placar: compara com a do dono dos dados no round MAIS RECENTE em que as duas são conhecidas
    (um jogador que saiu antes do último round continua com a equipe certa); sem nenhum, 'desconhecido'."""
    for r in reversed(list(rounds)):
        e = rotulo_equipes(team.get((r, sid)), team.get((r, me)))
        if e != 'desconhecido':
            return e
    return 'desconhecido'


def s(x):
    return '' if x is None or (isinstance(x, float) and math.isnan(x)) or (not isinstance(x, (list, tuple, np.ndarray)) and pd.isna(x)) else str(x)


def nowarm(df):
    return df[~df['is_warmup_period'].astype(bool)].copy() if 'is_warmup_period' in df else df


class Ctx:
    def __init__(self, dem, k, sid, d):
        from . import leitor
        self.p = leitor.abrir(dem)
        self.k = k
        self.ME = str(sid)
        self.d = d  # pacote do replay (rp_<k>.json)
        self.mp = self.p.parse_header()['map_name']
        self.m = MD[self.mp]
        self.mapa = MAPA.get(self.mp, d.get('mapa', self.mp))
        self.R = rounds_of(self.p)
        self.t0 = {x['r']: x['t0'] for x in self.R}

    def px(self, x, y):
        m = self.m
        return round((x - m['pos_x']) / m['scale'], 1), round((m['pos_y'] - y) / m['scale'], 1)

    def lugar(self, x, y):
        try:
            return lugares.nome(self.mp, x, y) or ''
        except Exception:
            return ''

    def rnd(self, t, antes=15):
        return next((x for x in self.R if x['t0'] - antes * TR <= t <= x['t1']), None)


# ---------------------------------------------------------------- placar e nota por round
VAL = {'Flashbang': 200, 'Smoke Grenade': 300, 'High Explosive Grenade': 300, 'Molotov': 400, 'Incendiary Grenade': 500, 'Decoy Grenade': 50}
NADE = {'flashbang': 'flashes', 'hegrenade': 'hes', 'smokegrenade': 'smokes', 'molotov': 'molotovs', 'incgrenade': 'molotovs'}


def placar(c):
    p, ME, partida = c.p, c.ME, c.k
    TRADE = 5 * TR
    fe = nowarm(p.parse_event('round_freeze_end', other=['total_rounds_played', 'is_warmup_period'])).drop_duplicates('total_rounds_played', keep='last')
    fe_tick = dict(zip(fe['total_rounds_played'].astype(int) + 1, fe['tick'].astype(int)))
    winner = {x['r']: (2 if x['win'] == 'T' else 3) for x in c.R}
    rounds = sorted(r for r in fe_tick if r in winner)
    st = p.parse_ticks(['team_num', 'name'], ticks=[fe_tick[r] for r in rounds])
    st['steamid'] = st['steamid'].astype(str)
    st = st[st['team_num'].isin([2, 3])]
    t2r = {fe_tick[r]: r for r in rounds}
    st['round'] = st['tick'].map(t2r)
    team = {(r, sid): int(t) for r, sid, t in zip(st['round'], st['steamid'], st['team_num'])}
    nome = dict(zip(st['steamid'], st['name']))
    if not any(sid == ME for (_, sid) in team):
        return {}
    de = nowarm(p.parse_event('player_death', player=['team_num'], other=['total_rounds_played', 'is_warmup_period']))
    hu = nowarm(p.parse_event('player_hurt', player=['team_num'], other=['total_rounds_played', 'is_warmup_period']))
    for df in (de, hu):
        for col in ('attacker_steamid', 'user_steamid', 'assister_steamid'):
            if col in df:
                df[col] = df[col].map(s)
        df['round'] = df['total_rounds_played'].astype(int) + 1
    bl = nowarm(p.parse_event('player_blind', player=['team_num'], other=['total_rounds_played', 'is_warmup_period']))
    bl['attacker_steamid'] = bl['attacker_steamid'].map(s)
    bl['user_steamid'] = bl['user_steamid'].map(s)
    bl['round'] = bl['total_rounds_played'].astype(int) + 1
    wf = nowarm(p.parse_event('weapon_fire', other=['total_rounds_played', 'is_warmup_period']))
    wf['user_steamid'] = wf['user_steamid'].map(s)
    wf['round'] = wf['total_rounds_played'].astype(int) + 1
    wf['w'] = wf['weapon'].str.replace('weapon_', '', regex=False)
    inv = {}
    dt = sorted(set(de['tick'].astype(int)))
    if dt:
        iv = p.parse_ticks(['inventory'], ticks=[t - 1 for t in dt])
        for t, sid, items in zip(iv['tick'], iv['steamid'].astype(str), iv['inventory']):
            inv[(int(t) + 1, sid)] = int(sum(VAL.get(i, 0) for i in (items if items is not None else [])))
    players = sorted({sid for (_, sid) in team})
    A = {sid: dict(partida=partida, steamid=sid, nome=nome.get(sid, sid), eu=sid == ME,
                   time=rotulo_time(team, rounds, sid, ME),
                   rounds=0, kills=0, assists=0, deaths=0, hs=0, dano=0, kast=0, k2=0, k3=0, k4=0, k5=0,
                   abert_k=0, abert_d=0, trade_k=0, trocado=0, flash_assist=0, ini_cegados=0, ali_cegados=0,
                   tempo_cego_ini=0.0, tempo_cego_ali=0.0, he_dano=0, molotov_dano=0, flashes=0, hes=0, smokes=0,
                   molotovs=0, util_perdida=0, clutch_v=0, clutch_t=0, nota_soma=0.0) for sid in players}
    RR = []
    for r in rounds:
        vivos = sorted({sid for (rr, sid) in team if rr == r})  # ordem fixa: o resultado não pode depender da ordem de um set
        for sid in vivos:
            A[sid]['rounds'] += 1
        rd = de[de['round'] == r].sort_values('tick')
        rh = hu[hu['round'] == r].sort_values('tick')
        rb = bl[bl['round'] == r]
        rw = wf[wf['round'] == r]
        P = {sid: dict(k=0, a=0, d=0, dano=0, ab=0, tk=0, tr=0, fa=0, cl=0, morto_tick=None, assassino=None) for sid in vivos}
        hp = {sid: 100 for sid in vivos}
        for h in rh.itertuples():
            u, a = h.user_steamid, h.attacker_steamid
            real = min(int(h.dmg_health), hp.get(u, 100))
            hp[u] = max(0, hp.get(u, 100) - int(h.dmg_health))
            if a in P and u in vivos and team.get((r, a)) != team.get((r, u)):
                P[a]['dano'] += real
                A[a]['dano'] += real
                if h.weapon == 'hegrenade':
                    A[a]['he_dano'] += real
                if h.weapon in ('inferno', 'molotov', 'incgrenade'):
                    A[a]['molotov_dano'] += real
        primeiro = True
        vivo = set(vivos)
        clutch = {}
        for d in rd.itertuples():
            a, u, asst, tk = d.attacker_steamid, d.user_steamid, d.assister_steamid, int(d.tick)
            # adversários só com os dois times conhecidos no round: equipe desconhecida não vira adversário
            inimigos = a in P and u in P and rotulo_equipes(team.get((r, a)), team.get((r, u))) == 'inimigo'
            if inimigos:
                P[a]['k'] += 1
                A[a]['kills'] += 1
                A[a]['hs'] += int(bool(d.headshot))
                if primeiro:
                    P[a]['ab'] += 1
                    P[u]['ab'] -= 1
                    A[a]['abert_k'] += 1
                    A[u]['abert_d'] += 1
                # troca: credita a morte mais recente do colega por esse inimigo (antes dependia da ordem de um set)
                for sid, x in sorted(P.items(), key=lambda kv: -(kv[1]['morto_tick'] or -1)):
                    if x['assassino'] == u and x['morto_tick'] is not None and tk - x['morto_tick'] <= TRADE \
                            and team.get((r, sid)) == team.get((r, a)) and not x['tr']:
                        x['tr'] = 1
                        A[sid]['trocado'] += 1
                        P[a]['tk'] += 1
                        A[a]['trade_k'] += 1
                        break
            if primeiro and inimigos:
                primeiro = False
            if asst in P and asst != a and u in P and team.get((r, asst)) != team.get((r, u)):
                P[asst]['a'] += 1
                A[asst]['assists'] += 1
                if bool(getattr(d, 'assistedflash', False)):
                    P[asst]['fa'] += 1
                    A[asst]['flash_assist'] += 1
            if u in P:
                P[u]['d'] = 1
                P[u]['morto_tick'] = tk
                P[u]['assassino'] = a
                A[u]['deaths'] += 1
                A[u]['util_perdida'] += inv.get((tk, u), 0)
            vivo.discard(u)
            for tn in (2, 3):
                meus = [x for x in sorted(vivo) if team.get((r, x)) == tn]
                outros = [x for x in sorted(vivo) if team.get((r, x)) != tn]
                if len(meus) == 1 and outros and meus[0] not in clutch:
                    clutch[meus[0]] = len(outros)
        for sid, n in clutch.items():
            A[sid]['clutch_t'] += 1
            if winner[r] == team.get((r, sid)):
                A[sid]['clutch_v'] += 1
                P[sid]['cl'] = n
        for b in rb.itertuples():
            a, u, dur = b.attacker_steamid, b.user_steamid, float(b.blind_duration)
            if a not in A or u == a or u not in vivos:
                continue
            if team.get((r, a)) != team.get((r, u)):
                if dur > 1:
                    A[a]['ini_cegados'] += 1
                A[a]['tempo_cego_ini'] += dur
            else:
                if dur > 1:
                    A[a]['ali_cegados'] += 1
                A[a]['tempo_cego_ali'] += dur
        for w, sid in zip(rw['w'], rw['user_steamid']):
            if w in NADE and sid in A:
                A[sid][NADE[w]] += 1
        for sid, x in P.items():
            sobreviveu = not x['d']
            ganhou = winner[r] == team.get((r, sid))
            A[sid]['kast'] += int(bool(x['k'] or x['a'] or sobreviveu or x['tr']))
            if x['k'] >= 2:
                A[sid][f"k{min(x['k'], 5)}"] += 1
            comp = []
            pts = [0.0]

            def add(v, t):
                if v:
                    pts[0] += v
                    comp.append(f"{'+' if v > 0 else ''}{v:g} {t}")
            add(10 * x['k'], f"{x['k']} kill" + ('s' if x['k'] > 1 else ''))
            add(round(0.06 * x['dano'], 1), f"{x['dano']} de dano")
            add(3 * x['a'], 'assistência' + ('s' if x['a'] > 1 else ''))
            add(3 * x['fa'], 'flash assist')
            add(6 if x['ab'] > 0 else (-6 if x['ab'] < 0 else 0), 'abertura vencida' if x['ab'] > 0 else 'abertura perdida')
            add(3 * x['tk'], 'troca de morte')
            add(-8 if x['d'] and not x['tr'] else (-4 if x['d'] else 0), 'morte sem troca' if not x['tr'] else 'morte trocada')
            add(4 if sobreviveu and ganhou else 0, 'sobreviveu na vitória')
            add(8 * x['cl'] if x['cl'] else 0, f"clutch 1v{x['cl']}")
            A[sid]['nota_soma'] += pts[0]
            RR.append(dict(partida=partida, round=r, steamid=sid, nome=A[sid]['nome'], eu=sid == ME,
                           meu_time={'meu': True, 'inimigo': False}.get(rotulo_equipes(team.get((r, sid)), team.get((r, ME)))),
                           lado={2: 'TR', 3: 'CT'}.get(team.get((r, sid))),
                           ganhou=ganhou, kills=x['k'], dano=x['dano'], morreu=bool(x['d']), nota=round(pts[0], 1), detalhe='; '.join(comp)))
    out = []
    lobby = float(np.mean([a['nota_soma'] / max(a['rounds'], 1) for a in A.values()]))
    for a in A.values():
        n = max(a['rounds'], 1)
        a.update(kd=round(a['kills'] / max(a['deaths'], 1), 2), adr=round(a['dano'] / n, 1),
                 kast_pct=round(100 * a['kast'] / n), hs_pct=round(100 * a['hs'] / max(a['kills'], 1)),
                 nota=round(a['nota_soma'] / n - lobby, 2), nota_round=round(a['nota_soma'] / n, 2),
                 cegueira_media=round(a['tempo_cego_ini'] / max(a['ini_cegados'], 1), 2),
                 tempo_cego_ini=round(a['tempo_cego_ini'], 1), tempo_cego_ali=round(a['tempo_cego_ali'], 1))
        del a['nota_soma']
        out.append(a)
    return dict(placar=out, nota_rounds=RR)


# ---------------------------------------------------------------- economia
PRIM = ('AK-47', 'M4A4', 'M4A1-S', 'AWP', 'Galil AR', 'FAMAS', 'SSG 08', 'AUG', 'SG 553', 'MAC-10', 'MP9', 'MP7', 'MP5-SD', 'UMP-45', 'P90',
        'PP-Bizon', 'Nova', 'XM1014', 'MAG-7', 'Sawed-Off', 'Negev', 'M249', 'G3SG1', 'SCAR-20')
SEC = ('Desert Eagle', 'R8 Revolver', 'Five-SeveN', 'Tec-9', 'CZ75-Auto', 'P250', 'Dual Berettas')
PICK_PRIM = {'ak47', 'm4a1', 'm4a1_silencer', 'awp', 'galilar', 'famas', 'ssg08', 'aug', 'sg556', 'mac10', 'mp9', 'mp7', 'mp5sd', 'ump45',
             'p90', 'bizon', 'nova', 'xm1014', 'mag7', 'sawedoff', 'negev', 'm249', 'deagle', 'fiveseven', 'tec9', 'cz75a', 'p250', 'elite', 'revolver'}


def _pistolas(c):
    n = len(c.R)
    return {1, 13} if n <= 30 else {1, 16}


def tipo_compra(r, eq, pist):
    if r in pist:
        return 'pistol'
    if eq < 1500:
        return 'eco'
    if eq < 3500:
        return 'force'
    return 'full'


def economia(c):
    p, ME, partida, R = c.p, c.ME, c.k, c.R
    pist = _pistolas(c)
    tk = [x['t0'] + 32 for x in R]
    st = p.parse_ticks(['team_num', 'current_equip_value', 'balance'], ticks=tk)
    st['steamid'] = st.steamid.astype(str)
    st = st[st.team_num.isin([2, 3])]
    meu_tm = {}
    for x in R:
        g = st[st.tick == x['t0'] + 32]
        me = g[g.steamid == ME]
        meu_tm[x['r']] = int(me.team_num.iloc[0]) if len(me) else None
    eco = []
    for x in R:
        g = st[st.tick == x['t0'] + 32]
        mt = meu_tm[x['r']]
        if mt is None:
            continue
        for lado, tm in (('meu', mt), ('adv', 5 - mt)):
            gg = g[g.team_num == tm]
            eq = float(gg.current_equip_value.mean()) if len(gg) else 0
            din = float(gg.balance.mean()) if len(gg) else 0
            eco.append(dict(partida=partida, r=x['r'], time=lado, lado='TR' if tm == 2 else 'CT', eq=round(eq), dinheiro=round(din),
                            venceu=(x['win'] == 'T') == (tm == 2), tipo=tipo_compra(x['r'], eq, pist), mapa=c.mapa))
    for i, row in enumerate(eco):
        if row['tipo'] == 'force' and not row['venceu']:
            nx = [e for e in eco if e['r'] == row['r'] + 1 and e['time'] == row['time']]
            if nx and nx[0]['tipo'] == 'eco':
                row['tipo'] = 'force_ruim'
    out = dict(economia=eco)
    # ---- por jogador ----
    try:
        ps = sorted(p.parse_event('round_prestart').tick.tolist())
    except Exception:
        ps = []
    try:
        bt = sorted(p.parse_event('buytime_ended').tick.tolist())
    except Exception:
        bt = []
    rounds = [x['r'] for x in R]
    fe = c.t0
    ini = {r: max([t for t in ps if t <= fe[r]] or [fe[r] - 64 * 20]) + 2 for r in rounds}
    fimc = {r: min([t for t in bt if t > fe[r]] or [fe[r] + 64 * 20]) + 1 for r in rounds}
    fimr = {x['r']: x['t1'] for x in R}
    props = ['balance', 'current_equip_value', 'cash_spent_this_round', 'inventory', 'team_num', 'is_alive']
    snap = p.parse_ticks(props, ticks=sorted(set(ini.values()) | set(fimc.values())))
    inv2 = p.parse_ticks(['inventory'], ticks=sorted({t + 64 for t in fimc.values()} | {t + 192 for t in fimc.values()}))
    inv2 = {(int(q.tick), q.name): q.inventory for q in inv2.itertuples() if q.inventory is not None and len(q.inventory) > 1}
    snap = {t: g.drop_duplicates('name').set_index('name') for t, g in snap.groupby('tick')}
    mortes = p.parse_event('player_death', other=['total_rounds_played'])
    picks = p.parse_event('item_pickup')
    nome_eu = next((n for n, sid in zip(st.name, st.steamid) if sid == ME), None) if 'name' in st else None
    if nome_eu is None:
        x0 = p.parse_ticks(['team_num'], ticks=[R[0]['t0'] + 32])
        nome_eu = next((n for n, sid in zip(x0.name, x0.steamid.astype(str)) if sid == ME), '')
    pos = []
    for i, r in enumerate(rounds):
        prox = ini[rounds[i + 1]] if i + 1 < len(rounds) else fimr[r] + 64 * 12
        dd = mortes[(mortes.tick > fimr[r] + 2) & (mortes.tick < prox)]
        for q in dd.itertuples():
            pos.append((r, int(q.tick), q.user_name, q.attacker_name))
    perda = {}
    if pos:
        sv = p.parse_ticks(['current_equip_value'], ticks=sorted({t - 1 for _, t, _, _ in pos}))
        for r, t, v, a in pos:
            x = sv[(sv.tick == t - 1) & (sv.name == v)]
            perda.setdefault((r, v), []).append((int(x.current_equip_value.iloc[0]) if len(x) else 0, a, round((t - fimr[r]) / 64, 1)))
    ej = []
    for r in rounds:
        a, b = snap.get(ini[r]), snap.get(fimc[r])
        if a is None or b is None:
            continue
        rows = []
        for nome in b.index:
            if nome not in a.index:
                continue
            A_, B = a.loc[nome], b.loc[nome]
            if any(pd.isna(v) for v in (A_.balance, A_.current_equip_value, B.cash_spent_this_round, B.current_equip_value, B.balance, B.team_num)):
                continue
            inv = list(B.inventory) if B.inventory is not None and not isinstance(B.inventory, float) else []
            if len(inv) <= 1:
                inv = list(inv2.get((fimc[r] + 64, nome)) or inv2.get((fimc[r] + 192, nome)) or inv)
            prim = next((w for w in inv if w in PRIM), next((w for w in inv if w in SEC), ''))
            rows.append(dict(partida=partida, r=r, nome=nome, eu=nome == nome_eu, time=int(B.team_num), din_ini=int(A_.balance),
                             eq_ini=int(A_.current_equip_value), gasto=int(B.cash_spent_this_round), eq_fim=int(B.current_equip_value),
                             saldo=int(B.balance), principal=prim,
                             inv='|'.join(w for w in inv if w not in ('knife', 'knife_t', 'C4 Explosive') and not w.startswith('knife'))))
        for x in rows:
            x['recebido'] = max(0, x['eq_fim'] - x['eq_ini'] - x['gasto'])
            x['dado'] = max(0, x['gasto'] - (x['eq_fim'] - x['eq_ini']))
            x['drop_de'] = x['drop_para'] = x['drop_item'] = x['drop_conf'] = ''
        for x in rows:
            if x['recebido'] < 300:
                continue
            pk_ = picks[(picks.tick > ini[r]) & (picks.tick <= fimc[r]) & (picks.user_name == x['nome']) & (picks['item'].isin(PICK_PRIM))]
            doadores = sorted([y for y in rows if y['time'] == x['time'] and y['nome'] != x['nome'] and y['dado'] >= 300], key=lambda y: -y['dado'])
            if doadores:
                dd = doadores[0]
                x['drop_de'] = dd['nome']
                dd['drop_para'] = (dd['drop_para'] + ', ' if dd['drop_para'] else '') + x['nome']
            x['drop_item'] = pk_['item'].iloc[-1] if len(pk_) else ''
            x['drop_conf'] = 'pego no tempo de compra' if len(pk_) and doadores else 'pela conta de gasto x equipamento'
        for tm in {x['time'] for x in rows}:
            tt = [x for x in rows if x['time'] == tm]
            med = sum(x['eq_fim'] for x in tt) / len(tt)
            for x in tt:
                x['eq_time'] = round(med)
                x['fora'] = '' if r in pist else ('comprou pouco com o time comprando' if med >= 3500 and x['eq_fim'] < 2000
                                                  else 'comprou cheio com o time economizando' if med < 2000 and x['eq_fim'] >= 3500 else '')
        for x in rows:
            pl = perda.get((r, x['nome']), [])
            x['perdeu_pos'] = sum(v for v, _, _ in pl)
            x['perdeu_pos_txt'] = '; '.join(f'morreu {s_} s depois do fim do round para {a} (equipamento de ${v})' for v, a, s_ in pl)
            ej.append(x)
    out['eco_jog'] = ej
    out['compras_conselho'] = conselho(c, eco)
    out['posicao_tempo'] = posicao_tempo(c)
    return out


def _din(v):
    return '$' + f'{int(v):,}'.replace(',', '.')


GRAN_N = {'Smoke Grenade': 'smoke', 'Flashbang': 'flash', 'High Explosive Grenade': 'HE', 'Molotov': 'molotov', 'Incendiary Grenade': 'incendiária',
          'Decoy Grenade': 'decoy'}
PRIMC = {'rifle': ['AK-47', 'M4A4', 'M4A1-S', 'Galil AR', 'FAMAS', 'AUG', 'SG 553'], 'sniper': ['AWP', 'SSG 08', 'SCAR-20', 'G3SG1'],
         'smg': ['MAC-10', 'MP9', 'MP7', 'MP5-SD', 'UMP-45', 'P90', 'PP-Bizon'], 'pesada': ['Nova', 'XM1014', 'MAG-7', 'Sawed-Off', 'M249', 'Negev']}


def _minha_compra(inv, ar, hl):
    itens = [x for x in str(inv).split('|') if x]
    prim = next((w for w in itens if any(w in v for v in PRIMC.values())), None)
    cls = next((cc for cc, v in PRIMC.items() if prim in v), None) if prim else None
    pist = next((w for w in itens if w in SEC), None)
    gr = [w for w in itens if w in GRAN_N]
    partes = []
    if prim:
        partes.append(prim)
    if pist:
        partes.append(pist)
    if ar > 0:
        partes.append('colete e capacete' if hl else 'colete')
    if gr:
        partes.append(f"{len(gr)} granada{'s' if len(gr) > 1 else ''} ({', '.join(GRAN_N[g] for g in gr)})")
    cat = 'cheia' if cls in ('rifle', 'sniper') and ar > 0 else 'force' if cls or ar > 0 else 'eco'
    return cat, (' + '.join(partes) if partes else 'só a pistola inicial')


def _tab(d, n):
    t = d['tabelas'][n]
    return pd.DataFrame(t['v'], columns=t['c'])


def conselho(c, eco):
    d, k = c.d, c.k
    pist = _pistolas(c)
    jog = _tab(d, 'replay_jogadores')
    eu = int(jog[jog.eu.astype(str) == 'True'].p.iloc[0])
    rounds = _tab(d, 'replay_rounds')
    lado_r = {int(r.r): ('CT' if r.side == 'CT' else 'TR') for r in rounds.itertuples()}
    ganhou_r = {int(r.r): str(r.won) == 'True' for r in rounds.itertuples()}
    es = _tab(d, 'replay_estado')
    es['t'] = pd.to_numeric(es.t)
    es['r'] = es.r.astype(int)
    es['p'] = es.p.astype(int)
    ini = es[es.t <= 20].sort_values('t').groupby(['r', 'p']).last().reset_index()
    E = {e['r']: e for e in eco if e['time'] == 'meu'}
    perdas = meus = adv = 0
    out = []
    meio = 12 if max(lado_r or [0]) <= 30 else 15
    for r in sorted(lado_r):
        lado = lado_r[r]
        e = E.get(r)
        riq = int(e['eq'] + e['dinheiro']) if e else None
        limiar = 4300 if lado == 'CT' else 3900
        fim_tempo = r in (meio, 2 * meio)
        ponto = meus == meio or adv == meio
        if r in pist:
            rec, mot = 'pistol', 'Round de pistola: todos com pistola, colete ou granadas.'
        elif r > 2 * meio and (r - 2 * meio - 1) % 6 == 0:
            rec, mot = 'cheia', 'Início da prorrogação: todo mundo recebe dinheiro para comprar cheio.'
        elif riq is None:
            rec, mot = '', ''
        elif riq >= limiar:
            rec, mot = 'cheia', f'Média de {_din(riq)} por jogador dá para rifle, colete e granadas.'
        elif fim_tempo or ponto:
            rec = 'force' if riq >= 1500 else 'eco'
            mot = ('Último round do tempo: o dinheiro não passa para o próximo, então vale forçar.' if fim_tempo
                   else 'Round de match point: não dá para guardar dinheiro, vale forçar.')
            if rec == 'eco':
                mot += ' Mas com tão pouco dinheiro, o melhor é jogar junto com pistola.'
        else:
            prox = riq + min(1400 + 500 * max(perdas, 0), 3400)
            if prox >= limiar:
                rec = 'eco'
                mot = f'Média de {_din(riq)} não fecha compra cheia; economizando, no próximo round o time teria cerca de {_din(prox)} e compraria cheio.'
            elif riq >= 2200:
                rec = 'force'
                mot = f'Média de {_din(riq)}: mesmo economizando, o próximo round também não fecharia compra cheia, então vale forçar (SMG, colete, pistola boa).'
            else:
                rec = 'eco'
                mot = f'Média de só {_din(riq)}: guarde o dinheiro para o próximo round.'
        tipo = '' if not e else {'full': 'cheia', 'force_ruim': 'force', 'force': 'force', 'eco': 'eco', 'pistol': 'pistol'}[e['tipo']]
        me = ini[(ini.r == r) & (ini.p == eu)]
        if len(me):
            m0 = me.iloc[0]
            cat, desc = _minha_compra(m0.inv, int(float(m0.ar or 0)), int(float(m0.hl or 0)))
            sobra = int(float(m0.din or 0))
        else:
            cat, desc, sobra = '', '', None
        if r in pist and cat:
            cat = 'pistol'
        ganhou = ganhou_r.get(r, False)
        alertas, sem_dinheiro = [], False
        if rec and tipo and rec != 'pistol' and tipo != rec:
            alertas.append({'cheia': 'o time não comprou cheio, mas dava', 'eco': 'o time gastou quando devia economizar',
                            'force': 'o time economizou num round em que valia forçar'}.get(rec, ''))
        if cat and tipo and tipo != 'pistol' and cat != tipo:
            if cat == 'eco':
                if sobra is not None and sobra >= 2700:
                    alertas.append(f'você economizou enquanto o time comprou, mesmo com {_din(sobra)} no bolso')
                else:
                    sem_dinheiro = True
            elif tipo == 'eco':
                alertas.append('você comprou sozinho enquanto o time economizou')
            elif cat == 'force' and tipo == 'cheia' and sobra is not None and sobra >= 1000:
                alertas.append(f'você comprou menos que o time e ainda sobrou {_din(sobra)}')
        out.append({'partida': k, 'mapa': c.mapa, 'r': r, 'lado': lado, 'riqueza': riq if riq is not None else '', 'recomendado': rec,
                    'motivo': mot, 'time': tipo, 'minha': cat, 'minha_desc': desc, 'sobra': sobra if sobra is not None else '',
                    'venceu': ganhou, 'alerta': '; '.join(a for a in alertas if a),
                    'aviso': 'você estava sem dinheiro para acompanhar o time: nesses rounds, peça um drop' if sem_dinheiro else '',
                    'compra_ruim': bool([a for a in alertas if a]) and not ganhou})
        if ganhou:
            meus += 1
            perdas = 0
        else:
            adv += 1
            perdas += 1
        if r == meio:
            perdas = 0
    return out


MARCOS = [15, 30, 45, 60, 75]


def posicao_tempo(c):
    d, k = c.d, c.k
    jog = _tab(d, 'replay_jogadores')
    eu = int(jog[jog.eu.astype(str) == 'True'].p.iloc[0])
    rounds = _tab(d, 'replay_rounds')
    lado_r = {int(r.r): ('CT' if r.side == 'CT' else 'TR') for r in rounds.itertuples()}
    ganhou_r = {int(r.r): str(r.won) == 'True' for r in rounds.itertuples()}
    meu_tm = {}
    for r, p, tm, t0, dt, xs, ys, yaws, hps in d['quadros']:
        if p == eu:
            meu_tm.setdefault(r, tm)
    pos = []
    for r, p, tm, t0, dt, xs, ys, yaws, hps in d['quadros']:
        if r not in meu_tm or tm != meu_tm[r]:
            continue
        for m in MARCOS:
            i = int(round((m - t0) / dt))
            if 0 <= i < len(xs) and hps[i] > 0:
                pos.append({'partida': k, 'mapa': c.mapa, 'radar': d['radar'], 'round': r, 'lado': lado_r.get(r, ''), 'marco': m,
                            'quem': 'voce' if p == eu else 'colega', 'venceu': ganhou_r.get(r, False), 'x': xs[i], 'y': ys[i]})
    return pos


# ---------------------------------------------------------------- granadas (efeito completo) e lineups
GR = {'weapon_flashbang': 'flash', 'weapon_smokegrenade': 'smoke', 'weapon_hegrenade': 'he', 'weapon_molotov': 'molotov',
      'weapon_incgrenade': 'molotov', 'weapon_decoy': 'decoy'}


def granadas(c):
    from . import granadas as GRN
    p, k, mp = c.p, c.k, c.mp
    R = c.R
    rounds = [x['r'] for x in R]
    fe = c.t0
    fimr = {x['r']: x['t1'] for x in R}
    x0 = p.parse_ticks(['team_num'], ticks=[R[0]['t0'] + 32])
    eu = next((n for n, sid in zip(x0.name, x0.steamid.astype(str)) if sid == c.ME), '')
    mortes = p.parse_event('player_death', other=['total_rounds_played'])
    wf = p.parse_event('weapon_fire', player=['X', 'Y', 'Z', 'pitch', 'yaw', 'velocity_X', 'velocity_Y', 'is_airborne', 'team_num'])
    tiros = wf[~wf.weapon.isin(GR) & ~wf.weapon.str.contains('knife|c4|taser', na=False)][['tick', 'user_name']]
    wf = wf[wf.weapon.isin(GR)].copy()
    wf['g'] = wf.weapon.map(GR)
    blind = p.parse_event('player_blind')
    hurt = p.parse_event('player_hurt')

    def fins(ev):
        try:
            dd = p.parse_event(ev)
        except Exception:
            return {}
        out = {}
        if isinstance(dd, pd.DataFrame) and len(dd):
            for e, t in zip(dd.entityid, dd.tick):
                out.setdefault(int(e), []).append(int(t))
        return {e: sorted(v) for e, v in out.items()}
    fs, fi = fins('smokegrenade_expired'), fins('inferno_expire')

    def fim_de(base, ent, t, lim):
        return next((x for x in base.get(int(ent), []) if t < x <= t + lim), None)
    det = []
    for ev, g in [('flashbang_detonate', 'flash'), ('hegrenade_detonate', 'he'), ('smokegrenade_detonate', 'smoke'),
                  ('inferno_startburn', 'molotov'), ('decoy_started', 'decoy')]:
        try:
            dd = p.parse_event(ev)
        except Exception:
            continue
        if not isinstance(dd, pd.DataFrame) or not len(dd):
            continue
        for q in dd.itertuples():
            det.append((int(q.tick), g, q.user_name, float(q.x), float(q.y), float(q.z), int(q.entityid)))
    det.sort()
    times = p.parse_ticks(['team_num'], ticks=sorted({t for t, *_ in det})).dropna(subset=['team_num']) if det else pd.DataFrame(columns=['tick', 'name', 'team_num'])
    tm_at = {(int(q.tick), q.name): int(q.team_num) for q in times.itertuples()}
    tm_any = times.groupby('name').team_num.last().to_dict() if len(times) else {}
    usados = set()
    VOO = GRN.inicios(p)
    # posições (com altura) nos trechos em que as granadas fazem efeito, lidas de uma vez
    pk = set()
    for (t, g, quem, x, y, z, ent) in det:
        if g == 'flash':
            pk.update(range(t, t + 12 * 64, 8))
        elif g == 'molotov':
            f_ = fim_de(fi, ent, t, 12 * 64) or t + 7 * 64
            pk.update(range(t - 4 * 64, f_ + 5 * 64, 8))
    POS = {}
    if pk:
        try:
            pp_ = p.parse_ticks(['X', 'Y', 'Z', 'is_alive'], ticks=sorted(k_ for k_ in pk if k_ > 0))
            for tk_, n_, x_, y_, z_, v_ in zip(pp_.tick, pp_.name, pp_.X, pp_.Y, pp_.Z, pp_.is_alive):
                POS[(int(tk_), n_)] = (float(x_), float(y_), float(z_), bool(v_))
        except Exception:
            POS = {}

    def pos(n, k):
        for d_ in (0, 1, -1, 2, -2, 3, -3, 4, -4):
            v_ = POS.get((int(k) + d_, n))
            if v_ is not None:
                return v_
        return None
    nomes_pos = sorted({n_ for (_, n_) in POS})
    smk = [(t, x, y, ent) for (t, g, quem, x, y, z, ent) in det if g == 'smoke']
    gran = []
    for (t, g, quem, x, y, z, ent) in det:
        r = max([rr for rr in rounds if fe[rr] - 64 * 20 <= t] or [None]) if rounds else None
        if r is None or (fimr.get(r) and t > fimr[r] + 64 * 8):
            continue
        vv = GRN.voo(VOO, ent, t)
        if vv:
            tl = wf[(wf.user_name == quem) & (wf.g == g) & (wf.tick <= vv[0]) & (wf.tick >= vv[0] - 24)].tail(1)
        else:
            tl = wf[(wf.user_name == quem) & (wf.g == g) & (wf.tick <= t) & (wf.tick > t - 64 * 20)]
            tl = tl[~tl.index.isin(usados)].tail(1)
        th = None
        if len(tl):
            usados.add(tl.index[0])
            th = tl.iloc[0]
        meu_tm = tm_at.get((t, quem), tm_any.get(quem))
        lado = 'TR' if meu_tm == 2 else 'CT' if meu_tm == 3 else ''

        def tmv(n):
            return tm_at.get((t, n), tm_any.get(n))
        o = dict(partida=k, mapa=c.mapa, radar=mp, r=r, t=round((t - fe[r]) / 64, 3), tipo=g, quem=quem, eu=quem == eu, lado=lado, gid=f'{t}:{ent}', tick=t)
        o['x'], o['y'] = c.px(x, y)
        o['wx'], o['wy'] = round(x, 1), round(y, 1)
        o['destino'] = c.lugar(o['x'], o['y'])
        if th is not None:
            o['t_lanc'] = round((th.tick - fe[r]) / 64, 3)
            o['lx'], o['ly'] = c.px(th.user_X, th.user_Y)
            o['origem'] = c.lugar(o['lx'], o['ly'])
            o['setpos'] = f'{th.user_X:.2f} {th.user_Y:.2f} {th.user_Z:.2f}'
            o['setang'] = f'{th.user_pitch:.2f} {th.user_yaw:.2f} 0'
            v = math.hypot(th.user_velocity_X, th.user_velocity_Y)
            o['movimento'] = 'pulando' if bool(th.user_is_airborne) else 'parado' if v < 5 else 'andando' if v < 140 else 'correndo'
            o['lz'] = round(th.user_Z, 1)
            o['lwx'], o['lwy'] = round(th.user_X, 1), round(th.user_Y, 1)
        o['z'] = round(z, 1)
        if g == 'flash':
            b = blind[(blind.entityid == ent) & (blind.tick >= t - 2) & (blind.tick <= t + 2)] if 'entityid' in blind else blind.iloc[0:0]
            ini_ = b[pd.Series([tmv(n) != meu_tm for n in b.user_name], index=b.index, dtype=bool)]
            ali = b[pd.Series([tmv(n) == meu_tm and n != quem for n in b.user_name], index=b.index, dtype=bool)]
            o['ini_cegos'] = int((ini_.blind_duration >= 1).sum())
            o['ali_cegos'] = int((ali.blind_duration >= 1).sum())
            o['ini_cego_s'] = round(float(ini_.blind_duration.sum()), 1)
            o['ali_cego_s'] = round(float(ali.blind_duration.sum()), 1)
            o['eu_cego'] = round(float(b[b.user_name == quem].blind_duration.sum()), 1)
            o['cegos_nomes'] = ', '.join(f'{n} {dd:.1f}s' for n, dd in zip(b.user_name, b.blind_duration) if dd >= 1)
            lim = t + 12 * 64
            hh = hurt[(hurt.tick > t) & (hurt.tick <= lim)]
            ff = tiros[(tiros.tick > t) & (tiros.tick <= lim)]
            mm = mortes[mortes.tick > t]
            HH = [dict(tick=int(x.tick), att=x.attacker_name, vit=x.user_name, dano=int(x.dmg_health or 0)) for x in hh.itertuples()]
            efs = FE.efeitos_flash(
                t, ent, quem, meu_tm,
                [dict(tick=int(x.tick), user=x.user_name, dur=float(x.blind_duration), ent=ent) for x in b.itertuples()],
                [h_ for h_ in HH if h_['tick'] <= t + 6 * 64],
                [dict(tick=int(x.tick), user=x.user_name) for x in ff.itertuples()],
                [dict(tick=int(x.tick), att=x.attacker_name, vit=x.user_name, assister=getattr(x, 'assister_name', None),
                      flash=bool(getattr(x, 'assistedflash', False))) for x in mm.itertuples()],
                tmv)
            # ficha por vítima: combate durante a cegueira, contato depois, travessia aliada e sobreposição com outra flash
            bo = blind[(blind.tick >= t - 6 * 64) & (blind.tick <= lim) & (blind.entityid != ent)] if 'entityid' in blind else blind.iloc[0:0]
            BO = [dict(tick=int(x.tick), user=x.user_name, dur=float(x.blind_duration), ent=int(x.entityid), gid=f'{int(x.tick)}:{int(x.entityid)}') for x in bo.itertuples()]
            TI = [dict(tick=int(x.tick), user=x.user_name) for x in ff.itertuples()]
            MO = [dict(tick=int(x.tick), att=x.attacker_name, vit=x.user_name) for x in mm.itertuples()]
            ali_ = [n_ for n_ in nomes_pos if tmv(n_) == meu_tm]
            for e_ in efs:
                EG.leitura_flash(e_, t, e_['tick_fim'], meu_tm, tmv, HH, TI, MO, quem, pos=pos if POS else None,
                                 lugar=lambda wx, wy: c.lugar(*c.px(wx, wy)), blinds_outros=BO, aliados=ali_, rel=lambda k_, r_=r: (k_ - fe[r_]) / 64)
            o['ali_cegados'] = ', '.join(f'{n_} {dd:.1f}s' for n_, dd in zip(ali.user_name, ali.blind_duration) if dd >= 1)
            o['cego_contato'] = FE.texto_contato(efs)
            o['contato_cego'] = sum(1 for e in efs if e['contato'] == 'cego')
            o['mortos_cegos'] = sum(1 for e in efs if e['morto_cego'])
            o['assist_oficial'] = sum(1 for e in efs if e['assist_oficial'])
            o['efeitos'] = json.dumps(efs, ensure_ascii=False)
            o['ocorr'] = int(len(b))
            o['ocorr_ini'] = int(len(ini_))
            o['ocorr_ali'] = int(len(ali))
        if g in ('he', 'molotov'):
            fim = (fim_de(fi, ent, t, 12 * 64) or t + 7 * 64) if g == 'molotov' else t + 10
            armas = ('hegrenade',) if g == 'he' else ('inferno', 'molotov', 'incgrenade')
            h = hurt[(hurt.attacker_name == quem) & (hurt.weapon.isin(armas)) & (hurt.tick >= t - 2) & (hurt.tick <= fim + 2)]
            o['dano_ini'] = int(sum(dd for n, dd in zip(h.user_name, h.dmg_health) if tmv(n) != meu_tm))
            o['dano_ali'] = int(sum(dd for n, dd in zip(h.user_name, h.dmg_health) if tmv(n) == meu_tm and n != quem))
            o['atingidos'] = ', '.join(sorted({n for n in h.user_name if tmv(n) != meu_tm}))
            if g == 'molotov':
                fim_ini = fim
                fim_inf = None
                if (fim - t) / 64 < EG.FOGO_NORMAL_S:  # acabou cedo: smoke estourando ali naquele momento?
                    sm_ = next(((ts, se) for (ts, sx, sy, se) in smk if fim - 64 <= ts <= fim + 8 and math.hypot(sx - x, sy - y) <= 300), None)
                    if sm_:
                        fim_inf = dict(tipo='smoke', gid=f'{sm_[0]}:{sm_[1]}', t=round((sm_[0] - fe[r]) / 64, 3))
                ini_ = {n_: [(k_, *(pos(n_, k_) or (None, None, None, False))) for k_ in range(t - 4 * 64, fim_ini + 5 * 64, 8)]
                        for n_ in nomes_pos if tmv(n_) is not None and tmv(n_) != meu_tm}
                ev_ = {}
                for x_ in blind[(blind.tick >= t) & (blind.tick <= fim_ini + 64)].itertuples():
                    if x_.blind_duration >= 1:
                        ev_.setdefault(x_.user_name, []).append((int(x_.tick), 'cegado'))
                for x_ in mortes[(mortes.tick >= t) & (mortes.tick <= fim_ini + 64)].itertuples():
                    for n_ in ini_:
                        if n_ != x_.user_name and tmv(x_.user_name) == tmv(n_):
                            ev_.setdefault(n_, []).append((int(x_.tick), 'perdeu_colega'))
                for x_ in hurt[(hurt.tick >= t) & (hurt.tick <= fim_ini + 64) & ~hurt.weapon.isin(armas)].itertuples():
                    for n_ in (x_.user_name, x_.attacker_name):
                        if n_ in ini_:
                            ev_.setdefault(n_, []).append((int(x_.tick), 'combate'))
                dn_ = {}
                for n_, dd in zip(h.user_name, h.dmg_health):
                    dn_[n_] = dn_.get(n_, 0) + int(dd)
                o['mov'] = json.dumps(EG.movimento_fogo(t, fim_ini, (x, y, z), ini_ if POS else {}, ev_, dn_, rel=lambda k_, r_=r: (k_ - fe[r_]) / 64,
                                                        fim_inferido=fim_inf), ensure_ascii=False)
        if g == 'smoke' and fim_de(fs, ent, t, 30 * 64):
            o['dur'] = round((fim_de(fs, ent, t, 30 * 64) - t) / 64, 1)
        if g == 'molotov' and fim_de(fi, ent, t, 12 * 64):
            o['dur'] = round((fim_de(fi, ent, t, 12 * 64) - t) / 64, 1)
        d5 = mortes[(mortes.tick > t) & (mortes.tick <= t + 5 * 64)]
        o['kills_5s'] = int(sum(1 for a, v in zip(d5.attacker_name, d5.user_name) if tmv(a) == meu_tm and tmv(v) != meu_tm))
        o['mortes_5s'] = int(sum(1 for v in d5.user_name if tmv(v) == meu_tm))
        o['status'] = 'estourou'
        gran.append(o)
    # granadas suas que saíram da mão e não estouraram (o lançamento está na demo, o estouro não)
    sem = []
    if eu and len(wf):
        tfim = max(fimr.values()) if fimr else None
        for i_, th in wf[(wf.user_name == eu) & ~wf.index.isin(usados)].iterrows():
            tt = int(th.tick)
            r = next((rr for rr in rounds if fe[rr] <= tt <= (fimr.get(rr) or tt) + 64 * 6), None)
            if r is None:
                continue
            fim_r = fimr.get(r)
            if fim_r and tt > fim_r - 3 * 64:
                motivo = 'o round acabou antes do estouro'
            elif tfim and tt > tfim - 3 * 64:
                motivo = 'a demo terminou antes do estouro'
            elif th.g == 'molotov':
                # alguma smoke ativa nos ~3 s depois do lançamento? então é provável que a molotov tenha caído nela
                ativa = any(ts_ <= tt + 3 * 64 and (fim_de(fs, e_, ts_, 30 * 64) or ts_ + 18 * 64) >= tt
                            and math.hypot(_x - th.user_X, _y - th.user_Y) < 1300 for (ts_, _x, _y, e_) in smk)  # ao alcance do arremesso
                motivo = 'apagou: havia smoke ativa e ela provavelmente caiu nela' if ativa else 'não pegou fogo: estourou no ar (jogada alta ou longa demais)'
            else:
                motivo = 'a demo não registrou o estouro'
            lx, ly = c.px(th.user_X, th.user_Y)
            sem.append(dict(partida=k, r=r, t=round((tt - fe[r]) / 64, 3), tipo=th.g, origem=c.lugar(lx, ly), motivo=motivo))
    # lineups: cada granada sua com setpos/setang
    lin = []
    for o in gran:
        if not o['eu'] or 'setpos' not in o:
            continue
        g = o['tipo']
        if g == 'flash':
            ef = 'eficaz' if o.get('ini_cegos', 0) > 0 and o.get('ali_cegos', 0) == 0 else 'ineficaz'
        elif g in ('he', 'molotov'):
            ef = 'eficaz' if o.get('dano_ini', 0) > 0 else 'ineficaz'
        else:
            ef = 'sem_teste'
        lin.append(dict(partida=k, mapa=c.mapa, radar=mp, round=o['r'], tipo=g, lado=o['lado'], tx=o['lx'], ty=o['ly'], lx=o['x'], ly=o['y'],
                        de=o.get('origem', ''), para=o.get('destino', ''), movimento=o.get('movimento', ''), setpos=o['setpos'], setang=o['setang'],
                        wx=o['lwx'], wy=o['lwy'], lwx=o['wx'], lwy=o['wy'], eficacia=ef))
    return dict(gran_efeito=gran, lineups=lin, gran_sem_estouro=sem)


# ---------------------------------------------------------------- mira e causa das mortes
NAO_ARMA = ('knife', 'bayonet', 'grenade', 'flashbang', 'molotov', 'decoy', 'incgrenade', 'c4', 'taser', 'smokegrenade', 'hegrenade')
SNIPER = ('awp', 'ssg08', 'g3sg1', 'scar20')
SHOTGUN = ('nova', 'xm1014', 'mag7', 'sawedoff')


def _classe(w):
    w = w.replace('weapon_', '')
    if w in SNIPER:
        return 'sniper'
    if w in SHOTGUN:
        return 'shotgun'
    if w in ('ak47', 'm4a1', 'm4a1_silencer', 'galilar', 'famas', 'aug', 'sg556', 'm249', 'negev'):
        return 'rifle'
    if w in ('mac10', 'mp9', 'mp7', 'mp5sd', 'ump45', 'p90', 'bizon'):
        return 'smg'
    return 'pistola'


PARTE_CORPO = {'head': 'cabeca', 'neck': 'cabeca', 'chest': 'peito', 'stomach': 'barriga', 'left_arm': 'bracos', 'right_arm': 'bracos',
               'left_leg': 'pernas', 'right_leg': 'pernas'}


def _corpo(c, hh):
    """Onde os tiros acertam: seus acertos nos inimigos e os acertos que você levou, por parte do corpo e lado da vítima."""
    ME = c.ME
    h = hh[(hh.a != hh.u) & ((hh.a == ME) | (hh.u == ME))].copy()
    h['parte'] = h.hitgroup.astype(str).str.lower().map(PARTE_CORPO)
    h = h[h.parte.notna()]
    if not len(h):
        return []
    tks = sorted(set(h.tick.astype(int)))
    st = c.p.parse_ticks(['team_num'], ticks=tks)
    st['steamid'] = st.steamid.astype(str)
    tm = {(int(t), sid): v for t, sid, v in zip(st.tick, st.steamid, st.team_num)}
    out = {}
    for a, u, t, pt, dn in zip(h.a, h.u, h.tick, h.parte, h.dmg_health):
        tipo = 'dado' if a == ME else 'recebido'
        lado = 'TR' if tm.get((int(t), u)) == 2 else 'CT'
        k = (tipo, lado)
        o = out.setdefault(k, dict(partida=c.k, mapa=c.mapa, tipo=tipo, lado=lado, cabeca=0, peito=0, barriga=0, bracos=0, pernas=0, dano=0))
        o[pt] += 1
        o['dano'] += int(dn or 0)
    return list(out.values())


def mira(c):
    p, ME, partida, R = c.p, c.ME, c.k, c.R
    dentro = lambda t: any(x['t0'] <= t <= x['t1'] for x in R)  # noqa: E731
    wf = p.parse_event('weapon_fire')
    wf['sid'] = wf.user_steamid.map(s)
    wf['w'] = wf.weapon.str.replace('weapon_', '', regex=False)
    wf = wf[~wf.w.str.contains('|'.join(NAO_ARMA)) & wf.tick.map(dentro)].sort_values('tick')
    hu = p.parse_event('player_hurt')
    hu['a'] = hu.attacker_steamid.map(s)
    hu['u'] = hu.user_steamid.map(s)
    hu = hu[hu.tick.map(dentro)]
    de = p.parse_event('player_death')
    de['a'] = de.attacker_steamid.map(s)
    de['u'] = de.user_steamid.map(s)
    de = de[de.tick.map(dentro)]
    bl = p.parse_event('player_blind')
    bl['u'] = bl.user_steamid.map(s)
    try:
        rl = p.parse_event('weapon_reload')
        rl['sid'] = rl.user_steamid.map(s)
    except Exception:
        rl = pd.DataFrame(columns=['sid', 'tick'])
    wf['prev'] = wf.groupby('sid').tick.shift(1)
    primeiros = wf[(wf.prev.isna()) | (wf.tick - wf.prev > 0.4 * TR)].copy()
    tks = sorted(set(primeiros.tick.astype(int)) | set((primeiros.tick - 4).astype(int)))
    st = p.parse_ticks(['X', 'Y', 'team_num', 'name'], ticks=tks)
    st['steamid'] = st.steamid.astype(str)
    pos = {(int(t), sid): (x, y) for t, sid, x, y in zip(st.tick, st.steamid, st.X, st.Y)}
    nome = dict(zip(st.steamid, st.name))
    time_ = dict(zip(st.steamid, st.team_num))
    hset = {}
    for a, t, w, hg in zip(hu.a, hu.tick, hu.weapon, hu.hitgroup):
        hset.setdefault(a, []).append((int(t), str(w), str(hg)))
    linhas = []
    for e in primeiros.itertuples():
        t = int(e.tick)
        a, b = pos.get((t, e.sid)), pos.get((t - 4, e.sid))
        if a is None or b is None:
            continue
        vel = math.hypot(a[0] - b[0], a[1] - b[1]) / (4 / TR)
        cl = _classe(e.w)
        if cl == 'shotgun':
            continue
        limite = 60 if cl == 'sniper' else 80
        acertou = any(t <= ht <= t + 3 for ht, w, hg in hset.get(e.sid, []))
        linhas.append(dict(sid=e.sid, classe=cl, parado=vel <= limite, acertou=acertou))
    T = pd.DataFrame(linhas)
    hh = hu[~hu.weapon.astype(str).str.contains('|'.join(NAO_ARMA + ('inferno',)))]
    jog = []
    for sid, g in (T.groupby('sid') if len(T) else []):
        h = hh[hh.a == sid]
        jog.append(dict(partida=partida, mapa=c.mapa, steamid=sid, nome=nome.get(sid, sid), eu=sid == ME,
                        time=rotulo_equipes(time_.get(sid), time_.get(ME)), rajadas=len(g),
                        parado_pct=round(100 * g.parado.mean(), 1), primeira_bala_pct=round(100 * g.acertou.mean(), 1),
                        cabeca_pct=round(100 * (h.hitgroup.astype(str).str.lower() == 'head').mean(), 1) if len(h) else None,
                        parado_rifle_pct=round(100 * g[g.classe == 'rifle'].parado.mean(), 1) if (g.classe == 'rifle').any() else None,
                        mira_graus=None, mira_vertical=None, mira_ate_5=None))
    # posicionamento da mira quando um inimigo aparece para você
    ticks_r = [t for x in R for t in range(x['t0'], x['t1'], 8)]
    sp = p.parse_ticks(['X', 'Y', 'Z', 'yaw', 'pitch', 'team_num', 'is_alive', 'approximate_spotted_by', 'ducking'], ticks=ticks_r)
    sp['steamid'] = sp.steamid.astype(str)
    eu = sp[sp.steamid == ME].drop_duplicates('tick').set_index('tick')
    neblina = _neblina(c, sp)
    erros = []
    for sid, g in sp[sp.steamid != ME].groupby('steamid'):
        g = g.sort_values('tick')
        visto = [ME in {str(v) for v in (x if x is not None else [])} for x in g.approximate_spotted_by]
        ult = -10 ** 9
        for (t, x, y, z, tm, al), v in zip(zip(g.tick, g.X, g.Y, g.Z, g.team_num, g.is_alive), visto):
            if v and al and t - ult > TR and t in eu.index:
                me = eu.loc[t]
                if me.is_alive and me.team_num != tm:
                    dx, dy, dz = x - me.X, y - me.Y, (z + 60) - (me.Z + (46 if me.ducking else 64))
                    dd = math.sqrt(dx * dx + dy * dy + dz * dz)
                    if dd > 150:
                        yaw, pit = math.radians(me.yaw), math.radians(me.pitch)
                        vx, vy, vz = math.cos(pit) * math.cos(yaw), math.cos(pit) * math.sin(yaw), -math.sin(pit)
                        cosang = max(-1, min(1, (vx * dx + vy * dy + vz * dz) / dd))
                        erros.append(dict(ang=math.degrees(math.acos(cosang)), ver=math.degrees(math.atan2(dz, math.hypot(dx, dy))) + me.pitch))
            if v:
                ult = t
    Em = pd.DataFrame(erros)
    for j in jog:
        if j['eu'] and len(Em):
            j.update(mira_graus=round(float(Em.ang.median()), 1), mira_vertical=round(float(Em.ver.median()), 1),
                     mira_ate_5=round(100 * float((Em.ang <= 5).mean()), 1))
    # por que você morreu
    minhas = de[de.u == ME]
    mt = [int(t) for t in minhas.tick]
    ptk = sorted({t - 1 for t in mt} | {t - 5 for t in mt})
    ds = p.parse_ticks(['X', 'Y', 'Z', 'yaw', 'team_num', 'is_alive'], ticks=ptk) if ptk else pd.DataFrame()
    if len(ds):
        ds['steamid'] = ds.steamid.astype(str)
    mortes = []
    for d in minhas.itertuples():
        t = int(d.tick)
        a = d.a
        R0 = c.rnd(t)
        g1 = ds[ds.tick == t - 1]
        g5 = ds[ds.tick == t - 5]
        me1 = g1[g1.steamid == ME]
        me5 = g5[g5.steamid == ME]
        at = g1[g1.steamid == a]
        if not len(me1):
            continue
        me1 = me1.iloc[0]
        mx, my = c.px(me1.X, me1.Y)
        lg = ('no ' + c.lugar(mx, my)) if c.lugar(mx, my) else 'no mapa'
        vel = math.hypot(me1.X - me5.iloc[0].X, me1.Y - me5.iloc[0].Y) / (4 / TR) if len(me5) else 0
        ang_at = None
        if len(at):
            at = at.iloc[0]
            ang_at = abs((math.degrees(math.atan2(at.Y - me1.Y, at.X - me1.X)) - me1.yaw + 180) % 360 - 180)
        cego = bl[(bl.u == ME) & (bl.tick <= t) & (bl.tick + bl.blind_duration * TR >= t) & (bl.blind_duration > 0.8)]
        recarga = rl[(rl.sid == ME) & (rl.tick >= t - 2.5 * TR) & (rl.tick <= t)]
        tiros_meus = wf[(wf.sid == ME) & (wf.tick >= t - 3 * TR) & (wf.tick <= t)]
        recarregando = len(recarga) and not ((wf.sid == ME) & (wf.tick > recarga.tick.max()) & (wf.tick <= t)).any()
        hits_dele = hu[(hu.a == a) & (hu.u == ME) & (hu.tick >= t - 5 * TR) & (hu.tick <= t)]
        hits_meus = hu[(hu.a == ME) & (hu.u == a) & (hu.tick >= t - 5 * TR) & (hu.tick <= t)]
        primeiro_tiro_meu = tiros_meus.tick.min() if len(tiros_meus) else None
        primeiro_hit_dele = hits_dele.tick.min() if len(hits_dele) else t
        colegas = g1[(g1.team_num == me1.team_num) & (g1.steamid != ME) & g1.is_alive.astype(bool)]
        dist_col = float(np.min(np.hypot(colegas.X - me1.X, colegas.Y - me1.Y))) / 39.37 if len(colegas) else None
        # colega que conta como apoio: perto no plano e no mesmo nível (andar)
        perto_nivel = [((x_ - me1.X) ** 2 + (y_ - me1.Y) ** 2) ** 0.5 / 39.37 for x_, y_, z_ in zip(colegas.X, colegas.Y, colegas.Z)
                       if abs(z_ - me1.Z) / 39.37 <= TC.NIVEL_M]
        dist_col_nivel = min(perto_nivel) if perto_nivel else None
        an = s(d.attacker_name)
        if a == '' or a == ME:
            causa, txt, dica = 'outro', 'Morte sem inimigo (queda ou dano do mundo).', ''
        elif len(cego):
            causa, txt = 'cego', f'Você estava cego quando {an} te matou {lg}.'
            dica = 'Vire de costas para a flash quando ouvir o estouro, ou recue para trás de uma parede até a visão voltar.'
        elif recarregando:
            causa, txt = 'recarregando', f'Você morreu {lg} recarregando, sem dar tiro depois da recarga.'
            dica = 'Recarregue só depois de sair da linha de tiro; com o pente pela metade, troque para a pistola se o inimigo estiver perto.'
        elif ang_at is not None and ang_at > 75:
            causa, txt = 'de_costas', f'{an} te pegou de lado ou pelas costas {lg} (ele estava a {round(ang_at)}° da sua mira).'
            dica = 'Antes de olhar um ângulo novo, confira o que fica nas suas costas ou peça para um colega cobrir esse lado.'
        elif primeiro_tiro_meu is None:
            causa, txt = 'sem_reagir', f'{an} te matou {lg} e você não chegou a atirar.'
            dica = 'Deixe a mira já na altura da cabeça e no canto por onde o inimigo vai aparecer; evite andar por ângulos que você não está olhando.'
        elif primeiro_hit_dele < primeiro_tiro_meu:
            causa = 'reagiu_depois'
            txt = f"{an} acertou primeiro {lg}; seu primeiro tiro veio {str(round((primeiro_tiro_meu - primeiro_hit_dele) / TR, 2)).replace('.', ',')} s depois."
            dica = 'Pré-mire os ângulos comuns para precisar mover menos a mira quando o inimigo aparece.'
        elif vel > 110:
            causa, txt = 'andando', f'Você atirou primeiro mas estava se movendo ({round(vel)} u/s) e perdeu o duelo {lg}.'
            dica = 'Pare antes de atirar (counter-strafe: solte a tecla e aperte a do lado oposto por um instante).'
        elif len(hits_meus) == 0:
            causa, txt = 'errou', f'Você atirou primeiro {lg}, mas não acertou {an}.'
            dica = 'Atire em rajadas curtas e mire na cabeça; se errar as primeiras balas, saia do ângulo em vez de continuar o spray.'
        else:
            causa = 'troca_justa'
            txt = f'Você acertou {int(hits_meus.dmg_health.sum())} de dano em {an} antes de morrer {lg}: duelo disputado.'
            dica = 'Duelos parelhos dependem de vantagem: jogue com colega para a troca ou use utilitária antes de aparecer.'
        sozinho = dist_col_nivel is None or dist_col_nivel > TC.PERTO_M  # colega perto no radar mas em outro andar não conta
        trocado = ((de.a.map(lambda x: time_.get(x) == me1.team_num)) & (de.u == a) & (de.tick > t) & (de.tick <= t + 5 * TR)).any()
        mortes.append(dict(partida=partida, mapa=c.mapa, radar=c.mp, round=R0['r'] if R0 else None, t=round((t - R0['t0']) / TR, 2) if R0 else None,
                           x=mx, y=my, lugar=lg, causa=causa, texto=txt, dica=dica, assassino=an, arma=s(d.weapon), sozinho=sozinho, col_plano_m=None if dist_col is None else round(dist_col, 1), col_nivel_m=None if dist_col_nivel is None else round(dist_col_nivel, 1),
                           trocado=bool(trocado), dist_colega=round(dist_col) if dist_col is not None else None))
    return dict(mira_jogadores=jog, mortes_causa=mortes, neblina=neblina, corpo=_corpo(c, hh))


def _neblina(c, sp):
    """Quando cada inimigo estava no radar do seu time (alguém do seu time o via), em intervalos por round."""
    ME = c.ME
    tm = {}
    for t, sid, team in zip(sp.tick, sp.steamid, sp.team_num):
        tm[(int(t), sid)] = team
    out = []
    for x in c.R:
        g = sp[(sp.tick >= x['t0']) & (sp.tick <= x['t1'])]
        if not len(g):
            continue
        meu = g[g.steamid == ME].team_num
        if not len(meu):
            continue
        meu = int(meu.iloc[0])
        meus = {sid for sid, team in zip(g.steamid, g.team_num) if team == meu}
        for (sid, nome), h in g[g.team_num != meu].groupby(['steamid', 'name']):
            h = h.sort_values('tick')
            vis = [bool(al) and bool({str(v) for v in (sp_ if sp_ is not None else [])} & meus) for al, sp_ in zip(h.is_alive, h.approximate_spotted_by)]
            iv, ini, ult = [], None, None
            for t, v in zip(h.tick, vis):
                if v and ini is None:
                    ini = t
                if not v and ini is not None:
                    iv.append((ini, t))
                    ini = None
                ult = t
            if ini is not None:
                iv.append((ini, ult + 8))
            if iv:
                out.append(dict(partida=c.k, r=x['r'], nome=str(nome),
                                iv=';'.join(f"{(a - x['t0']) / TR:.2f}-{(b - x['t0']) / TR:.2f}" for a, b in iv)))
    return out


# ---------------------------------------------------------------- duelos por zona e trilha da mira
def duelos(c):
    p, ME, k, mp = c.p, c.ME, c.k, c.mp
    de = p.parse_event('player_death', player=['X', 'Y', 'Z', 'team_num'], other=['is_warmup_period'])
    de = nowarm(de)
    for col in ('attacker_steamid', 'user_steamid'):
        de[col] = de[col].map(s)
    de = de[(de.attacker_steamid != de.user_steamid) & (de.attacker_team_num != de.user_team_num)]
    de = de[(de.attacker_steamid == ME) | (de.user_steamid == ME)]
    wf = p.parse_event('weapon_fire', other=['is_warmup_period'])
    wf['user_steamid'] = wf.user_steamid.map(s)
    meus = np.sort(wf[(wf.user_steamid == ME) & ~wf.weapon.str.contains('knife|grenade|flash|smoke|molotov|decoy|inc|c4', na=False)].tick.values)
    D, janelas = [], []
    for i, d in enumerate(de.itertuples()):
        x = c.rnd(int(d.tick))
        if not x:
            continue
        ganhou = d.attacker_steamid == ME
        mx, my = (d.attacker_X, d.attacker_Y) if ganhou else (d.user_X, d.user_Y)
        ex, ey = (d.user_X, d.user_Y) if ganhou else (d.attacker_X, d.attacker_Y)
        if mx != mx or ex != ex:
            continue
        a, b = c.px(mx, my)
        cc, e = c.px(ex, ey)
        zona = c.lugar(a, b) or '?'
        inimigo = s(d.user_name if ganhou else d.attacker_name)
        ini_id = d.user_steamid if ganhou else d.attacker_steamid
        j = np.searchsorted(meus, int(d.tick), side='right')
        fogo = [t for t in meus[max(0, j - 40):j] if int(d.tick) - 4 * TR <= t <= int(d.tick)]
        t1 = int(fogo[0]) if fogo else None
        did = f'{k}_{i}'
        D.append(dict(id=did, partida=k, mapa=c.mapa, radar=mp, round=x['r'], t=round((int(d.tick) - x['t0']) / TR, 2), ganhou=ganhou, zona=zona,
                      x=a, y=b, ox=cc, oy=e, inimigo=inimigo, arma=s(d.weapon), hs=bool(d.headshot),
                      dist_m=round(math.hypot(mx - ex, my - ey) * 0.0254, 1), tiro1=round((t1 - x['t0']) / TR, 2) if t1 else ''))
        if t1:
            janelas.append((did, t1, ini_id))
    L = []
    if janelas:
        ticks = sorted({t for _, t1, _ in janelas for t in range(t1 - TR, t1 + 10, 2)})
        T = p.parse_ticks(['X', 'Y', 'Z', 'yaw', 'pitch', 'ducking', 'is_alive'], ticks=ticks)
        T['steamid'] = T.steamid.map(s)
        T = T.drop_duplicates(['tick', 'steamid']).set_index(['tick', 'steamid']).sort_index()
        for did, t1, ini in janelas:
            for t in range(t1 - TR, t1 + 10, 2):
                try:
                    a = T.loc[(t, ME)]
                    b = T.loc[(t, ini)]
                except KeyError:
                    continue
                if not bool(b.is_alive):
                    continue
                eye = a.Z + (46 if bool(a.ducking) else 64)
                head = b.Z + (42 if bool(b.ducking) else 60)
                dx, dy, dz = b.X - a.X, b.Y - a.Y, head - eye
                yw = math.degrees(math.atan2(dy, dx))
                pt = -math.degrees(math.atan2(dz, math.hypot(dx, dy)))
                eh = (a.yaw - yw + 180) % 360 - 180
                ev = a.pitch - pt
                L.append(dict(id=did, dt=round((t - t1) / TR, 3), sx=round(-eh, 2), sy=round(ev, 2)))
    return dict(duelos=D, mira_trilha=L)


# ---------------------------------------------------------------- avistamento e trajetórias dos lances
def _intervalos(ts, vals):
    out, ini = [], None
    for t, v in zip(ts, vals):
        if v and ini is None:
            ini = t
        if not v and ini is not None:
            out.append((ini, t))
            ini = None
    if ini is not None:
        out.append((ini, ts[-1]))
    return out


def _inicio_contato(iv, ref, fim):
    cc = [a for a, b in iv if b >= ref - 0.5 and a <= fim + 1e-6]
    return min(cc) if cc else None


def _num(v):
    try:
        f = float(v)
        return None if math.isnan(f) else f
    except (TypeError, ValueError):
        return None


def visao(c, lances):
    p, d = c.p, c.d
    off = {r: t0 / TR for r, t0 in c.t0.items()}
    J = _tab(d, 'replay_jogadores')
    nome = {int(a): str(b) for a, b in zip(J.p, J.nome)}
    eu_nome = nome[int(J[J.eu.astype(str) == 'True'].p.iloc[0])]
    Tt = _tab(d, 'replay_tiros')
    for col in ('r', 't', 'p'):
        Tt[col] = pd.to_numeric(Tt[col], errors='coerce')
    dk = [l for l in lances if l.get('tipo') == 'duelo']
    ticks, jan = set(), {}
    for l in dk:
        if l['r'] not in off:
            continue
        a = int(round((l['t0'] - 8 + off[l['r']]) * TR))
        b = int(round((max(l['t_fim'], l['t0']) + 1 + off[l['r']]) * TR))
        jan[l['id']] = (a, b)
        ticks.update(range(a - a % 4, b + 1, 4))
    vis, traj = [], []
    if ticks:
        df = p.parse_ticks(['CCSPlayerPawn.m_bSpottedByMask', 'X', 'Y', 'Z', 'pitch', 'yaw', 'team_num', 'is_alive'], ticks=sorted(ticks))
        df = df.rename(columns={'CCSPlayerPawn.m_bSpottedByMask': 'mask'})
        sid = df.groupby('name').steamid.first().to_dict()
        g = {n: x.drop_duplicates('tick').set_index('tick').sort_index() for n, x in df.groupby('name')}
        for l in dk:
            if l['id'] not in jan or l['adv'] not in g or eu_nome not in g:
                continue
            a, b = jan[l['id']]
            o = off[l['r']]
            eu, av = g[eu_nome].loc[a:b], g[l['adv']].loc[a:b]
            if not len(eu) or not len(av):
                continue
            s_eu, s_adv = sid[eu_nome], sid[l['adv']]
            eu_ve = [s_eu in (m if m is not None else []) for m in av['mask']]
            adv_ve = [s_adv in (m if m is not None else []) for m in eu['mask'].reindex(av.index)]
            time_eu = eu.team_num.iloc[0]
            col = [n for n, x in g.items() if n not in (eu_nome, l['adv']) and len(x) and x.team_num.iloc[0] == time_eu]
            col_sid = {sid[n]: n for n in col}
            col_ve, col_quem = [], []
            for m in av['mask']:
                q = [col_sid[x] for x in (m if m is not None else []) if x in col_sid]
                col_ve.append(bool(q))
                col_quem.append(q)
            ta = [(x / TR) - o for x in av.index]
            iv_eu, iv_adv, iv_col = _intervalos(ta, eu_ve), _intervalos(ta, adv_ve), _intervalos(ta, col_ve)
            ref = _num(l['t_tiro1']) if _num(l['t_tiro1']) is not None else (_num(l['t_dano1']) if _num(l['t_dano1']) is not None else l['t_int'])
            t_vi_eu = _inicio_contato(iv_eu, ref, l['t_fim'])
            t_vi_adv = _inicio_contato(iv_adv, ref, l['t_fim'])
            lim = t_vi_eu if t_vi_eu is not None else ref
            ult_col, quem_col = None, ''
            for t, v, q in zip(ta, col_ve, col_quem):
                if t <= lim and v:
                    ult_col, quem_col = t, ', '.join(q)
            t0k = int(round((l['t0'] + o) * TR))

            def em(x, tk):
                x2 = x.loc[:tk]
                return x2.iloc[-1] if len(x2) else x.iloc[0]
            e0, a0 = em(eu, t0k), em(av, t0k)
            mira_ = ''
            if _num(l['t_tiro1']) is not None:
                tk = int(round((_num(l['t_tiro1']) + o) * TR))
                e1, a1 = em(eu, tk), em(av, tk)
                dx, dy, dz = a1.X - e1.X, a1.Y - e1.Y, a1.Z - e1.Z
                yaw_al = math.degrees(math.atan2(dy, dx))
                pit_al = -math.degrees(math.atan2(dz, math.hypot(dx, dy)))
                dyaw = ((yaw_al - e1.yaw + 540) % 360) - 180
                mira_ = round(math.hypot(dyaw, pit_al - e1.pitch), 1)
            tm = Tt[(Tt.r == l['r']) & (Tt.p == l['eu_p']) & (Tt.tipo == 'tiro')]
            tiros_antes = int(((tm.t < lim) & (tm.t >= lim - 1.0)).sum())
            fmt = lambda iv: ';'.join(f'{x:.2f}-{y:.2f}' for x, y in iv)  # noqa: E731
            vis.append(dict(id=l['id'], t_vi_eu='' if t_vi_eu is None else round(t_vi_eu, 3), t_vi_adv='' if t_vi_adv is None else round(t_vi_adv, 3),
                            col_ult='' if ult_col is None else round(ult_col, 3), col_quem=quem_col, eu_ve=fmt(iv_eu), adv_ve=fmt(iv_adv),
                            col_ve=fmt(iv_col), jan_ini=round(ta[0], 2), jan_fim=round(ta[-1], 2), mira_err=mira_, tiros_antes=tiros_antes, som='',
                            eu_wx=round(e0.X, 2), eu_wy=round(e0.Y, 2), eu_wz=round(e0.Z, 2), eu_pitch=round(e0.pitch, 2), eu_wyaw=round(e0.yaw, 2),
                            adv_wx=round(a0.X, 2), adv_wy=round(a0.Y, 2), adv_wz=round(a0.Z, 2), adv_pitch=round(a0.pitch, 2), adv_wyaw=round(a0.yaw, 2)))
    # trajetórias curtas (quadros do replay, 0,25 s) para comparar lances lado a lado
    Q = {}
    for r, pp, tm, t0, dt, xs, ys, ws, hs in d['quadros']:
        Q.setdefault((r, pp), []).append((tm, t0, dt, xs, ys, ws, hs))
    for l in dk:
        ref, refn = None, ''
        for cnome, cn in (('t_tiro1', 'tiro'), ('t_dano1', 'dano'), ('t_elim', 'elim')):
            if _num(l.get(cnome)) is not None:
                ref, refn = _num(l[cnome]), cn
                break
        if ref is None:
            continue
        tm_eu = next((sg[0][0] for (r, pp), sg in Q.items() if r == l['r'] and pp == l['eu_p']), None)
        partes = []
        for (r, pp), sg in Q.items():
            if r != l['r']:
                continue
            pts = []
            for tm, t0, dt, xs, ys, ws, hs in sg:
                for i in range(len(xs)):
                    t = t0 + i * dt
                    if ref - 4.01 <= t <= ref + 3.01:
                        pts.append((t, xs[i], ys[i], ws[i], hs[i], tm))
            if not pts:
                continue
            x0 = pts[0]
            lado = 'e' if pp == l['eu_p'] else 'a' if pp == l.get('adv_p') else ('c' if x0[5] == tm_eu else 'o')
            if lado in ('e', 'a') or math.hypot(x0[1] - l['eu_x'], x0[2] - l['eu_y']) < 600:
                partes.append(f"{nome.get(pp, '?')}|{lado}|" + ';'.join(f'{t - ref:.2f},{x:.0f},{y:.0f},{w:.0f},{h}' for t, x, y, w, h, _ in pts))
        traj.append(dict(id=l['id'], ref=refn, t_ref=round(ref, 3), tr=' #'.join(partes)))
    return dict(lances_vis=vis, lances_traj=traj)


# ---------------------------------------------------------------- spray
SPRAY_ARMA = {'ak47': 'AK-47', 'm4a1': 'M4A4', 'm4a1_silencer': 'M4A1-S', 'galilar': 'Galil/FAMAS', 'famas': 'Galil/FAMAS',
              'aug': 'AUG/SG', 'sg556': 'AUG/SG', 'mac10': 'SMG', 'mp9': 'SMG', 'mp7': 'SMG', 'mp5sd': 'SMG', 'ump45': 'SMG',
              'p90': 'SMG', 'bizon': 'SMG'}
BALA_MAX = 15


def spray(c):
    """Acerto por bala da rajada (1ª, 2ª, …) e quanto a mira foi puxada para baixo, seu e do lobby, por arma."""
    p, ME = c.p, c.ME
    dentro = lambda t: any(x['t0'] <= t <= x['t1'] for x in c.R)  # noqa: E731
    wf = p.parse_event('weapon_fire')
    wf['sid'] = wf.user_steamid.map(s)
    wf['w'] = wf.weapon.str.replace('weapon_', '', regex=False)
    wf = wf[wf.w.isin(SPRAY_ARMA) & wf.tick.map(dentro)].sort_values(['sid', 'tick'])
    if not len(wf):
        return dict(spray=[])
    hu = p.parse_event('player_hurt')
    hu['a'] = hu.attacker_steamid.map(s)
    hu['u'] = hu.user_steamid.map(s)
    st = p.parse_ticks(['pitch', 'team_num'], ticks=sorted(set(wf.tick.astype(int))))
    st['steamid'] = st.steamid.astype(str)
    pit = {(int(t), sid): (pt, tm) for t, sid, pt, tm in zip(st.tick, st.steamid, st.pitch, st.team_num)}
    acertos = {}
    for a, u, t in zip(hu.a, hu.u, hu.tick):
        if a != u:
            acertos.setdefault(a, []).append((int(t), u))
    agg = {}
    for sid, g in wf.groupby('sid'):
        hs = acertos.get(sid, [])
        raj, ult, uw = [], None, None
        rajadas = []
        for t, w in zip(g.tick.astype(int), g.w):
            if ult is None or t - ult > 12 or w != uw:
                if raj:
                    rajadas.append(raj)
                raj = []
            raj.append((t, w))
            ult, uw = t, w
        if raj:
            rajadas.append(raj)
        for rj in rajadas:
            pt0, tm = pit.get((rj[0][0], sid), (None, None))
            # acerto de cada bala: dano num inimigo até 3 ticks depois do tiro
            bal = []
            for t, w in rj:
                hit = any(t <= ht <= t + 3 and pit.get((t, u), (None, tm))[1] != tm for ht, u in hs)
                bal.append(hit)
            if not any(bal) or len(rj) < 2:  # só rajadas de duelo (acertou alguém)
                continue
            arma = SPRAY_ARMA[rj[0][1]]
            quem = 'eu' if sid == ME else 'lobby'
            for i, ((t, w), hit) in enumerate(zip(rj, bal)):
                b = min(i + 1, BALA_MAX)
                o = agg.setdefault((quem, arma, b), dict(partida=c.k, mapa=c.mapa, quem=quem, arma=arma, bala=b, n=0, acertos=0, puxada=0.0, n_p=0, rajadas=0))
                o['n'] += 1
                o['acertos'] += int(hit)
                if i == 0:
                    o['rajadas'] += 1
                pt = pit.get((t, sid), (None,))[0]
                if pt is not None and pt0 is not None and not (pd.isna(pt) or pd.isna(pt0)):
                    o['puxada'] += float(pt - pt0)
                    o['n_p'] += 1
    out = []
    for o in agg.values():
        o['puxada'] = round(o['puxada'] / o['n_p'], 2) if o['n_p'] else None
        out.append(o)
    return dict(spray=out)


PARTES = [('placar', placar), ('economia', economia), ('granadas', granadas), ('mira', mira), ('duelos', duelos), ('spray', spray), ('trocas', TC.contexto)]


def gera(dem, k, sid, d, lances, so=None, ant=None):
    """Devolve ({nome do conjunto: linhas}, partes que falharam, {parte: versão}, {parte: conjuntos}).

    so: partes a refazer (None = todas). As outras vêm de `ant` (o deb_<k>.json anterior), desde que ele diga
    quais conjuntos cada parte gerou; senão a parte é refeita também."""
    from ..versao import PARTES_V
    c = Ctx(dem, k, sid, d)
    out, falhas, versoes, chaves = {}, [], {}, {}
    ant_ch = (ant or {}).get('partes_chaves') or {}
    ant_v = (ant or {}).get('partes_v') or {}
    for nome, fn in PARTES + [('visao', lambda c_: visao(c_, lances))]:
        if so is not None and nome not in so and nome in ant_ch and nome in ant_v and all(x in ant for x in ant_ch[nome]):
            out.update({x: ant[x] for x in ant_ch[nome]})
            versoes[nome], chaves[nome] = ant_v[nome], ant_ch[nome]
            continue
        try:
            r = fn(c)
            out.update(r)
            versoes[nome], chaves[nome] = PARTES_V[nome], sorted(r)
        except Exception as e:
            traceback.print_exc()
            falhas.append(f'{"visão" if nome == "visao" else nome}: {e}')
            # como antes: a parte que falhou não é tentada de novo a cada abertura, só quando a versão dela mudar
            versoes[nome], chaves[nome] = PARTES_V[nome], []
    return out, falhas, versoes, chaves
