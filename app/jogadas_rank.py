"""Mais jogadas por mapa: reconhece, round a round, o que cada lado fez (por regras, só com o que a demo registra)
e devolve as etiquetas para a tela montar o ranking com qualquer filtro.

Fontes: as suas partidas e as demos profissionais (o mesmo formato de replay). O catálogo profissional é
contado na própria tela, porque ele só diz quantos exemplos existem, não com que frequência a jogada é usada.

Cada round sai com as etiquetas do TR e do CT, em ordem de tempo, cada uma com a fase do round:
abertura (até 25 s), meio, entrada/contenção (perto do plant) e pós-plant."""
import os
from collections import defaultdict

from .estudo import _n, arq_rp
from .motor.mapdata import MD

RIFLES = ('AK-47', 'M4A4', 'M4A1-S', 'AWP', 'Galil', 'FAMAS', 'AUG', 'SG 553', 'SSG 08', 'G3SG1', 'SCAR-20')
FASES = ('abertura', 'meio', 'entrada', 'posplant')
ANDARES = ('de_nuke',)  # mapas com um bomb em cima do outro
_CACHE = {}


def _lugar(radar, x, y):
    try:
        from .motor import lugares
        return (lugares.nome(radar, x, y) or '').replace('no ', '', 1)
    except Exception:
        return ''


def _centros_grade(radar):
    """Centro de cada bomb pelo mapa de lugares (células 'Bombsite A' e 'Bombsite B')."""
    try:
        from .motor import lugares
        g = lugares._grade(radar)
    except Exception:
        g = None
    out = {}
    if not g:
        return out
    n, nomes, cel = g
    for s in ('A', 'B'):
        if f'Bombsite {s}' not in nomes:
            continue
        v = nomes.index(f'Bombsite {s}')
        xs = ys = c = 0
        for i, val in enumerate(cel):
            if val == v:
                ys += (i // n + 0.5) * 1024 / n
                xs += (i % n + 0.5) * 1024 / n
                c += 1
        if c:
            out[s] = (xs / c, ys / c)
    return out


def _compra(invs):
    """Compra do time pelo inventário no início do round."""
    if not invs:
        return ''
    fuzis = sum(1 for inv in invs if any(r in inv for r in RIFLES))
    if fuzis >= 4:
        return 'full'
    if fuzis <= 1 and sum(1 for inv in invs if any(a in inv for a in ('MP9', 'MAC-10', 'UMP-45', 'MP7', 'P90', 'XM1014', 'Nova', 'MAG-7', 'Desert Eagle', 'Kevlar'))) <= 1:
        return 'eco'
    return 'force'


def _le(k, pasta):
    """Rounds de um replay (sua partida ou demo profissional), com caminhos a cada 1 s, kills, granadas e bomba."""
    from .motor.pacote import ler_json
    f = arq_rp(k, pasta)
    from .estat.ids import assinatura
    mt = assinatura(f)   # origem, data em ns, tamanho e índice: muda com o arquivo substituído
    if mt is None:
        return None
    if _CACHE.get(k, (None,))[0] == mt:
        return _CACHE[k][1]
    j = ler_json(f)
    from .estat.ids import do_arquivo
    if not do_arquivo(j, k):   # Replay de outra partida (cabeçalho): nunca entra nesta
        _CACHE[k] = (mt, None)
        return None
    t = j['tabelas']
    nomes = {int(v[0]): str(v[1]).strip() for v in t['replay_jogadores']['v']}
    eu = next((int(v[0]) for v in t['replay_jogadores']['v'] if str(v[2]) == 'True'), None)
    rr = {int(v[0]): ('TR' if v[1] in ('T', 'TR') else 'CT', str(v[2]) == 'True') for v in t['replay_rounds']['v']}
    R = {}
    for q in j['quadros']:
        r, p, tm, t0, dt, xs, ys, ws, hs = q[:9]
        r = int(r)
        o = R.setdefault(r, dict(jog=[], kills=[], util=[], plant=None, defuse=None, explode=None, fim=0, inv={}))
        passo = max(1, round(1 / dt)) if dt else 4
        pts, morte = [], None
        for i in range(0, len(xs), passo):
            if hs[i] is not None and hs[i] <= 0:
                morte = (t0 or 0) + i * dt
                break
            pts.append((xs[i], ys[i]) if xs[i] is not None and ys[i] is not None else None)
        o['jog'].append(dict(p=p, nome=nomes.get(p, '?'), lado='TR' if tm == 2 else 'CT', eu=p == eu, pts=pts, morte=morte))
        o['fim'] = max(o['fim'], (t0 or 0) + len(xs) * dt)
    ev = t['replay_eventos']
    c = ev['c']
    for v in ev['v']:
        e = dict(zip(c, v))
        o = R.get(int(e['r']))
        if o is None:
            continue
        tp = e['tipo']
        if tp == 'kill':
            o['kills'].append(dict(t=float(e['t']), a=str(e.get('a') or '').strip(), v=str(e.get('v') or '').strip(), x=_n(e.get('x')), y=_n(e.get('y')), ox=_n(e.get('ox')), oy=_n(e.get('oy'))))
        elif tp in ('plant', 'defuse', 'explode'):
            o[tp] = dict(t=float(e['t']), x=_n(e.get('x')), y=_n(e.get('y')))
    ut = t.get('replay_util') or {'c': [], 'v': []}
    c = ut['c']
    for v in ut['v']:
        e = dict(zip(c, v))
        o = R.get(int(e['r']))
        if o is None or e.get('tipo') not in ('smoke', 'flash', 'he', 'molotov'):
            continue
        p = int(e['p']) if str(e.get('p', '')).lstrip('-').isdigit() else None
        o['util'].append(dict(t=float(e['t']), tipo=e['tipo'], x=_n(e.get('x')), y=_n(e.get('y')), p=p))
    es = t.get('replay_estado') or {'c': [], 'v': []}
    c = es['c']
    for v in es['v']:
        e = dict(zip(c, v))
        o = R.get(int(e['r']))
        if o is not None and int(e['p']) not in o['inv'] and float(e['t']) <= 6:
            o['inv'][int(e['p'])] = str(e.get('inv') or '')
    times = j.get('times') or {}
    out = dict(radar=j.get('radar', ''), mapa=j.get('mapa', ''), pro=bool(j.get('pro')), foco=times.get('foco'), adv=times.get('adv'),
               rounds=R, lado_ref={r: s for r, (s, _) in rr.items()}, ganhou_ref={r: w for r, (_, w) in rr.items()}, eu=eu)
    _CACHE[k] = (mt, out)
    return out


def _dist(a, b):
    return ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** 0.5


def _em(pts, t):
    for i in range(min(int(t), len(pts) - 1), -1, -1):
        if pts[i]:
            return pts[i]
    return None


def _classifica(o, radar, centros, esc):
    """Etiquetas do TR e do CT num round."""
    M = lambda m: m / esc  # metros -> pixels do radar  # noqa: E731
    jog = o['jog']
    TR = [j for j in jog if j['lado'] == 'TR']
    CT = [j for j in jog if j['lado'] == 'CT']
    lado_de = {j['nome']: j['lado'] for j in jog}
    pl = o['plant']
    tpl = pl['t'] if pl else None
    ks = sorted(o['kills'], key=lambda k: k['t'])
    t1 = ks[0]['t'] if ks else None

    def site_de(x, y, raio=20):
        if x is None or y is None:
            return ''
        nm = _lugar(radar, x, y)
        for s in ('A', 'B'):
            if nm == f'Bombsite {s}':
                return s
        best = min(((_dist((x, y), c), s) for s, c in centros.items()), default=None)
        return best[1] if best and best[0] <= M(raio) else ''

    sp = site_de(pl['x'], pl['y'], 30) if pl and centros else ''
    if pl and not sp and centros:
        sp = min(((_dist((pl['x'], pl['y']), c), s) for s, c in centros.items()))[1]
    outro = {'A': 'B', 'B': 'A'}.get(sp, '')
    nome_b = sp or 'bomb'

    def no_bomb(q, raio=15):  # dentro do bomb do plant (sem o mapa de bombs: perto do ponto do plant)
        if not q or not pl:
            return False
        return site_de(q[0], q[1]) == sp if sp else _dist(q, (pl['x'], pl['y'])) < M(raio)
    tags = {'TR': [], 'CT': []}

    def tag(lado, id_, rot, fase, t, **kw):
        tags[lado].append(dict(id=id_, rot=rot, fase=fase, t=round(t, 1) if t is not None else None, **kw))

    # granadas por lado (o lado de quem lançou)
    lado_p = {j['p']: j['lado'] for j in jog}
    ut = [dict(u, lado=lado_p.get(u['p'], '')) for u in o['util']]
    # ---------------- TR
    vivos20 = [j for j in TR if j['morte'] is None or j['morte'] > 20]
    junto = False
    if t1 is not None and t1 < 20:
        ps = [_em(j['pts'], t1) for j in TR if j['morte'] is None or j['morte'] >= t1]
        ps = [q for q in ps if q]
        junto = any(sum(1 for b in ps if _dist(a, b) < M(12)) >= 3 for a in ps)
    if (tpl is not None and tpl < 35) or junto:
        tag('TR', f'rush_{sp or "?"}', f'Rush{" " + sp if sp else ""}', 'abertura', t1 or tpl)
    meio = [j for j in vivos20 if j['pts'] and _em(j['pts'], 22) and any(w in _lugar(radar, *_em(j['pts'], 22)) for w in ('Mid', 'Middle', 'Catwalk', 'Connector', 'Top of Mid'))]
    if len(meio) >= 2:
        tag('TR', 'meio', 'Controle do meio', 'abertura', 22)
    if t1 is None or t1 > 30:
        tag('TR', 'silencioso', 'Começo silencioso (sem kill até 30 s)', 'abertura', 30)
    # pressão no outro bomb antes do plant
    if sp and outro:
        no_outro = [u for u in ut if u['lado'] == 'TR' and u['t'] < tpl and site_de(u['x'], u['y'], 25) == outro]
        if len(no_outro) >= 2:
            tag('TR', f'pressao_{outro}_{sp}', f'Pressão no {outro}, plant no {sp}', 'meio', no_outro[0]['t'], det=f'{len(no_outro)} granadas no {outro}')
    # lurk
    for j in TR:
        longe = 0
        for i in range(10, min(70, len(j['pts']))):
            q = j['pts'][i]
            if not q:
                continue
            ds = [_dist(q, c['pts'][i]) for c in TR if c is not j and i < len(c['pts']) and c['pts'][i]]
            if ds and min(ds) > M(30):
                longe += 1
        if longe >= 20:
            tag('TR', 'lurk', 'Lurk (um jogador longe do time)', 'meio', 30, det=j['nome'])
            break
    if pl:
        nades = [u for u in ut if u['lado'] == 'TR' and tpl - 20 <= u['t'] <= tpl and u['x'] is not None and no_bomb((u['x'], u['y']), 22)]
        # por onde cada TR chegou ao bomb: lugar 8 s antes de entrar
        rotas = set()
        pos_ent = []
        for j in TR:
            ent = next((i for i in range(max(0, int(tpl) - 15), min(len(j['pts']), int(tpl) + 3)) if no_bomb(j['pts'][i])), None)
            if ent is None:
                continue
            q = _em(j['pts'], max(0, ent - 6))
            if q:
                lg = _lugar(radar, *q)
                if lg and lg != f'Bombsite {sp}' and not no_bomb(q):
                    rotas.add(lg)
                    pos_ent.append(q)
        separadas = len(pos_ent) >= 2 and max(_dist(a, b) for a in pos_ent for b in pos_ent) > M(25)
        if len(rotas) >= 2 and separadas:
            tag('TR', f'split_{sp}', f'Split {nome_b}', 'entrada', tpl - 10, det=' + '.join(sorted(rotas)[:3]))
        elif len(nades) >= 3:
            tag('TR', f'exec_{sp}', f'Exec {nome_b} com granadas', 'entrada', tpl - 15, det=f'{len(nades)} granadas' + (f' · por {" + ".join(sorted(rotas)[:2])}' if rotas else ''))
        elif not any(x['id'].startswith('rush') for x in tags['TR']):
            tag('TR', f'contato_{sp}', f'Entrada no {nome_b} por contato', 'entrada', tpl - 10, det=(f'por {" + ".join(sorted(rotas)[:2])}' if rotas else ''))
        tag('TR', f'plant_{sp}', f'Plant no {sp}' if sp else 'Plant (andar do bomb não identificado)', 'posplant', tpl)
    else:
        tr_mortos = all(j['morte'] is not None for j in TR)
        tag('TR', 'sem_plant_barrado' if tr_mortos else 'sem_plant', 'Sem plant: entrada barrada (todos os TR mortos)' if tr_mortos else 'Sem plant (eliminaram os CTs ou o tempo acabou)', 'entrada', o['fim'])
    # ---------------- CT
    form = defaultdict(int)
    por_site = defaultdict(list)
    for j in CT:
        q = _em(j['pts'], 20) if (j['morte'] is None or j['morte'] > 20) else None
        if not q:
            continue
        best = min(((_dist(q, c), s) for s, c in centros.items()), default=(9e9, ''))
        s = best[1] if best[0] <= M(28) else 'M'
        form[s] += 1
        por_site[s].append(j)
    if form and centros:
        txt = ' · '.join(f'{form[s]} {s if s != "M" else "meio"}' for s in ('A', 'M', 'B') if form.get(s))
        tag('CT', 'form_' + '_'.join(f'{s}{form[s]}' for s in ('A', 'M', 'B') if form.get(s)), f'Formação aos 20 s: {txt}', 'abertura', 20)
        for s in ('A', 'B'):
            if form.get(s, 0) >= 3:
                tag('CT', f'stack_{s}', f'Stack no {s} (3 ou mais)', 'abertura', 20)
    av = [k for k in ks if k['t'] < 25 and (lado_de.get(k['a']) == 'CT' or lado_de.get(k['v']) == 'CT')]
    for k in av:
        quem = k['a'] if lado_de.get(k['a']) == 'CT' else k['v']
        q = (k['ox'], k['oy']) if lado_de.get(k['a']) == 'CT' and k['ox'] is not None else (k['x'], k['y'])
        if q[0] is not None and centros and min(_dist(q, c) for c in centros.values()) > M(35):
            tag('CT', 'avanco', 'Avanço por informação (contato longe do bomb antes dos 25 s)', 'abertura', k['t'], det=quem)
            break
    if t1 is not None:
        at = [u for u in ut if u['lado'] == 'CT' and t1 - 5 <= u['t'] <= t1 + 15]
        if len(at) >= 2:
            tag('CT', 'atraso', 'Granadas para atrasar no 1º contato', 'meio', t1)
    if pl:
        rot = [j for j in CT if j in por_site.get(outro, []) and len(j['pts']) > int(tpl) and j['pts'][int(tpl)] and _dist(j['pts'][int(tpl)], (pl['x'], pl['y'])) < M(30)]
        if rot:
            tag('CT', f'rotacao_{sp}', f'Rotação para o {nome_b} antes do plant', 'entrada', tpl)
        vivos = [j for j in CT if j['morte'] is None or j['morte'] > tpl]
        if vivos:
            foi, rotas = 0, set()
            for j in vivos:
                a, b = _em(j['pts'], tpl), _em(j['pts'], tpl + 12)
                if a and b and _dist(b, (pl['x'], pl['y'])) < _dist(a, (pl['x'], pl['y'])) - M(6):
                    foi += 1
                    lg = _lugar(radar, *_em(j['pts'], tpl + 6)) if _em(j['pts'], tpl + 6) else ''
                    if lg and lg != f'Bombsite {sp}' and not no_bomb(_em(j['pts'], tpl + 6)):
                        rotas.add(lg)
            if foi or o['defuse']:
                tag('CT', f'retake_{sp}', f'Retake no {nome_b}', 'posplant', tpl)
                if rotas:
                    tag('CT', f'rota_{sp}_' + '_'.join(sorted(rotas)[:2]), f'Retake {nome_b} por {" + ".join(sorted(rotas)[:2])}', 'posplant', tpl + 6)
            else:
                tag('CT', 'guardou', 'Guardou a arma (não tentou o retake)', 'posplant', tpl)
        else:
            tag('CT', 'sem_ct_vivo', 'Nenhum CT vivo no plant', 'posplant', tpl)
    else:
        tag('CT', 'segurou', 'TR não plantou', 'entrada', o['fim'])
    for lado in tags:
        tags[lado].sort(key=lambda x: (FASES.index(x['fase']), x['t'] or 0))
    return tags


def rounds(D, partidas, pros, pasta):
    rdeb = {(int(r['partida']), int(r['r'])): r for r in D('rounds_deb')}
    centros_plant = defaultdict(lambda: defaultdict(list))
    fontes = [('meu', int(p['partida']), p) for p in partidas] + [('pro', int(d['k']), d) for d in pros]
    lidos = []
    for fonte, k, info in fontes:
        o = _le(k, pasta)
        if not o:
            continue
        lidos.append((fonte, k, info, o))
        for r, rd in o['rounds'].items():
            if rd['plant'] and rd['plant']['x'] is not None:
                nm = _lugar(o['radar'], rd['plant']['x'], rd['plant']['y'])
                if nm in ('Bombsite A', 'Bombsite B'):
                    centros_plant[o['radar']][nm[-1]].append((rd['plant']['x'], rd['plant']['y']))
    out = []
    for fonte, k, info, o in lidos:
        radar = o['radar']
        centros = _centros_grade(radar)
        for s, L in centros_plant[radar].items():
            if len(L) >= 2:
                centros[s] = (sum(x for x, _ in L) / len(L), sum(y for _, y in L) / len(L))
        if radar in ANDARES:  # bombs um sobre o outro: sem o andar, A e B se confundem no radar
            centros = {}
        esc = float(MD.get(radar, {}).get('scale', 5)) * 0.0254
        for r, rd in sorted(o['rounds'].items()):
            if not rd['jog']:
                continue
            ref = o['lado_ref'].get(r, '')
            vencedor = ref if o['ganhou_ref'].get(r) else ({'TR': 'CT', 'CT': 'TR'}.get(ref, ''))
            if rd['explode']:
                vencedor = 'TR'
            elif rd['defuse']:
                vencedor = 'CT'
            try:
                tags = _classifica(rd, radar, centros, esc)
            except Exception as e:  # um round esquisito não derruba a lista
                print('jogadas_rank:', k, r, e)
                continue
            compra = {}
            if fonte == 'meu' and (k, r) in rdeb:
                x = rdeb[(k, r)]
                ml = x.get('lado', ref)
                outro = 'TR' if ml == 'CT' else 'CT'
                compra = {ml: x.get('compra_meu', ''), outro: x.get('compra_adv', '')}
            if not compra:
                for lado in ('TR', 'CT'):
                    invs = [rd['inv'].get(j['p'], '') for j in rd['jog'] if j['lado'] == lado]
                    compra[lado] = 'pistol' if r in (1, 13) else _compra(invs)
            for lado in compra:
                compra[lado] = {'semi': 'force', 'full': 'cheia'}.get(compra[lado], compra[lado])
            if fonte == 'meu':
                times = {ref: 'Seu time', {'TR': 'CT', 'CT': 'TR'}.get(ref, ''): 'Adversário'}
                data = info.get('data', '')
            else:
                times = {ref: o['foco'] or info.get('foco', 'Time A'), {'TR': 'CT', 'CT': 'TR'}.get(ref, ''): o['adv'] or info.get('adv', 'Time B')}
                data = info.get('rotulo', '')
            out.append(dict(fonte=fonte, k=k, mapa=o['mapa'] or info.get('mapa', ''), radar=radar, r=r, data=data, times=times,
                            ref=ref, vencedor=vencedor, compra=compra, plant=rd['plant']['t'] if rd['plant'] else None, tags=tags))
    return out

