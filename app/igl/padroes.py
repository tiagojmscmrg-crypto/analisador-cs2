"""Padrões do adversário e previsibilidade do próprio time (Fase 4).

Todo indicador sai como numerador / denominador / % / IC de Wilson 95% / partidas / rounds e lista de evidências
(partida, round, instante) que abrem no Replay. Nada vira "padrão confirmado" automaticamente: o rótulo automático vai
de "amostra pequena" (n < 8) a "indício" (n < 20) e "tendência observada" (n >= 20). Só o usuário classifica como
confirmado ou descartado (arquivo <dados>/padroes/classificacao.json).

Distribuição = quantos jogadores do time estão em cada zona do mapa num instante (padrão 20 s depois do fim do freeze).
Zona = zona macro da região (Bomb A, Bomb B, Meio, Base TR, Base CT; campo Zona do editor) ou, na granularidade
'região', a própria região. Diversidade = número efetivo de
distribuições (exp da entropia de Shannon, em nats) dividido pelo número de rounds: 1/n (sempre a mesma) até 1 (cada
round diferente). Documentado em docs/IGL_FASE4.md.

"Como o adversário enxergaria nosso time" usa só o que um adversário consegue observar ao longo das partidas: placar
e resultado, local do plant, onde nossos jogadores mataram e morreram (killfeed + posição do confronto), tempo do primeiro
contato, compras visíveis pela arma usada nos abates. Não usa nossas posições fora dos confrontos.
"""
import collections
import json
import math
import os
import time

from . import amostras as am
from . import regioes as reg
from . import replaydata


def _cls_arq(pasta):
    d = os.path.join(pasta, 'padroes')
    os.makedirs(d, exist_ok=True)
    return os.path.join(d, 'classificacao.json')


def _le_cls(pasta):
    try:
        return json.load(open(_cls_arq(pasta), encoding='utf-8'))
    except (OSError, ValueError):
        return {}


def _zonas(idx, gran='macro'):
    """Zona por região: macro (Bomb A, Bomb B, Meio, Base TR, Base CT; editável no campo Zona) ou a própria região."""
    return reg.zonas_macro(idx) if gran == 'macro' else {z[1]: z[4]['nome'] for z in idx}


def _dist(tr, eq, t, idx, zn):
    cont = collections.Counter()
    for x in tr.values():
        if x['time'] != eq:
            continue
        p = am.pos_em(x, t)
        if not p:
            continue
        rid = reg.localizar(idx, p[0], p[1])
        cont[zn.get(rid, 'fora das regiões')] += 1
    return tuple(sorted(cont.items(), key=lambda kv: (-kv[1], kv[0])))


def _entropia(cont):
    n = sum(cont.values())
    return -sum(c / n * math.log(c / n) for c in cont.values() if c) if n else 0.0


def _diversidade(cont):
    n = sum(cont.values())
    if not n:
        return None
    ef = math.exp(_entropia(cont))
    return dict(efetivo=round(ef, 2), distintos=len(cont), n=n, indice=round(ef / n, 3),
                leitura='muito repetitivo' if ef / n < 0.25 else 'repetitivo' if ef / n < 0.5 else 'variado' if ef / n < 0.8 else 'muito variado')


def _txt(chave):
    if isinstance(chave, str):
        return chave
    lado, d = chave
    return f"{lado}: " + ' · '.join(f'{c} {z}' for z, c in d)


def _top(cont, evid, n_tot, partidas_por, lim=8):
    out = []
    for chave, k in cont.most_common(lim):
        ev = evid.get(chave, [])
        den = n_tot.get(chave[0], 0) if isinstance(n_tot, dict) else n_tot
        out.append(dict(chave=_txt(chave), **am.prop(k, den),
                        partidas=len({e['k'] for e in ev}), evidencias=ev[:30]))
    return out


def _grupos_adversarios(ms):
    """Agrupa partidas pelo adversário: mesma equipe se 3+ SteamIDs em comum."""
    sets = {m['partida']: {x.get('steamid') for x in m['elenco'] if x['time'] == 'adv' and x.get('steamid')} for m in ms}
    pai = {k: k for k in sets}

    def raiz(k):
        while pai[k] != k:
            k = pai[k]
        return k
    ks = list(sets)
    for i, a in enumerate(ks):
        for b in ks[i + 1:]:
            if len(sets[a] & sets[b]) >= 3:
                pai[raiz(b)] = raiz(a)
    g = collections.defaultdict(list)
    for k in ks:
        g[raiz(k)].append(k)
    return [dict(id=f'g{min(v)}', partidas=sorted(v)) for v in g.values()]


def analisa(pasta, partidas, f, eq='adv', t_dist=20.0, gran='macro'):
    from . import modelos
    cont_dist, ev_dist = collections.Counter(), collections.defaultdict(list)
    cont_reg, ev_reg = collections.Counter(), collections.defaultdict(list)
    cont_site, ev_site = collections.Counter(), collections.defaultdict(list)
    site_pos = collections.defaultdict(collections.Counter)   # resultado anterior -> site
    site_eco = collections.defaultdict(collections.Counter)
    abert = collections.Counter()
    abert_ev = collections.defaultdict(list)
    t_contato, t_plant, rot = [], [], []
    indiv = collections.defaultdict(collections.Counter)
    indiv_ev = collections.defaultdict(list)
    mudou_apos = dict(vitoria=[0, 0], derrota=[0, 0])
    estr = collections.Counter()
    vit_por_dist = collections.defaultdict(lambda: [0, 0])
    n_rounds, part = 0, set()
    n_lado = collections.Counter()
    idx = None
    radar = None
    ant = {}   # (k) -> (ganhou_ant, dist_ant)
    quem = eq
    lado_adv = {'TR': 'CT', 'CT': 'TR'}
    f2 = dict(f)
    if f.get('lado') and eq == 'adv':
        f2['lado'] = lado_adv.get(f['lado'], '')   # o filtro de lado é o lado DO TIME analisado
    if f.get('adversario'):
        g = next((x for x in _grupos_adversarios(modelos(partidas, pasta)) if x['id'] == f['adversario']), None)
        if g:
            f2['partida'] = ','.join(map(str, g['partidas']))
    for m, rd, rp in am.rounds_filtrados(pasta, partidas, f2):
        radar = radar or rp.get('radar')
        if idx is None:
            idx = reg.indice(pasta, radar) or []
        zn = _zonas(idx, gran)
        k, r = m['partida'], rd['r']
        tr = am.trilhas(m, rd, rp)
        n_rounds += 1
        part.add(k)
        lado_eq = rd['lado'] if eq == 'meu' else lado_adv[rd['lado']]
        ganhou_eq = rd['ganhou'] if eq == 'meu' else not rd['ganhou']
        e0 = dict(k=k, r=r, t=t_dist, lado=lado_eq)
        d = _dist(tr, eq, t_dist, idx, zn) if idx else ()
        if d:
            dk = (lado_eq, d)   # distribuição é sempre por lado
            n_lado[lado_eq] += 1
            cont_dist[dk] += 1
            ev_dist[dk].append(e0)
            vit_por_dist[dk][0] += int(ganhou_eq)
            vit_por_dist[dk][1] += 1
            for z, _c in d:
                cont_reg[z] += 1
                ev_reg[z].append(e0)
        pa = ant.get(k)
        if pa and pa[2] == lado_eq and d:
            chave = 'vitoria' if pa[0] else 'derrota'
            mudou_apos[chave][1] += 1
            mudou_apos[chave][0] += int(d != pa[1])
        ant[k] = (ganhou_eq, d, lado_eq)
        if rd.get('plant_time') == quem and rd.get('site'):
            s = rd['site']
            cont_site[s] += 1
            ev_site[s].append(dict(k=k, r=r, t=rd['plant_t'], lado=lado_eq))
            t_plant.append(rd['plant_t'])
            if pa:
                site_pos['após vitória' if pa[0] else 'após derrota'][s] += 1
            site_eco[(rd.get('compra_meu') if eq == 'meu' else rd.get('compra_adv')) or '?'][s] += 1
        if rd['mortes']:
            mo = rd['mortes'][0]
            t_contato.append(mo['t'])
            if mo['time_matador'] == quem:
                abert[mo['matador']] += 1
                abert_ev[mo['matador']].append(dict(k=k, r=r, t=mo['t'], lado=lado_eq))
        if rd.get('estrategia') and eq == 'meu':
            estr[rd['estrategia']] += 1
        for x in tr.values():
            if x['time'] != eq:
                continue
            p = am.pos_em(x, t_dist)
            if p and idx:
                z = zn.get(reg.localizar(idx, p[0], p[1]), 'fora das regiões')
                indiv[x['nome']][z] += 1
                indiv_ev[(x['nome'], z)].append(e0)
        # tempo de rotação (só quando o OUTRO time plantou): do primeiro contato até o 1º jogador do time analisado chegar a 25 m do plant
        if rd.get('plant_xy') and rd.get('plant_time') and rd['plant_time'] != quem and rd['mortes']:
            mpp = replaydata.m_por_px(rp)
            px, py = rd['plant_xy']
            t0 = rd['mortes'][0]['t']
            ch = None
            for tt in [t0 + 0.5 * i for i in range(0, int((rd['plant_t'] + 20 - t0) / 0.5))]:
                for x in tr.values():
                    if x['time'] == eq:
                        p0, p1 = am.pos_em(x, t0), am.pos_em(x, tt)
                        if p0 and p1 and math.hypot(p0[0] - px, p0[1] - py) * mpp > 25 >= math.hypot(p1[0] - px, p1[1] - py) * mpp:
                            ch = tt - t0
                            break
                if ch is not None:
                    break
            if ch is not None:
                rot.append(round(ch, 1))
    def med(v):
        v = sorted(v)
        if not v:
            return None
        q = lambda p: v[min(len(v) - 1, int(p * (len(v) - 1) + 0.5))]  # noqa: E731
        return dict(mediana=q(0.5), p25=q(0.25), p75=q(0.75), n=len(v))
    tot_ab = sum(abert.values())
    cls = _le_cls(pasta)
    out = dict(equipe=eq, granularidade=gran, rounds=n_rounds, partidas=len(part), t_distribuicao=t_dist, radar=radar, tem_regioes=bool(idx),
               distribuicoes=_top(cont_dist, ev_dist, n_lado, part), rounds_por_lado=dict(n_lado),
               diversidade=_diversidade(cont_dist),
               diversidade_por_lado={l: _diversidade(collections.Counter({k: v for k, v in cont_dist.items() if k[0] == l})) for l in n_lado},
               regioes=[dict(regiao=z, **am.prop(c, n_rounds), evidencias=ev_reg[z][:30]) for z, c in cont_reg.most_common(15)],
               finalizacoes=_top(cont_site, ev_site, sum(cont_site.values()), part),
               finalizacoes_apos=[dict(contexto=c, sites={s: am.prop(v, sum(cs.values())) for s, v in cs.items()}) for c, cs in site_pos.items()],
               finalizacoes_por_compra=[dict(compra=c, sites={s: am.prop(v, sum(cs.values())) for s, v in cs.items()}) for c, cs in site_eco.items()],
               ritmo=dict(primeiro_contato=med(t_contato), plant=med(t_plant), rotacao=med(rot)),
               dependencia=[dict(jogador=j, **am.prop(c, tot_ab), evidencias=abert_ev[j][:20]) for j, c in abert.most_common()],
               mudanca_apos=[dict(contexto='após vitória', **am.prop(*mudou_apos['vitoria'])), dict(contexto='após derrota', **am.prop(*mudou_apos['derrota']))],
               individuais=[dict(jogador=j, zona=z, **am.prop(c, sum(cs.values())), evidencias=indiv_ev[(j, z)][:20]) for j, cs in indiv.items() for z, c in cs.most_common(1)],
               classificacao=cls,
               metodo=dict(distribuicao=f'zonas ocupadas {int(t_dist)} s depois do fim do freeze', rotacao='do primeiro abate do round até o primeiro jogador do time chegar a 25 m do ponto do plant (só rounds em que o outro time plantou)',
                           diversidade='exp(entropia de Shannon)/rounds', amostra='amostra pequena n<8 · indício n<20 · tendência observada n>=20; "confirmado" só por classificação manual'))
    if eq == 'meu':
        out['estrategias'] = dict(diversidade=_diversidade(estr), lista=[dict(estrategia=e, **am.prop(c, sum(estr.values()))) for e, c in estr.most_common()])
        top = cont_dist.most_common(1)
        if top:
            dmais = top[0][0]
            v1, n1 = vit_por_dist[dmais]
            v2 = sum(v[0] for d, v in vit_por_dist.items() if d != dmais)
            n2 = sum(v[1] for d, v in vit_por_dist.items() if d != dmais)
            out['repeticao_desempenho'] = dict(distribuicao_mais_usada=_txt(dmais), com=am.prop(v1, n1), demais=am.prop(v2, n2),
                                               nota='vitórias com a distribuição mais repetida × demais rounds; diferença sem significância se os intervalos se cruzam.')
    return out


def visao_do_adversario(pasta, partidas, f):
    """O que um adversário observaria do nosso time, sem acesso às nossas posições fora dos confrontos."""
    sites, mortes_z, abates_z, contato, armas = collections.Counter(), collections.Counter(), collections.Counter(), [], collections.Counter()
    n, part, idx = 0, set(), None
    ev = collections.defaultdict(list)
    for m, rd, rp in am.rounds_filtrados(pasta, partidas, f):
        idx = idx if idx is not None else (reg.indice(pasta, rp.get('radar')) or [])
        zn = _zonas(idx)
        n += 1
        part.add(m['partida'])
        tr = am.trilhas(m, rd, rp)
        por_nome = {x['nome']: x for x in tr.values()}
        if rd.get('plant_time') == 'meu' and rd.get('site'):
            sites[f"{rd['lado']} · plant {rd['site']}"] += 1
        if rd['mortes']:
            contato.append(rd['mortes'][0]['t'])
        for mo in rd['mortes']:
            for nome, alvo, cnt in ((mo['vitima'], 'meu', mortes_z), (mo['matador'], 'meu', abates_z)):
                if (mo['time_vitima'] if cnt is mortes_z else mo['time_matador']) != alvo or nome not in por_nome:
                    continue
                p = am.pos_em(por_nome[nome], mo['t'])
                if p and idx:
                    z = zn.get(reg.localizar(idx, p[0], p[1]), 'fora das regiões')
                    cnt[z] += 1
                    ev[('m' if cnt is mortes_z else 'a', z)].append(dict(k=m['partida'], r=rd['r'], t=mo['t']))
            if mo['time_matador'] == 'meu':
                armas[mo.get('arma') or '?'] += 1
    tm = sorted(contato)
    return dict(rounds=n, partidas=len(part),
                plants=[dict(chave=s, **am.prop(c, n)) for s, c in sites.most_common()],
                onde_morremos=[dict(zona=z, **am.prop(c, sum(mortes_z.values())), evidencias=ev[('m', z)][:20]) for z, c in mortes_z.most_common(8)],
                onde_matamos=[dict(zona=z, **am.prop(c, sum(abates_z.values())), evidencias=ev[('a', z)][:20]) for z, c in abates_z.most_common(8)],
                primeiro_contato=dict(mediana=tm[len(tm) // 2], n=len(tm)) if tm else None,
                armas=[dict(arma=a, **am.prop(c, sum(armas.values()))) for a, c in armas.most_common(6)],
                fontes='killfeed, local dos confrontos, local do plant, tempos e armas vistas: só o que o adversário conseguiria observar. Nossas posições fora dos confrontos não entram.')


def api(metodo, rota, q, corpo, partidas, pasta):
    from . import modelos
    f = am.filtros_de(q)
    g = lambda n, d='': ((q.get(n) or [''])[0] if isinstance(q.get(n), list) else q.get(n)) or d  # noqa: E731
    if rota == 'mapa/padroes/classificar' and metodo == 'POST':
        cls = _le_cls(pasta)
        ch = str(corpo.get('chave') or '')[:200]
        if not ch:
            return dict(erro='chave vazia')
        if corpo.get('status') in ('tendência', 'confirmado', 'descartado'):
            cls[ch] = dict(status=corpo['status'], nota=str(corpo.get('nota', ''))[:400], quando=time.strftime('%Y-%m-%dT%H:%M:%S'))
        else:
            cls.pop(ch, None)
        tmp = _cls_arq(pasta) + '.tmp'
        json.dump(cls, open(tmp, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        os.replace(tmp, _cls_arq(pasta))
        return dict(ok=True, classificacao=cls)
    if rota == 'mapa/padroes/adversarios':
        ms = [m for m in modelos([p for p in partidas if not f.get('mapa') or p.get('mapa') == f['mapa']], pasta)]
        gs = _grupos_adversarios(ms)
        nomes = {m['partida']: [x['nome'] for x in m['elenco'] if x['time'] == 'adv'] for m in ms}
        for x in gs:
            x['nome'] = ', '.join(sorted({n for k in x['partidas'] for n in nomes.get(k, [])})[:5])
        return dict(grupos=gs)
    if rota == 'mapa/padroes/visao_adversario':
        return visao_do_adversario(pasta, partidas, f)
    try:
        t = float(g('t', '20'))
    except ValueError:
        t = 20.0
    return analisa(pasta, partidas, f, 'meu' if g('equipe') == 'meu' else 'adv', t, 'regiao' if g('granularidade') == 'regiao' else 'macro')
