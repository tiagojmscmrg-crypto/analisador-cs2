"""SYNQ — adaptadores de dados da Central pessoal (primeira fatia da integração do protótipo SYNQ 2.2C-4).

A interface (web/synq_central.js) não lê tabelas do analisador: recebe daqui um contrato estável.

Identificadores estáveis
- partida: número `k` do índice do aplicativo (o mesmo do Replay: rp_<k>.json / deb_<k>.json).
- jogador: SteamID64 (coluna `steamid` da tabela `placar` de cada partida). Nunca o nome visível nem a posição na
  lista. O nome só serve para ligar os eventos `kills_all` (que guardam nomes) ao SteamID dentro da MESMA partida;
  nomes repetidos numa partida tornam o jogador "ambíguo" e os eventos dele não são contados.
- equipe: `meu` / `adversario`, relativa ao dono dos dados (coluna `time` da tabela `placar`, ou o foco da partida).
- round: número `r` da demo. Lado por round: o lado do time do dono (`rounds_deb.lado`), invertido para o adversário.

Precisão e relógio
- Tempos saem em segundos desde o início do round (fim do freeze), com a precisão original da demo. A tela arredonda
  só na exibição.
- `plant.estado`: `registrado` (há horário), `incerto` (o round terminou por bomba mas o horário não foi gravado),
  `nao_houve`. Resultado ausente (`resultado: null`) é outra coisa: o round não tem vencedor gravado.

Exemplos e demos profissionais nunca entram nas somas pessoais.
"""
import os

ORIGEM = dict(
    placar='tabela placar da partida (SteamID, nome, equipe)',
    rounds='tabela rounds_deb (lado e resultado do time do dono, plant, fim do round)',
    abates='tabela kills_all (abates válidos, autor e vítima por nome, tempo em segundos)',
)
JANELA_TROCA = 5.0   # s; mesma regra do protótipo: resposta do aliado em (0, 5] s depois da morte
RECUO_REPLAY = 5.0   # s; aplicado UMA vez, só ao abrir o Replay (synq_central.js), nunca nos dados


def _tab(T):
    if isinstance(T, dict) and 'c' in T:
        return [dict(zip(T['c'], v)) for v in T['v']]
    return list(T or [])


def _deb(pasta, k):
    from ..motor.pacote import ler_json
    f = os.path.join(pasta, 'rp', f'deb_{k}.json')
    if not os.path.exists(f):
        return None
    d = ler_json(f)
    return d.get('tabelas', d) if isinstance(d, dict) else None


def _bool(v):
    if v in (True, 'True', 'true', 1, '1'):
        return True
    if v in (False, 'False', 'false', 0, '0'):
        return False
    return None


def _num(v):
    try:
        return None if v in ('', None) else float(v)
    except (TypeError, ValueError):
        return None


def tipo_partida(ix_item):
    if ix_item.get('pro'):
        return 'profissional'
    if ix_item.get('exemplo'):
        return 'exemplo'
    return 'pessoal'


def lista_partidas(ix):
    out = []
    for d in ix.get('demos', {}).values():
        if d.get('estado') != 'ok' or not d.get('linha'):
            continue
        L = d['linha']
        out.append(dict(id=int(d['k']), mapa=L.get('mapa'), radar=L.get('radar'), data=L.get('data'), ano=L.get('ano'), ts=L.get('ts') or 0,
                        placar=L.get('placar'), resultado=L.get('resultado'), tipo=tipo_partida(d)))
    out.sort(key=lambda x: (x['ts'] or 0, x['id']))
    return out


def jogadores(T, linha, meu_sid):
    """[{id, nome, eu, equipe}] a partir do placar. `equipe` relativa ao dono dos dados."""
    pl = _tab(T.get('placar'))
    foco = (linha or {}).get('foco')
    meu_time = None
    for p in pl:
        if str(p.get('steamid')) == str(meu_sid) or _bool(p.get('eu')):
            meu_time = p.get('time')
    out = []
    for p in pl:
        t = p.get('time')
        if t in ('meu', 'inimigo'):
            eq = 'meu' if t == 'meu' else 'adversario'
        elif meu_time is not None:
            eq = 'meu' if t == meu_time else 'adversario'
        elif foco is not None:
            eq = 'meu' if t == foco else 'adversario'
        else:
            eq = None
        sid = str(p.get('steamid') or '')
        out.append(dict(id=sid, nome=p.get('nome'), eu=sid == str(meu_sid) or bool(_bool(p.get('eu'))), equipe=eq))
    nomes = [p['nome'] for p in out]
    for p in out:
        p['ambiguo'] = nomes.count(p['nome']) > 1
    return out


def rounds_do_jogador(T, js, sid):
    """Linhas por round na perspectiva do jogador `sid` (SteamID). Mantém a precisão original dos tempos."""
    j = next((p for p in js if p['id'] == str(sid)), None)
    if not j:
        return None
    nome_eq = {p['nome']: p['equipe'] for p in js if not p['ambiguo']}
    rds = _tab(T.get('rounds_deb'))
    ks = [k for k in _tab(T.get('kills_all')) if _bool(k.get('valida')) is not False]
    out = []
    for rd in sorted(rds, key=lambda x: int(x['r'])):
        r = int(rd['r'])
        lado_meu = rd.get('lado') if rd.get('lado') in ('CT', 'TR') else None
        g = _bool(rd.get('ganhou'))
        if j['equipe'] == 'meu':
            lado, venceu = lado_meu, g
        elif j['equipe'] == 'adversario':
            lado = {'CT': 'TR', 'TR': 'CT'}.get(lado_meu)
            venceu = None if g is None else not g
        else:
            lado, venceu = None, None
        pt = _num(rd.get('plant'))
        motivo = str(rd.get('motivo') or '')
        if pt is not None:
            plant = dict(t=pt, estado='registrado')
        elif motivo.startswith('bomb_'):
            plant = dict(t=None, estado='incerto')
        else:
            plant = dict(t=None, estado='nao_houve')
        kr = sorted((k for k in ks if int(k['r']) == r), key=lambda k: float(k['t']))
        eventos, abates, morte = [], 0, None
        primeira = kr[0] if kr else None
        for k in kr:
            t = float(k['t'])
            if j['ambiguo']:
                continue
            if k.get('a') == j['nome'] and k.get('v') != j['nome']:
                if nome_eq.get(k.get('v')) == j['equipe']:   # abate em aliado: registrado, mas não conta como abate
                    eventos.append(dict(t=t, tipo='abate_aliado', outro=k.get('v')))
                else:
                    abates += 1
                    eventos.append(dict(t=t, tipo='abate', outro=k.get('v'), abertura=k is primeira))
            if k.get('v') == j['nome'] and morte is None:
                morte = k
                resposta = next((x for x in kr if x.get('v') == k.get('a') and 0 < float(x['t']) - t <= JANELA_TROCA
                                 and nome_eq.get(x.get('a')) == j['equipe'] and x.get('a') != j['nome']), None)
                eventos.append(dict(t=t, tipo='morte', outro=k.get('a') or 'mundo', primeira_do_round=k is primeira,
                                    troca=None if resposta is None else dict(t=float(resposta['t']), por=resposta.get('a'))))
        tfim = _num(rd.get('t_fim'))
        if j['ambiguo'] or not ks:
            morreu = None   # sem eventos confiáveis: estado final desconhecido
        else:
            morreu = morte is not None
        out.append(dict(r=r, lado=lado, resultado=None if venceu is None else ('V' if venceu else 'D'), plant=plant, t_fim=tfim, motivo=motivo or None,
                        abates=abates, morreu=morreu, eventos=sorted(eventos, key=lambda e: e['t'])))
    return out


CASOS = [
    ('morte_sem_troca', 'Morte sem troca', lambda a: a['morreu'] and not any(e.get('troca') for e in a['eventos'] if e['tipo'] == 'morte'),
     'Quando você morreu, alguém estava perto o suficiente para responder?', 'morte sem abate do assassino por um aliado em até 5 s'),
    ('primeira_morte', 'Primeira morte', lambda a: any(e.get('primeira_do_round') for e in a['eventos'] if e['tipo'] == 'morte'),
     'Que informação você tinha antes do primeiro contato?', 'a primeira morte do round foi sua'),
    ('sem_abate', 'Sem abate', lambda a: a['abates'] == 0, 'Qual foi sua contribuição além dos abates?', 'round sem abate seu'),
]


def posicoes_eventos(pasta, k, rows, js):
    """Posição (pixels do radar, 0–1024) de cada abate/morte do jogador, do Replay da partida (rp_<k>.json).
    Ligação por round + tempo (±0,05 s) + nomes; sem correspondência, o evento fica sem posição (não é inventada)."""
    from ..motor.pacote import ler_json
    f = os.path.join(pasta, 'rp', f'rp_{k}.json')
    if not os.path.exists(f):
        return False
    E = _tab(ler_json(f).get('tabelas', {}).get('replay_eventos'))
    idx = {}
    for e in E:
        if e.get('tipo') == 'kill':
            idx.setdefault(int(e['r']), []).append(e)
    for a in rows:
        for ev in a['eventos']:
            for e in idx.get(a['r'], []):
                if abs(float(e['t']) - ev['t']) <= 0.05:
                    # x,y = vítima; ox,oy = autor (convenção do replay_eventos)
                    if ev['tipo'] == 'morte':
                        ev['pos'] = [e.get('x'), e.get('y')]
                    else:
                        ev['pos'] = [e.get('ox'), e.get('oy')] if e.get('ox') not in (None, '') else None
                    break
    return True


def estatisticas(rows):
    conhecidos = [a for a in rows if a['morreu'] is not None]
    return dict(
        rounds=dict(valor=len(rows), unidade='rounds'),
        abates=dict(valor=sum(a['abates'] for a in rows), unidade='abates', origem=ORIGEM['abates']),
        mortes=dict(valor=sum(1 for a in rows if a['morreu']), unidade='mortes', origem=ORIGEM['abates']),
        rounds_com_abate=dict(num=sum(1 for a in rows if a['abates'] > 0), den=len(rows), unidade='rounds', origem=ORIGEM['abates']),
        sobrevivencia=dict(num=sum(1 for a in conhecidos if not a['morreu']), den=len(conhecidos), desconhecidos=len(rows) - len(conhecidos),
                           unidade='rounds', origem=ORIGEM['abates'] + '; sem morte registrada = sobreviveu'),
        vitorias=dict(num=sum(1 for a in rows if a['resultado'] == 'V'), den=sum(1 for a in rows if a['resultado']), sem_resultado=sum(1 for a in rows if not a['resultado']),
                      unidade='rounds', origem=ORIGEM['rounds']),
    )


def central(ix, pasta, meu_sid, k=None, sid=None, lado=None):
    ps = lista_partidas(ix)
    pessoais = [p for p in ps if p['tipo'] == 'pessoal']
    escolhivel = pessoais or [p for p in ps if p['tipo'] == 'exemplo']
    if not escolhivel:
        return dict(vazio=True, partidas=[], aviso='Nenhuma partida analisada ainda.')
    alvo = next((p for p in escolhivel if p['id'] == int(k)), None) if k not in (None, '') else None
    alvo = alvo or escolhivel[-1]
    T = _deb(pasta, alvo['id'])
    if T is None:
        return dict(erro='Dados da partida não encontrados neste PC.', partidas=escolhivel, partida=alvo)
    linha = next((d.get('linha') for d in ix['demos'].values() if int(d.get('k', -1)) == alvo['id']), {})
    js = jogadores(T, linha, meu_sid)
    eu = next((p for p in js if p['eu']), None)
    sel = str(sid) if sid and any(p['id'] == str(sid) for p in js) else (eu or (js[0] if js else {})).get('id')
    rows = rounds_do_jogador(T, js, sel) or []
    tem_replay = posicoes_eventos(pasta, alvo['id'], rows, js)
    filtrados = [a for a in rows if not lado or a['lado'] == lado]
    v = sum(1 for a in rows if a['resultado'] == 'V')
    d = sum(1 for a in rows if a['resultado'] == 'D')
    placar_equipe = None
    jsel = next((p for p in js if p['id'] == sel), None)
    try:
        a_, b_ = (int(x) for x in str(alvo['placar']).split('-'))
        placar_equipe = f'{a_}-{b_}' if (jsel or {}).get('equipe') != 'adversario' else f'{b_}-{a_}'
    except (TypeError, ValueError):
        pass
    # conciliação com o placar da partida: abates/mortes fora do tempo de round (valida = False) não entram nos rounds
    conc = None
    if jsel and not jsel['ambiguo']:
        pl = next((p for p in _tab(T.get('placar')) if str(p.get('steamid')) == sel), None)
        inval = [k for k in _tab(T.get('kills_all')) if _bool(k.get('valida')) is False]
        if pl is not None:
            conc = dict(placar_abates=_num(pl.get('kills')), placar_mortes=_num(pl.get('deaths')),
                        fora_do_round_abates=sum(1 for k in inval if k.get('a') == jsel['nome'] and k.get('v') != jsel['nome']
                                                 and {p['nome']: p['equipe'] for p in js}.get(k.get('v')) != jsel['equipe']),
                        fora_do_round_mortes=sum(1 for k in inval if k.get('v') == jsel['nome']), origem=ORIGEM['placar'])
    casos = [dict(id=c, nome=n, rounds=[a['r'] for a in filtrados if f(a)], den=len(filtrados), pergunta=q, regra=regra) for c, n, f, q, regra in CASOS]
    return dict(
        versao_contrato=1,
        partidas=escolhivel,
        exemplo=alvo['tipo'] == 'exemplo',
        partida=dict(alvo, rounds=len(rows), placar_equipe=placar_equipe, placar_confere=(f'{v}-{d}' == placar_equipe) if placar_equipe and not any(a['resultado'] is None for a in rows) else None),
        jogadores=js, jogador=sel, lado=lado or None,
        rounds=filtrados, estatisticas=estatisticas(filtrados), conciliacao=None if lado else conc, casos=casos,
        evolucao=evolucao(ix, pasta, sel),
        origem=ORIGEM, janela_troca_s=JANELA_TROCA, recuo_replay_s=RECUO_REPLAY, tem_replay=tem_replay,
    )


def evolucao(ix, pasta, sid, limite=30):
    """Por partida PESSOAL, para o mesmo SteamID: abates, mortes, rounds e rounds com abate. Exemplos e pro ficam fora."""
    out = []
    for p in [p for p in lista_partidas(ix) if p['tipo'] == 'pessoal'][-limite:]:
        T = _deb(pasta, p['id'])
        if T is None:
            continue
        linha = next((d.get('linha') for d in ix['demos'].values() if int(d.get('k', -1)) == p['id']), {})
        js = jogadores(T, linha, '')
        if not any(j['id'] == str(sid) for j in js):
            continue
        rows = rounds_do_jogador(T, js, sid) or []
        if not rows:
            continue
        e = estatisticas(rows)
        out.append(dict(partida=p['id'], data=p['data'], ano=p['ano'], mapa=p['mapa'], rounds=len(rows), abates=e['abates']['valor'], mortes=e['mortes']['valor'],
                        rounds_com_abate=e['rounds_com_abate']['num']))
    return out


def api(metodo, rota, q, corpo, pasta, meu_sid):
    from .. import analisador
    g = lambda n: ((q.get(n) or [''])[0] if isinstance(q.get(n), list) else q.get(n)) or ''  # noqa: E731
    if rota == 'central':
        lado = g('lado') if g('lado') in ('CT', 'TR') else None
        return central(analisador.ler_indice(), pasta, meu_sid, g('partida') or None, g('jogador') or None, lado)
    return dict(erro=f'rota desconhecida: {rota}')
