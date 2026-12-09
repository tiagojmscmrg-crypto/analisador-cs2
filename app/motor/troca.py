"""Condição de troca: quando dá para dizer que você podia trocar a morte de um colega.

Distância no plano (radar) sozinha não basta: dois jogadores a 8 m no radar podem estar em andares diferentes
(Nuke) ou separados por parede. Por isso a regra tem três degraus, e cada um diz o que já foi conferido:
  1. proximidade no plano: você vivo a até PERTO_M do colega no instante da morte dele;
  2. mesmo nível: diferença de altura até NIVEL_M entre você e o colega (posição Z da demo);
  3. visão do assassino: o próprio jogo marcou o assassino como visto por você (m_bSpottedByMask,
     o mesmo sinal que acende o inimigo no radar do jogo) entre a morte e JANELA_S segundos depois.
Só há "condição de troca" com os três. Sem Z ou sem a marcação de visão (partida analisada antes desta regra),
a situação fica "só proximidade no plano": aparece com a distância observada e o que falta, e não entra no
denominador da meta.
"""
import math

UNID_M = 39.37      # unidades do jogo por metro (usado no resto do programa)
PERTO_M = 15.0
NIVEL_M = 2.5       # um lance de escada; andares da Nuke ficam a 4–9 m
JANELA_S = 5.0


def classifica(d_plano, dz, viu):
    """d_plano e dz em metros (dz pode ser None); viu: True/False/None (None = sem o dado).
    Devolve (estado, motivo). estado: 'longe' | 'outro_nivel' | 'sem_visao' | 'condicao' | 'so_plano'."""
    if d_plano is None:
        return 'sem_posicao', 'sem a posição de um dos dois'
    if d_plano > PERTO_M:
        return 'longe', f'colega a {d_plano:.0f} m no plano (mais de {PERTO_M:.0f} m)'
    if dz is None or viu is None:
        falta = ' e '.join(x for x, f in (('a altura (andar)', dz is None), ('se você chegou a ver o assassino', viu is None)) if f)
        return 'so_plano', f'colega a {d_plano:.0f} m no plano; falta conferir {falta}'
    if abs(dz) > NIVEL_M:
        return 'outro_nivel', f'colega a {d_plano:.0f} m no plano, mas {_v(abs(dz))} m {"abaixo" if dz > 0 else "acima"} de você (outro andar)'
    if not viu:
        return 'sem_visao', f'colega a {d_plano:.0f} m e no mesmo nível, mas o jogo não marcou o assassino como visto por você em {JANELA_S:.0f} s'
    return 'condicao', f'colega a {d_plano:.0f} m, mesmo nível, e você viu o assassino'


def _v(x):
    return f'{x:.1f}'.replace('.', ',')


def contexto(c):
    """Para cada morte de colega com você vivo: distâncias com altura, visão do assassino e se você trocou."""
    import pandas as pd
    p, ME = c.p, c.ME
    TR = 64
    de = p.parse_event('player_death')
    if not len(de):
        return dict(trocas_ctx=[])
    de['a'] = de.attacker_steamid.astype(str)
    de['u'] = de.user_steamid.astype(str)
    if 'is_warmup_period' in de:
        de = de[~de.is_warmup_period.astype(bool)]
    tks = sorted(int(t) for t in de.tick)
    base = p.parse_ticks(['X', 'Y', 'Z', 'team_num', 'is_alive', 'name'], ticks=[t - 1 for t in tks])
    base['steamid'] = base.steamid.astype(str)
    eu = base[base.steamid == ME]
    meu_tm = {int(t) + 1: int(tm) for t, tm in zip(eu.tick, eu.team_num)}
    cand = []
    for d in de.itertuples():
        t = int(d.tick)
        tm = meu_tm.get(t)
        if tm is None or d.u == ME or d.a in ('', 'nan', 'None', ME):
            continue
        g = base[base.tick == t - 1]
        me, v, a = g[g.steamid == ME], g[g.steamid == d.u], g[g.steamid == d.a]
        if not len(me) or not bool(me.is_alive.iloc[0]) or not len(v) or int(v.team_num.iloc[0]) != tm or (len(a) and int(a.team_num.iloc[0]) == tm):
            continue
        cand.append((t, d, me.iloc[0], v.iloc[0], a.iloc[0] if len(a) else None))
    # visão: máscara de "visto por" do assassino, de 0,125 s em 0,125 s, nos 5 s depois da morte
    jan = sorted({t + i for t, *_ in cand for i in range(0, int(JANELA_S * TR) + 1, 8)})
    vis = {}
    if jan:
        try:
            m = p.parse_ticks(['CCSPlayerPawn.m_bSpottedByMask', 'is_alive'], ticks=jan)
            m['steamid'] = m.steamid.astype(str)
            for tk, sid, mask, viv in zip(m.tick, m.steamid, m['CCSPlayerPawn.m_bSpottedByMask'], m.is_alive):
                vis[(int(tk), sid)] = (ME in [str(x) for x in (mask if mask is not None else [])], bool(viv))
        except Exception:
            vis = None
    eu_alive = {}
    if vis is not None and jan:
        mm = p.parse_ticks(['is_alive'], ticks=jan)
        mm['steamid'] = mm.steamid.astype(str)
        eu_alive = {int(tk): bool(v_) for tk, sid, v_ in zip(mm.tick, mm.steamid, mm.is_alive) if sid == ME}
    out = []
    for t, d, me, v, a in cand:
        R0 = c.rnd(t)
        if not R0:
            continue
        dpl = math.hypot(me.X - v.X, me.Y - v.Y) / UNID_M
        dz = (me.Z - v.Z) / UNID_M
        da = dza = None
        if a is not None:
            da = math.hypot(me.X - a.X, me.Y - a.Y) / UNID_M
            dza = (me.Z - a.Z) / UNID_M
        viu, t_viu = None, None
        if vis is not None:
            viu = False
            for i in range(0, int(JANELA_S * TR) + 1, 8):
                if not eu_alive.get(t + i, True):
                    break
                x = vis.get((t + i, d.a))
                if x and x[0] and x[1]:
                    viu, t_viu = True, i / TR
                    break
        troca = de[(de.a == ME) & (de.u == d.a) & (de.tick >= t) & (de.tick <= t + JANELA_S * TR)]
        dpl, dz = float(dpl), float(dz)
        da = None if da is None else float(da)
        dza = None if dza is None else float(dza)
        est, mot = classifica(dpl, dz, viu)
        out.append(dict(partida=c.k, r=R0['r'], t=round((t - R0['t0']) / TR, 2), colega=str(d.user_name), assassino=str(d.attacker_name),
                        d_plano=round(dpl, 1), dz=round(dz, 1), d_ass=None if da is None else round(da, 1), dz_ass=None if dza is None else round(dza, 1),
                        viu=viu, t_viu=t_viu, trocou=bool(len(troca)), t_troca=round((int(troca.tick.iloc[0]) - t) / TR, 2) if len(troca) else None,
                        estado=est, motivo=mot))
    return dict(trocas_ctx=out)
