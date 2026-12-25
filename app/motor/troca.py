"""Condição de troca: quando a demo mostra que você podia ter trocado a morte de um colega (regra 2).

Fatos, cálculo e hipótese ficam separados em cada linha:
  - evento: partida, round, tick da morte, colega, agressor (identidade e nome);
  - troca (regra oficial de app/estat/trocas.py, a mesma do placar): se a morte foi trocada por alguém do time,
    se foi por você, o tempo e se ficou "vingada sem par" (o agressor caiu, mas a troca ficou com uma morte mais recente);
  - posição no instante anterior à morte: distância e diferença de altura até a vítima e até o agressor (só fatos;
    a altura do agressor não filtra nada);
  - marcação: o próprio jogo marcou o agressor como visto por você (m_bSpottedByMask, o sinal que acende o inimigo
    no radar), lida de 0,125 s em 0,125 s a partir da morte, com a cobertura da leitura.

A marcação não prova percepção, tiro possível nem culpa: é o registro de radar do jogo.

Degraus da condição:
  1. proximidade no plano: você vivo a até PERTO_M do colega;
  2. mesmo nível: diferença de altura até NIVEL_M entre você e o colega;
  3. marca do agressor para você observada até LIMITE_MARCA_S (inclusive) — limite EXPERIMENTAL, a validar.
Primeira marca depois do limite = "tardia": vai para revisão e fica fora da meta (numerador e denominador).
Leitura incompleta (máscara nula ou em formato inesperado, linha de vida ausente, marca no mesmo tick da sua morte ou
da do agressor) conserva a incerteza: "indeterminado", também fora da meta. Uma marca observada depois de uma lacuna
não prova que não houve marca antes; por isso, com lacuna antes do limite, marca posterior ao limite não vira "tardia".
A leitura para no fim do round, na sua morte ou na do agressor; o fim da janela é o menor entre o fim do round e
JANELA_S. Mortes fora do round (antes do fim do freeze, pós-round, fim desconhecido) não geram linha.
"""
import math

UNID_M = 39.37      # unidades do jogo por metro (usado no resto do programa)
PERTO_M = 15.0
NIVEL_M = 2.5       # um lance de escada; andares da Nuke ficam a 4–9 m
JANELA_S = 5.0      # janela de troca da regra oficial (app/estat/trocas.JANELA_PADRAO)
LIMITE_MARCA_S = 2.0   # EXPERIMENTAL: primeira marca até este tempo (inclusive) para contar como condição
PASSO_TK = 8        # 0,125 s
TR = 64
REGRA = 2
# armas que o demoparser2 0.42.2 usa para morte pelo mundo (observadas nas demos: queda = matador igual à vítima com
# 'world'; bomba = sem matador com 'planted_c4'). Sem uma delas, a causa não é inferida.
MUNDO_ARMAS = ('world', 'planted_c4')
INTERRUPCAO = {'mundo': 'pelo mundo: queda ou bomba', 'suicidio': 'por ele mesmo', 'team_kill': 'por um colega dele'}


def _v(x):
    return f'{x:.1f}'.replace('.', ',')


def _s(x):
    return (f'{x:.3f}'.rstrip('0').rstrip('.') if x is not None else '?').replace('.', ',')


def classifica(d_plano, dz, viu, marca=None):
    """d_plano e dz em metros (dz pode ser None); viu: True/False/None (None = sem o dado).
    marca (opcional): 'precoce' | 'tardia' | 'indeterminada' | 'sem_marca' — categoria da primeira marca.
    Devolve (estado, motivo). estado: 'sem_posicao' | 'longe' | 'outro_nivel' | 'so_plano' | 'indeterminado' |
    'tardia' | 'sem_visao' | 'condicao'."""
    if d_plano is None:
        return 'sem_posicao', 'sem a posição de um dos dois'
    if d_plano > PERTO_M:
        return 'longe', f'colega a {d_plano:.0f} m no plano (mais de {PERTO_M:.0f} m)'
    if dz is not None and abs(dz) > NIVEL_M:
        return 'outro_nivel', f'colega a {d_plano:.0f} m no plano, mas {_v(abs(dz))} m {"abaixo" if dz > 0 else "acima"} de você (outro andar)'
    if marca == 'indeterminada' and dz is not None:
        return 'indeterminado', f'colega a {d_plano:.0f} m e no mesmo nível; a leitura da marca do jogo ficou incompleta'
    if dz is None or viu is None:
        falta = ' e '.join(x for x, f in (('a altura (andar)', dz is None), ('a marca do assassino pelo jogo', viu is None)) if f)
        return 'so_plano', f'colega a {d_plano:.0f} m no plano; falta conferir {falta}'
    if marca == 'tardia':
        return 'tardia', f'colega a {d_plano:.0f} m e no mesmo nível; nenhuma marca do assassino para você até {_s(LIMITE_MARCA_S)} s, só depois'
    if not viu:
        return 'sem_visao', f'colega a {d_plano:.0f} m e no mesmo nível, sem marca do assassino para você nas amostras lidas'
    return 'condicao', f'colega a {d_plano:.0f} m e no mesmo nível; marca do assassino para você observada até {_s(LIMITE_MARCA_S)} s'


def categoria(t_viu, t_lacuna, limite=LIMITE_MARCA_S):
    """Categoria da primeira marca para um limite (s). t_viu: primeira marca utilizável (s) ou None;
    t_lacuna: primeira amostra desconhecida (s) ou None. Usada também na comparação de limites."""
    if t_viu is not None:
        if t_viu <= limite:
            return 'precoce'            # com lacuna antes, ainda prova uma marca dentro do limite (cobertura parcial)
        if t_lacuna is not None and t_lacuna <= limite:
            return 'indeterminada'      # podia haver marca antes do limite na lacuna
        return 'tardia'
    return 'indeterminada' if t_lacuna is not None else 'sem_marca'


def _bool3(x):
    if x is None:
        return None
    try:
        if isinstance(x, float) and math.isnan(x):
            return None
    except TypeError:
        return None
    if isinstance(x, (bool, int)) or type(x).__name__ in ('bool_', 'bool'):
        return bool(x)
    return None


def _marca(mask, me):
    """True/False se a máscara é uma sequência de identidades (contrato do demoparser2 0.42.2: lista; também tupla ou
    array). Lista vazia = sem marca. Dicionário, texto ou qualquer outro formato = desconhecido (None)."""
    if isinstance(mask, (list, tuple)) or type(mask).__name__ == 'ndarray':
        try:
            return me in [str(x) for x in list(mask)]
        except TypeError:
            return None
    return None


def _num(x):
    """Número finito ou None (NaN, None, texto)."""
    try:
        f = float(x)
    except (TypeError, ValueError):
        return None
    return f if math.isfinite(f) else None


def _time(x):
    """Time 2/3 como int, ou None se ausente/NaN/inválido."""
    f = _num(x)
    return int(f) if f is not None and f in (2.0, 3.0) else None


def _dist(p, q):
    """(d_plano, dz) em metros entre duas linhas; None no que faltar (sem XY = posição desconhecida; sem Z = altura)."""
    if p is None or q is None:
        return None, None
    px, py, qx, qy = _num(p.X), _num(p.Y), _num(q.X), _num(q.Y)
    pz, qz = _num(p.Z), _num(q.Z)
    d = None if None in (px, py, qx, qy) else math.hypot(px - qx, py - qy) / UNID_M
    z = None if None in (pz, qz) else (pz - qz) / UNID_M
    return d, z


def _r1(x):
    return None if x is None else round(x, 1)


def _vazio(s):
    return s in ('', 'nan', 'None', 'NaN', None)


def leitura(t, a, ME, fim_tk, mortes_tk, vis):
    """Amostras da marcação depois da morte (tick t) do colega, para o agressor `a` visto por ME.
    fim_tk: menor entre o fim do round e t + janela. mortes_tk: {sid: primeiro tick de morte >= t} de ME e de `a`.
    vis: {(tick, sid): (marca True/False/None, vivo True/False/None)}. Uma marca no mesmo tick de uma eliminação
    pertinente (inclusive o seu abate do agressor) não tem ordem comprovada: a eliminação não ordena a percepção
    anterior e pode vir de utilitário lançado antes. Devolve o resumo da cobertura:
    t_viu (primeira marca utilizável), t_lacuna (primeira amostra desconhecida), n_amostras, n_desconhecidas,
    parada ('marca' | 'janela' | 'fim_round' | 'sua_morte' | 'morte_assassino' | 'ordem_incerta') e t_leitura."""
    m_eu, m_a = mortes_tk.get(ME), mortes_tk.get(a)
    stop = min([x for x in (m_eu, m_a) if x is not None], default=None)
    quem = lambda: 'sua_morte' if stop == m_eu else 'morte_assassino'  # noqa: E731
    n = n_desc = 0
    t_viu = t_lacuna = None
    t_leitura = 0.0
    parada = 'fim_round' if fim_tk < t + int(round(JANELA_S * TR)) else 'janela'
    for i in range(0, int(round(JANELA_S * TR)) + 1, PASSO_TK):
        tk = t + i
        if tk > fim_tk:
            break
        if stop is not None and tk > stop:
            parada = quem()
            break
        ag = vis.get((tk, a))
        eu = vis.get((tk, ME))
        mk = ag[0] if ag else None
        if stop is not None and tk == stop:
            # amostra no mesmo tick de uma eliminação pertinente (sua ou do agressor): a ordem não está provada
            n += 1
            t_leitura = i / TR
            if mk is not False:
                n_desc += 1
                t_lacuna = i / TR if t_lacuna is None else t_lacuna
                parada = 'ordem_incerta' if mk else quem()
            else:
                parada = quem()
            break
        vivo_eu = eu[1] if eu else None
        vivo_a = ag[1] if ag else None
        if vivo_eu is False or vivo_a is False:
            parada = 'sua_morte' if vivo_eu is False else 'morte_assassino'
            break
        n += 1
        t_leitura = i / TR
        if vivo_eu is None or vivo_a is None or mk is None:
            n_desc += 1
            if t_lacuna is None:
                t_lacuna = i / TR
        elif mk:
            t_viu = i / TR
            parada = 'marca'
            break
    return dict(t_viu=t_viu, t_lacuna=t_lacuna, n_amostras=n, n_desconhecidas=n_desc, parada=parada, t_leitura=round(t_leitura, 3))


def contexto(c):
    """Para cada morte de colega com você vivo: troca (regra oficial), posição com altura e marcação do agressor."""
    from ..estat import trocas as TO
    p, ME = c.p, c.ME
    jan_tk = int(round(JANELA_S * TR))
    de = p.parse_event('player_death')
    if not len(de):
        return dict(trocas_ctx=[])
    de = de.reset_index(drop=True)
    de['a'] = de.attacker_steamid.astype(str)
    de['u'] = de.user_steamid.astype(str)
    if 'is_warmup_period' in de:
        de = de[~de.is_warmup_period.astype(bool)]
    de = de.assign(ordem_ev=range(len(de))).sort_values(['tick', 'ordem_ev'], kind='stable')
    # fonte canônica: a mesma eliminação registrada mais de uma vez (mesmo tick, matador e vítima) vale uma vez,
    # como na deduplicação da regra oficial; pareamento, candidatos, leitura e paradas usam esta mesma lista
    de = de.drop_duplicates(subset=['tick', 'a', 'u'], keep='first')
    tks = sorted({int(t) for t in de.tick})
    base = p.parse_ticks(['X', 'Y', 'Z', 'team_num', 'is_alive', 'name'], ticks=[t - 1 for t in tks])
    base['steamid'] = base.steamid.astype(str)
    por_tick = {int(tk): g for tk, g in base.groupby('tick')}
    time_em = {(int(tk), sid): _time(tm) for tk, sid, tm in zip(base.tick, base.steamid, base.team_num)}
    rep = base.groupby(['tick', 'steamid']).size()
    repetido = {(int(tk), sid) for (tk, sid), n in rep.items() if n > 1}   # mesma identidade em dois jogadores (ex.: bots 0)
    eu = base[base.steamid == ME]
    meu_tm = {int(t) + 1: _time(tm) for t, tm in zip(eu.tick, eu.team_num) if _time(tm) is not None}

    # pareamento oficial por round: só eliminações dentro do round (t0 ≤ tick ≤ fim), na ordem dos eventos
    rounds = {}
    for d in de.itertuples():
        R = c.rnd(int(d.tick))
        if R and R.get('t1') is not None and R['t0'] <= int(d.tick) <= R['t1']:
            rounds.setdefault(R['r'], []).append(d)
    oficial = {}   # índice da morte (ordem_ev) -> dict(trocada, por_voce, dt, vingada_sem_par, tipo)
    elim = {}      # round -> [(tick, matador, vítima, tipo)] das eliminações dentro do round
    for r, ds in rounds.items():
        ms = []
        for d in ds:
            t1 = int(d.tick) - 1
            a_ = None if _vazio(d.a) else d.a
            amb = (t1, d.a) in repetido or (t1, d.u) in repetido
            mundo = str(getattr(d, 'weapon', '') or '') in MUNDO_ARMAS
            ms.append(dict(t=int(d.tick) / TR, a=a_, v=d.u, ta=time_em.get((t1, d.a)), tv=time_em.get((t1, d.u)), ambigua=amb, mundo=mundo, _o=d.ordem_ev))
        cl = TO.classifica(ms, JANELA_S)
        elim[r] = [(int(round(m['t'] * TR)), m['a'], m['v'], m['tipo'], m['_o']) for m in cl]
        for m in cl:
            info = dict(trocada=bool(m['trade_death']), por_voce=False, dt=m['dt'] if m['trade_death'] else None,
                        vingada_sem_par=bool(m['vingada_sem_par']), tipo=m['tipo'])
            if m['trade_death'] and m['par'] is not None:
                info['por_voce'] = cl[m['par']]['a'] == ME
            oficial[m['_o']] = info

    cand, diag = [], []
    for d in de.itertuples():
        t = int(d.tick)
        tm = meu_tm.get(t)
        if d.u == ME or _vazio(d.a) or d.a == ME:
            continue
        g = por_tick.get(t - 1)
        if g is None:
            continue
        me, v, a = g[g.steamid == ME], g[g.steamid == d.u], g[g.steamid == d.a]
        vivo_eu = _bool3(me.is_alive.iloc[0]) if len(me) == 1 else None
        Rd = c.rnd(t)
        no_round = bool(Rd and Rd.get('t1') is not None and Rd['t0'] <= t <= Rd['t1'])
        # diagnóstico de qualidade (fora da meta): candidato plausível que não pôde ser confirmado como colega
        if no_round and len(me) == 1 and vivo_eu is not False:
            mot_d = ('seu_time_desconhecido' if tm is None else 'colega_sem_linha' if len(v) != 1
                     else 'time_colega_desconhecido' if _time(v.team_num.iloc[0]) is None else None)
            if mot_d:
                diag.append(dict(regra=REGRA, partida=c.k, r=Rd['r'], tick=t, t=round((t - Rd['t0']) / TR, 2), colega_id=d.u,
                                 assassino_id=d.a, motivo=mot_d))
        if tm is None or not len(me) or vivo_eu is False or len(v) != 1 or _time(v.team_num.iloc[0]) != tm:
            continue     # você morto, ou o colega não confirmado no seu time (time ausente/NaN): sem linha
        if len(a) == 1 and _time(a.team_num.iloc[0]) == tm:
            continue     # eliminação por alguém do seu time
        R0 = c.rnd(t)
        if not R0 or R0.get('t1') is None or not (R0['t0'] <= t <= R0['t1']):
            continue   # antes do fim do freeze (pós-round anterior), pós-round ou fim desconhecido: fora (não penaliza),
            #            o mesmo recorte do pareamento oficial
        cand.append((t, d, me.iloc[0], v.iloc[0], a.iloc[0] if len(a) == 1 else None, R0, vivo_eu))

    # marcação e vida de todos, de 0,125 s em 0,125 s até o fim da janela (ou do round)
    jan = sorted({t + i for t, _d, _m, _v, _a, R0, _ve in cand for i in range(0, jan_tk + 1, PASSO_TK) if t + i <= R0['t1']})
    vis = {}
    if jan:
        try:
            m = p.parse_ticks(['CCSPlayerPawn.m_bSpottedByMask', 'is_alive'], ticks=jan)
            m['steamid'] = m.steamid.astype(str)
            vistos = {}
            for tk, sid, mask, viv in zip(m.tick, m.steamid, m['CCSPlayerPawn.m_bSpottedByMask'], m.is_alive):
                ch = (int(tk), sid)
                vistos[ch] = vistos.get(ch, 0) + 1
                vis[ch] = (_marca(mask, ME), _bool3(viv))
            for ch, n in vistos.items():
                if n > 1:
                    vis[ch] = (None, None)    # identidade repetida no mesmo tick: não associa
        except Exception:
            vis = None
    mortes = {}
    for d in de.itertuples():
        mortes.setdefault(d.u, []).append(int(d.tick))

    out = []
    for t, d, me, v, a, R0, vivo_eu in cand:
        dpl, dz = _dist(me, v)
        da, dza = _dist(me, a)
        fim_tk = min(t + jan_tk, int(R0['t1']))
        lei = None
        if vis is not None:
            mt = {s: next((x for x in sorted(mortes.get(s, [])) if x >= t), None) for s in (ME, d.a)}
            lei = leitura(t, d.a, ME, fim_tk, mt, vis)
        cat = categoria(lei['t_viu'], lei['t_lacuna']) if lei else None
        viu = None if lei is None else (True if lei['t_viu'] is not None else (None if cat == 'indeterminada' else False))
        est, mot = classifica(dpl, dz, viu, cat)
        # causa estruturada (o motivo em texto traz tempos e distâncias; a tela agrega por esta chave)
        causa = {'sem_posicao': 'posicao_ausente', 'sem_visao': 'sem_marca'}.get(est, est)
        if est == 'so_plano':
            causa = 'altura_ausente' if dz is None else 'marca_nao_lida'
        elif est == 'indeterminado':
            causa = 'ordem_incerta' if lei and lei['parada'] == 'ordem_incerta' else 'leitura_marca_incompleta'
        if vivo_eu is None and est not in ('sem_posicao', 'longe', 'outro_nivel'):
            est, mot, causa = 'indeterminado', 'sua vida no instante da morte do colega é desconhecida', 'vida_desconhecida'
        t_rest = None
        cob = None
        if lei:
            cob = 'insuficiente' if cat == 'indeterminada' else ('parcial' if lei['n_desconhecidas'] else 'completa')
        if lei and lei['t_viu'] is not None:
            t_rest = round((fim_tk - (t + lei['t_viu'] * TR)) / TR, 3)
            if cob == 'parcial':   # com lacuna antes: a marca pode não ser a primeira
                mot += (f' (marca observada a +{_s(lei["t_viu"])} s; {_s(t_rest)} s até o fim da janela; '
                        f'cobertura parcial: sem dado a +{_s(lei["t_lacuna"])} s)')
            else:
                mot += f' (primeira marca a +{_s(lei["t_viu"])} s; {_s(t_rest)} s até o fim da janela)'
        elif lei and cat == 'indeterminada':
            mot += f' (sem dado a +{_s(lei["t_lacuna"])} s)' if lei['parada'] != 'ordem_incerta' else ' (marca no mesmo tick de uma eliminação: ordem não comprovada)'
        elif lei and cat == 'sem_marca':
            mot += f' ({_s(lei["t_leitura"])} s lidos)'
        of = oficial.get(d.ordem_ev, dict(trocada=False, por_voce=False, dt=None, vingada_sem_par=False, tipo='desconhecido'))
        # pareamento confiável só se a própria morte e toda eliminação do agressor (como matador ou vítima) na janela
        # têm time e identidade conhecidos; senão a troca não é verificável (não vira "sem troca")
        # só eliminações do mesmo round, até o fim do recorte (menor entre fim do round e a janela) e depois da morte
        # do colega na ordem dos eventos (no mesmo tick vale a ordem registrada)
        envolv = [e for e in elim.get(R0['r'], []) if t <= e[0] <= fim_tk and (e[0] > t or e[4] > d.ordem_ev) and d.a in (e[1], e[2])]
        mot_par = None
        if of['tipo'] != 'inimigo':
            mot_par = 'falta o time ou a identidade de um dos envolvidos no instante da morte do colega'
        elif any(e[3] == 'desconhecido' for e in envolv):
            mot_par = 'falta o time ou a identidade de um envolvido numa eliminação do assassino dentro da janela'
        resp = next((e[0] for e in envolv if e[2] == d.a and e[1] == ME), None)
        # seu abate do assassino depois do recorte (pós-round ou outro round), até 5 s: fato separado, não é resposta
        fora_rec = None
        if resp is None:
            fora_rec = next((int(x.tick) for x in de.itertuples() if x.u == d.a and x.a == ME and fim_tk < int(x.tick) <= t + jan_tk), None)
        # o assassino eliminado no recorte por causa conhecida que não é troca (mundo, ele mesmo, colega dele)
        morte_a = next((e for e in envolv if e[2] == d.a), None)
        interrompida = morte_a[3] if morte_a is not None and morte_a[3] in INTERRUPCAO else None
        if mot_par:
            of = dict(trocada=None, por_voce=False, dt=None, vingada_sem_par=None, tipo=of['tipo'])
        out.append(dict(regra=REGRA, partida=c.k, r=R0['r'], tick=t, t=round((t - R0['t0']) / TR, 2), observador='voce',
                        colega=str(d.user_name), colega_id=d.u, assassino=str(d.attacker_name), assassino_id=d.a,
                        d_plano=_r1(dpl), dz=_r1(dz), d_ass=_r1(da), dz_ass=_r1(dza),
                        viu=viu, t_viu=lei['t_viu'] if lei else None, t_lacuna=lei['t_lacuna'] if lei else None,
                        marca=cat, cobertura=cob, t_restante=t_rest, n_amostras=lei['n_amostras'] if lei else 0, n_desconhecidas=lei['n_desconhecidas'] if lei else 0,
                        parada=lei['parada'] if lei else None, t_leitura=lei['t_leitura'] if lei else None,
                        trocada=of['trocada'], trocada_por=('voce' if of['por_voce'] else 'aliado') if of['trocada'] else None,
                        dt_troca=of['dt'], vingada_sem_par=of['vingada_sem_par'],
                        trocou=bool(of['trocada'] and of['por_voce']), t_troca=of['dt'] if of['por_voce'] else None,
                        pareamento='incerto' if mot_par else 'confiavel', motivo_pareamento=mot_par,
                        resposta_sua=resp is not None, t_resposta_sua=None if resp is None else round((resp - t) / TR, 3),
                        t_abate_seu_fora_recorte=None if fora_rec is None else round((fora_rec - t) / TR, 3), interrompida=interrompida,
                        janela_s=JANELA_S, limite_marca_s=LIMITE_MARCA_S, estado=est, causa=causa, motivo=mot))
    return dict(trocas_ctx=out, trocas_diag=diag)
