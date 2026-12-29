"""Funções dos jogadores (seção 9): indicadores por SteamID64 e função observada, sem decidir só pelo K/D.

Tudo é INFERIDO a partir de regras explícitas (abaixo) sobre o que a demo mostra. IGL e caller secundário NUNCA são
deduzidos da movimentação: só a função que você define. Um jogador pode ter várias funções.

Regras (limiares documentados em docs/IGL_DATA_DICTIONARY.md):
- AWPer: 35%+ das eliminações com AWP (mín. 8 eliminações)
- Entry Fragger (TR): participou da primeira eliminação/morte do round entre os times em 25%+ dos rounds TR
- Second Entry (TR): participou da segunda em 20%+ dos rounds TR, sem ser entry
- Trader: 25%+ das eliminações sem troca ou com a autoria conhecida foram trade kills comprovadas feitas por colega vivo
  (camada verificável; as póstumas contam no placar, mas não como ação de trocar; autoria incerta fica fora da base)
- Lurker (TR): distância média ao colega vivo mais próximo nos primeiros 60 s acima de 14 m
- Support: 0,15+ assistências de flash por round ou 1,2+ flashes por round
- Anchor A / Anchor B (CT): 55%+ dos rounds CT perto do bombsite (até 18 m) aos 20 s do round
- Rotator (CT): mudou de bombsite (de um a outro) em 30%+ dos rounds CT
- Rifler: nenhuma das anteriores
"""
import json
import os
import time

from . import replaydata
from . import rounds as rounds_m
from ..estat.ids import do_arquivo

REGRAS = dict(awp=0.35, awp_min=8, entry=0.25, second=0.20, trader=0.25, lurker_m=14.0, flash_assist=0.15, flashes=1.2,
              anchor=0.55, anchor_m=18.0, rotator=0.30)
FUNCOES_TR = ['IGL', 'Entry Fragger', 'Second Entry', 'Trader', 'Support', 'Lurker', 'AWPer', 'Rifler', 'Flex', 'Secondary Caller']
FUNCOES_CT = ['Anchor A', 'Anchor B', 'Rotator', 'Support Rotator', 'AWPer', 'Flex', 'Secondary Caller']
SO_MANUAL = {'IGL', 'Secondary Caller'}


def _sites(radar):
    try:
        from ..motor.recursos import recurso
        c = json.load(open(recurso('callouts.json'), encoding='utf-8')).get(radar) or []
    except Exception:
        return {}
    out = {}
    for x, y, n in c:
        if n.startswith('Bombsite A'):
            out['A'] = (x, y)
        elif n.startswith('Bombsite B'):
            out['B'] = (x, y)
    return out


def _arq(pasta):
    return os.path.join(pasta, 'playbook', 'funcoes.json')


def manuais(pasta):
    try:
        return json.load(open(_arq(pasta), encoding='utf-8'))
    except (OSError, ValueError):
        return {}


def analisa(partidas, pasta):
    from . import modelos
    ms = modelos(partidas, pasta)
    J = {}

    def j(sid, nome):
        x = J.setdefault(sid, dict(steamid=sid, nomes=set(), r_tr=0, r_ct=0, kills=0, awp=0, tk=0, k_conh=0, deaths=0, traded=0, d_conh=0, ab1=0, ab1_k=0, ab2=0,
                                   dist=[], vivo_fim=0, rounds=0, anc={'A': 0, 'B': 0}, ct_site_obs=0, rot=0, fa=0, fl=0, cl_v=0, cl_t=0, ev=[]))
        x['nomes'].add(nome)
        x['nome'] = nome  # o mais recente (partidas em ordem cronológica)
        return x
    for m in ms:
        rp = replaydata.carrega(pasta, m['partida'])
        el = {x['nome']: x for x in m['elenco']}
        sites = _sites((rp or {}).get('radar')) if rp else {}
        mpp = replaydata.m_por_px(rp) if rp else None
        try:
            deb = json.load(open(os.path.join(pasta, 'rp', f"deb_{m['partida']}.json"), encoding='utf-8'))
            if not do_arquivo(deb, m['partida']):   # deb de outra partida: sem placar desta
                deb = {}
            for p in rounds_m.da_partida(deb, m['partida']).get('placar') or []:
                if p.get('time') == 'meu' and el.get(p['nome']) and el[p['nome']]['steamid']:
                    x = j(el[p['nome']]['steamid'], p['nome'])
                    x['fa'] += int(p.get('flash_assist') or 0)
                    x['fl'] += int(p.get('flashes') or 0)
                    x['cl_v'] += int(p.get('clutch_v') or 0)
                    x['cl_t'] += int(p.get('clutch_t') or 0)
        except (OSError, ValueError):
            pass
        pidx = {v: k for k, v in (rp or {}).get('nomes', {}).items()}
        for rd in m['rounds']:
            meus = [n for n, x in el.items() if x['time'] == 'meu' and x['steamid']]
            presentes = [n for n in meus if not rp or (rd['r'], pidx.get(n)) in rp['quadros']]
            inim = [x for x in rd['mortes'] if x['tipo'] == 'inimigo']
            for n in presentes:
                x = j(el[n]['steamid'], n)
                x['rounds'] += 1
                x['r_tr' if rd['lado'] == 'TR' else 'r_ct'] += 1
                if not any(d['vitima'] == n for d in rd['mortes']):
                    x['vivo_fim'] += 1
            for i, d in enumerate(inim[:2]):
                for papel, n in (('k', d['matador']), ('d', d['vitima'])):
                    if el.get(n, {}).get('time') == 'meu' and el[n]['steamid'] and rd['lado'] == 'TR':
                        x = j(el[n]['steamid'], n)
                        x['ab1' if i == 0 else 'ab2'] += 1
                        if i == 0 and papel == 'k':
                            x['ab1_k'] += 1
                            x['ev'].append(dict(partida=rd['partida'], r=rd['r'], t=d['t'], texto=f'primeira eliminação do round ({n})'))
            for d in rd['mortes']:
                if d['time_matador'] == 'meu' and d['tipo'] == 'inimigo' and el.get(d['matador'], {}).get('steamid'):
                    x = j(el[d['matador']]['steamid'], d['matador'])
                    x['kills'] += 1
                    x['awp'] += 'awp' in (d.get('arma') or '').lower()
                    # leitura TÁTICA (camada verificável): só a trade kill comprovada de colega vivo; a base
                    # é a dos abates sem troca ou com a autoria conhecida (a falta de informação não conta contra o jogador)
                    x['tk'] += rounds_m.trade_kill_em_jogo(d)
                    x['k_conh'] += rounds_m.trade_kill_conhecida(d)
                if d['time_vitima'] == 'meu' and d['tipo'] == 'inimigo' and el.get(d['vitima'], {}).get('steamid'):
                    x = j(el[d['vitima']]['steamid'], d['vitima'])
                    x['deaths'] += 1
                    x['traded'] += rounds_m.apoio(d)            # trocada por colega vivo
                    x['d_conh'] += rounds_m.apoio_conhecido(d)
            if not rp:
                continue
            ps = {n: pidx[n] for n in presentes if n in pidx}
            if rd['lado'] == 'TR':  # distância ao colega vivo mais próximo, a cada 2 s até 60 s
                for t in range(2, 61, 2):
                    pos = {}
                    for n, p in ps.items():
                        q = replaydata.posicao(rp, rd['r'], p, float(t))
                        if q and (q[3] is None or q[3] > 0):
                            pos[n] = q
                    for n, q in pos.items():
                        ds = [((q[0] - o[0]) ** 2 + (q[1] - o[1]) ** 2) ** 0.5 * mpp for n2, o in pos.items() if n2 != n]
                        if ds:
                            J[el[n]['steamid']]['dist'].append(min(ds))
            elif sites:
                for n, p in ps.items():
                    perto = []
                    for t in (20.0, 45.0, 70.0):
                        q = replaydata.posicao(rp, rd['r'], p, t)
                        if not q or (q[3] is not None and q[3] <= 0):
                            perto.append(None)
                            continue
                        s = min(sites, key=lambda s: (q[0] - sites[s][0]) ** 2 + (q[1] - sites[s][1]) ** 2)
                        d = ((q[0] - sites[s][0]) ** 2 + (q[1] - sites[s][1]) ** 2) ** 0.5 * mpp
                        perto.append(s if d <= REGRAS['anchor_m'] else None)
                    x = J[el[n]['steamid']]
                    if perto[0]:
                        x['anc'][perto[0]] += 1
                    x['ct_site_obs'] += 1
                    vis = [s for s in perto if s]
                    if len(set(vis)) > 1:
                        x['rot'] += 1
    man = manuais(pasta)
    out = []
    for sid, x in J.items():
        R = REGRAS
        div = lambda a, b: (a / b) if b else None  # noqa: E731
        ind = dict(rounds=x['rounds'], rounds_tr=x['r_tr'], rounds_ct=x['r_ct'], kills=x['kills'],
                   awp_pct=div(x['awp'], x['kills']), entry_pct=div(x['ab1'], x['r_tr']), entry_sucesso=div(x['ab1_k'], x['ab1']),
                   second_pct=div(x['ab2'], x['r_tr']), trade_kill_pct=div(x['tk'], x['k_conh']), trocado_pct=div(x['traded'], x['d_conh']),
                   dist_media_m=round(sum(x['dist']) / len(x['dist']), 1) if x['dist'] else None, sobrevivencia=div(x['vivo_fim'], x['rounds']),
                   flash_assist_r=div(x['fa'], x['rounds']), flashes_r=div(x['fl'], x['rounds']),
                   anchor_a=div(x['anc']['A'], x['ct_site_obs']), anchor_b=div(x['anc']['B'], x['ct_site_obs']), rotacao=div(x['rot'], x['ct_site_obs']),
                   clutch=f"{x['cl_v']} de {x['cl_t']}")
        ind = {k: (round(v, 3) if isinstance(v, float) else v) for k, v in ind.items()}
        f_tr, f_ct = [], []
        if ind['awp_pct'] is not None and x['kills'] >= R['awp_min'] and ind['awp_pct'] >= R['awp']:
            f_tr.append(('AWPer', ind['awp_pct']))
            f_ct.append(('AWPer', ind['awp_pct']))
        if ind['entry_pct'] is not None and ind['entry_pct'] >= R['entry']:
            f_tr.append(('Entry Fragger', ind['entry_pct']))
        elif ind['second_pct'] is not None and ind['second_pct'] >= R['second']:
            f_tr.append(('Second Entry', ind['second_pct']))
        if ind['trade_kill_pct'] is not None and ind['trade_kill_pct'] >= R['trader']:
            f_tr.append(('Trader', ind['trade_kill_pct']))
        if ind['dist_media_m'] is not None and ind['dist_media_m'] >= R['lurker_m']:
            f_tr.append(('Lurker', ind['dist_media_m'] / 30))
        sup = (ind['flash_assist_r'] or 0) >= R['flash_assist'] or (ind['flashes_r'] or 0) >= R['flashes']
        if sup:
            f_tr.append(('Support', max((ind['flash_assist_r'] or 0) / 0.3, (ind['flashes_r'] or 0) / 2.4)))
        for s in ('a', 'b'):
            if ind['anchor_' + s] is not None and ind['anchor_' + s] >= R['anchor']:
                f_ct.append(('Anchor ' + s.upper(), ind['anchor_' + s]))
        if ind['rotacao'] is not None and ind['rotacao'] >= R['rotator']:
            f_ct.append(('Support Rotator' if sup else 'Rotator', ind['rotacao']))
        f_tr.sort(key=lambda z: -z[1])
        f_ct.sort(key=lambda z: -z[1])
        obs = [f for f, _ in f_tr] or ['Rifler']
        n = x['rounds']
        conf = 'baixa' if n < 20 else 'moderada' if n < 60 else 'alta'
        um = man.get(sid, {})
        out.append(dict(steamid=sid, nome=x['nome'], nomes=sorted(x['nomes']), indicadores=ind,
                        principal=obs[0], secundaria=obs[1] if len(obs) > 1 else None, ct=[f for f, _ in f_ct],
                        funcao_usuario=um.get('funcao', ''), funcao_ct_usuario=um.get('funcao_ct', ''), observacao=um.get('obs', ''),
                        recomendada=um.get('funcao') or obs[0], confianca=conf, origem='INFERIDO', evidencias=x['ev'][-40:]))
    # pontos fortes e de melhoria: comparação com a mediana do próprio time no recorte
    chaves = [('entry_sucesso', 'sucesso nas aberturas', True), ('trade_kill_pct', 'trocas comprovadas feitas', True), ('trocado_pct', 'mortes trocadas por colega vivo', True),
              ('sobrevivencia', 'sobrevivência', True), ('flash_assist_r', 'assistências de flash por round', True)]
    for c, nome, maior in chaves:
        vals = sorted(p['indicadores'][c] for p in out if p['indicadores'][c] is not None)
        if len(vals) < 3:
            continue
        med = vals[len(vals) // 2]
        for p in out:
            v = p['indicadores'][c]
            if v is None:
                continue
            p.setdefault('fortes', [])
            p.setdefault('melhorar', [])
            if (v > med * 1.2) if maior else (v < med * 0.8):
                p['fortes'].append(f'{nome}: {v * 100:.0f}% (mediana do time {med * 100:.0f}%)')
            elif (v < med * 0.8) if maior else (v > med * 1.2):
                p['melhorar'].append(f'{nome}: {v * 100:.0f}% (mediana do time {med * 100:.0f}%)')
    out.sort(key=lambda p: -p['indicadores']['rounds'])
    return out


def equipe_ideal(jogs, ids):
    """Cobertura de funções num grupo de 5 escolhido por você (função definida por você vale mais que a observada)."""
    sel = [p for p in jogs if p['steamid'] in ids][:5]
    tr = {}
    ct = {}
    for p in sel:
        for f in [p['funcao_usuario'] or p['principal']] + ([p['secundaria']] if p['secundaria'] and not p['funcao_usuario'] else []):
            tr.setdefault(f, []).append(p['nome'])
        for f in ([p['funcao_ct_usuario']] if p['funcao_ct_usuario'] else p['ct']):
            ct.setdefault(f, []).append(p['nome'])
    chave_tr = ['Entry Fragger', 'AWPer', 'Support', 'Trader', 'Lurker', 'IGL']
    chave_ct = ['Anchor A', 'Anchor B', 'Rotator', 'AWPer']
    return dict(jogadores=[p['nome'] for p in sel], tr=tr, ct=ct,
                faltam_tr=[f for f in chave_tr if f not in tr], faltam_ct=[f for f in chave_ct if f not in ct and not (f == 'Rotator' and 'Support Rotator' in ct)],
                repetidas=[f for f, ns in tr.items() if len(ns) > 1 and f not in ('Rifler', 'Trader')])


def api(metodo, rota, q, corpo, partidas, pasta):
    if rota == 'playbook/funcoes' and metodo == 'GET':
        js = analisa(partidas, pasta)
        ids = [s for s in ((q.get('equipe') or [''])[0] if isinstance(q.get('equipe'), list) else (q.get('equipe') or '')).split(',') if s]
        return dict(jogadores=js, regras=REGRAS, funcoes_tr=FUNCOES_TR, funcoes_ct=FUNCOES_CT, so_manual=sorted(SO_MANUAL),
                    equipe=equipe_ideal(js, ids) if ids else None, doc=__doc__)
    if rota == 'playbook/funcoes' and metodo == 'POST':
        man = manuais(pasta)
        sid = str(corpo.get('steamid') or '')
        if not sid:
            return dict(erro='sem SteamID')
        man[sid] = dict(funcao=str(corpo.get('funcao', ''))[:40], funcao_ct=str(corpo.get('funcao_ct', ''))[:40], obs=str(corpo.get('obs', ''))[:400],
                        quando=time.strftime('%Y-%m-%dT%H:%M:%S'), origem='MANUAL')
        os.makedirs(os.path.dirname(_arq(pasta)), exist_ok=True)
        tmp = _arq(pasta) + '.tmp'
        json.dump(man, open(tmp, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        os.replace(tmp, _arq(pasta))
        return dict(ok=True)
    return dict(erro=f'rota desconhecida: {rota}')
