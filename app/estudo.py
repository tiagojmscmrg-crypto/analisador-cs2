"""Telas de estudo calculadas a partir do Debrief de todas as partidas:
tempo de reação por duelo, situações numéricas, quando você joga melhor e comandos para treinar uma morte."""
import math
import time
from collections import defaultdict

from .estat import ids as _ids
from .notas import _b, _n


def _por_partida(linhas):
    out = defaultdict(list)
    for r in linhas:
        out[int(r.get('partida', 0) or 0)].append(r)
    return out


# ---------------------------------------------------------------- tempo de reação
_TIROS = {}


def _tiros(k, pasta):
    """Tempos de tiro de cada jogador em cada round (tabela replay_tiros do pacote do replay)."""
    import os
    from .motor.pacote import ler_json
    f = os.path.join(pasta, 'rp', f'rp_{k}.json')
    mt = _ids.assinatura(f)   # origem, data em ns, tamanho e índice: muda com o arquivo substituído
    if mt is None:
        return {}
    if _TIROS.get(k, (None,))[0] != mt:
        j = ler_json(f)
        if not _ids.do_arquivo(j, k):   # arquivo de outra partida: nunca mistura os dados
            return {}
        t = j['tabelas']['replay_tiros']
        c = t['c']
        ir, it, ip, iq = c.index('r'), c.index('t'), c.index('p'), c.index('tipo')
        d = defaultdict(list)
        for v in t['v']:
            if v[iq] == 'tiro':
                try:
                    d[(int(v[ir]), int(v[ip]))].append(float(v[it]))
                except (TypeError, ValueError):
                    pass
        for x in d.values():
            x.sort()
        _TIROS[k] = (mt, d)
    return _TIROS[k][1]


def reacao(D, partidas, pasta):
    vis = {v['id']: v for v in D('lances_vis')}
    pm = {p['partida']: p for p in partidas}
    eu_nome = {int(x['partida']): x['nome'] for x in D('placar') if _b(x.get('eu'))}
    duelos = []
    fora = defaultdict(lambda: {'sem_visao': 0, 'depois_3s': 0})  # duelos que não entram na conta, por partida
    for l in D('lances'):
        if l.get('tipo') != 'duelo':
            continue
        v = vis.get(l['id'])
        tv = _n(v.get('t_vi_eu')) if v else None
        if tv is None:
            fora[int(l['partida'])]['sem_visao'] += 1
            continue
        ts = _tiros(int(l['partida']), pasta).get((int(l['r']), int(l.get('eu_p', -1))), [])
        fim = (_n(l.get('t_fim')) or tv) + 0.5
        meu_tiro = next((t for t in ts if tv - 0.5 <= t <= fim), None)
        r = None if meu_tiro is None else round(meu_tiro - tv, 3)
        if r is not None and r > 3:  # tiro muito depois de ver: outra troca, não reação
            fora[int(l['partida'])]['depois_3s'] += 1
            continue
        # tempo até o primeiro dano seu no adversário deste duelo
        ttd = None
        for ev in str(l.get('eventos') or '').split(';'):
            pp = ev.split(':')
            if len(pp) >= 5 and pp[1] == 'dano' and pp[2] == eu_nome.get(int(l['partida'])) and pp[3] == l.get('adv'):
                te = _n(pp[0])
                if te is not None and te >= tv - 0.5:
                    ttd = round(te - tv, 3)
                    break
        if ttd is not None and ttd > 4:
            ttd = None
        tva = _n(v.get('t_vi_adv'))
        cls = 'sem' if r is None else 'prefire' if r < -0.05 else 'rapida' if r <= 0.25 else 'media' if r <= 0.5 else 'lenta'
        p = pm.get(int(l['partida']), {})
        duelos.append(dict(partida=l['partida'], id=l['id'], r=l['r'], t=l['t0'], reacao=r, cls=cls, adv=l.get('adv', ''),
                           lugar=l.get('lugar', ''), resultado=l.get('resultado', ''), arma=l.get('eu_arma', ''), mira=_n(v.get('mira_err')), ttd=ttd,
                           viu_antes=None if tva is None else round(tva - tv, 2), mapa=p.get('mapa', ''), data=p.get('data', '')))
    por = []
    for k, ds in sorted(_por_partida(duelos).items(), key=lambda x: (pm.get(x[0], {}).get('ordem') or x[0])):
        rs = sorted(d['reacao'] for d in ds if d['reacao'] is not None and d['reacao'] >= 0)
        p = pm.get(k, {})
        por.append(dict(partida=k, mapa=p.get('mapa', ''), data=p.get('data', ''), ordem=p.get('ordem'), n=len(ds), fora=fora[int(k)],
                        n_tiro=sum(1 for d in ds if d['reacao'] is not None and d['reacao'] >= 0), n_dano=sum(1 for d in ds if d['ttd'] is not None and d['ttd'] >= 0),
                        mediana=round(rs[len(rs) // 2], 3) if rs else None,
                        mediana_dano=(lambda q: round(q[len(q) // 2], 3) if q else None)(sorted(d['ttd'] for d in ds if d['ttd'] is not None and d['ttd'] >= 0)),
                        lentas=sum(1 for d in ds if d['cls'] in ('lenta', 'sem')), prefire=sum(1 for d in ds if d['cls'] == 'prefire'),
                        venceu_rapida=_taxa([d for d in ds if d['cls'] in ('rapida', 'prefire')]),
                        venceu_lenta=_taxa([d for d in ds if d['cls'] in ('media', 'lenta', 'sem')])))
    # mira na hora de ver o inimigo, por lugar do mapa (onde você deixa a mira mais longe)
    lug = defaultdict(list)
    for d in duelos:
        if d['mira'] is not None:
            lug[(d['mapa'], str(d['lugar']).replace('no ', '', 1))].append(d)
    lugares = []
    for (m, lg), ds in lug.items():
        ms = sorted(d['mira'] for d in ds)
        lugares.append(dict(mapa=m, lugar=lg, n=len(ds), mira=round(ms[len(ms) // 2], 1), venceu=_taxa(ds),
                            ids=[d['id'] for d in ds][:6]))
    lugares.sort(key=lambda x: (-x['n'], -x['mira']))
    return dict(duelos=duelos, partidas=por, lugares=lugares)


def _taxa(ds):
    dd = [d for d in ds if d['resultado'] in ('venceu', 'morreu')]
    return round(100 * sum(1 for d in dd if d['resultado'] == 'venceu') / len(dd)) if len(dd) >= 3 else None


# ---------------------------------------------------------------- situações numéricas
def situacoes(D, partidas):
    from .motor.mapdata import MD
    pm = {p['partida']: p for p in partidas}
    times = {}
    eu_nome = {}
    for x in D('placar'):
        times.setdefault(int(x['partida']), {})[x['nome']] = x.get('time')
        if _b(x.get('eu')):
            eu_nome[int(x['partida'])] = x['nome']
    ganhou = {(int(r['partida']), int(r['r'])): _b(r.get('ganhou')) for r in D('rounds_deb')}
    estados = defaultdict(lambda: [0, 0])  # (mapa, estado) -> [rounds, vitórias]
    clutch = defaultdict(lambda: [0, 0])
    # estados numéricos pela fonte única (app/estat/numerico.py): mesma contagem da Central Estratégica do IGL
    from .estat import ids as _ids, numerico as _num
    els = {k: _ids.elenco(D('placar'), k) for k in times}
    from . import config as _cfg
    from .igl import replaydata as _rpd
    pres = {}
    for k, el_ in els.items():
        try:
            pres[k] = _ids.presentes_por_round(_rpd.carrega(_cfg.pasta_dados(), k), el_)
        except Exception:
            pres[k] = {}
    for (k, r), ks in sorted(_por_round(D('kills_all')).items()):
        el = els.get(k)
        if not el or (k, r) not in ganhou:
            continue
        g = ganhou[(k, r)]
        mapa = pm.get(k, {}).get('mapa', '')
        eu = _ids.norm(eu_nome.get(k))
        ms = [dict(t=_n(x.get('t')) or 0, tv=el['time'].get(_ids.norm(x.get('v'))), v=_ids.norm(x.get('v')))
              for x in sorted(ks, key=lambda x: _n(x.get('t')) or 0) if _b(x.get('valida')) and not _b(x.get('pos_round'))]
        n0 = pres.get(k, {}).get(r, (el['n_meu'], el['n_adv']))
        es, _desc, usadas = _num.estados(ms, n0[0], n0[1])
        vistos = set()
        eu_vivo = True
        for e, m in zip(es, [None] + usadas):
            if m is not None and m['v'] == eu:
                eu_vivo = False
            if e['meu'] <= 0 or e['adv'] <= 0:
                break
            st = f"{e['meu']}v{e['adv']}"
            if st in vistos or st == '5v5':  # o 5v5 inicial não é mostrado; um round que já começa 4v5 conta
                continue
            vistos.add(st)
            for mm in (mapa, ''):
                x = estados[(mm, st)]
                x[0] += 1
                x[1] += g
            if e['meu'] == 1 and eu_vivo and ('c', e['adv']) not in vistos:
                vistos.add(('c', e['adv']))
                for mm in (mapa, ''):
                    x = clutch[(mm, e['adv'])]
                    x[0] += 1
                    x[1] += g
    tab = [dict(mapa=m, estado=e, rounds=n, vitorias=v, pct=round(100 * v / n)) for (m, e), (n, v) in estados.items()]
    cl = [dict(mapa=m, contra=a, rounds=n, vitorias=v, pct=round(100 * v / n)) for (m, a), (n, v) in clutch.items()]
    # duelos: quantos de cada lado estavam vivos e quantos inimigos estavam perto do adversário
    lado_r = {(int(r['partida']), int(r['r'])): r.get('lado', '') for r in D('rounds_deb')}
    du = []
    for l in D('lances'):
        if l.get('tipo') != 'duelo' or l.get('resultado') not in ('venceu', 'morreu'):
            continue
        vm, va = int(_n(l.get('vivos_meu')) or 0), int(_n(l.get('vivos_adv')) or 0)
        md = MD.get(l.get('radar') or '', {})
        px15 = 15 / (float(md.get('scale', 5)) * 0.0254) if md else 120
        perto = 1
        for o in str(l.get('outros') or '').split(';'):
            pp = o.split(':')
            if len(pp) >= 4 and pp[1] == 'a':
                try:
                    if math.hypot(float(pp[2]) - float(l['adv_x']), float(pp[3]) - float(l['adv_y'])) <= px15:
                        perto += 1
                except (TypeError, ValueError, KeyError):
                    pass
        p = pm.get(int(l['partida']), {})
        du.append(dict(partida=l['partida'], mapa=p.get('mapa', ''), r=l['r'], t=l['t0'], venceu=l['resultado'] == 'venceu',
                       contagem='vantagem' if vm > va else 'desvantagem' if vm < va else 'igual', perto=perto,
                       lugar=l.get('lugar', ''), adv=l.get('adv', ''), lado=lado_r.get((int(l['partida']), int(l['r'])), '')))
    return dict(estados=tab, clutch=cl, duelos=du)


def _por_round(linhas):
    out = defaultdict(list)
    for x in linhas:
        out[(int(x['partida']), int(x['r']))].append(x)
    return out


# ---------------------------------------------------------------- quando você joga melhor
FAIXAS = [(0, 6, 'Madrugada (0h–6h)'), (6, 12, 'Manhã (6h–12h)'), (12, 18, 'Tarde (12h–18h)'), (18, 23, 'Noite (18h–23h)'), (23, 24, 'Depois das 23h')]


def quando(partidas, notas):
    nt = {x['partida']: x.get('nota') for x in notas}
    ps = sorted([p for p in partidas if p.get('ts') and p.get('kills') is not None], key=lambda p: p['ts'])
    linhas = []
    sessao, ant = 0, None
    for p in ps:
        if ant is None or p['ts'] - ant['ts'] > 3 * 3600:
            sessao, pos, prev = sessao + 1, 1, None
        else:
            pos += 1
            prev = ant
        h = time.localtime(p['ts']).tm_hour
        faixa = next(n for a, b, n in FAIXAS if a <= h < b)
        linhas.append(dict(partida=p['partida'], faixa=faixa, pos=pos, apos=None if prev is None else prev.get('resultado'),
                           venceu=p.get('resultado') == 'Vitória', nota=nt.get(p['partida']), adr=_n(p.get('adr')),
                           dia=time.strftime('%w', time.localtime(p['ts']))))
        ant = p

    def grupo(chave, ordem=None):
        g = defaultdict(list)
        for x in linhas:
            v = chave(x)
            if v is not None:
                g[v].append(x)
        out = []
        for v in (ordem or sorted(g)):
            xs = g.get(v)
            if not xs:
                continue
            ns = [x['nota'] for x in xs if x['nota'] is not None]
            ad = [x['adr'] for x in xs if x['adr'] is not None]
            out.append(dict(grupo=v, n=len(xs), vit=round(100 * sum(x['venceu'] for x in xs) / len(xs)),
                            nota=round(sum(ns) / len(ns)) if ns else None, adr=round(sum(ad) / len(ad), 1) if ad else None))
        return out
    return dict(
        horario=grupo(lambda x: x['faixa'], [n for _, _, n in FAIXAS]),
        sessao=grupo(lambda x: '1ª partida da sessão' if x['pos'] == 1 else '2ª partida' if x['pos'] == 2 else '3ª ou mais'),
        depois=grupo(lambda x: None if x['apos'] is None else ('Depois de vitória' if x['apos'] == 'Vitória' else 'Depois de derrota')),
        n=len(linhas))


# ---------------------------------------------------------------- treinar uma morte no servidor local
def mortes_treino(D, partidas):
    vis = {v['id']: v for v in D('lances_vis')}
    pm = {p['partida']: p for p in partidas}
    lado = {(int(r['partida']), int(r['r'])): r.get('lado') for r in D('rounds_deb')}
    causa = {}
    for m in D('mortes_causa'):
        if m.get('round') is not None:
            causa[(int(m['partida']), int(m['round']))] = m
    out = []
    for l in D('lances'):
        if l.get('tipo') != 'duelo' or l.get('resultado') != 'morreu':
            continue
        v = vis.get(l['id'])
        if not v or _n(v.get('eu_wx')) is None or _n(v.get('adv_wx')) is None:
            continue
        k, r = int(l['partida']), int(l['r'])
        p = pm.get(k, {})
        meu = lado.get((k, r), '')
        radar = l.get('radar') or p.get('radar', '')
        bot = 'bot_add_t' if meu == 'CT' else 'bot_add_ct'
        time_ = 3 if meu == 'CT' else 2
        cfg = ('sv_cheats 1; mp_warmup_end; mp_limitteams 0; mp_autoteambalance 0; mp_freezetime 0; mp_roundtime_defuse 60; '
               'mp_buy_anywhere 1; mp_respawn_on_death_ct 1; mp_respawn_on_death_t 1; bot_kick; bot_stop 1; bot_dont_shoot 1; '
               f'jointeam {time_}; {bot}')
        bot_pos = f"setpos {_n(v['adv_wx']):.1f} {_n(v['adv_wy']):.1f} {_n(v['adv_wz']):.1f}; setang 89 0 0; bot_place"
        eu_pos = f"setpos {_n(v['eu_wx']):.1f} {_n(v['eu_wy']):.1f} {_n(v['eu_wz']):.1f}; setang {_n(v['eu_pitch']):.1f} {_n(v['eu_wyaw']):.1f} 0"
        c = causa.get((k, r), {})
        out.append(dict(partida=k, mapa=p.get('mapa', ''), data=p.get('data', ''), r=r, t=l['t0'], adv=l.get('adv', ''),
                        lugar=l.get('lugar', ''), lugar_adv=l.get('lugar_adv', ''), arma=l.get('eu_arma', ''), arma_adv=l.get('adv_arma', ''),
                        causa=c.get('texto', ''), dica=c.get('dica', ''), lado=meu,
                        comandos=[f'map {radar}', cfg, bot_pos, eu_pos]))
    return out


# ---------------------------------------------------------------- busca de rounds e rounds sobrepostos
_RP = {}


def _rp(k, pasta):
    """Do pacote do replay: radar, onde a bomba foi plantada e o seu caminho em cada round (1 ponto por segundo)."""
    import os
    from .motor.pacote import ler_json
    f = os.path.join(pasta, 'rp', f'rp_{k}.json')
    mt = _ids.assinatura(f)   # origem, data em ns, tamanho e índice: muda com o arquivo substituído
    if mt is None:
        return None
    if _RP.get(k, (None,))[0] != mt:
        j = ler_json(f)
        if not _ids.do_arquivo(j, k):   # arquivo de outra partida: nunca mistura os dados
            return None
        t = j['tabelas']
        eu = next((int(v[0]) for v in t['replay_jogadores']['v'] if str(v[2]) == 'True'), None)
        ev = t['replay_eventos']
        c = ev['c']
        plant = {}
        for v in ev['v']:
            if v[c.index('tipo')] == 'plant':
                plant[int(v[c.index('r')])] = (float(v[c.index('x')]), float(v[c.index('y')]))
        rr = {int(v[0]): ('TR' if v[1] in ('T', 'TR') else v[1], str(v[2]) == 'True') for v in t['replay_rounds']['v']}
        nomes = {int(v[0]): v[1] for v in t['replay_jogadores']['v']}
        tm_eu = {int(q[0]): q[2] for q in j['quadros'] if q[1] == eu}
        trilha, colegas, advs = {}, {}, {}
        for q in j['quadros']:
            r, p, tm, t0, dt, xs, ys, ws, hs = q[:9]
            r = int(r)
            adv_ = p != eu and tm != tm_eu.get(r)
            passo = max(1, round(1 / dt)) if dt else 4
            pts, morreu = [], False
            for i in range(0, len(xs), passo):
                if hs[i] is not None and hs[i] <= 0:
                    morreu = True
                    break
                pts.append(f'{xs[i]:.0f},{ys[i]:.0f}' if xs[i] is not None and ys[i] is not None else '')
            if not morreu and any(h is not None and h <= 0 for h in hs):
                morreu = True
            if p == eu:
                trilha[r] = (';'.join(pts), morreu)
            elif adv_:
                advs.setdefault(r, []).append((nomes.get(p, '?'), ';'.join(pts)))
            else:
                colegas.setdefault(r, []).append((nomes.get(p, '?'), ';'.join(pts)))
        _RP[k] = (mt, dict(radar=j.get('radar', ''), plant=plant, rounds=rr, trilha=trilha, colegas=colegas, advs=advs, escala=j.get('escala')))
    return _RP[k][1]


def _site(radar, xy):
    if not xy:
        return ''
    try:
        from .motor import lugares
        n = lugares.nome(radar, xy[0], xy[1]) or ''
    except Exception:
        n = ''
    n = n.replace('Bombsite', '').strip()
    return n if n in ('A', 'B') else (n[-1] if n[-1:] in ('A', 'B') and len(n) <= 3 else '')


def rounds_busca(D, partidas, pasta):
    pm = {int(p['partida']): p for p in partidas}
    nota = {(int(x['partida']), int(x['round'])): _n(x.get('nota')) for x in D('nota_rounds') if _b(x.get('eu'))}
    out = []
    for x in D('rounds_deb'):
        k, r = int(x['partida']), int(x['r'])
        p = pm.get(k)
        if not p:
            continue
        rp = _rp(k, pasta) or {}
        pr = str(x.get('primeiro') or '').split('|')
        prim = 'matei' if len(pr) > 4 and pr[-1] == 'eu' else 'morri' if len(pr) > 4 and pr[-1] == 'eu_morri' else ''
        cl = str(x.get('clutch') or '')
        out.append(dict(partida=k, mapa=p.get('mapa', ''), data=p.get('data', ''), radar=rp.get('radar', ''), r=r, lado=x.get('lado', ''),
                        ganhou=_b(x.get('ganhou')), placar=x.get('placar_antes', ''), compra_meu=x.get('compra_meu', ''),
                        compra_adv=x.get('compra_adv', ''), eu_k=int(_n(x.get('eu_k')) or 0), eu_dano=int(_n(x.get('eu_dano')) or 0),
                        eu_morreu=_b(x.get('eu_morreu')), primeiro=prim, clutch=cl, motivo=x.get('motivo', ''),
                        site=_site(rp.get('radar', ''), (rp.get('plant') or {}).get(r)), plant=r in (rp.get('plant') or {}),
                        vant_desperdicada=_b(x.get('f_vant_desperdicada')), eq_inferior=_b(x.get('f_eq_inferior')),
                        nota=nota.get((k, r)), colegas=[c[0] for c in rp.get('colegas', {}).get(r, [])]))
    out.sort(key=lambda o: (o['partida'], o['r']))
    return out


def trilhas(partidas, pasta):
    out = []
    for p in partidas:
        k = int(p['partida'])
        rp = _rp(k, pasta)
        if not rp:
            continue
        for r, (pts, morreu) in sorted(rp['trilha'].items()):
            lado, ganhou = rp['rounds'].get(r, ('', False))
            if pts:
                out.append(dict(partida=k, mapa=p.get('mapa', ''), radar=rp['radar'], r=r, lado=lado, ganhou=ganhou, morreu=morreu,
                                site=_site(rp['radar'], rp['plant'].get(r)), pts=pts, col=[list(c) for c in rp['colegas'].get(r, [])], adv=[list(c) for c in rp['advs'].get(r, [])]))
    return out


def arq_rp(k, pasta):
    import os
    from .motor.recursos import recurso
    if int(k) == 901:
        return recurso('pro_901.json')
    return os.path.join(pasta, 'rp', 'pro', f'compacto_{k}.json') if 900 <= int(k) < 9000 else os.path.join(pasta, 'rp', f'rp_{k}.json')


def round_detalhe(k, r, pasta):
    """Todos os jogadores de um round a cada 0,5 s, as granadas e as kills: para a comparação A/B."""
    import os
    from .motor.pacote import ler_json
    f = arq_rp(k, pasta)
    if not os.path.exists(f):
        return None
    j = ler_json(f)
    if not _ids.do_arquivo(j, k):   # arquivo de outra partida: nunca mistura os dados
        return None
    t = j['tabelas']
    nomes = {int(v[0]): v[1] for v in t['replay_jogadores']['v']}
    eu = next((int(v[0]) for v in t['replay_jogadores']['v'] if str(v[2]) == 'True'), None)
    qs = [q for q in j['quadros'] if int(q[0]) == r]
    tm_eu = next((q[2] for q in qs if q[1] == eu), None)
    if eu is None and qs:  # demo profissional: o time da demo (foco) faz o papel do seu
        lado = next((v[1] for v in t['replay_rounds']['v'] if int(v[0]) == r), 'T')
        tm_eu = 2 if lado in ('T', 'TR') else 3
    jog = []
    for q in qs:
        _, p, tm, t0, dt, xs, ys, ws, hs = q[:9]
        passo = max(1, round(0.5 / dt)) if dt else 2
        pts = []
        for i in range(0, len(xs), passo):
            pts.append('' if xs[i] is None else f'{xs[i]:.0f},{ys[i]:.0f},{0 if hs[i] is None else int(hs[i])}')
        jog.append(dict(p=int(p), nome=nomes.get(p, '?'), eu=p == eu, meu=tm == tm_eu, lado='TR' if tm == 2 else 'CT', t0=t0, dt=dt * passo, pts=';'.join(pts)))
    ev = t['replay_eventos']
    c = ev['c']
    eventos = []
    for v in ev['v']:
        if int(v[c.index('r')]) != r:
            continue
        o = dict(zip(c, v))
        eventos.append({kk: o.get(kk) for kk in ('t', 'tipo', 'x', 'y', 'ox', 'oy', 'a', 'v', 'arma')})

    def linhas(nome):  # tabela do replay só deste round, como dicionários
        x = t.get(nome)
        if not x:
            return []
        c_ = x['c']
        return [dict(zip(c_, v)) for v in x['v'] if int(v[c_.index('r')]) == r]
    # granadas com identidade própria (gid = tick:entidade, única dentro da partida), lançamento e explosão
    util = [dict(gid=u.get('gid') or f"{u['p']}:{u['t']}", tipo=u['tipo'], t=u['t'], x=u['x'], y=u['y'], dur=u.get('dur'), p=u['p'], quem=nomes.get(u['p'], '?'),
                 tl=u.get('tl'), lx=u.get('lx'), ly=u.get('ly')) for u in linhas('replay_util')]
    ceg = [dict(gid=c_.get('gid'), t=c_['t'], p=c_['p'], quem=nomes.get(c_['p'], '?'), dur=c_['dur']) for c_ in linhas('replay_cegueira')]
    tiros, dano = {}, []
    for x in linhas('replay_tiros'):
        if x.get('tipo') == 'tiro' and float(x['t']) > 0:  # tiros antes do início do round (tempo de compra) não contam
            tiros.setdefault(int(x['p']), x['t'])
        elif x.get('tipo') == 'acerto' and x.get('v') not in ('', None):
            dano.append(dict(t=x['t'], a=int(x['p']), v=int(x['v']), dano=x.get('dano')))
    return dict(partida=k, r=r, radar=j.get('radar', ''), jog=jog, eventos=eventos, util=util, cegueira=ceg,
                tiro1={str(p_): t_ for p_, t_ in tiros.items()}, dano=dano)


def oportunidades(D, partidas, pasta):
    """Oportunidades de troca (regra 2 em app/motor/troca.py). status:
    ok = havia condição (perto no plano, mesmo nível e primeira marca do assassino para você até o limite experimental
         de troca.LIMITE_MARCA_S) e a morte foi trocada por você (pareamento oficial de app/estat/trocas.py);
    erro = havia condição e não houve troca sua em até 5 s (é ausência de troca, não prova de chance real nem culpa);
    fora = não entra na meta: longe, outro andar, sem marca, marca tardia (revisão), trocada por outro aliado ou
           vingada sem par, você já morto; com o motivo;
    pendente = partida analisada antes desta regra: só a proximidade no plano é conhecida; fica fora do denominador;
    inconc = faltou posição ou a leitura da marca ficou incompleta (indeterminado): fora da meta.
    Só entram linhas da regra atual (`regra` == troca.REGRA) de partidas com a parte "trocas" em dia; nada é misturado
    com resultados de versões anteriores.
    Campos de fato, transportados como o motor os gravou: `trocada` e `vingada_sem_par` são triestado (True / False /
    None = não verificável); `trocou` é a troca individual confirmada (a regra oficial atribuiu a troca a você);
    `t_troca` é o tempo oficial dessa troca, `dt_troca` o da troca por qualquer aliado e `t_resposta_sua` o tempo bruto do
    seu abate do assassino (fato, mesmo sem pareamento); `tick` é o tick original da morte do colega; `t` é o instante
    real no round (o recuo do Replay é aplicado só na tela)."""
    b3 = lambda v: None if v is None else _b(v)  # noqa: E731
    from .motor import troca as TC
    out = []
    ctx = {}
    for x in D('trocas_ctx'):
        ctx.setdefault(int(x['partida']), []).append(x)
    novas = {int(p['partida']) for p in partidas if p.get('deb_atual')}
    seg = lambda v: f'{float(v):.1f}'.replace('.', ',')  # noqa: E731
    for p in partidas:
        kp = int(p['partida'])
        if kp not in novas:
            continue
        linhas = ctx.get(kp, [])
        if any(int(x.get('regra') or 1) != TC.REGRA for x in linhas):
            novas.discard(kp)      # resultado salvo de outra versão da regra: tratado como pendente, sem misturar
            continue
        for x in linhas:
            est = x['estado']
            base = dict(partida=kp, r=int(x['r']), t=float(x['t']), colega=x['colega'], assassino=x['assassino'], dist=x['d_plano'], dz=x['dz'],
                        dist_ass=x.get('d_ass'), dz_ass=x.get('dz_ass'), viu=x.get('viu'), t_viu=x.get('t_viu'), t_restante=x.get('t_restante'),
                        marca=x.get('marca'), estado=est, trocou=_b(x.get('trocou')), trocada=b3(x.get('trocada')), trocada_por=x.get('trocada_por'),
                        vingada_sem_par=b3(x.get('vingada_sem_par')), andar_incerto=False, condicao=est == 'condicao',
                        tick=x.get('tick'), t_troca=x.get('t_troca'), dt_troca=x.get('dt_troca'), motivo_pareamento=x.get('motivo_pareamento'),
                        causa=x.get('causa'), parada=x.get('parada'), interrompida=x.get('interrompida'),
                        t_abate_seu_fora_recorte=x.get('t_abate_seu_fora_recorte'), proveniencia='atual')
            base.update(pareamento=x.get('pareamento'), resposta_sua=b3(x.get('resposta_sua')), t_resposta_sua=x.get('t_resposta_sua'),
                        t_lacuna=x.get('t_lacuna'), n_desconhecidas=x.get('n_desconhecidas'), n_amostras=x.get('n_amostras'), cobertura=x.get('cobertura'))
            if est == 'condicao' and x.get('pareamento') == 'incerto':
                fato = f" (você eliminou o assassino a +{seg(x.get('t_resposta_sua'))} s)" if base['resposta_sua'] else ''
                out.append(dict(base, status='inconc', causa='pareamento_incerto', motivo=f"troca não verificável: {x.get('motivo_pareamento')}{fato}"))
            elif est == 'condicao':
                if base['trocou']:
                    out.append(dict(base, status='ok', motivo=f"trocou em {seg(x.get('t_troca'))} s"))
                elif base['vingada_sem_par']:
                    out.append(dict(base, status='fora', causa='vingada_sem_par', motivo='o assassino foi eliminado, mas a troca ficou com uma morte mais recente (vingada sem par)'))
                elif base['trocada']:
                    out.append(dict(base, status='fora', causa='trocada_aliado', motivo=f"trocada por outro aliado em {seg(x.get('dt_troca'))} s"))
                elif x.get('interrompida') in TC.INTERRUPCAO:
                    out.append(dict(base, status='fora', causa='assassino_eliminado_sem_troca',
                                    motivo=f"o assassino foi eliminado {TC.INTERRUPCAO[x['interrompida']]} antes de uma resposta sua: oportunidade interrompida, fora da conta"))
                else:
                    out.append(dict(base, status='erro', motivo=f'sem troca sua em até {TC.JANELA_S:.0f} s'))
            elif est in ('sem_posicao', 'indeterminado'):
                out.append(dict(base, status='inconc', motivo=x['motivo']))
            else:
                out.append(dict(base, status='fora', motivo=x['motivo']))
    # partidas ainda sem a regra nova: só proximidade no plano (radar, 1 vez por segundo)
    for o in _oportunidades_plano(D, [p for p in partidas if int(p['partida']) not in novas], pasta):
        if o['status'] in ('ok', 'erro'):
            o.update(status='pendente', estado='so_plano', condicao=None, causa='versao_antiga',
                     motivo=f"colega a {o['dist']:.0f} m no plano; falta a altura (andar) e a marca do assassino pelo jogo: aguardando a reanálise desta partida")
        out.append(o)
    return out


def _trocas_oficiais_legado(mortes_round, placar, k, eu):
    """Fato oficial de troca das mortes de um round de partida antiga, pela mesma regra do motor atual
    (estat.trocas.classifica, janela fixa de troca.JANELA_S, aritmética exata), com as identidades do placar.
    Devolve {id(linha de kills_all): (trocou, vingada_sem_par, t_troca)}; None = par não verificável
    (tipo desconhecido, envolvido sem time/identidade na janela ou morte duplicada): desconhecido, não falso."""
    from decimal import Decimal
    from .estat import ids, trocas as TO
    from .motor import troca as TC
    el = ids.elenco(placar, k)
    idt = lambda n: (el['sid'].get(ids.norm(n)) or 'nome:' + ids.norm(n)) if ids.norm(n) else ''  # noqa: E731
    ms = [dict(t=float(x.get('t') or 0), a=idt(x.get('a')), v=idt(x.get('v')), ta=el['time'].get(ids.norm(x.get('a'))),
               tv=el['time'].get(ids.norm(x.get('v'))), ambigua=ids.norm(x.get('a')) in el['ambiguos'] or ids.norm(x.get('v')) in el['ambiguos'], _x=x)
          for x in sorted(mortes_round, key=lambda x: float(x.get('t') or 0))]
    cl = TO.classifica(ms, TC.JANELA_S)
    jan = Decimal(repr(float(TC.JANELA_S)))
    me = idt(eu)
    out = {}
    for i, m in enumerate(cl):
        tm = Decimal(repr(float(m['t'])))
        envolv = [e for e in cl[i + 1:] if m['a'] in (e['a'], e['v']) and Decimal(repr(float(e['t']))) - tm <= jan]
        if m['tipo'] != 'inimigo' or any(e['tipo'] == 'desconhecido' for e in envolv):
            out[id(m['_x'])] = (None, None, None)
            continue
        por_voce = bool(m['trade_death'] and m['par'] is not None and cl[m['par']]['a'] == me)
        out[id(m['_x'])] = (por_voce, bool(m['vingada_sem_par']), m['dt'] if por_voce else None)
    return out


def _par_gravado_legado(k, mortes_round, eu):
    """Par oficial já gravado em kills_all (troca=True no abate do assassino e trocado=True nesta morte): é evidência
    confirmada do par; vale se o intervalo exato estiver dentro da janela fixa do motor (a de kills_all segue a
    configuração do IGL). Devolve (trocou, False, t_troca) ou None quando não há par gravado confirmado."""
    from decimal import Decimal
    from .motor import troca as TC
    if not _b(k.get('trocado')):
        return None
    ab = [x for x in mortes_round if x['v'] == k['a'] and _b(x.get('troca'))]
    if len(ab) != 1:
        return None
    try:
        dt = Decimal(repr(float(ab[0]['t']))) - Decimal(repr(float(k['t'])))
    except (TypeError, ValueError):
        return None
    if not 0 <= dt <= Decimal(repr(float(TC.JANELA_S))):
        return None
    eu_ = ab[0]['a'] == eu
    return eu_, False, float(round(dt, 2)) if eu_ else None


def _oportunidades_plano(D, partidas, pasta):
    """Regra antiga, só com o radar: usada enquanto a partida não é reanalisada.
    O fato oficial da troca (`trocou`, `vingada_sem_par`, `t_troca`) é transportado em todas as linhas, independentemente
    da posição: primeiro o par gravado em kills_all (confirmado dos dois lados, dentro dos 5 s exatos); sem ele, a regra
    oficial do motor atual (janela fixa de 5 s) aplicada às eliminações do round, com `None` quando o par não é
    verificável. A linha continua fora do denominador."""
    from .motor.mapdata import MD
    eu = {int(x['partida']): x.get('nome') for x in D('placar') if _b(x.get('eu'))}
    ks = [k for k in D('kills_all') if _b(k.get('valida')) and not _b(k.get('pos_round'))]
    por_round = {}
    for k in ks:
        por_round.setdefault((int(k['partida']), int(k['r'])), []).append(k)
    out, oficiais = [], {}
    for p in partidas:
        kp = int(p['partida'])
        rp = _rp(kp, pasta)
        if not rp or kp not in eu:
            continue
        md = MD.get(rp['radar'], {})
        esc = float(md.get('scale', 5)) * 0.0254
        andar = rp['radar'] in ('de_nuke', 'de_vertigo')
        for r, (pts, _m) in rp['trilha'].items():
            col = {n_: p_.split(';') for n_, p_ in rp['colegas'].get(r, [])}
            meus = pts.split(';')
            for k in por_round.get((kp, r), []):
                if k['v'] not in col:
                    continue
                t = float(k['t'])
                i = int(t)
                if (kp, r) not in oficiais:
                    oficiais[(kp, r)] = _trocas_oficiais_legado(por_round.get((kp, r), []), D('placar'), kp, eu[kp])
                trocou, vsp, t_troca = _par_gravado_legado(k, por_round.get((kp, r), []), eu[kp]) or oficiais[(kp, r)].get(id(k), (None, None, None))
                base = dict(partida=kp, r=r, t=t, colega=k['v'], assassino=k['a'], dist=None, dist_ass=None, andar_incerto=andar, estado='so_plano',
                            proveniencia='legado', trocou=trocou, vingada_sem_par=vsp, t_troca=t_troca, trocada_por='voce' if trocou else None)
                vp = [q for q in col[k['v']][:i + 1] if q]
                if i >= len(meus):
                    out.append(dict(base, status='fora', causa='voce_morto', motivo='você já tinha morrido'))
                    continue
                if not vp or not meus[i]:
                    out.append(dict(base, status='inconc', causa='versao_antiga', motivo='sem a posição do colega' if not vp else 'sem a sua posição'))
                    continue
                ex, ey = map(float, meus[i].split(','))
                vx, vy = map(float, vp[-1].split(','))
                d = ((ex - vx) ** 2 + (ey - vy) ** 2) ** 0.5 * esc
                if d > 15:
                    out.append(dict(base, dist=round(d, 1), status='fora', causa='longe', motivo='colega a mais de 15 m de você'))
                    continue
                out.append(dict(base, dist=round(d, 1), status='ok' if trocou else 'erro'))
    return out


_PRO = {}


def trilhas_pro(pros, pasta):
    """Demos profissionais: o caminho de cada jogador em cada round (1 ponto por segundo) e as granadas."""
    import os
    from .motor.pacote import ler_json
    rows, gran = [], []
    for d in pros:
        k = int(d['k'])
        f = arq_rp(k, pasta)
        mt = _ids.assinatura(f)   # origem, data em ns, tamanho e índice
        if mt is None:
            continue
        if _PRO.get(k, (None,))[0] != mt:
            j = ler_json(f)
            if not _ids.do_arquivo(j, k):   # arquivo de outra partida: nunca mistura os dados
                continue
            t = j['tabelas']
            nomes = {int(v[0]): str(v[1]).strip() for v in t['replay_jogadores']['v']}
            rr = {int(v[0]): (v[1], str(v[2]) == 'True') for v in t['replay_rounds']['v']}
            foco, adv = (j.get('times') or {}).get('foco', d.get('foco', 'Time A')), (j.get('times') or {}).get('adv', d.get('adv', 'Time B'))
            R, G = [], []
            tm_de = {}
            for q in j['quadros']:
                r, p, tm, t0, dt, xs, ys, ws, hs = q[:9]
                r = int(r)
                side, won = rr.get(r, ('T', False))
                tm_foco = 2 if side in ('T', 'TR') else 3
                time_ = foco if tm == tm_foco else adv
                ganhou = won if tm == tm_foco else not won
                tm_de[(r, p)] = (time_, 'TR' if tm == 2 else 'CT')
                passo = max(1, round(1 / dt)) if dt else 4
                pts, morreu = [], False
                for i in range(0, len(xs), passo):
                    if hs[i] is not None and hs[i] <= 0:
                        morreu = True
                        break
                    pts.append(f'{xs[i]:.0f},{ys[i]:.0f}' if xs[i] is not None and ys[i] is not None else '')
                R.append(dict(k=k, mapa=j.get('mapa', ''), radar=j.get('radar', ''), r=r, nome=nomes.get(p, '?'), time=time_,
                              lado='TR' if tm == 2 else 'CT', ganhou=ganhou, morreu=morreu, pts=';'.join(pts)))
            ut = t.get('replay_util') or {'c': [], 'v': []}
            c = ut['c']
            for v in ut['v']:
                o = dict(zip(c, v))
                if o.get('tipo') not in ('smoke', 'flash', 'he', 'molotov'):
                    continue
                p = int(o['p']) if str(o.get('p', '')).lstrip('-').isdigit() else None
                time_, lado = tm_de.get((int(o['r']), p), ('', ''))
                G.append(dict(k=k, r=int(o['r']), t=o['t'], tipo=o['tipo'], x=o['x'], y=o['y'], lx=o.get('lx', ''), ly=o.get('ly', ''),
                              quem=nomes.get(p, '?'), time=time_, lado=lado))
            _PRO[k] = (mt, R, G)
        rows += _PRO[k][1]
        gran += _PRO[k][2]
    return dict(rows=rows, gran=gran)


# ---------------------------------------------------------------- leitura dos adversários e do seu time
def _lugar(radar, p):
    if not p:
        return ''
    try:
        from .motor import lugares
        return (lugares.nome(radar, p[0], p[1]) or '').replace('no ', '', 1)
    except Exception:
        return ''


def _pts(s):
    return [tuple(map(float, q.split(','))) if q else None for q in str(s or '').split(';')]


def _em(pts, t):
    """Posição no segundo t (ou a última conhecida antes dele)."""
    for i in range(min(int(t), len(pts) - 1), -1, -1):
        if pts[i]:
            return pts[i]
    return None


def leitura(D, partidas, pasta):
    """Por partida: o perfil de cada adversário e o ritmo, a previsibilidade e os fakes do seu time."""
    from .motor.mapdata import MD
    eu_nome = {int(x['partida']): x['nome'] for x in D('placar') if _b(x.get('eu'))}
    rdeb = {(int(r['partida']), int(r['r'])): r for r in D('rounds_deb')}
    kills = _por_round([k for k in D('kills_all') if _b(k.get('valida')) and not _b(k.get('pos_round'))])
    gran = defaultdict(list)
    for g in D('gran_efeito'):
        gran[int(g['partida'])].append(g)
    adv_out, time_out = [], []
    # centro de cada bomb (média dos plants vistos em todas as partidas do mapa): para saber para que bomb foi cada granada
    soma = defaultdict(lambda: [0.0, 0.0, 0])
    for p in partidas:
        rp_ = _rp(int(p['partida']), pasta)
        if not rp_:
            continue
        for r_, xy in rp_['plant'].items():
            st_ = _site(rp_['radar'], xy)
            if st_:
                q = soma[(rp_['radar'], st_)]
                q[0] += xy[0]
                q[1] += xy[1]
                q[2] += 1
    centro = {k_: (v[0] / v[2], v[1] / v[2]) for k_, v in soma.items() if v[2]}
    for p in partidas:
        kp = int(p['partida'])
        rp = _rp(kp, pasta)
        if not rp or kp not in eu_nome:
            continue
        radar = rp['radar']
        esc = float(MD.get(radar, {}).get('scale', 5)) * 0.0254
        rounds = sorted(rp['trilha'])
        meu_lado = {r: (rdeb.get((kp, r)) or {}).get('lado', '') for r in rounds}
        ganhou = {r: _b((rdeb.get((kp, r)) or {}).get('ganhou')) for r in rounds}
        # ---- adversários
        jog = defaultdict(dict)  # nome -> r -> pts
        for r in rounds:
            for c in rp['advs'].get(r, []):
                n, s_ = c
                jog[n][r] = _pts(s_)
        for n, R in jog.items():
            por_lado = defaultdict(list)  # lado dele -> [(r, lugar aos 25 s)]
            contatos, abertura, rot_sim, rot_n = [], 0, 0, 0
            pos_2v = []
            for r, pts in sorted(R.items()):
                lado = 'TR' if meu_lado.get(r) == 'CT' else 'CT' if meu_lado.get(r) == 'TR' else ''
                lg = _lugar(radar, _em(pts, 25))
                if lg:
                    por_lado[lado].append((r, lg))
                ks = sorted(kills.get((kp, r), []), key=lambda k: float(k['t']))
                meu = [float(k['t']) for k in ks if n in (k['a'], k['v'])]
                if meu:
                    contatos.append((r, meu[0]))
                if ks and n in (ks[0]['a'], ks[0]['v']):
                    abertura += 1
                # rotação (ele no CT): primeiro contato do time dele longe dele -> andou mais de 15 m nos 10 s seguintes?
                if lado == 'CT' and ks:
                    k0 = next((k for k in ks if k['a'] != n and k['v'] != n), None)
                    if k0 is not None:
                        t0 = float(k0['t'])
                        a, b = _em(pts, t0), _em(pts, t0 + 10)
                        if a and b and int(t0) < len(pts) and pts[min(int(t0), len(pts) - 1)]:
                            rot_n += 1
                            if ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** 0.5 * esc > 15:
                                rot_sim += 1
                # o time dele vinha de 2 vitórias seguidas?
                if r >= 3 and not ganhou.get(r - 1, True) and not ganhou.get(r - 2, True):
                    pos_2v.append(r)
            zonas = {}
            prev = None
            for lado, L in por_lado.items():
                if not L:
                    continue
                cont = defaultdict(int)
                for _, lg in L:
                    cont[lg] += 1
                top, nt = max(cont.items(), key=lambda x: x[1])
                ini = [lg for _, lg in L[:4]]
                ini_top = max(set(ini), key=ini.count) if ini else ''
                resto = [lg for _, lg in L[4:]]
                zonas[lado] = dict(lugar=top, n=nt, total=len(L), ini=ini_top, repetiu=sum(1 for x in resto if x == ini_top), resto=len(resto),
                                   rounds=[r for r, lg in L if lg == top][:6])
                prev = (prev or 0) + (sum(1 for x in resto if x == ini_top) / len(resto) if resto else 0)
            cs = [t for _, t in contatos]
            c2 = [t for r, t in contatos if r in pos_2v]
            outros = [t for r, t in contatos if r not in pos_2v]
            gs = defaultdict(int)
            for g in gran[kp]:
                if g.get('quem') == n and g.get('destino'):
                    gs[(g['tipo'], g['destino'])] += 1
            g_top = max(gs.items(), key=lambda x: x[1]) if gs else None
            med = sorted(cs)[len(cs) // 2] if cs else None
            adv_out.append(dict(partida=kp, mapa=p.get('mapa', ''), nome=n, rounds=len(R), contato=round(med, 1) if med is not None else None,
                                abertura=abertura, estilo='agressivo' if (med is not None and med < 30) or abertura >= max(3, len(R) * 0.25) else 'passivo',
                                zonas=zonas, rot_sim=rot_sim, rot_n=rot_n,
                                gran=dict(tipo=g_top[0][0], destino=g_top[0][1], n=g_top[1]) if g_top and g_top[1] >= 2 else None,
                                apos_2v=round(sum(c2) / len(c2), 1) if len(c2) >= 2 else None, normal=round(sum(outros) / len(outros), 1) if len(outros) >= 2 else None,
                                exemplo={lado: z['rounds'] for lado, z in zonas.items()}))
        # ---- seu time: ritmo, previsibilidade e fakes
        linha = []
        for r in rounds:
            rd = rdeb.get((kp, r)) or {}
            ks = sorted(kills.get((kp, r), []), key=lambda k: float(k['t']))
            t1 = float(ks[0]['t']) if ks else None
            pl = _n(rd.get('plant'))
            lado = rd.get('lado', '')
            ritmo = ''
            if lado == 'TR':
                if pl is not None:
                    ritmo = 'rápido' if pl < 50 else 'lento' if pl > 70 else 'médio'
                else:
                    ritmo = 'rápido' if t1 is not None and t1 < 20 else 'lento' if t1 is None or t1 > 45 else 'médio'
            # granadas do seu time no TR: bomb de cada uma antes do plant
            sites = defaultdict(int)
            for g in gran[kp]:
                if int(g['r']) == r and g.get('lado') == 'TR' and lado == 'TR' and (pl is None or float(g['t']) < pl):
                    gx, gy = float(g['x']), float(g['y'])
                    st = _site(radar, (gx, gy))
                    if not st:  # perto (até 25 m) do centro de um bomb já visto neste mapa
                        dd = [(((gx - c_[0]) ** 2 + (gy - c_[1]) ** 2) ** 0.5 * esc, s_) for (rd_, s_), c_ in centro.items() if rd_ == radar]
                        dd = [x_ for x_ in dd if x_[0] <= 25]
                        st = min(dd)[1] if dd else ''
                    if st:
                        sites[st] += 1
            site_pl = _site(radar, rp['plant'].get(r))
            fake = bool(site_pl and sites and any(s_ != site_pl and n_ >= 2 for s_, n_ in sites.items()))
            eu_lg = _lugar(radar, _em(_pts(rp['trilha'][r][0]), 25))
            linha.append(dict(r=r, lado=lado, ganhou=ganhou.get(r), t1=t1, plant=pl, site=site_pl, ritmo=ritmo, fake=fake,
                              gran_sites=dict(sites), eu_lugar=eu_lg))
        # depois de 2 rounds lentos, um rápido ganha?
        tr = [x for x in linha if x['lado'] == 'TR']
        quebra = [tr[i] for i in range(2, len(tr)) if tr[i]['ritmo'] == 'rápido' and tr[i - 1]['ritmo'] == tr[i - 2]['ritmo'] == 'lento']
        prev = {}
        for lado in ('CT', 'TR'):
            ls = [x['eu_lugar'] for x in linha if x['lado'] == lado and x['eu_lugar']]
            if ls:
                top = max(set(ls), key=ls.count)
                prev[lado] = dict(lugar=top, n=ls.count(top), total=len(ls))
        time_out.append(dict(partida=kp, mapa=p.get('mapa', ''), rounds=linha, quebra=dict(n=len(quebra), ganhos=sum(1 for x in quebra if x['ganhou'])),
                             fakes=dict(n=sum(1 for x in tr if x['fake']), ganhos=sum(1 for x in tr if x['fake'] and x['ganhou'])), previsivel=prev))
    return dict(adversarios=adv_out, time=time_out)


def quiz_economia(D, partidas, pasta):
    """Rounds para adivinhar a compra do adversário: o que se sabia antes do round e, para revelar, a compra e onde jogaram."""
    eco = defaultdict(dict)
    for e in D('economia'):
        eco[(int(e['partida']), int(e['r']))][e['time']] = e
    out = []
    pm = {int(p['partida']): p for p in partidas}
    for (kp, r), E in sorted(eco.items()):
        if r in (1, 13) or 'adv' not in E or kp not in pm:  # pistol não vale
            continue
        a = E['adv']
        ant = [eco.get((kp, r - i), {}).get('adv') for i in (1, 2, 3)]
        perdas = 0
        for x in ant:
            if x is None or x.get('venceu'):
                break
            perdas += 1
        rp = _rp(kp, pasta) or {}
        pos = []
        for c in (rp.get('advs') or {}).get(r, []):
            n, s_ = c
            q = _em(_pts(s_), 20)
            if q:
                pos.append([round(q[0]), round(q[1]), n])
        resp = 'eco' if a['tipo'] == 'eco' else 'cheia' if a['tipo'] == 'full' else 'force'
        out.append(dict(partida=kp, mapa=pm[kp].get('mapa', ''), radar=rp.get('radar', ''), r=r, lado_adv=a['lado'],
                        ant_tipo=(ant[0] or {}).get('tipo'), ant_venceu=(ant[0] or {}).get('venceu'), ant_eq=(ant[0] or {}).get('eq'),
                        ant_din=(ant[0] or {}).get('dinheiro'), perdas=perdas, resposta=resp, eq=a['eq'], pos=pos))
    return out


# ---------------------------------------------------------------- controle do relógio
def relogio(D, partidas, pasta):
    """Rounds marcados por como cada lado usou o tempo: mortes cedo de CT, granadas para atrasar,
    CT que gastou granadas cedo, lurk e pós-plant. Cada item é um round, com o que serve para mostrar."""
    from .motor.mapdata import MD
    eu_nome = {int(x['partida']): x['nome'] for x in D('placar') if _b(x.get('eu'))}
    rdeb = {(int(r['partida']), int(r['r'])): r for r in D('rounds_deb')}
    kills = _por_round([k for k in D('kills_all') if _b(k.get('valida'))])
    gran = defaultdict(list)
    for g in D('gran_efeito'):
        gran[(int(g['partida']), int(g['r']))].append(g)
    out = []
    for p in partidas:
        kp = int(p['partida'])
        rp = _rp(kp, pasta)
        if not rp or kp not in eu_nome:
            continue
        eu = eu_nome[kp]
        esc = float(MD.get(rp['radar'], {}).get('scale', 5)) * 0.0254
        for r, (pts_s, _m) in sorted(rp['trilha'].items()):
            rd = rdeb.get((kp, r))
            if not rd:
                continue
            lado, ganhou = rd.get('lado', ''), _b(rd.get('ganhou'))
            pl, df, fim = _n(rd.get('plant')), _n(rd.get('defuse')), _n(rd.get('t_fim'))
            ks = sorted(kills.get((kp, r), []), key=lambda k: float(k['t']))
            t1 = float(ks[0]['t']) if ks else None
            morte = next((float(k['t']) for k in ks if k['v'] == eu), None)
            gs = gran.get((kp, r), [])
            base = dict(partida=kp, mapa=p.get('mapa', ''), r=r, lado=lado, ganhou=ganhou, plant=pl, t1=t1, morte=morte)
            pts = _pts(pts_s)
            if lado == 'CT':
                # morte que entrega o tempo: antes dos 20 s
                if morte is not None and morte < 20:
                    a, b = _em(pts, 3), _em(pts, morte)
                    dist = round(((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** 0.5 * esc) if a and b else None
                    out.append(dict(base, tipo='ct_cedo', t=morte, dist=dist, lugar=_lugar(rp['radar'], b)))
                # granadas do CT para atrasar: 2+ logo no primeiro contato (de 5 s antes a 15 s depois)
                if t1 is not None:
                    at = [g for g in gs if g.get('lado') == 'CT' and t1 - 5 <= float(g['t']) <= t1 + 15]
                    out.append(dict(base, tipo='ct_atraso' if len(at) >= 2 else 'ct_sem_atraso', t=t1, n=len(at),
                                    entrada=pl if pl is not None else fim))
            elif lado == 'TR':
                cedo = [g for g in gs if g.get('lado') == 'CT' and float(g['t']) < 40]
                tarde = pl is not None and pl > 70
                out.append(dict(base, tipo='tr_ct_gastou' if len(cedo) >= 2 and tarde else 'tr_outros', t=pl if pl is not None else 0, n=len(cedo), tarde=tarde))
                # lurk: 20 s ou mais a mais de 30 m de todo colega vivo, entre 10 e 70 s
                cols = [_pts(c[1]) for c in rp['colegas'].get(r, [])]
                longe = 0
                for i in range(10, min(70, len(pts))):
                    q = pts[i]
                    if not q:
                        continue
                    ds = [((q[0] - c[i][0]) ** 2 + (q[1] - c[i][1]) ** 2) ** 0.5 * esc for c in cols if i < len(c) and c[i]]
                    if ds and min(ds) > 30:
                        longe += 1
                if longe >= 20:
                    out.append(dict(base, tipo='tr_lurk', t=10, seg=longe, k=int(_n(rd.get('eu_k')) or 0)))
                # pós-plant: você vivo no plant
                if pl is not None and (morte is None or morte > pl):
                    vivo = (morte if morte is not None else (fim or pl)) - pl
                    out.append(dict(base, tipo='tr_posplant', t=pl, vivo=round(vivo, 1), cedo=morte is not None and morte - pl < 10,
                                    defuse=df, sobrou=round(40 - (df - pl), 1) if df is not None else None))
    return out
