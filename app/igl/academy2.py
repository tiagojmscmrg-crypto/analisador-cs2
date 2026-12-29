"""IGL Academy 2.0: modalidades, seleção sem pistas, confiança, reflexão estruturada, revisão espaçada, memória tática,
round completo guiado e painel de evolução.

Regras que valem para tudo aqui:
- a seleção só olha o que aconteceu ANTES do corte (vivos, relógio, C4, compra, abates anteriores); o que vem depois só
  entra quando o usuário escolhe explicitamente "só vencidos" / "só perdidos", e a tentativa fica marcada
  `selecao.revela_resultado` (o painel separa essas tentativas);
- o método de seleção (EVENTO / ALEATÓRIO / MISTO) fica gravado mas só aparece depois da resposta;
- nada aqui dá nota a uma decisão: o resultado do round não diz se a decisão era boa. Só a memória tática tem
  indicadores objetivos (o que estava na tela é verificável), e eles medem memória, não estratégia;
- revisões não contam como progresso estratégico (memorização): o painel mostra primeira tentativa, revisões,
  semelhantes e inéditas separadamente.
"""
import datetime
import json
import math
import os
import random
import time
import uuid

from . import academy as ac
from . import regioes as reg
from . import replaydata
from . import rounds as rounds_m

MODALIDADES = {
    'treinar_dificuldades': 'Treinar dificuldades', 'revisar_decisoes': 'Revisar decisões', 'vantagens': 'Vantagens desperdiçadas',
    'desvantagens': 'Recuperar desvantagens', 'relogio': 'Relógio', 'economia': 'Economia', 'pos_plant': 'Pós-plant', 'retake': 'Retake',
    'memoria_tatica': 'Memória tática', 'leitura_mapa': 'Leitura de mapa', 'decisao_rapida': 'Decisão rápida', 'analise_profunda': 'Análise profunda',
    'desafio_aleatorio': 'Desafio aleatório'}
SELECOES = ('evento', 'aleatorio', 'misto')
INTERVALOS = [1, 3, 7, 14, 30, 60]
REFLEXAO_OPCOES = {'manteria': 'Manteria', 'mudaria_parcial': 'Mudaria parcialmente', 'mudaria_total': 'Mudaria completamente', 'estudar': 'Preciso estudar'}
EXPOSICOES = (5, 10, 15, 20, 30)


# ---------------------------------------------------------------- arquivos
def _dir(pasta):
    d = os.path.join(pasta, 'academy')
    os.makedirs(d, exist_ok=True)
    return d


def _le(pasta, nome, padrao):
    try:
        return json.load(open(os.path.join(_dir(pasta), nome), encoding='utf-8'))
    except (OSError, ValueError):
        return padrao


def _grava(pasta, nome, dados):
    f = os.path.join(_dir(pasta), nome)
    json.dump(dados, open(f + '.tmp', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    os.replace(f + '.tmp', f)


def _hoje():
    return datetime.date.today()


# ---------------------------------------------------------------- contexto no corte (só passado)
def contexto(rd, t):
    a, b = ac._vivos_antes(rd, t)
    plant = rd['plant_t'] is not None and rd['plant_t'] < t
    relogio = (ac.TEMPO_C4 - (t - rd['plant_t'])) if plant else (ac.TEMPO_ROUND - t)
    mortes = [x for x in rd['mortes'] if x['t'] < t]
    conquistada = a > b and any(x['time_vitima'] == 'adv' for x in mortes) and a == 5 - sum(1 for x in mortes if x['time_vitima'] == 'meu')
    compra = rd.get('compra_meu') if t >= ac.FIM_COMPRA and not rd.get('compra_incerta') else None
    e0 = (rd.get('estados') or [{}])[0]
    inicial = not mortes and (e0.get('meu'), e0.get('adv')) == (a, b)   # o round já começou assim (saída/ausência de jogador)
    return dict(vivos=(a, b), situacao=f'{a}x{b}', plantada=plant, relogio=relogio, lado=rd['lado'], compra=compra, conquistada=conquistada,
                inicial=inicial, abates_antes=len(mortes))


def passa_modalidade(mod, cx, dificuldades=None):
    a, b = cx['vivos']
    if mod == 'vantagens':
        return a > b
    if mod == 'desvantagens':
        return a < b
    if mod == 'relogio':
        return (not cx['plantada'] and cx['relogio'] <= 35) or (cx['plantada'] and cx['relogio'] <= 20)
    if mod == 'economia':
        return cx['compra'] in ('eco', 'force', 'semi', 'pistol') and not cx['plantada']
    if mod == 'pos_plant':
        return cx['lado'] == 'TR' and cx['plantada']
    if mod == 'retake':
        return cx['lado'] == 'CT' and cx['plantada']
    if mod == 'treinar_dificuldades':
        if not dificuldades:
            return a < b or cx['plantada']
        return (cx['lado'], 'vantagem' if a > b else 'desvantagem' if a < b else 'igual', cx['plantada']) in dificuldades
    return True


def _dificuldades(pasta):
    """Assinaturas (lado, vantagem/desvantagem/igual, C4 plantada) das situações em que o usuário marcou, na reflexão,
    que mudaria a decisão ou precisa estudar."""
    out = set()
    for x in ac._le(pasta):
        r2 = x.get('reflexao2') or {}
        if r2.get('decisao') in ('mudaria_parcial', 'mudaria_total', 'estudar'):
            c = x.get('contexto') or {}
            v = c.get('vivos') or [5, 5]
            out.add((c.get('lado'), 'vantagem' if v[0] > v[1] else 'desvantagem' if v[0] < v[1] else 'igual', bool(c.get('plantada'))))
    return out


def cortes_round(rd, metodo, rng):
    """Cortes candidatos num round. EVENTO: 2,5 s antes de pontos de decisão (com variação). ALEATÓRIO: qualquer segundo
    elegível (só passado). MISTO: sorteia EVENTO ou ALEATÓRIO a cada escolha."""
    if metodo == 'misto':
        metodo = rng.choice(('evento', 'aleatorio'))
    if metodo == 'evento':
        return [round(t - rng.uniform(0, 1.5), 1) for t in ac.momentos(rd)], 'evento'
    fim = ac.TEMPO_ROUND + ac.TEMPO_C4
    return [float(t) + 0.5 for t in range(5, int(fim)) if ac.elegivel(rd, float(t) + 0.5)], 'aleatorio'


def candidatos(pasta, partidas, mod, metodo, resultado='cego', situacao='', conquistada=False, mapa='', lado='', rng=None, excluir=None):
    rng = rng or random.Random()
    dif = _dificuldades(pasta) if mod == 'treinar_dificuldades' else None
    excluir = excluir or set()
    rounds = []
    for p in partidas:
        if p.get('pro') or p.get('exemplo_pro') or (mapa and p.get('mapa') != mapa):
            continue
        m = ac._modelo(partidas, pasta, p['partida'])
        if not m or not m.get('replay'):
            continue
        for rd in m['rounds']:
            if (m['partida'], rd['r']) in excluir or (lado and rd['lado'] != lado):
                continue
            if resultado == 'vencidos' and not rd['ganhou']:
                continue
            if resultado == 'perdidos' and rd['ganhou']:
                continue
            rounds.append((m['partida'], rd))
    return rounds, dif


def escolher(pasta, partidas, mod, metodo='misto', resultado='cego', situacao='', conquistada=False, mapa='', lado='', rng=None, excluir=None, origem=''):
    """Escolhe (k, r, t, metodo_usado). Primeiro sorteia o round entre os que têm ao menos um corte válido, depois o
    corte dentro do round: rounds longos não pesam mais."""
    rng = rng or random.Random()
    rounds, dif = candidatos(pasta, partidas, mod, metodo, resultado, situacao, conquistada, mapa, lado, rng, excluir)
    rng.shuffle(rounds)
    for k, rd in rounds:
        ts, usado = cortes_round(rd, metodo, rng)
        ok = []
        for t in ts:
            if not ac.elegivel(rd, t):
                continue
            cx = contexto(rd, t)
            if not passa_modalidade(mod, cx, dif):
                continue
            if situacao and cx['situacao'] != situacao:
                continue
            if (conquistada or origem == 'conquistada') and not cx['conquistada']:
                continue
            if origem == 'inicial' and not cx['inicial']:
                continue
            ok.append(t)
        if ok:
            return k, rd['r'], rng.choice(ok), usado
    return None


# ---------------------------------------------------------------- tipo da tentativa
def _tipo(pasta, k, r, base=None):
    if base:
        return base
    usados = [(x.get('partida'), x.get('r')) for x in ac._le(pasta)]
    return 'primeira' if (k, r) in usados else 'inedita'


def nova(pasta, partidas, corpo):
    corpo = corpo or {}
    mod = corpo.get('modalidade') or 'decisao_rapida'
    if mod == 'desafio_aleatorio':
        mod_ef = random.choice(['vantagens', 'desvantagens', 'relogio', 'economia', 'pos_plant', 'retake', 'decisao_rapida'])
    else:
        mod_ef = mod
    if mod in ('memoria_tatica', 'leitura_mapa'):
        return dict(erro='Use a tela de memória tática para esta modalidade.')
    metodo = corpo.get('selecao') if corpo.get('selecao') in SELECOES else 'aleatorio'
    resultado = corpo.get('resultado') if corpo.get('resultado') in ('cego', 'vencidos', 'perdidos') else 'cego'
    tl = int(corpo.get('tempo_limite') or (5 if mod == 'decisao_rapida' else 0))
    tl = tl if tl in ac.TEMPOS else 0
    if mod == 'analise_profunda':
        tl = 0
    recentes = {(x['partida'], x['r']) for x in ac._le(pasta)[-30:]}
    if corpo.get('semelhantes'):
        return _semelhante(pasta, partidas, mod, metodo, tl, corpo, recentes)
    orig = corpo.get('origem_situacao') if corpo.get('origem_situacao') in ('conquistada', 'inicial') else ''
    esc = escolher(pasta, partidas, mod_ef, metodo, resultado, corpo.get('situacao') or '', bool(corpo.get('conquistada')), corpo.get('mapa') or '',
                   corpo.get('lado') or '', excluir=recentes, origem=orig) or escolher(pasta, partidas, mod_ef, metodo, resultado, corpo.get('situacao') or '',
                                                                                        bool(corpo.get('conquistada')), corpo.get('mapa') or '', corpo.get('lado') or '', origem=orig)
    if not esc:
        return dict(erro='Nenhum momento das suas demos se encaixa nesta modalidade e nestes filtros. Tente outra modalidade, outro mapa ou "Todas as situações".')
    k, r, t, usado = esc
    extra = dict(modalidade=mod, tipo=_tipo(pasta, k, r), sessao=corpo.get('sessao'),
                 selecao=dict(metodo=usado, pedido=metodo, modalidade_efetiva=mod_ef, resultado=resultado, revela_resultado=resultado != 'cego',
                              situacao=corpo.get('situacao') or '', conquistada=bool(corpo.get('conquistada')), origem_situacao=orig))
    out = ac.criar(pasta, partidas, k, r, t, 'automatico', tl, extra)
    if not out.get('erro') and corpo.get('sessao'):
        _sessao_add(pasta, corpo['sessao'], out['id'], mod)
    return out


def _semelhante(pasta, partidas, mod, metodo, tl, corpo, recentes):
    """Momento novo parecido com os que estão em revisão: mesmo mapa, lado, vantagem/desvantagem e C4, round diferente."""
    ts = {x['id']: x for x in ac._le(pasta)}
    rv = [x for x in _le(pasta, 'revisoes.json', []) if x.get('ativa', True)]
    random.shuffle(rv)
    usados = {(x['partida'], x['r']) for x in rv} | recentes
    for x in rv:
        o = ts.get(x['origem']) or {}
        c = o.get('contexto') or {}
        v = c.get('vivos') or [5, 5]
        md = 'vantagens' if v[0] > v[1] else 'desvantagens' if v[0] < v[1] else ('pos_plant' if c.get('plantada') and c.get('lado') == 'TR' else 'retake' if c.get('plantada') else 'decisao_rapida')
        esc = escolher(pasta, partidas, md, metodo, mapa=o.get('mapa') or '', lado=c.get('lado') or '', excluir=usados)
        if esc:
            k, r, t, usado = esc
            return ac.criar(pasta, partidas, k, r, t, 'automatico', tl, dict(modalidade=mod, tipo='semelhante', semelhante_a=x['origem'],
                            selecao=dict(metodo=usado, pedido=metodo, modalidade_efetiva=md, resultado='cego', revela_resultado=False)))
    return dict(erro='Sem situações parecidas com as que estão em revisão (inclua exercícios na revisão primeiro).')


def _sessao_add(pasta, sid, tid, mod):
    ss = _le(pasta, 'sessoes.json', [])
    s = next((x for x in ss if x['id'] == sid), None)
    if not s:
        s = dict(id=sid, inicio=time.strftime('%Y-%m-%dT%H:%M:%S'), modalidade=mod, tentativas=[])
        ss.append(s)
    s['tentativas'].append(tid)
    s['fim'] = time.strftime('%Y-%m-%dT%H:%M:%S')
    _grava(pasta, 'sessoes.json', ss[-500:])


# ---------------------------------------------------------------- reflexão estruturada e biblioteca
def refletir(pasta, corpo):
    xs = ac._le(pasta)
    x = next((x for x in xs if x['id'] == corpo.get('id')), None)
    if not x or x['estado'] != 'respondida':
        return dict(erro='Tentativa não encontrada ou ainda sem resposta.')
    if corpo.get('decisao') not in REFLEXAO_OPCOES:
        return dict(erro='Escolha: manteria, mudaria parcialmente, mudaria completamente ou preciso estudar.')
    r2 = dict(decisao=corpo['decisao'], percebi=str(corpo.get('percebi') or '')[:2000], deixei=str(corpo.get('deixei') or '')[:2000],
              aprendi=str(corpo.get('aprendi') or '')[:2000], farei=str(corpo.get('farei') or '')[:2000], quando=time.strftime('%Y-%m-%dT%H:%M:%S'),
              biblioteca=bool(corpo.get('biblioteca', True)))
    hist = x.setdefault('reflexoes_anteriores', [])
    if x.get('reflexao2'):
        hist.append(x['reflexao2'])   # a resposta original nunca muda; reflexões antigas ficam guardadas
    x['reflexao2'] = r2
    ac._grava(pasta, xs)
    if corpo.get('revisar') or r2['decisao'] == 'estudar':
        incluir_revisao(pasta, x['id'])
    return dict(ok=True, reflexao2=r2)


def biblioteca(pasta):
    out = []
    for x in reversed(ac._le(pasta)):
        r2 = x.get('reflexao2')
        if not r2 or not r2.get('biblioteca') or (x.get('grupo') and not x.get('grupo_revelado')):
            continue
        c = x.get('contexto') or {}
        out.append(dict(id=x['id'], mapa=x.get('mapa'), r=x['r'], relogio=c.get('relogio'), lado=c.get('lado'), vivos=c.get('vivos'), modalidade=x.get('modalidade', 'decisao_rapida'),
                        decisao_original=x['resposta'].get('opcao_texto') or x['resposta'].get('outra'), justificativa=x['resposta'].get('justificativa'),
                        confianca=x['resposta'].get('confianca'), tempo_resposta_s=x['resposta'].get('tempo_resposta_s'),
                        reflexao=r2, rotulo_reflexao=REFLEXAO_OPCOES[r2['decisao']], estrategia=x.get('estrategia')))
    return out


# ---------------------------------------------------------------- revisão espaçada
def incluir_revisao(pasta, tid):
    rv = _le(pasta, 'revisoes.json', [])
    if any(x['origem'] == tid and x.get('ativa', True) for x in rv):
        return dict(ok=True, ja=True)
    x = next((x for x in ac._le(pasta) if x['id'] == tid), None)
    if not x:
        return dict(erro='Tentativa não encontrada.')
    rv.append(dict(id=uuid.uuid4().hex[:12], origem=tid, assinatura=x.get('assinatura'), partida=x['partida'], r=x['r'], t=x['t'], nivel=0,
                   proxima=str(_hoje() + datetime.timedelta(days=INTERVALOS[0])), criada=time.strftime('%Y-%m-%dT%H:%M:%S'), historico=[], ativa=True))
    _grava(pasta, 'revisoes.json', rv)
    return dict(ok=True)


def revisoes(pasta):
    rv = [x for x in _le(pasta, 'revisoes.json', []) if x.get('ativa', True)]
    hoje = str(_hoje())
    ts = {x['id']: x for x in ac._le(pasta)}
    out = []
    for x in rv:
        o = ts.get(x['origem']) or {}
        c = o.get('contexto') or {}
        out.append(dict(id=x['id'], origem=x['origem'], proxima=x['proxima'], pendente=x['proxima'] <= hoje, nivel=x['nivel'],
                        intervalo=INTERVALOS[min(x['nivel'], len(INTERVALOS) - 1)], mapa=o.get('mapa'), lado=c.get('lado'), relogio=c.get('relogio'),
                        revisoes=len(x['historico'])))
    out.sort(key=lambda x: x['proxima'])
    return dict(revisoes=out, pendentes=sum(1 for x in out if x['pendente']), intervalos=INTERVALOS,
                aviso='Revisar o mesmo momento treina memória da situação. Por isso as revisões aparecem separadas e não contam como progresso estratégico.')


def iniciar_revisao(pasta, partidas, corpo):
    rv = _le(pasta, 'revisoes.json', [])
    x = next((x for x in rv if x['id'] == corpo.get('id')), None)
    if not x:
        pend = [y for y in rv if y.get('ativa', True) and y['proxima'] <= str(_hoje())]
        x = pend[0] if pend else None
    if not x:
        return dict(erro='Nenhuma revisão pendente hoje.')
    k = ac._k_atual(x)
    if k is None:
        return dict(erro='A demo desta revisão não está mais neste PC.')
    out = ac.criar(pasta, partidas, k, x['r'], x['t'], 'revisao', 0, dict(modalidade='revisar_decisoes', tipo='revisao', revisao=dict(id=x['id'], origem=x['origem'])))
    return out


def concluir_revisao(pasta, tid):
    """Chamado depois da resposta de uma revisão: avança o intervalo; se a reflexão da revisão disser que mudaria ou
    precisa estudar, volta ao primeiro intervalo."""
    xs = {x['id']: x for x in ac._le(pasta)}
    t = xs.get(tid)
    if not t or not t.get('revisao'):
        return
    rv = _le(pasta, 'revisoes.json', [])
    x = next((y for y in rv if y['id'] == t['revisao']['id']), None)
    if not x:
        return
    if any(h['tentativa'] == tid for h in x['historico']):
        return
    x['historico'].append(dict(tentativa=tid, quando=time.strftime('%Y-%m-%dT%H:%M:%S'), nivel=x['nivel']))
    x['nivel'] = min(x['nivel'] + 1, len(INTERVALOS) - 1)
    x['proxima'] = str(_hoje() + datetime.timedelta(days=INTERVALOS[x['nivel']]))
    _grava(pasta, 'revisoes.json', rv)


def reiniciar_revisao_por_reflexao(pasta, tid, decisao):
    xs = {x['id']: x for x in ac._le(pasta)}
    t = xs.get(tid)
    if not t or not t.get('revisao') or decisao not in ('mudaria_parcial', 'mudaria_total', 'estudar'):
        return
    rv = _le(pasta, 'revisoes.json', [])
    x = next((y for y in rv if y['id'] == t['revisao']['id']), None)
    if x:
        x['nivel'] = 0
        x['proxima'] = str(_hoje() + datetime.timedelta(days=INTERVALOS[0]))
        _grava(pasta, 'revisoes.json', rv)


# ---------------------------------------------------------------- round completo guiado
def guiado_iniciar(pasta, partidas, corpo):
    corpo = corpo or {}
    rng = random.Random()
    if corpo.get('partida'):
        k, r = int(corpo['partida']), int(corpo.get('r') or 0)
        m = ac._modelo(partidas, pasta, k)
        rd = next((x for x in (m or {}).get('rounds', []) if x['r'] == r), None)
        if not rd:
            return dict(erro='Round não encontrado.')
    else:
        rounds, _ = candidatos(pasta, partidas, 'decisao_rapida', 'aleatorio', mapa=corpo.get('mapa') or '', lado=corpo.get('lado') or '')
        rng.shuffle(rounds)
        rd, k = None, None
        for kk, x in rounds:
            if len(_pontos(x, random.Random(0))) >= 2:
                k, rd = kk, x
                break
        if rd is None:
            return dict(erro='Nenhum round com dois ou mais pontos de decisão.')
        r = rd['r']
    pts = _pontos(rd, rng)
    if not pts:
        return dict(erro='Este round não tem pontos de decisão elegíveis.')
    g = dict(id=uuid.uuid4().hex, partida=k, r=r, assinatura=ac._assinatura(k), pontos=pts, atual=0, tentativas=[], criado=time.strftime('%Y-%m-%dT%H:%M:%S'),
             tempo_limite=int(corpo.get('tempo_limite') or 0) if int(corpo.get('tempo_limite') or 0) in ac.TEMPOS else 0, revelado=False)
    gs = _le(pasta, 'guiados.json', [])
    gs.append(g)
    _grava(pasta, 'guiados.json', gs[-200:])
    return _guiado_ponto(pasta, partidas, g['id'])


def _pontos(rd, rng):
    """Grade de pontos independente do que acontece depois: começa entre 12 e 20 s e segue a cada 18–25 s, enquanto o
    corte for elegível pelo passado. A quantidade total não é mostrada antes do fim."""
    out, t = [], rng.uniform(12, 20)
    while t < ac.TEMPO_ROUND + ac.TEMPO_C4 and len(out) < 5:
        if ac.elegivel(rd, t):
            out.append(round(t, 1))
        elif rd['t_fim'] is not None and rd['t_fim'] < t:
            break
        t += rng.uniform(18, 25)
    return out


def _guiado_ponto(pasta, partidas, gid):
    gs = _le(pasta, 'guiados.json', [])
    g = next((x for x in gs if x['id'] == gid), None)
    i = g['atual']
    k = ac._k_atual(g)
    out = ac.criar(pasta, partidas, k, g['r'], g['pontos'][i], 'guiado', g['tempo_limite'],
                   dict(modalidade='round_guiado', tipo=_tipo(pasta, k, g['r']) if i == 0 else 'primeira', grupo=gid, ponto=i + 1))
    if out.get('erro'):
        return out
    g['tentativas'].append(out['id'])
    _grava(pasta, 'guiados.json', gs)
    out['guiado'] = dict(id=gid, ponto=i + 1, aviso='Round completo guiado: o round segue os eventos reais entre um ponto e outro. Se a sua escolha for diferente do que o time fez, a reprodução não simula outra história.')
    return out


def guiado_responder(pasta, partidas, corpo):
    gs = _le(pasta, 'guiados.json', [])
    g = next((x for x in gs if corpo.get('id') in x['tentativas']), None)
    if not g:
        return dict(erro='Round guiado não encontrado.')
    res = ac.responder(pasta, partidas, dict(corpo, _revelar=False))
    if res.get('erro') and not res.get('tentativa'):
        return res
    if g['tentativas'][-1] != corpo.get('id'):
        return dict(erro='Este ponto já foi respondido.')
    g['atual'] += 1
    _grava(pasta, 'guiados.json', gs)
    if g['atual'] < len(g['pontos']):
        prox = _guiado_ponto(pasta, partidas, g['id'])
        prox['nota_continuidade'] = 'Resposta gravada. O round seguiu como aconteceu de fato até o próximo ponto.'
        return dict(proxima=prox)
    return guiado_fim(pasta, partidas, g['id'])


def guiado_fim(pasta, partidas, gid):
    gs = _le(pasta, 'guiados.json', [])
    g = next((x for x in gs if x['id'] == gid), None)
    xs = ac._le(pasta)
    por = {x['id']: x for x in xs}
    for tid in g['tentativas']:
        if tid in por:
            por[tid]['grupo_revelado'] = True
    g['revelado'] = True
    ac._grava(pasta, xs)
    _grava(pasta, 'guiados.json', gs)
    linha = []
    k = ac._k_atual(g)
    m = ac._modelo(partidas, pasta, k) if k is not None else None
    rd = next((x for x in (m or {}).get('rounds', []) if x['r'] == g['r']), None)
    for i, tid in enumerate(g['tentativas']):
        x = por.get(tid)
        if not x:
            continue
        t0 = x['t']
        t1 = por[g['tentativas'][i + 1]]['t'] if i + 1 < len(g['tentativas']) else (rd['t_fim'] if rd else t0)
        eventos = []
        if rd:
            for mo in rd['mortes']:
                if t0 <= mo['t'] < (t1 or t0) + 1e-6:
                    eventos.append(f"{ac._mm(ac.TEMPO_ROUND - mo['t'])} · {'aliado' if mo['time_vitima'] == 'meu' else 'adversário'} eliminado")
            if rd['plant_t'] is not None and t0 <= rd['plant_t'] < (t1 or t0) + 1e-6:
                eventos.append(f"{ac._mm(ac.TEMPO_ROUND - rd['plant_t'])} · C4 plantada{' no ' + rd['site'] if rd['site'] else ''}")
        obs = ac._observado(rd, t0) if rd else dict(texto='')
        linha.append(dict(ponto=i + 1, relogio=(x.get('contexto') or {}).get('relogio'), vivos=(x.get('contexto') or {}).get('vivos'),
                          decisao=x['resposta'].get('opcao_texto') or x['resposta'].get('outra') or '—', confianca=x['resposta'].get('confianca'),
                          tempo_resposta_s=x['resposta'].get('tempo_resposta_s'), observado=obs['texto'], eventos_ate_proximo=eventos, tentativa=tid))
    ult = por[g['tentativas'][-1]]
    rev = ac.revelacao(pasta, partidas, ult)
    return dict(fim=True, linha_do_tempo=linha, tentativa=ac._publico(ult), revelacao=rev,
                aviso='Linha do tempo: as suas decisões em cada ponto ao lado do que o time fez. A reprodução sempre seguiu os eventos reais; nenhuma decisão foi simulada.')


# ---------------------------------------------------------------- memória tática
def memoria_iniciar(pasta, partidas, corpo):
    corpo = corpo or {}
    exp = int(corpo.get('exposicao') or 10)
    exp = exp if exp in EXPOSICOES else 10
    tipo = 'leitura_mapa' if corpo.get('modalidade') == 'leitura_mapa' else 'memoria_tatica'
    rng = random.Random()
    esc = None
    if corpo.get('partida'):
        k, r = int(corpo['partida']), int(corpo.get('r') or 0)
        m = ac._modelo(partidas, pasta, k)
        rd = next((x for x in (m or {}).get('rounds', []) if x['r'] == r), None)
        if rd:
            ts = [float(t) + 0.5 for t in range(exp + 3, 140) if ac.elegivel(rd, float(t) + 0.5)]
            esc = (k, r, rng.choice(ts)) if ts else None
    else:
        rounds, _ = candidatos(pasta, partidas, 'decisao_rapida', 'aleatorio', mapa=corpo.get('mapa') or '')
        rng.shuffle(rounds)
        for k, rd in rounds:
            ts = [float(t) + 0.5 for t in range(exp + 3, 140) if ac.elegivel(rd, float(t) + 0.5)]
            if ts:
                esc = (k, rd['r'], rng.choice(ts))
                break
    if not esc:
        return dict(erro='Nenhum momento disponível para a memória tática.')
    k, r, t = esc
    est, err = ac.estado_no_corte(pasta, partidas, k, r, t)
    if err:
        return dict(erro=err)
    rot = est.pop('_rotulos')
    quadros, verdade = _janela(pasta, partidas, k, r, t, exp, est, rot)
    mid = uuid.uuid4().hex
    reg_m = dict(id=mid, tipo=tipo, exposicao=exp, partida=k, r=r, t=t, assinatura=ac._assinatura(k), criada=time.strftime('%Y-%m-%dT%H:%M:%S'),
                 verdade=verdade, estado='aberta', rotulos=rot)
    ms = _le(pasta, 'memoria.json', [])
    ms.append(reg_m)
    _grava(pasta, 'memoria.json', ms[-1000:])
    perguntas = _perguntas(tipo, verdade)
    return dict(id=mid, tipo=tipo, exposicao=exp, radar=est['radar'], mapa=est['mapa'], lado=est['lado'], quadros=quadros,
                aliados=[a['rotulo'] for a in est['aliados'] if a['vivo']], perguntas=perguntas,
                hud=dict(placar=est['placar_corte'], compra=est['compra_time']),
                aviso='Assista à janela; depois o mapa some e as perguntas aparecem. Só entra na correção o que esteve na tela (visão do time).')


def _janela(pasta, partidas, k, r, t, exp, est, rot):
    """Quadros a cada 0,5 s entre t-exp e t, só com o que o time via, e a verdade no fim da janela."""
    m = ac._modelo(partidas, pasta, k)
    rp = replaydata.carrega(pasta, k)
    rd = next(x for x in m['rounds'] if x['r'] == r)
    el = {x['nome']: x['time'] for x in m['elenco']}
    neb = ac._neblina(pasta, k)
    ps = sorted(p for (rr, p) in rp['quadros'] if rr == r)
    nome_de = {p: rp['nomes'].get(p, '') for p in ps}
    inv = {v: kk for kk, v in rot.items()}   # nome -> rótulo
    mortes = {x['vitima']: x['t'] for x in rd['mortes']}
    idx = reg.indice(pasta, rp.get('radar')) or []
    nome_reg = {z[1]: z[4]['nome'] for z in idx}
    quadros, vistas = [], {}
    t0 = t - exp
    tt = t0
    while tt <= t + 1e-6:
        q = []
        for p in ps:
            nm = nome_de[p]
            if nm in mortes and mortes[nm] < tt:
                continue
            pos = replaydata.posicao_antes(rp, r, p, tt + 1e-3 if tt < t else t)
            if not pos:
                continue
            if el.get(nm) == 'meu':
                q.append([inv.get(nm, '?'), round(pos[0], 1), round(pos[1], 1), 'a'])
            elif any(a < tt <= b + 0.26 for a, b in neb.get((r, nm), []) if a < t):
                q.append([inv.get(nm, '?'), round(pos[0], 1), round(pos[1], 1), 'v'])
                rid = reg.localizar(idx, pos[0], pos[1]) if idx else None
                if rid:
                    vistas[rid] = tt
        plant = rd['plant_t'] is not None and rd['plant_t'] < tt
        rel = (ac.TEMPO_C4 - (tt - rd['plant_t'])) if plant else (ac.TEMPO_ROUND - tt)
        feed = [dict(relogio=ac._mm(ac.TEMPO_ROUND - x['t']), matador=inv.get(x['matador'], 'mundo'), vitima=inv.get(x['vitima'], '?'))
                for x in rd['mortes'] if t0 <= x['t'] < min(tt, t)]
        a, b = ac._vivos_antes(rd, min(tt, t))
        quadros.append(dict(relogio=ac._mm(rel), vivos=[a, b], pos=q, feed=feed, c4=('plantada' if plant else None)))
        tt = round(tt + 0.5, 2)
    # último contato: o abate mais recente dentro da janela, senão a última vez que um adversário foi visto
    ult = None
    ks = [x for x in rd['mortes'] if t0 <= x['t'] < t]
    if ks:
        x = ks[-1]
        pv = next((p for p in ps if nome_de[p] == x['vitima']), None)
        pos = replaydata.posicao_antes(rp, r, pv, x['t']) if pv is not None else None
        ult = nome_reg.get(reg.localizar(idx, pos[0], pos[1])) if pos and idx else None
    elif vistas:
        ult = nome_reg.get(max(vistas.items(), key=lambda kv: kv[1])[0])
    carrier = next((a['rotulo'] for a in est['aliados'] if a.get('c4')), None)
    verdade = dict(vivos=est['vivos'], relogio_s=est['relogio'], relogio_txt=est['relogio_txt'], relogio_tipo=est['relogio_tipo'], placar=est['placar_corte'],
                   compra=est['compra_time'], companheiros={a['rotulo']: [a['x'], a['y']] for a in est['aliados'] if a['vivo'] and a['x'] is not None},
                   ultimo_contato=ult, regioes_info=sorted({nome_reg[r_] for r_ in vistas if r_ in nome_reg}),
                   c4=('plantada' if est['c4']['plantada'] else carrier) if est['lado'] == 'TR' else ('plantada' if est['c4']['plantada'] else None),
                   lado=est['lado'], m_por_px=replaydata.m_por_px(rp), regioes_opcoes=sorted(set(nome_reg.values())))
    return quadros, verdade


def _perguntas(tipo, v):
    ps = []
    if tipo == 'memoria_tatica':
        ps += [dict(id='vivos', texto='Quantos jogadores estavam vivos (seu time x adversário)?', tipo='vivos'),
               dict(id='relogio', texto=f"Quanto marcava o {'relógio da C4' if v['relogio_tipo'] == 'bomba' else 'relógio do round'}?", tipo='relogio'),
               dict(id='placar', texto='Qual era o placar (seu time-adversário)?', tipo='texto')]
        if v['compra']:
            ps.append(dict(id='compra', texto='Qual era a compra do seu time?', tipo='opcao', opcoes=['pistol', 'eco', 'semi', 'force', 'full']))
        if v['companheiros']:
            ps.append(dict(id='companheiros', texto='Arraste cada companheiro vivo para onde ele estava no fim da janela.', tipo='mapa', rotulos=sorted(v['companheiros'])))
        if v['lado'] == 'TR':
            ps.append(dict(id='c4', texto='Com quem estava a C4 (ou ela já estava plantada)?', tipo='opcao', opcoes=sorted(v['companheiros']) + ['plantada', 'ninguém vivo / no chão']))
    ps += [dict(id='ultimo_contato', texto='Em que região foi o último contato com o adversário?', tipo='opcao', opcoes=v['regioes_opcoes'] + ['nenhum contato']),
           dict(id='regioes_info', texto='Em quais regiões o seu time tinha informação de adversário?', tipo='multi', opcoes=v['regioes_opcoes'])]
    return ps


def _rel_s(txt):
    try:
        a, b = str(txt).strip().split(':')
        return int(a) * 60 + int(b)
    except ValueError:
        return None


def memoria_responder(pasta, corpo):
    ms = _le(pasta, 'memoria.json', [])
    x = next((y for y in ms if y['id'] == corpo.get('id')), None)
    if not x:
        return dict(erro='Exercício não encontrado.')
    if x['estado'] == 'respondida':
        return dict(erro='Já respondido; a resposta original não muda.', resultado=x.get('resultado'))
    v, rsp = x['verdade'], corpo.get('respostas') or {}
    itens = []

    def item(i, ind, ok, detalhe, critico=False, valor=None):
        itens.append(dict(id=i, indicador=ind, acerto=ok, detalhe=detalhe, critico=critico, valor=valor))
    if x['tipo'] == 'memoria_tatica':
        vv = rsp.get('vivos') or []
        if len(vv) == 2:
            item('vivos', 'retencao', [int(vv[0]), int(vv[1])] == list(v['vivos']), f"correto: {v['vivos'][0]} x {v['vivos'][1]}", True)
        rs = _rel_s(rsp.get('relogio'))
        if rs is not None:
            err = abs(rs - v['relogio_s'])
            item('relogio', 'temporal', err <= 5, f"correto: {v['relogio_txt']} (diferença {round(err)} s)", True, round(err, 1))
        if rsp.get('placar'):
            item('placar', 'retencao', str(rsp['placar']).replace(' ', '').replace('x', '-') == str(v['placar']).replace(' ', ''), f"correto: {v['placar']}")
        if v['compra'] and rsp.get('compra'):
            item('compra', 'retencao', rsp['compra'] == v['compra'], f"correto: {v['compra']}")
        comp = rsp.get('companheiros') or {}
        dists = []
        for rot, (cx, cy) in v['companheiros'].items():
            p = comp.get(rot)
            if p and len(p) == 2:
                d = math.hypot(float(p[0]) - cx, float(p[1]) - cy) * v['m_por_px']
                dists.append(d)
                item(f'pos:{rot}', 'espacial', d <= 8, f'{rot}: {round(d, 1)} m da posição real', False, round(d, 1))
        if v['lado'] == 'TR' and rsp.get('c4'):
            certo = v['c4'] or 'ninguém vivo / no chão'
            item('c4', 'atencao', rsp['c4'] == certo, f'correto: {certo}', True)
    if rsp.get('ultimo_contato'):
        certo = v['ultimo_contato'] or 'nenhum contato'
        item('ultimo_contato', 'atencao', rsp['ultimo_contato'] == certo, f'correto: {certo}')
    if 'regioes_info' in rsp:
        a, b = set(rsp.get('regioes_info') or []), set(v['regioes_info'])
        jac = (len(a & b) / len(a | b)) if (a | b) else 1.0
        item('regioes_info', 'atencao', jac >= 0.5, f"corretas: {', '.join(sorted(b)) or 'nenhuma'} (sobreposição {round(100 * jac)}%)", False, round(jac, 2))
    ind = {}
    for nome in ('espacial', 'temporal', 'atencao', 'retencao'):
        xs = [i for i in itens if i['indicador'] == nome]
        ind[nome] = dict(acertos=sum(1 for i in xs if i['acerto']), itens=len(xs)) if xs else None
    crit = [i for i in itens if i['critico']]
    ind['prioridades'] = dict(acertos=sum(1 for i in crit if i['acerto']), itens=len(crit)) if crit else None
    pos = [i['valor'] for i in itens if i['id'].startswith('pos:')]
    if pos:
        ind['espacial']['erro_medio_m'] = round(sum(pos) / len(pos), 1)
    res = dict(itens=itens, indicadores=ind, criterios=dict(posicao='acerto se até 8 m da posição real', relogio='acerto se até 5 s de diferença',
                                                             regioes='acerto se a sobreposição (Jaccard) for de 50% ou mais',
                                                             prioridades='itens críticos: vivos, relógio e C4'),
               aviso='Indicadores objetivos de memória do que esteve na tela. Não avaliam a qualidade de decisões.')
    x.update(estado='respondida', respostas=rsp, resultado=res, respondida=time.strftime('%Y-%m-%dT%H:%M:%S'), tempo_resposta_s=corpo.get('tempo_resposta_s'))
    _grava(pasta, 'memoria.json', ms)
    return dict(resultado=res, verdade={kk: vv for kk, vv in v.items() if kk not in ('m_por_px', 'regioes_opcoes')}, partida=ac._k_atual(x), r=x['r'], t=x['t'])


# ---------------------------------------------------------------- continuação histórica (só depois da resposta)
def continuacao(pasta, partidas, tid, perspectiva='time', passo=0.5):
    """Quadros do corte até o fim do round para o player da revelação. Só existe para tentativa já respondida (e, no round
    completo, já revelado): antes disso o exercício não recebe nada posterior ao corte."""
    t = next((x for x in ac._le(pasta) if x['id'] == tid), None)
    if not t:
        return dict(erro='Tentativa não encontrada.')
    if t['estado'] != 'respondida' or (t.get('grupo') and not t.get('grupo_revelado')):
        return dict(erro='A continuação só fica disponível depois da resposta.')
    k = ac._k_atual(t)
    if k is None:
        return dict(erro='A demo desta tentativa não está mais neste PC.')
    m = ac._modelo(partidas, pasta, k)
    rp = replaydata.carrega(pasta, k)
    rd = next((x for x in (m or {}).get('rounds', []) if x['r'] == t['r']), None)
    if not rd or not rp:
        return dict(erro='Replay indisponível.')
    rot = {v: kk for kk, v in (t.get('rotulos') or {}).items()}
    el = {x['nome']: x['time'] for x in m['elenco']}
    neb = ac._neblina(pasta, k)
    ps = sorted(p for (rr, p) in rp['quadros'] if rr == rd['r'])
    nome = {p: rp['nomes'].get(p, '') for p in ps}
    mortes = {x['vitima']: x['t'] for x in rd['mortes']}
    t0, fim = t['t'], (rd['t_fim'] if rd['t_fim'] is not None else t['t'] + 40)
    esp = perspectiva == 'espectador'
    # killfeed do round inteiro (antes e depois do corte), na ordem: no jogo ele é visível a todos, nas duas perspectivas.
    # Cada quadro diz quantos abates já tinham acontecido até ele (mesma regra dos vivos: t < instante do quadro).
    mortes_ord = sorted(rd['mortes'], key=lambda x: x['t'])
    abates = [dict(t_rel=round(x['t'] - t0, 2), relogio=ac.relogio_em(rd, x['t'])[1], matador=rot.get(x['matador'], 'mundo') if x['matador'] else 'mundo',
                   vitima=rot.get(x['vitima'], '?'), troca=rounds_m.trade_kill(x)) for x in mortes_ord]
    quadros = []
    tt = t0
    while tt <= fim + 1e-6:
        al, ad = [], []
        for p in ps:
            n = nome[p]
            vivo = not (n in mortes and mortes[n] < tt)
            pos = replaydata.posicao_antes(rp, rd['r'], p, tt + 1e-3) if vivo else None
            r0 = rot.get(n, n)
            if el.get(n) == 'meu':
                al.append([r0, round(pos[0], 1) if pos else None, round(pos[1], 1) if pos else None, (pos[3] if pos else 0) if vivo else 0, vivo,
                           replaydata.yaw_antes(rp, rd['r'], p, tt + 1e-3) if vivo else None])
            else:
                if not vivo:
                    ad.append([r0, None, None, 0, False, 'eliminado', None])
                    continue
                if esp:
                    ad.append([r0, round(pos[0], 1) if pos else None, round(pos[1], 1) if pos else None, pos[3] if pos else None, True, 'espectador', None])
                    continue
                ivs = [(a, min(b, tt)) for a, b in neb.get((rd['r'], n), []) if a < tt]
                agora = any(a < tt <= b + 0.26 for a, b in neb.get((rd['r'], n), []))
                if agora and pos:
                    ad.append([r0, round(pos[0], 1), round(pos[1], 1), None, True, 'visto agora', None])
                elif ivs:
                    tv = max(b for a, b in ivs)
                    pv = replaydata.posicao_antes(rp, rd['r'], p, tv + 1e-3)
                    ad.append([r0, round(pv[0], 1) if pv else None, round(pv[1], 1) if pv else None, None, True, 'última posição vista', round(tt - tv, 1)])
                else:
                    ad.append([r0, None, None, None, True, 'desconhecido', None])
        rest, txt, tipo = ac.relogio_em(rd, tt)
        quadros.append(dict(t_rel=round(tt - t0, 2), relogio_txt=txt, relogio_tipo=tipo, vivos=list(ac._vivos_antes(rd, tt)), al=al, ad=ad,
                            n_abates=sum(1 for x in mortes_ord if x['t'] < tt)))
        tt = round(tt + passo, 3)
    marcas = []
    for x in rd['mortes']:
        if x['t'] >= t0:
            marcas.append(dict(t_rel=round(x['t'] - t0, 2), tipo='abate', lado=x['time_vitima'], texto=f"{rot.get(x['matador'], x['matador'] or 'mundo')} eliminou {rot.get(x['vitima'], x['vitima'])}"))
    if rd['plant_t'] is not None and rd['plant_t'] >= t0:
        marcas.append(dict(t_rel=round(rd['plant_t'] - t0, 2), tipo='plant', texto='C4 plantada' + (f" no {rd['site']}" if rd['site'] else ''), x=(rd.get('plant_xy') or [None, None])[0], y=(rd.get('plant_xy') or [None, None])[1]))
    if not esp:
        for n in nome.values():
            if el.get(n) == 'adv':   # equipe desconhecida não é inimiga
                a = sorted(a for a, b in neb.get((rd['r'], n), []) if a >= t0 and a < mortes.get(n, 1e9))
                if a:
                    marcas.append(dict(t_rel=round(a[0] - t0, 2), tipo='info', texto=f"{rot.get(n, n)} visto"))
    marcas.sort(key=lambda x: x['t_rel'])
    return dict(id=tid, perspectiva='espectador' if esp else 'time', radar=rp.get('radar'), lado=rd['lado'], passo=passo, duracao=round(fim - t0, 2), quadros=quadros, marcas=marcas, abates=abates,
                periodos=[dict(nome=n, de=a, ate=b) for a, b, n in ac.PERIODOS], rotulos=t.get('rotulos') or {},
                aviso='Continuação histórica da demo. Na visão do time, adversários aparecem só quando o time os via; na visão do espectador, todas as posições.')


# ---------------------------------------------------------------- painel de evolução
def evolucao(pasta):
    xs = ac._le(pasta)
    resp = [x for x in xs if x['estado'] == 'respondida' and not (x.get('grupo') and not x.get('grupo_revelado'))]
    ms = [m for m in _le(pasta, 'memoria.json', []) if m['estado'] == 'respondida']
    tipos = {}
    for x in resp:
        tp = x.get('tipo', 'primeira')
        tipos[tp] = tipos.get(tp, 0) + 1
    cat = {}
    for x in resp:
        md = x.get('modalidade', 'decisao_rapida')
        cat[md] = cat.get(md, 0) + 1
    for m in ms:
        cat[m['tipo']] = cat.get(m['tipo'], 0) + 1
    tr = [x['resposta'].get('tempo_resposta_s') for x in resp if isinstance(x['resposta'].get('tempo_resposta_s'), (int, float))]
    tempo = sum((x['resposta'].get('tempo_resposta_s') or 0) + (x['resposta'].get('tempo_justificativa_s') or 0) for x in resp) + \
        sum(m.get('exposicao', 0) + (m.get('tempo_resposta_s') or 0) for m in ms)
    conf = [x['resposta'].get('confianca') for x in resp if x['resposta'].get('confianca')]
    por_semana = {}
    for x in resp:
        c = x['resposta'].get('confianca')
        if c:
            sem = datetime.date.fromisoformat(x['respondida'][:10]).isocalendar()
            ch = f'{sem[0]}-S{sem[1]:02d}'
            por_semana.setdefault(ch, []).append(c)
    mudou = sum(1 for x in resp if (x.get('reflexao2') or {}).get('decisao') in ('mudaria_parcial', 'mudaria_total'))
    refl = sum(1 for x in resp if x.get('reflexao2'))
    mem = []
    for m in sorted(ms, key=lambda m: m['respondida']):
        ind = m['resultado']['indicadores']
        mem.append(dict(quando=m['respondida'][:10], exposicao=m['exposicao'], **{k: (v['acertos'], v['itens']) if v else None for k, v in ind.items()}))
    retencao = None
    obj = [i for m in ms for i in m['resultado']['itens'] if i['indicador'] == 'retencao']
    if obj:
        retencao = dict(acertos=sum(1 for i in obj if i['acerto']), itens=len(obj))
    ordem = sorted(cat.items(), key=lambda kv: -kv[1])
    sess = _le(pasta, 'sessoes.json', [])
    rv = revisoes(pasta)
    return dict(total=len(resp) + len(ms), decisoes=len(resp), memoria=len(ms), sessoes=len(sess) + len(_le(pasta, 'guiados.json', [])),
                tempo_treino_min=round(tempo / 60, 1), tempo_medio_resposta_s=round(sum(tr) / len(tr), 1) if tr else None,
                favoritos=sum(1 for x in xs if x.get('favorito')), revisados=tipos.get('revisao', 0),
                confianca_media=round(sum(conf) / len(conf)) if conf else None, confianca_registrada=len(conf),
                confianca_por_semana=[dict(semana=k, media=round(sum(v) / len(v)), n=len(v)) for k, v in sorted(por_semana.items())],
                mudou_apos_reflexao=dict(k=mudou, n=refl), mais_treinadas=[dict(modalidade=MODALIDADES.get(k, 'Round completo guiado' if k == 'round_guiado' else k), n=v) for k, v in ordem[:3]],
                menos_treinadas=[MODALIDADES[k] for k in MODALIDADES if k not in cat and k != 'desafio_aleatorio'][:5],
                por_tipo=dict(primeira=tipos.get('primeira', 0), inedita=tipos.get('inedita', 0), revisao=tipos.get('revisao', 0), semelhante=tipos.get('semelhante', 0)),
                selecao_revela_resultado=sum(1 for x in resp if (x.get('selecao') or {}).get('revela_resultado')),
                retencao_objetiva=retencao, memoria_evolucao=mem[-30:], revisoes_pendentes=rv['pendentes'], por_modalidade=cat,
                ultimo=max([x.get('respondida') or '' for x in resp] + [m.get('respondida') or '' for m in ms] or ['']),
                rating='Em calibração', calibracao='Matriz de calibração (confiança × acerto) indisponível: as decisões ainda não têm avaliação validada. A confiança fica registrada para quando houver.',
                aviso='Revisões ficam separadas e não contam como progresso estratégico. Nenhuma nota é atribuída às decisões.')


# ---------------------------------------------------------------- API
def api(metodo, rota, q, corpo, partidas, pasta):
    corpo = corpo or {}
    if rota == 'academy2/opcoes':
        return dict(modalidades=MODALIDADES, selecoes=SELECOES, reflexao=REFLEXAO_OPCOES, exposicoes=EXPOSICOES, intervalos=INTERVALOS,
                    pendentes=revisoes(pasta)['pendentes'])
    if rota == 'academy2/nova' and metodo == 'POST':
        return nova(pasta, partidas, corpo)
    if rota == 'academy2/responder' and metodo == 'POST':
        res = ac.responder(pasta, partidas, corpo)
        concluir_revisao(pasta, corpo.get('id'))
        return res
    if rota == 'academy2/refletir' and metodo == 'POST':
        out = refletir(pasta, corpo)
        if out.get('ok'):
            reiniciar_revisao_por_reflexao(pasta, corpo.get('id'), corpo.get('decisao'))
        return out
    if rota == 'academy2/biblioteca':
        return dict(itens=biblioteca(pasta), opcoes=REFLEXAO_OPCOES)
    if rota == 'academy2/revisoes':
        return revisoes(pasta)
    if rota == 'academy2/revisao/incluir' and metodo == 'POST':
        return incluir_revisao(pasta, corpo.get('id'))
    if rota == 'academy2/revisao/remover' and metodo == 'POST':
        rv = _le(pasta, 'revisoes.json', [])
        for x in rv:
            if x['id'] == corpo.get('id'):
                x['ativa'] = False
        _grava(pasta, 'revisoes.json', rv)
        return dict(ok=True)
    if rota == 'academy2/revisao/iniciar' and metodo == 'POST':
        return iniciar_revisao(pasta, partidas, corpo)
    if rota == 'academy2/guiado/iniciar' and metodo == 'POST':
        return guiado_iniciar(pasta, partidas, corpo)
    if rota == 'academy2/guiado/responder' and metodo == 'POST':
        return guiado_responder(pasta, partidas, corpo)
    if rota == 'academy2/memoria/iniciar' and metodo == 'POST':
        return memoria_iniciar(pasta, partidas, corpo)
    if rota == 'academy2/memoria/responder' and metodo == 'POST':
        return memoria_responder(pasta, corpo)
    if rota == 'academy2/continuacao':
        g = lambda n: ((q.get(n) or [''])[0] if isinstance(q.get(n), list) else q.get(n)) or ''  # noqa: E731
        return continuacao(pasta, partidas, g('id'), g('perspectiva') or 'time')
    if rota == 'academy2/coach':
        from . import coach
        g = lambda n: ((q.get(n) or [''])[0] if isinstance(q.get(n), list) else q.get(n)) or ''  # noqa: E731
        return coach.analisar(pasta, partidas, g('id'))
    if rota == 'academy2/evolucao':
        return evolucao(pasta)
    if rota == 'academy2/de_replay' and metodo == 'POST':   # salvar um instante do Replay como exercício
        try:
            k, r, t = int(corpo['partida']), int(corpo['r']), round(float(corpo['t']), 1)
        except (KeyError, TypeError, ValueError):
            return dict(erro='Informe partida, round e instante.')
        out = ac.criar(pasta, partidas, k, r, t, 'manual', 0, dict(modalidade='analise_profunda', tipo=_tipo(pasta, k, r), estrategia=str(corpo.get('estrategia') or '')[:40] or None,
                                                                    selecao=dict(metodo='replay', pedido='replay', resultado='visto', revela_resultado=True, origem='Replay')))
        if out.get('erro'):
            return out
        return dict(ok=True, id=out['id'], aviso='Exercício salvo. Como você escolheu o instante assistindo ao Replay, ele fica marcado como "resultado conhecido" no painel.')
    if rota == 'academy2/estrategia' and metodo == 'POST':   # vincula exercício a estratégia do Playbook
        xs = ac._le(pasta)
        for x in xs:
            if x['id'] == corpo.get('id'):
                x['estrategia'] = str(corpo.get('estrategia') or '')[:40] or None
        ac._grava(pasta, xs)
        return dict(ok=True)
    return dict(erro=f'rota desconhecida: {rota}')
