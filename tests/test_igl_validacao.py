"""Validação do motor estatístico com as partidas reais (só no PC com os dados: CS2_DADOS_REAIS=<pasta de dados>).

Confere o modelo do IGL contra uma implementação independente que parte do REPLAY (rp_<k>.json: eventos, quadros e
rounds), não do kills_all/rounds_deb usados pelo modelo, e confere a consistência entre telas (Estudar, Debrief,
placar e Central Estratégica). Sem a variável, é pulado.
"""
import collections
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))

PASTA = os.environ.get('CS2_DADOS_REAIS')


def _tab(t, n):
    x = t[n]
    ix = {c: i for i, c in enumerate(x['c'])}
    return [{c: v[i] for c, i in ix.items()} for v in x['v']]


def independente(k):
    """Estados numéricos (primeira ocorrência por round), vencedores e plants direto do replay."""
    d = json.load(open(os.path.join(PASTA, 'rp', f'rp_{k}.json'), encoding='utf-8'))
    t = d['tabelas']
    nomes = {int(j['p']): str(j['nome']).strip() for j in _tab(t, 'replay_jogadores')}
    lado_meu = {int(r['r']): ('T' if r['side'] == 'T' else 'CT') for r in _tab(t, 'replay_rounds')}
    venceu = {int(r['r']): str(r['won']) == 'True' for r in _tab(t, 'replay_rounds')}
    time_r = {}
    for q in d['quadros']:
        time_r[(int(q[0]), nomes[int(q[1])])] = 'T' if int(q[2]) == 2 else 'CT'
    ev = sorted(_tab(t, 'replay_eventos'), key=lambda e: (int(e['r']), float(e['t'])))
    estados, plants, ordem = collections.Counter(), {}, collections.defaultdict(list)
    por_r = collections.defaultdict(list)
    for e in ev:
        por_r[int(e['r'])].append(e)
    fim = {int(r['r']): float(r['t_fim']) for r in _tab(t, 'replay_resumo')} if 'replay_resumo' in t else {}
    for r, es in por_r.items():
        lm = lado_meu.get(r)
        nm = sum(1 for (rr, n), s in time_r.items() if rr == r and s == lm)
        na = sum(1 for (rr, n), s in time_r.items() if rr == r and s != lm)
        meu, adv, vistos = nm, na, set()
        for e in es:
            if e['tipo'] == 'plant' and float(e['t']) >= 0:
                plants[r] = float(e['t'])
            if e['tipo'] != 'kill' or float(e['t']) < 0 or (r in fim and float(e['t']) > fim[r]):
                continue
            ordem[r].append((float(e['t']), str(e['a']).strip(), str(e['v']).strip()))
            s = time_r.get((r, str(e['v']).strip()))
            if s is None:
                continue
            if s == lm:
                meu -= 1
            else:
                adv -= 1
            if meu <= 0 or adv <= 0:
                break
            if (meu, adv) not in vistos:
                vistos.add((meu, adv))
                estados[(meu, adv)] += 1
        estados[(nm, na)] += 1  # estado inicial
    return dict(estados=estados, venceu=venceu, plants=plants, ordem=ordem, n_rounds=len(venceu))


def trocas_ingenuas(rodada, janela=5.0, pares=None):
    """Implementação direta e separada da regra: para cada kill, procura de trás para frente a morte mais recente
    ainda não vingada de um colega do matador causada pela vítima. `pares` recebe (i_morte, i_troca)."""
    vingadas, tk = set(), 0
    for i, (t, a, v, ta, tv) in enumerate(rodada):
        if not a or a == v or ta is None or tv is None or ta == tv:
            continue
        for j in range(i - 1, -1, -1):
            t2, a2, v2, ta2, tv2 = rodada[j]
            if t - t2 > janela:
                break
            if a2 == v and tv2 == ta and ta2 is not None and ta2 != tv2 and j not in vingadas:
                vingadas.add(j)
                tk += 1
                if pares is not None:
                    pares.append((j, i))
                break
    return tk, len(vingadas)


def main():
    if not PASTA:
        print('  (validação com dados reais: CS2_DADOS_REAIS não definido, pulado)')
        return
    if os.path.basename(PASTA.rstrip('/\\')) == 'AnalisadorCS2':
        os.environ.setdefault('LOCALAPPDATA', os.path.dirname(PASTA.rstrip('/\\')))  # Estudar lê o replay pela pasta do programa
    from app import estudo
    from app.correcoes import corrige_compras, corrige_troca
    from app.igl import analise, config, rounds
    ix = json.load(open(os.path.join(PASTA, 'indice.json'), encoding='utf-8'))['demos']
    P = sorted([v['linha'] for v in ix.values() if v.get('linha') and not v.get('pro')], key=lambda l: l.get('ts') or 0)
    cfg = config.PADRAO
    falhas, total_rounds, eco_tot, eco_fim, eventos_troca = [], 0, [0, 0], [0, 0], [0]
    tudo = collections.defaultdict(list)
    modelos = []
    for p in P:
        k = int(p['partida'])
        deb = json.load(open(os.path.join(PASTA, 'rp', f'deb_{k}.json'), encoding='utf-8'))
        for n in ('placar', 'kills_all', 'rounds_deb', 'economia', 'lances', 'eco_jog'):
            tudo[n].extend(json.loads(json.dumps(deb.get(n, []))))
        rounds._CACHE.pop(k, None)
        m = rounds.partida(k, deb, PASTA, p, cfg)
        modelos.append(m)
        ind = independente(k)
        total_rounds += len(m['rounds'])
        # resultados e plants
        for rd in m['rounds']:
            if ind['venceu'].get(rd['r']) is not None and ind['venceu'][rd['r']] != rd['ganhou']:
                falhas.append(f'#{k} R{rd["r"]}: resultado difere do replay')
            pt = ind['plants'].get(rd['r'])
            if (pt is None) != (rd['plant_t'] is None) or (pt is not None and abs(pt - rd['plant_t']) > 0.2):
                falhas.append(f'#{k} R{rd["r"]}: plant {rd["plant_t"]} x replay {pt}')
            # ordem temporal: as mortes do modelo seguem a ordem do replay
            seq = [(round(x['t'], 1), x['vitima']) for x in rd['mortes']]
            ref = [(round(t, 1), v) for t, a, v in ind['ordem'].get(rd['r'], [])][:len(seq)]
            if [v for _, v in seq] != [v for _, v in ref]:
                falhas.append(f'#{k} R{rd["r"]}: ordem das mortes difere do replay')
        # estados numéricos (primeira ocorrência por round)
        est = collections.Counter()
        for rd in m['rounds']:
            vistos = set()
            for e in rd['estados']:
                if e['meu'] > 0 and e['adv'] > 0 and (e['meu'], e['adv']) not in vistos:
                    vistos.add((e['meu'], e['adv']))
                    est[(e['meu'], e['adv'])] += 1
        if est != ind['estados']:
            dif = {s: (est[s], ind['estados'][s]) for s in set(est) | set(ind['estados']) if est[s] != ind['estados'][s]}
            falhas.append(f'#{k}: estados numéricos diferem do replay {dif}')
        # trocas: regra única x implementação ingênua
        tk_m = sum(1 for rd in m['rounds'] for x in rd['mortes'] if x['troca'])
        td_m = sum(1 for rd in m['rounds'] for x in rd['mortes'] if x['trocado'])
        tk_i = td_i = 0
        for rd in m['rounds']:
            rod = [(x['t'], x['matador_sid'], x['vitima_sid'], x['time_matador'], x['time_vitima']) if x['tipo'] != 'desconhecido' else (x['t'], None, None, None, None) for x in rd['mortes']]
            pares = []
            a, b = trocas_ingenuas(rod, cfg['janela_troca'], pares)
            tk_i += a
            td_i += b
            # mesmos EVENTOS, não só os mesmos totais: (morte trocada, eliminação que a vingou)
            M_ = rd['mortes']
            ev_i = {(M_[j]['t'], M_[j]['vitima_sid'], M_[i]['t'], M_[i]['matador_sid']) for j, i in pares}
            ev_m = set()
            for x in M_:
                if x['trocado']:
                    y = next(y for y in M_ if y['troca'] and y['vitima_sid'] == x['matador_sid'] and abs(y['t'] - x['t'] - x['dt_troca']) < 0.011)
                    ev_m.add((x['t'], x['vitima_sid'], y['t'], y['matador_sid']))
            ev_i2 = ev_i
            if ev_i2 != ev_m:
                falhas.append(f'#{k} R{rd["r"]}: eventos de troca diferentes {sorted(ev_i2 ^ ev_m)}')
            eventos_troca[0] += len(ev_m)
        if (tk_m, td_m) != (tk_i, td_i):
            falhas.append(f'#{k}: trocas {tk_m}/{td_m} x implementação independente {tk_i}/{td_i}')
        # economia, no MESMO instante de cada fonte:
        #  (a) tabela economia (caixa médio do time 0,5 s após o freeze) x replay_estado em 0,5 s  -> deve ser idêntico
        #  (b) eco_jog (caixa de cada jogador no fim do tempo de compra) x replay_estado em 20 s    -> instante usado na classificação
        dr = json.load(open(os.path.join(PASTA, 'rp', f'rp_{k}.json'), encoding='utf-8'))['tabelas']
        nomes_r = {int(j['p']): str(j['nome']).strip() for j in _tab(dr, 'replay_jogadores')}
        p_de = {v: k_ for k_, v in nomes_r.items()}
        tm_p = {x['nome']: x['time'] for x in deb['placar']}
        linhas_e = collections.defaultdict(list)
        for e in _tab(dr, 'replay_estado'):
            linhas_e[(int(e['r']), int(e['p']))].append((float(e['t']), float(e['din'] or 0)))
        def din(r_, p_, t_):
            xs = [x for x in linhas_e.get((r_, p_), []) if x[0] <= t_]
            return max(xs)[1] if xs else None
        for e in deb.get('economia', []):
            xs = [din(int(e['r']), p_, 0.5) for (r_, p_) in linhas_e if r_ == int(e['r']) and (tm_p.get(nomes_r.get(p_)) == 'meu') == (e['time'] == 'meu')]
            xs = [x for x in xs if x is not None]
            if xs:
                eco_tot[0] += 1
                eco_tot[1] += abs(sum(xs) / len(xs) - float(e['dinheiro'])) <= 1
        for e in deb.get('eco_jog', []):
            p_ = p_de.get(str(e['nome']).strip())
            if p_ is not None:
                eco_fim[0] += 1
                eco_fim[1] += din(int(e['r']), p_, 20.0) == float(e['saldo'])
        # placar (calculado direto da demo por SteamID): total de trade kills igual
        tk_p = sum(int(x.get('trade_k') or 0) for x in deb['placar'])
        if tk_p != tk_m:
            falhas.append(f'#{k}: trade kills {tk_m} x placar {tk_p}')
    # consistência entre telas: Debrief (kills_all corrigido) x IGL
    corrige_troca(tudo['kills_all'], tudo['placar'], cfg['janela_troca'])
    corrige_compras(tudo['rounds_deb'], tudo['economia'], cfg['economia'], tudo['eco_jog'], tudo['placar'])
    tk_deb = sum(1 for x in tudo['kills_all'] if x['troca'])
    tk_igl = sum(1 for m in modelos for rd in m['rounds'] for x in rd['mortes'] if x['troca'])
    if tk_deb != tk_igl:
        falhas.append(f'trocas no kills_all corrigido {tk_deb} x IGL {tk_igl}')
    cmp_igl = {(m['partida'], rd['r']): (rd['compra_meu'], rd['compra_adv']) for m in modelos for rd in m['rounds']}
    cmp_deb = {(int(r['partida']), int(r['r'])): (r['compra_meu'], r['compra_adv']) for r in tudo['rounds_deb']}
    dif_c = [k for k in cmp_igl if cmp_igl[k] != cmp_deb.get(k)]
    if dif_c:
        falhas.append(f'compra difere entre Debrief corrigido e IGL em {len(dif_c)} round(s)')
    # Estudar x IGL: mesma contagem de estados (Estudar não mostra o 5v5 inicial)
    D = lambda n: tudo[n]  # noqa: E731
    sit = estudo.situacoes(D, P)
    tab = {(x['estado']): x['rounds'] for x in sit.get('estados', sit if isinstance(sit, list) else []) if x.get('mapa') == ''} if isinstance(sit, dict) else {}
    cel = {f"{c['meu']}v{c['adv']}": c['n'] for c in analise.situacoes([rd for m in modelos for rd in m['rounds']])}
    if tab:
        dif_s = {e: (n, cel.get(e)) for e, n in tab.items() if cel.get(e) != n}
        dif_s.update({e: (tab.get(e), n) for e, n in cel.items() if n and e != '5v5' and e not in tab})
        if dif_s:
            falhas.append(f'Estudar x IGL: estados diferentes {dif_s}')
    if eco_tot[0] and eco_tot[1] != eco_tot[0]:
        falhas.append(f'economia (0,5 s): caixa do time igual ao replay no mesmo instante em só {eco_tot[1]} de {eco_tot[0]}')
    if eco_fim[0] and eco_fim[1] / eco_fim[0] < 0.99:
        falhas.append(f'economia (fim da compra): caixa igual ao replay em 20 s em só {eco_fim[1]} de {eco_fim[0]}')
    for f in falhas:
        print('FALHA', f)
    assert not falhas, f'{len(falhas)} divergência(s)'
    print(f'  validação independente: {len(modelos)} partidas, {total_rounds} rounds — resultados, plants, ordem das mortes, '
          f'estados numéricos, trocas (regra x implementação ingênua x placar) e consistência Estudar/Debrief/IGL conferidos'
          + f'; {eventos_troca[0]} pares morte→troca iguais evento a evento'
          + f'; caixa do time igual ao replay no mesmo instante (0,5 s) em {eco_tot[1]} de {eco_tot[0]}; caixa de cada jogador no fim da compra igual ao replay em 20 s em {eco_fim[1]} de {eco_fim[0]}'
          + ('' if tab else ' (formato de Estudar não reconhecido: comparação pulada)'))


if __name__ == '__main__':
    main()
