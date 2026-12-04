"""Jogadas detectadas nas demos profissionais: cada round de ataque (TR) vira uma jogada com
lugar do bomb, entrada, ritmo, compra e resultado, agrupada com as parecidas, e um trecho do round
(clip) para tocar como vídeo na aba Execs com pausas por etapa."""
import json, collections, os
import pandas as pd
from .pro_medidas import clip, medir, clk
from .recursos import recurso
from . import lugares

C = json.load(open(recurso('callouts.json'), encoding='utf-8'))
CORES = ['#ff8a5a', '#F2C35B', '#7cc4ff', '#c084fc', '#4ade80']
RIFLES = {'AK-47', 'M4A4', 'M4A1-S', 'Galil AR', 'FAMAS', 'AWP', 'SG 553', 'AUG'}
SMG = {'MAC-10', 'MP9', 'MP7', 'MP5-SD', 'UMP-45', 'P90', 'PP-Bizon', 'Nova', 'XM1014', 'MAG-7', 'Sawed-Off', 'SSG 08'}
NOME_GR = {'smoke': 'smoke', 'flash': 'flash', 'he': 'HE', 'molotov': 'molotov', 'decoy': 'decoy'}

# demos profissionais guardadas no painel (registradas por pro_importa.py)


def call(rad, x, y, lw):
    n = lugares.nome(rad, x, y, lw)
    if n: return n
    L = C.get(rad + '_lower') if lw and (rad + '_lower') in C else C.get(rad)
    if not L: return '?'
    b = min(L, key=lambda c: (c[0] - x) ** 2 + (c[1] - y) ** 2)
    return b[2].replace('|', ' ')

def bombs(rad):
    L = [c for c in C.get(rad, []) + C.get(rad + '_lower', []) if c[2].replace('|', ' ').startswith('Bombsite')]
    return {c[2][-1]: (c[0], c[1]) for c in L}

def site_de(rad, x, y, lw):
    n = lugares.nome(rad, x, y, lw) or ''
    if n.startswith('Bombsite '): return n[-1]
    if rad == 'de_nuke': return 'B' if lw else 'A'
    B = bombs(rad)
    return min(B, key=lambda s: (B[s][0] - x) ** 2 + (B[s][1] - y) ** 2) if B else '?'

# zonas de defesa por nome oficial do lugar (Nuke tem andares, então vai por nome); nos outros mapas, pela distância aos bombs
ZONAS = {'de_nuke': {'A': {'Bombsite A', 'Hut', 'Heaven', 'Hell', 'Rafters', 'Catwalk', 'Admin', 'Squeaky', 'Crane', 'Locker Room', 'Vents'},
                     'Ramp': {'Ramp', 'Control', 'Trophy', 'Vending', 'Lobby'},
                     'fora': {'Outside', 'Mini', 'Garage', 'Secret', 'Silo', 'Roof'}}}
ORDEM = {'de_nuke': ['A', 'Ramp', 'fora', 'B']}

def zona(rad, x, y, lw):
    if rad == 'de_nuke':
        if lw: return 'B'
        n = call(rad, x, y, 0)
        for z, ns in ZONAS['de_nuke'].items():
            if n in ns: return z
        return 'fora'
    B = bombs(rad)
    if len(B) < 2: return 'meio'
    dA = ((B['A'][0] - x) ** 2 + (B['A'][1] - y) ** 2) ** .5; dB = ((B['B'][0] - x) ** 2 + (B['B'][1] - y) ** 2) ** .5
    return 'A' if dA < 0.6 * dB else 'B' if dB < 0.6 * dA else 'meio'

def gera_demo(D):
    k, rad = D['k'], D['radar']; pref = f'rp/pro/p{k}'
    fr = pd.read_csv(pref + '_frames.csv'); jg = pd.read_csv(pref + '_jogadores.csv'); jg['nome'] = jg.nome.str.strip()
    N = dict(zip(jg.p, jg.nome)); time_de = {n: t for t, ns in D['times'].items() for n in ns}
    ev = pd.read_csv(pref + '_eventos.csv'); ut = pd.read_csv(pref + '_util.csv'); es = pd.read_csv(pref + '_estado.csv')
    ev['a'] = ev.a.astype(str).str.strip(); ev['v'] = ev.v.astype(str).str.strip()
    # vencedor de cada round, pelo lado de cada time
    lados = {}
    for r, g in fr.groupby('r'):
        for t, ns in D['times'].items():
            ps = [p for p, n in N.items() if n in ns]
            lados[(r, t)] = int(g[g.p.isin(ps)].tm.iloc[0])
    venc = json.load(open(f'rp/pro/vencedores_{k}.json', encoding='utf-8'))
    venc = {int(r): w for r, w in venc.items()}
    placar = {t: 0 for t in D['times']}; antes = {}
    for r in sorted(fr.r.unique()):
        antes[r] = dict(placar)
        for t in D['times']:
            if venc.get(r) == ('T' if lados[(r, t)] == 2 else 'CT'): placar[t] += 1
    out = []; setups = []
    for r in sorted(fr.r.unique()):
        for t, ns in D['times'].items():
            if lados[(r, t)] == 3:  # defesa: onde cada CT estava aos 20 s
                adv = [x for x in D['times'] if x != t][0]
                ps = sorted(p for p, n in N.items() if n in ns)
                g = fr[(fr.r == r) & fr.p.isin(ps) & (fr.hp > 0)]
                g = g.assign(d=(g.t - 20).abs()).sort_values('d').groupby('p').first()
                g = g[g.d < 1]
                if len(g) < 4: continue
                zs = {z: [] for z in ORDEM.get(rad, ['A', 'meio', 'B'])}
                for p, x in g.iterrows():
                    zs[zona(rad, x.x, x.y, int(x.lw))].append(call(rad, x.x, x.y, int(x.lw)))
                e5 = es[(es.r == r) & es.p.isin(ps) & (es.t >= 2) & (es.t <= 8)].sort_values('t').groupby('p').first()
                inv = [set(str(i).split('|')) for i in e5.inv]
                rif = sum(1 for s_ in inv if s_ & RIFLES); smg = sum(1 for s_ in inv if s_ & SMG)
                compra = 'pistol' if r in (1, 13) else 'compra cheia' if rif >= 4 else 'force' if rif + smg >= 3 else 'eco'
                pa = antes[r]
                setups.append(dict(k=k, r=int(r), time=t, adv=adv, mapa=D['mapa'], radar=rad, lado='CT',
                                   setup=' · '.join(f'{len(v)} {z}' for z, v in zs.items() if v),
                                   detalhe=' · '.join(f"{z}: {', '.join(sorted(set(v)))}" for z, v in zs.items() if v),
                                   compra=compra, venceu=venc.get(r) == 'CT', placar=f'{pa[t]} x {pa[adv]}'))
                continue
            if lados[(r, t)] != 2: continue  # jogadas de ataque
            adv = [x for x in D['times'] if x != t][0]
            ps = sorted(p for p, n in N.items() if n in ns)
            f = fr[(fr.r == r) & fr.p.isin(ps)]
            e = ev[ev.r == r]; kills = e[e.tipo == 'kill']; pl = e[e.tipo == 'plant']
            plant_t = float(pl.t.iloc[0]) if len(pl) else None
            k1 = float(kills.t.min()) if len(kills) else None
            fim_round = float(fr[fr.r == r].t.max())
            hit = plant_t if plant_t is not None else (k1 if k1 is not None else min(40, fim_round))
            # bomb e entrada
            if plant_t is not None:
                quem = pl.a.iloc[0]; pq = [p for p, n in N.items() if n == quem]
                a = f[(f.p.isin(pq)) & ((f.t - plant_t).abs() < 0.13)]
                lw = int(a.lw.iloc[0]) if len(a) else 0
                site = site_de(rad, float(pl.x.iloc[0]), float(pl.y.iloc[0]), lw)
            else:
                site = None
            # passagem para o andar de baixo (Nuke) ou zonas visitadas nos 8 s antes do hit
            trans = collections.Counter(); zonas = collections.Counter()
            for p in ps:
                g = f[(f.p == p) & (f.hp > 0) & (f.t <= hit)].sort_values('t')
                if not len(g): continue
                ant = None
                for x in g.itertuples():
                    if ant is not None and x.lw == 1 and ant.lw == 0: trans[call(rad, ant.x, ant.y, 0)] += 1
                    ant = x
                for c in set(call(rad, x.x, x.y, x.lw) for x in g[g.t >= hit - 8].itertuples()):
                    if not c.startswith('Bombsite'): zonas[c] += 1
            if site == 'B' and rad == 'de_nuke' and trans:
                entrada = trans.most_common(1)[0][0]
            else:
                entrada = ' + '.join(c for c, n in zonas.most_common(2) if n >= 2) or (zonas.most_common(1)[0][0] if zonas else '?')
            ritmo = 'rápida' if hit < 30 else 'média' if hit < 65 else 'lenta'
            # compra
            e5 = es[(es.r == r) & es.p.isin(ps) & (es.t >= 2) & (es.t <= 8)].sort_values('t').groupby('p').first()
            inv = [set(str(i).split('|')) for i in e5.inv]
            rif = sum(1 for s in inv if s & RIFLES); smg = sum(1 for s in inv if s & SMG)
            compra = 'pistol' if r in (1, 13) else 'compra cheia' if rif >= 4 else 'force' if rif + smg >= 3 else 'eco'
            venceu = venc.get(r) == 'T'
            if plant_t is not None:
                rotulo = f'{site} {"pela " + entrada if entrada else ""}'.strip()
                grupo = f'{site} pela {entrada}' if entrada and entrada != '?' else f'{site} (execuções no bomb)'
            else:
                rotulo = f'Sem plant · contato em {call(rad, float(kills.x.iloc[0]), float(kills.y.iloc[0]), 0) if len(kills) else "?"}'
                grupo = 'Sem plant'
            # etapas automáticas: saída, utilitária, contato, plant
            u = ut[(ut.r == r) & ut.p.isin(ps)].sort_values('tl')
            t_u = float(u.tl.min()) if len(u) else None
            marcos = [('saida', 'Saída da base', 0.0)]
            if t_u is not None and t_u < hit - 3: marcos.append(('util', 'Utilitária', max(2.0, t_u - 0.7)))
            if k1 is not None and k1 < hit - 2 and k1 - 1.5 > marcos[-1][2] + 2: marcos.append(('contato', 'Primeiro contato', k1 - 1.5))
            if plant_t is not None: marcos.append(('entrada', 'Entrada e plant', max(marcos[-1][2] + 2, plant_t - 7)))
            elif marcos[-1][2] < hit - 2: marcos.append(('entrada', 'Entrada', max(marcos[-1][2] + 2, hit - 5)))
            fim = (plant_t + 3) if plant_t is not None else min(fim_round, hit + 4)
            limites = [(m[0], marcos[i + 1][2] if i + 1 < len(marcos) else fim) for i, m in enumerate(marcos)]
            fnome = {n.lower(): n for n in [N[p] for p in ps]}
            med = medir(k, r, fnome, limites)
            etapas = []
            ini = 0.0
            for (eid, tit, t0), (_, t1) in zip(marcos, limites):
                m = med[eid]
                partes = []
                gr = [g for g in m['granadas']]
                if gr: partes.append('Granadas: ' + '; '.join(f"{fnome[g['quem']]} {NOME_GR.get(g['tipo'], g['tipo'])} em {call(rad, g['para'][0], g['para'][1], 0)} ({g['lanc']})" for g in gr) + '.')
                kk = e[(e.tipo == 'kill') & (e.t >= t0) & (e.t < t1)]
                if len(kk): partes.append('Kills: ' + '; '.join(f"{x.a} elimina {x.v} ({clk(x.t)})" for x in kk.itertuples()) + '.')
                if eid == 'entrada' and plant_t is not None: partes.append(f'C4 plantada por {pl.a.iloc[0]} no {site} ({clk(plant_t)}).')
                pos = m['pos']
                if pos: partes.append('Fim da jogada: ' + '; '.join(f"{fnome[f_]} em {call(rad, p[0], p[1], p[2] if len(p) > 2 else 0)}{' ↓' if len(p) > 2 and p[2] else ''}" for f_, p in pos.items()) + '.')
                etapas.append(dict(id=eid, titulo=tit, texto=' '.join(partes) or 'Posicionamento.', pos=pos, rotas=m['rotas'], granadas=gr, t_demo=t1,
                                   relogio_demo=m['relogio'], miras=[], evid=[dict(fonte='demo', natureza='demo oficial (medido)', origem='demo', relogio=m['relogio'],
                                   texto='Trecho medido na demo.', replay=dict(k=k, r=int(r), t=round(max(0, t0 - 2), 1)))]))
            cl = clip(k, int(r), fnome, fim, min(fim_round, fim + 6))
            funcoes = []
            for i, (fid, n) in enumerate(fnome.items()):
                p = [q for q, nn in N.items() if nn == n][0]
                s = set(str(e5.inv.get(p, '')).split('|')) if p in e5.index else set()
                arma = next((w for w in ['AWP', 'AK-47', 'M4A4', 'M4A1-S', 'Galil AR', 'FAMAS', 'SG 553', 'AUG'] if w in s), next((w for w in s if w in SMG), 'pistola'))
                grs = [NOME_GR.get(g['tipo'], g['tipo']) for et in etapas for g in et['granadas'] if g['quem'] == fid]
                funcoes.append(dict(id=fid, nome=n, jogador_pro=n, cor=CORES[i % 5], item=arma,
                                    responsabilidade=(f"Granadas: {', '.join(grs)}." if grs else 'Sem granada antes da entrada.'), call='', angulo='', angulos_ok=[], sinal='', sinais=[], alternativa=''))
            pa = antes[r]
            tat = dict(id=f'jog-{k}-r{r}', jogada=True, versao=1, radar=rad, mapa=D['mapa'], lado='TR', grupo=5,
                       nome=f'{t} · {D["mapa"]} TR · {rotulo} (round {r})', objetivo=f"Round {r} · {t} {pa[t]} x {pa[adv]} {adv} · {compra} · {'vitória' if venceu else 'derrota'} · jogada {ritmo}.",
                       regiao=rotulo, utils=sorted(set(NOME_GR.get(g['tipo'], g['tipo']) for et in etapas for g in et['granadas'])), regiao_descoberta='',
                       funcoes=funcoes, etapas=etapas, clip=cl,
                       demo=dict(k=k, r=int(r), titulo=f"{D['evento']} · {' x '.join(D['times'])} ({D['mapa']})", placar_antes=f'{t} {pa[t]} x {pa[adv]} {adv}',
                                 resultado=f"{t} {'venceu' if venceu else 'perdeu'} o round" + (f"; C4 plantada no {site} ({clk(plant_t)})." if plant_t is not None else '; sem plant.')),
                       notas='Jogada detectada automaticamente na demo: etapas marcadas pela primeira granada, pelo primeiro contato e pelo plant.')
            out.append(dict(id=tat['id'], k=k, r=int(r), time=t, adv=adv, mapa=D['mapa'], radar=rad, lado='TR', site=site, entrada=entrada, ritmo=ritmo,
                            compra=compra, venceu=venceu, placar=f'{pa[t]} x {pa[adv]}', relogio_hit=clk(hit), grupo=grupo, rotulo=rotulo, tatica=tat))
    return out, setups

def gera_todas(DEMOS, saida):
    """Classifica as jogadas de todas as demos profissionais (cwd = pasta de dados, com rp/pro/)."""
    J = []; S = []
    for D in DEMOS:
        D.setdefault('evento', '')
        try:
            a, b = gera_demo(D); J += a; S += b
        except Exception as e:  # uma demo com problema não derruba as outras
            print('jogadas: falhou', D.get('k'), e)
    json.dump(dict(versao='app', demos=DEMOS, jogadas=J, setups=S), open(saida, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    return len(J), len(S)
