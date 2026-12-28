"""Nota da partida (0 a 100 e letra), quatro pilares e "Faça isto primeiro".

Cada item compara você com uma referência que vem dos dados: a média dos outros 9 jogadores da mesma partida
quando o número existe para todos (placar, mira), ou uma régua fixa quando só existe para você (Coach, compras).
nota do item = 50 + 50 x (diferença ÷ folga), limitada entre 0 e 100. Pilar = média dos itens; nota geral =
média ponderada dos pilares. É uma estimativa do programa, não um número oficial.
"""
from collections import Counter

from .estat import ids


def _n(v):
    try:
        f = float(v)
        return None if f != f else f
    except (TypeError, ValueError):
        return None


def _b(v):
    return str(v).lower() == 'true'


def _nota(v, ref, folga, menor=False):
    if v is None or ref is None:
        return None
    d = (ref - v) if menor else (v - ref)
    return max(0.0, min(100.0, 50 + 50 * d / folga))


def letra(n):
    return 'A' if n >= 80 else 'B' if n >= 65 else 'C' if n >= 50 else 'D' if n >= 35 else 'E'


PILARES = [('mira', 'Mira e duelos', 0.30), ('posicao', 'Posicionamento', 0.25), ('decisao', 'Decisões', 0.25), ('util', 'Utilitária', 0.20)]

# o que treinar quando o item é o mais fraco: texto curto, treino e onde olhar
FOCO = {
    'bala': ('Acerte a primeira bala', 'Deixe a mira parada na altura da cabeça antes do inimigo aparecer e dê o primeiro tiro com calma, sem spray.',
             '10 min no aim_botz: tiro único na cabeça a 15–20 m, parado.'),
    'parado': ('Pare antes de atirar', 'Solte a tecla de movimento e toque a do lado oposto antes de cada tiro (counter-strafe).',
               '10 min no deathmatch só com counter-strafe: A→D e D→A antes de cada tiro.'),
    'cabeca': ('Mira na altura da cabeça', 'Ande com a mira na altura da cabeça e encostada no canto por onde o inimigo vai aparecer.',
               'Num servidor local, percorra o mapa com a mira sempre na altura da cabeça nos cantos (5 min por mapa).'),
    'abertura': ('Abertura com apoio', 'Não pegue o primeiro duelo seco: jogue utilitária antes ou espere um colega para trocar.',
                 'No Treinar decisões, faça os momentos de "Abertura" das suas últimas partidas.'),
    'adr': ('Mais dano por round', 'Participe dos duelos com o time e termine o que um colega começou; dano conta mesmo sem kill.',
            'Revise no Replay 2D os rounds em que você terminou com menos de 30 de dano.'),
    'sozinho': ('Jogue perto de um colega', 'Antes de pegar um duelo, veja no radar se há um colega a até uns 10–15 m para trocar a sua morte.',
                'No Replay 2D, ligue "distância p/ troca" (distância no plano) e reveja suas mortes marcadas "sem troca".'),
    'mortes': ('Morra menos', 'Depois do primeiro contato, recue e reposicione em vez de repetir o pico no mesmo ângulo.',
               'Reveja as 3 mortes mais caras da partida no Debrief e marque o que dava para fazer antes.'),
    'kast': ('Contribua em mais rounds', 'Mesmo sem kill, dê dano, assistência ou fique vivo para ajudar o time.',
             'Escolha 3 rounds perdidos no Debrief e veja onde você poderia ter ajudado.'),
    'costas': ('Cuide das costas e dos lados', 'Antes de olhar um ângulo novo, confira o que fica atrás ou peça para alguém cobrir.',
               'Nas mortes "de lado ou pelas costas" (aba Mira), veja de onde o inimigo veio.'),
    'erros': ('Menos decisões caras', 'Os lances marcados como erro pelo Coach tiraram muita chance do time; reveja os mais caros.',
              'Faça o Treinar decisões desta partida (3 momentos).'),
    'trocas': ('Troque a morte do colega', 'Fique perto o bastante para trocar: quando um colega morrer, o assassino dele está exposto.',
               'Na meta "Trocar o colega", abra "Como foi calculado?" e reveja os casos com condição de troca (perto, mesmo andar e assassino visto) em que você não trocou.'),
    'vantagem': ('Feche os rounds em vantagem', 'Com jogador a mais, jogue junto e devagar; não dê duelos isolados.',
                 'No Debrief, filtre "Vantagens desperdiçadas" e assista a esses rounds.'),
    'compras': ('Compre junto com o time', 'Siga a recomendação de compra: economizar junto rende compra cheia no round seguinte.',
                'Na aba Economia, veja os rounds com alerta no Conselheiro de compra.'),
    'cegou': ('Flashes que cegam o inimigo', 'Use 2–3 flashes por mapa que estouram em cima do inimigo antes do seu time entrar.',
              'Na biblioteca de Lineups, treine as flashes marcadas como eficazes, com setpos/setang.'),
    'aliados': ('Não cegue o seu time', 'Avise antes de soltar e jogue a flash por cima do colega, nunca na frente dele.',
                'Na aba Granadas, veja as flashes que cegaram aliados e de onde você lançou.'),
    'dano_util': ('Dano com HE e molotov', 'Jogue HE e molotov onde o inimigo costuma ficar (cantos, plant) e não só para tampar.',
                  'Escolha 2 lineups de molotov por mapa e treine no servidor local.'),
    'bolso': ('Use as granadas antes de morrer', 'Granada guardada não ajuda o time depois que você morre: use antes de pegar o duelo.',
              'Nas suas mortes "com utilitária no bolso", veja qual granada daria para jogar antes.'),
}
# 'sozinho': só a falta de troca comprovada (fato canônico servido em mortes_causa.troca_estado, app/fato_troca.py)
ONDE = {'sozinho': lambda m: _b(m.get('sozinho')) and (m.get('troca_estado') == 'nao_houve' if 'troca_estado' in m else not _b(m.get('trocado'))), 'costas': lambda m: m.get('causa') == 'de_costas',
        'parado': lambda m: m.get('causa') == 'andando', 'bala': lambda m: m.get('causa') == 'errou', 'mortes': lambda m: True,
        'cabeca': lambda m: m.get('causa') in ('reagiu_depois', 'sem_reagir')}


def _kast_ok(x):
    """A nota é desempenho: só entra o KAST da versão 2 (estat.kast) VERIFICADO, sobre a base única (kast_base). O
    estimado não é fato comprovado e o indeterminado é só um limite: os dois ficam fora da nota e das médias."""
    return (_n(x.get('kast')) is not None and _n(x.get('kast_v')) == 2 and x.get('kast_estado') == 'verificado'
            and (_n(x.get('kast_base')) or 0) > 0)


def _kast_pct(x):
    return 100 * _n(x.get('kast')) / _n(x.get('kast_base'))


def calcula(partidas, D):
    """partidas: lista do analisador; D: função nome -> linhas de todas as partidas (Debrief)."""
    por = {}
    for nome in ('placar', 'mira_jogadores', 'mortes_causa', 'lances', 'rounds_deb', 'compras_conselho'):
        for r in D(nome):
            kr = ids.partida(r, 0)   # gramática única; linha sem partida legível não entra em partida nenhuma
            if kr is not None:
                por.setdefault((nome, kr), []).append(r)
    out = []
    for p in partidas:
        k = ids.partida(p)
        if k is None:
            continue
        try:
            n = _calcula_partida(p, k, por)
        except Exception:   # uma partida com dados que não dão para ler não derruba as notas das outras
            n = None
        if n is not None:
            out.append(n)
    return out


def _calcula_partida(p, k, por):
    pl = por.get(('placar', k), [])
    eu = next((x for x in pl if _b(x.get('eu'))), None)
    if not eu:
        return None
    outros = [x for x in pl if not _b(x.get('eu'))]
    rounds = max(1, int(_n(eu.get('rounds')) or p.get('rounds') or 1))
    med = lambda f: (sum(f(x) for x in outros) / len(outros)) if outros else None  # noqa: E731
    pr = lambda x, c: (_n(x.get(c)) or 0) / max(1, _n(x.get('rounds')) or 1)  # noqa: E731
    mj = por.get(('mira_jogadores', k), [])
    mje = next((x for x in mj if _b(x.get('eu'))), {})
    mjo = [x for x in mj if not _b(x.get('eu'))]

    def mmed(c):
        v = [_n(x.get(c)) for x in mjo if _n(x.get(c)) is not None]
        return sum(v) / len(v) if v else None
    mortes = por.get(('mortes_causa', k), [])
    nm = len(mortes)
    nm_s = sum(1 for m in mortes if m.get('troca_estado') in ('houve', 'nao_houve')) if any('troca_estado' in m for m in mortes) else nm
    lan = por.get(('lances', k), [])
    rd = por.get(('rounds_deb', k), [])
    cc = por.get(('compras_conselho', k), [])
    ab = (_n(eu.get('abert_k')) or 0) + (_n(eu.get('abert_d')) or 0)
    perda = sum(min(0, (_n(x.get('prob_depois')) or 0) - (_n(x.get('prob_antes')) or 0)) for x in lan
                if x.get('coach_tipo') == 'erro' and _n(x.get('prob_antes')) is not None)
    itens = {
        'mira': [
            ('bala', 'Precisão da 1ª bala', _n(mje.get('primeira_bala_pct')), mmed('primeira_bala_pct'), 10, False, '%', 'média dos outros 9'),
            ('parado', 'Parado ao atirar', _n(mje.get('parado_pct')), mmed('parado_pct'), 15, False, '%', 'média dos outros 9'),
            ('cabeca', 'Acertos na cabeça', _n(mje.get('cabeca_pct')), mmed('cabeca_pct'), 10, False, '%', 'média dos outros 9'),
            ('abertura', 'Aberturas vencidas', (100 * (_n(eu.get('abert_k')) or 0) / ab) if ab >= 2 else None, 50.0, 25, False, '%', 'régua'),
            ('adr', 'ADR', pr(eu, 'dano'), med(lambda x: pr(x, 'dano')), 30, False, '', 'média dos outros 9'),
        ],
        'posicao': [
            # base: só as mortes com a troca conhecida (houve ou não houve); vingada sem par, desconhecida e não se
            # aplica ficam fora dos dois lados (nunca contam como "não sozinho")
            ('sozinho', 'Mortes sem colega a até 15 m no mesmo andar, sem troca', (100 * sum(1 for m in mortes if ONDE['sozinho'](m)) / nm_s) if nm_s >= 3 else None,
             40.0, 25, True, '%', 'régua: 40%'),
            ('mortes', 'Mortes por round', pr(eu, 'deaths'), med(lambda x: pr(x, 'deaths')), 0.15, True, '', 'média dos outros 9'),
            # KAST v2 (estat.kast): sem o cálculo, ou com rounds indeterminados (o valor é só um limite), fica sem o
            # item — nunca 0 nem a versão gravada
            ('kast', 'KAST', _kast_pct(eu) if _kast_ok(eu) else None,
             (lambda v: (sum(v) / len(v)) if v else None)([_kast_pct(x) for x in outros if _kast_ok(x)]),
             12, False, '%', 'média dos outros 9'),
            ('costas', 'Mortes de lado ou pelas costas', (100 * sum(1 for m in mortes if ONDE['costas'](m)) / nm) if nm >= 3 else None,
             20.0, 20, True, '%', 'régua: 20%'),
        ],
        'decisao': [
            ('erros', 'Chance perdida em erros (p.p. por round)', -100 * perda / rounds if lan else None, 8.0, 6, True, ' p.p.', 'régua: 8 p.p.'),
            ('trocas', 'Trocas de morte (regra do placar)', _n(eu.get('trade_k')), med(lambda x: _n(x.get('trade_k')) or 0), 2, False, '', 'média dos outros 9'),
            ('vantagem', 'Vantagens desperdiçadas', float(sum(1 for r in rd if _b(r.get('f_vant_desperdicada')))) if rd else None,
             1.0, 2, True, '', 'régua: 1 por partida'),
            ('compras', 'Compras fora do time (suas)', float(sum(1 for c in cc if 'você' in str(c.get('alerta', '')))) if cc else None,
             1.0, 2, True, '', 'régua: 1 por partida'),
        ],
        'util': [
            ('cegou', 'Inimigos cegados por round', pr(eu, 'ini_cegados'), med(lambda x: pr(x, 'ini_cegados')), 0.3, False, '', 'média dos outros 9'),
            ('aliados', 'Aliados cegados por round', pr(eu, 'ali_cegados'), med(lambda x: pr(x, 'ali_cegados')), 0.2, True, '', 'média dos outros 9'),
            ('dano_util', 'Dano de HE e molotov por round', ((_n(eu.get('he_dano')) or 0) + (_n(eu.get('molotov_dano')) or 0)) / rounds,
             med(lambda x: ((_n(x.get('he_dano')) or 0) + (_n(x.get('molotov_dano')) or 0)) / max(1, _n(x.get('rounds')) or 1)), 10, False, '',
             'média dos outros 9'),
            ('bolso', 'Granadas perdidas por morte ($)', (_n(eu.get('util_perdida')) or 0) / max(1, _n(eu.get('deaths')) or 1),
             med(lambda x: (_n(x.get('util_perdida')) or 0) / max(1, _n(x.get('deaths')) or 1)), 300, True, '', 'média dos outros 9'),
        ],
    }
    if 'ini_cegados' not in eu:  # partida ainda sem o placar completo
        return None
    pil = []
    for key, nome, peso in PILARES:
        its = []
        for (ik, inome, v, ref, folga, menor, suf, refn) in itens[key]:
            n = _nota(v, ref, folga, menor)
            its.append(dict(k=ik, nome=inome, v=None if v is None else round(v, 2), ref=None if ref is None else round(ref, 2),
                            nota=None if n is None else round(n), suf=suf, refn=refn, menor=menor))
        vs = [i['nota'] for i in its if i['nota'] is not None]
        pil.append(dict(k=key, nome=nome, peso=peso, nota=round(sum(vs) / len(vs)) if vs else None, itens=its))
    # KAST fora da nota (estimado ou indeterminado): o item mostra o valor com a qualidade, sem virar desempenho
    for x in pil:
        for i in x['itens']:
            if i['k'] == 'kast' and i['v'] is None and _n(eu.get('kast_v')) == 2 and _n(eu.get('kast')) is not None and _n(eu.get('kast_base')):
                e, b = eu.get('kast_estado'), _n(eu.get('kast_base'))
                v0 = round(100 * _n(eu.get('kast')) / b)
                if e == 'estimado':
                    i.update(qualidade='estimado', obs=f'estimado: {v0}% (depende de assistência estimada pelo contador do placar; fora da nota)')
                elif e == 'indeterminado':
                    v1 = round(100 * (_n(eu.get('kast')) + (_n(eu.get('kast_indeterminados')) or 0)) / b)
                    i.update(qualidade='indeterminado', obs=f'indeterminado: entre {v0}% e {v1}% (fora da nota)')
    ok = [x for x in pil if x['nota'] is not None]
    geral = round(sum(x['nota'] * x['peso'] for x in ok) / sum(x['peso'] for x in ok)) if ok else None
    fraco = sorted([i for x in pil for i in x['itens'] if i['nota'] is not None], key=lambda i: i['nota'])
    return dict(partida=k, mapa=p.get('mapa'), data=p.get('data'), ordem=p.get('ordem'), nota=geral,
                letra=letra(geral) if geral is not None else '', pilares=pil, foco=_foco(fraco[:1], mortes))


def _foco(itens, mortes):
    if not itens:
        return None
    i = itens[0]
    tit, como, treino = FOCO[i['k']]
    onde = ''
    if i['k'] in ONDE and mortes:
        c = Counter(m.get('lugar', '') for m in mortes if ONDE[i['k']](m) and m.get('lugar'))
        if c:
            onde = c.most_common(1)[0][0]
    return dict(k=i['k'], titulo=tit, como=como, treino=treino, onde=onde, item=i['nome'], nota=i['nota'])


def foco_geral(notas, n=5):
    """O item mais fraco na média das últimas n partidas: o "Faça isto primeiro"."""
    rec = sorted(notas, key=lambda x: x.get('ordem') or x['partida'])[-n:]
    if not rec:
        return None
    soma = {}
    for x in rec:
        for p in x['pilares']:
            for i in p['itens']:
                if i['nota'] is not None:
                    s = soma.setdefault(i['k'], [i, [], [], [], []])
                    s[1].append(i['nota'])
                    s[2].append(x['partida'])
                    if i['v'] is not None:
                        s[3].append(i['v'])
                    if i['ref'] is not None:
                        s[4].append(i['ref'])
    if not soma:
        return None
    ordem = sorted(soma.values(), key=lambda s: (sum(s[1]) / len(s[1]), -len(s[1])))
    base, vals, ks, vv, rr = ordem[0]
    tit, como, treino = FOCO[base['k']]
    media = round(sum(vals) / len(vals))
    pil = {p['k']: [] for p in rec[0]['pilares']}
    for x in rec:
        for p in x['pilares']:
            if p['nota'] is not None:
                pil[p['k']].append(p['nota'])
    return dict(k=base['k'], titulo=tit, como=como, treino=treino, item=base['nome'], nota=media, n=len(rec), partidas=ks,
                v=round(sum(vv) / len(vv), 2) if vv else None, ref=round(sum(rr) / len(rr), 2) if rr else None,
                suf=base['suf'], menor=base['menor'],
                segundo=(FOCO[ordem[1][0]['k']][0] if len(ordem) > 1 else ''),
                pilares=[dict(k=k_, nome=nm, nota=round(sum(pil[k_]) / len(pil[k_])) if pil.get(k_) else None) for k_, nm, _ in PILARES],
                nota_media=round(sum(x['nota'] for x in rec if x['nota'] is not None) / max(1, sum(1 for x in rec if x['nota'] is not None))))
