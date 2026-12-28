"""Regra única de troca (trade) do programa.

Uma eliminação Q (A mata V) é TRADE KILL quando vinga uma morte anterior X do mesmo round em que:
- X foi uma eliminação válida de um colega de A por um adversário (não suicídio, não team kill);
- o matador de X é exatamente V (mesma identidade);
- a vítima de X é do time de A no round;
- 0 <= t(Q) - t(X) <= janela (padrão 5 s), em aritmética exata (ver `_exato`); mortes no mesmo instante valem se X
  veio antes na ordem dos eventos;
- X ainda não tinha sido vingada.
Se Q puder vingar várias mortes (V matou dois colegas de A), vinga só a MAIS RECENTE — a mesma regra do placar.
Essa morte X é a TRADE DEATH (morte trocada). Assim cada trade kill corresponde a exatamente uma trade death e as
duas contagens não se duplicam. As outras mortes do mesmo matador ficam como "mortes vingadas sem par" (contagem
separada, informativa).

Ficam fora: suicídio/morte pelo mundo, team kill, morte com vítima ou matador desconhecido ou ambíguo, eventos
duplicados (mesmo round, segundo, matador e vítima), mortes inválidas ou depois do fim do round (filtradas antes).

Identidades: qualquer valor não vazio vale, inclusive 0 (índice ou código numérico legítimo). Matador, vítima ou time
vazio (None, texto em branco ou NaN) = 'desconhecido' e não pareia; os times podem ser números ou rótulos ('meu'/'adv').
'mundo' só quando a fonte o indica (m['mundo'] is True), mesmo se a fonte gravar matador = vítima; 'suicidio' quando
matador e vítima são a mesma identidade sem essa evidência. Tempo inválido (não numérico, NaN, infinito): a morte fica
na lista, não é deduplicada nem pareada e não interrompe as demais.

Relações (contrato canônico da P2): cada eliminação recebe duas relações independentes, para que uma eliminação que é
ao mesmo tempo trade kill e trade death (cadeia) guarde as duas:
- `vinga`: esta eliminação como TRADE KILL — a morte vingada (índice, identidade do evento se a fonte a der), o
  intervalo exato e a autoria;
- `vingada_por`: esta eliminação como TRADE DEATH — a eliminação que a vingou, o mesmo intervalo e a autoria.
`autor_relacao` = 'colega' quando quem vinga é um colega vivo da vítima; 'propria_vitima' na auto-vingança póstuma (a
própria vítima elimina o matador depois de morta, por granada ou fogo); 'colega_ja_morto' quando quem vinga é um
colega que já tinha morrido antes neste round (abate póstumo). `postumo` diz se o autor já estava morto: True só
com morte anterior comprovada; None quando a evidência é incerta (identidade ambígua, tempo inválido ou ordem não
comprovada, listados em `postumo_incerto`); False sem morte anterior. `apoio_colega` é True só para colega vivo
comprovado, None quando a autoria póstuma é incerta e False nos demais: as póstumas continuam troca estatística (placar, totais), mas nunca
são apoio tático de colega. Proveniência da ordem no mesmo instante: 'mesmo tick' só quando a fonte dá o tick; sem
tick, 'mesmo tempo registrado' (o tempo pode estar arredondado) e a ordem é a da lista. `par`/`dt` continuam como antes (compatibilidade até a migração dos consumidores):
numa cadeia eles guardam só a relação de trade death.
"""
import math
from decimal import Decimal

JANELA_PADRAO = 5.0
# janela estatística: fixa, a mesma em todas as telas (D1). A janela configurável do IGL vale só para o estudo de
# sensibilidade (igl/analise.trades → impacto), nunca para os indicadores.
JANELA_ESTATISTICA = JANELA_PADRAO
JANELAS = (1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0)
JANELAS_ESTUDO = (3.0, 5.0, 7.0)  # registradas sempre no estudo, além das demais e da configurada


def _vazia(x):
    if x is None:
        return True
    if isinstance(x, str):
        return not x.strip()
    if isinstance(x, float):
        return math.isnan(x)
    return False


def _exato(x):
    """Tempo (s) como Decimal exato, ou None se não for um número finito.

    `repr(float)` é a menor escrita decimal que identifica o float, então devolve o valor da fonte: centésimos
    (12.3 → 12.3), milésimos (5.001 → 5.001) e ticks/64 (0.015625, exatos em binário). Assim 12,3 − 7,3 dá 5 e não
    5,000000000000001, e nenhum tempo mais preciso é arredondado para dentro da janela."""
    try:
        f = float(x)
    except (TypeError, ValueError):
        return None
    if not math.isfinite(f):
        return None
    return Decimal(repr(f))


def tipo(m):
    a, v, ta, tv = m.get('a'), m.get('v'), m.get('ta'), m.get('tv')
    if m.get('ambigua'):
        return 'desconhecido'
    if m.get('mundo') is True:
        return 'mundo'           # evidência explícita da fonte (o parser grava a queda como matador = vítima)
    if _vazia(a) or _vazia(v):
        return 'desconhecido'    # identidade ausente (0 é válido): não permite parear
    if a == v:
        return 'suicidio'
    if _vazia(ta) or _vazia(tv):
        return 'desconhecido'    # time ausente/NaN; rótulos simbólicos ('meu'/'adv') continuam válidos
    if ta == tv:
        return 'team_kill'
    return 'inimigo'


def sem_duplicadas(mortes, tempo_marcado=False):
    """Remove a repetição do mesmo evento (mesmo tempo, matador e vítima). Tempo inválido: não há como saber se é a
    mesma morte; fica (sem pareamento, ver classifica). Com `tempo_marcado`, a linha marcada `tempo_invalido` também
    fica, mesmo que o tempo gravado nela seja o 0 artificial: o horário artificial não prova que é o mesmo evento
    (camada verificável). Sem ele, a deduplicação histórica fica como sempre foi."""
    vistos, out = set(), []
    for i, m in enumerate(mortes):
        tx = _exato(m.get('t'))
        ch = ('?', i) if tx is None or (tempo_marcado and m.get('tempo_invalido')) else (round(float(tx), 2), m.get('a'), m.get('v'))
        if ch in vistos:
            continue
        vistos.add(ch)
        out.append(m)
    return out


def _ordinal(v):
    """Tick ou sequência da fonte como inteiro exato; None se ausente ou inválido (booleano, texto, NaN, fração). Um
    valor inválido nunca comprova ordem."""
    if v is None or isinstance(v, bool):
        return None
    try:
        f = float(v) if isinstance(v, (int, float)) else None
    except (TypeError, ValueError):
        return None
    return int(f) if f is not None and math.isfinite(f) and f.is_integer() else None


def _ordem(q, x, d):
    """Proveniência da ordem entre a morte vingada e a troca: no mesmo instante, a ordem vem da sequência dos eventos."""
    if d:
        return 'tempo'
    tq, tx = _ordinal(q.get('tick')), _ordinal(x.get('tick'))
    if tq is not None and tx is not None and tq == tx:
        return 'mesmo tick, ordem dos eventos'
    # só o tempo registrado (pode estar arredondado): a ordem é a da lista, não sustentada por tick
    return 'mesmo tempo registrado, ordem dos eventos sem tick'


def _ordem_fonte(x, q):
    """Ordem entre dois eventos com o mesmo tempo registrado, só se a fonte a sustentar: 'antes' / 'depois' (x em relação
    a q) pelo tick e, no mesmo tick, pela sequência; None quando não há tick (ou sequência, no mesmo tick)."""
    to, ti = _ordinal(x.get('tick')), _ordinal(q.get('tick'))
    if to is None or ti is None:
        return None
    if to != ti:
        return 'antes' if to < ti else 'depois'
    so, si = _ordinal(x.get('seq')), _ordinal(q.get('seq'))
    if so is None or si is None or so == si:
        return None
    return 'antes' if so < si else 'depois'


def _morto_antes(ms, tx, i):
    """O autor da eliminação i já estava morto? True só com uma morte dele comprovadamente anterior (identidade não
    ambígua, tempo válido e menor, ou o mesmo tempo com a ordem sustentada pela fonte: tick e, no mesmo tick,
    sequência). None quando há uma morte dele que pode ter sido anterior sem prova: identidade ambígua, tempo inválido
    (`tempo_invalido` marca um tempo que o chamador substituiu para manter o pareamento) ou o mesmo tempo registrado
    sem ordem comprovada, em qualquer posição da lista (a ordem da lista não é prova). Só uma morte comprovadamente
    posterior (depois na lista, os dois tempos válidos e o dela maior) é ignorada, mesmo de identidade ambígua.
    False quando não há morte dele que possa ter sido anterior. Devolve (valor, motivos da incerteza)."""
    q = ms[i]
    ok, incertos = False, []
    for o, x in enumerate(ms):
        if o == i or _vazia(x.get('v')) or x['v'] != q['a']:
            continue
        if (o > i and tx[o] is not None and tx[i] is not None and not x.get('tempo_invalido') and not q.get('tempo_invalido')
                and tx[o] > tx[i]):
            continue   # comprovadamente posterior (os dois tempos válidos): nunca torna a autoria incerta
        if x.get('ambigua'):
            incertos.append('identidade ambígua')
        elif tx[o] is None or tx[i] is None or x.get('tempo_invalido') or q.get('tempo_invalido'):
            incertos.append('tempo inválido')
        elif tx[o] < tx[i]:
            ok = True
        elif tx[o] == tx[i]:
            ordem = _ordem_fonte(x, q)
            if ordem == 'antes':
                ok = True
            elif ordem is None:
                incertos.append('ordem não comprovada')
        elif o < i:
            incertos.append('ordem não comprovada')  # na lista antes da troca, mas com tempo maior: fonte inconsistente
    if ok:
        return True, []
    return (None, sorted(set(incertos))) if incertos else (False, [])


def classifica(mortes, janela=JANELA_PADRAO, tempo_marcado=False):
    """`mortes`: um round, em ordem dos eventos; cada uma dict(t, a, v, ta, tv) com identidades já resolvidas
    (opcionais: `id`, identidade estável do evento, e `tick`).
    Acrescenta em cada uma: tipo, trade_kill, trade_death, par (índice da outra ponta), dt (s), vingada_sem_par e as
    relações independentes `vinga` e `vingada_por` (ver o topo do módulo). `tempo_marcado`: ver sem_duplicadas."""
    ms = sem_duplicadas(mortes, tempo_marcado)
    for m in ms:
        m['tipo'] = tipo(m)
        m['trade_kill'] = m['trade_death'] = m['vingada_sem_par'] = False
        m['par'] = m['dt'] = None
        m['vinga'] = m['vingada_por'] = None
    jan = _exato(janela)
    tx = [_exato(m.get('t')) for m in ms]
    for i, q in enumerate(ms):
        if q['tipo'] != 'inimigo' or tx[i] is None:
            continue
        tq = tx[i]
        cand = [j for j in range(i) if ms[j]['tipo'] == 'inimigo' and ms[j]['a'] == q['v'] and ms[j]['tv'] == q['ta']
                and tx[j] is not None and 0 <= tq - tx[j] <= jan]
        livres = [j for j in cand if not ms[j]['trade_death']]
        if livres:
            j = max(livres, key=lambda j: (tx[j], j))
            ms[j]['trade_death'], ms[j]['par'], ms[j]['dt'] = True, i, round(float(tq - tx[j]), 2)
            q['trade_kill'], q['par'], q['dt'] = True, j, ms[j]['dt']
            d = tq - tx[j]
            # póstumo: quem vinga já tinha morrido antes neste round (granada/fogo); nunca é apoio tático de colega.
            # Sem evidência confiável da morte anterior, fica desconhecido (None), sem mudar o pareamento.
            postumo, motivos = _morto_antes(ms, tx, i)
            rel = 'propria_vitima' if q['a'] == ms[j]['v'] else ('colega_ja_morto' if postumo else 'colega')
            apoio = (postumo is False) if rel == 'colega' and postumo is not None else (None if rel == 'colega' else False)
            prov = dict(regra='estat.trocas.classifica', janela=float(jan), ordem=_ordem(q, ms[j], d))
            q['vinga'] = dict(indice=j, evento=ms[j].get('id'), dt=float(d), vitima=ms[j]['v'], matador=ms[j]['a'],
                              autor=q['a'], autor_relacao=rel, postumo=postumo, postumo_incerto=motivos, apoio_colega=apoio,
                              proveniencia=dict(prov))
            ms[j]['vingada_por'] = dict(indice=i, evento=q.get('id'), dt=float(d), autor=q['a'], autor_relacao=rel,
                                        postumo=postumo, postumo_incerto=motivos, apoio_colega=apoio, proveniencia=dict(prov))
            for o in livres:
                if o != j:
                    ms[o]['vingada_sem_par'] = True
    return ms


# ---------------------------------------------------------------------------------------------------------------
# Confiabilidade (P2 etapas 3.1 e 3.2): duas camadas, sempre separadas.
#   * Estatística histórica — `classifica` (trade_kill/trade_death/vingada_sem_par, par, vinga/vingada_por), calculada na
#     ordem da lista e com o que a fonte registra. É a referência dos totais (placar, IGL, P1) e não muda.
#   * Evidência verificável — `verificavel`: o que vale em TODO "mundo" compatível com a fonte. Um mundo fixa o que a
#     exportação não registra: a ordem dos eventos no mesmo tempo registrado (sem tick, qualquer ordem; com tick, a do
#     tick e, no mesmo tick, a da sequência), a equipe de quem não tem equipe reconhecida, a identidade ausente ou
#     ambígua (matador, vítima) e o tempo inválido. A regra é a mesma (`classifica`), aplicada a cada mundo; um fato é
#     comprovado quando é o mesmo em todos os mundos, sem depender do pareamento histórico.
# Estados de cada morte: 'trocada' | 'vingada_sem_par' | 'nao_trocada' | 'nao_aplicavel' (team kill, suicídio, mundo
# com evidência explícita) | 'indeterminado' (motivos em `motivos`). Para cada abate: troca comprovada, indeterminada ou
# comprovadamente não troca; e as relações verificáveis (morte vingada, evento de resposta, autoria) quando únicas.
# É o contrato compartilhado: a Central, o KAST e os demais consumidores leem daqui, sem regras paralelas.
ESTADOS_VERIFICAVEIS = ('trocada', 'vingada_sem_par', 'nao_trocada', 'indeterminado', 'nao_aplicavel')
LIMITE_MUNDOS = 4000   # aplicações da regra por round; acima disso, tudo que depende do desconhecido fica indeterminado
_CAMPOS_CLASSIFICA = ('tipo', 'trade_kill', 'trade_death', 'vingada_sem_par', 'par', 'dt', 'vinga', 'vingada_por')
_MUNDO = '\x00mundo'


def _estado_estatistico(m):
    return 'trocada' if m['trade_death'] else ('vingada_sem_par' if m['vingada_sem_par'] else 'nao_trocada')


def _motivo_desconhecido(m):
    if m.get('ambigua'):
        return 'identidade ambígua'
    if _vazia(m.get('a')):
        return 'matador ausente'
    if _vazia(m.get('v')):
        return 'vítima ausente'
    if m.get('tempo_invalido'):
        return 'tempo inválido'
    return 'equipe desconhecida'


def _estado_no_mundo(m):
    return _estado_estatistico(m) if m['tipo'] == 'inimigo' else ('nao_aplicavel' if m['tipo'] in ('team_kill', 'suicidio', 'mundo') else 'desconhecido')


def _grupos_mesmo_tempo(ms, tx):
    """Grupos (≥ 2 eventos) no mesmo tempo registrado, com as ordens que a fonte admite para cada um:
    sem tick em algum evento, qualquer ordem; com tick, a ordem do tick e, no mesmo tick, a da sequência (sem sequência
    distinta, qualquer ordem entre eles). Eventos com tempo inválido ficam de fora (tratados à parte).
    Devolve [(posições do grupo na lista, nº de ordens, gerador de ordens)]."""
    import itertools
    grupos = {}
    for i, m in enumerate(ms):
        if tx[i] is not None and not m.get('tempo_invalido'):
            grupos.setdefault(tx[i], []).append(i)
    out = []
    for g in grupos.values():
        if len(g) < 2:
            continue
        tk_ = {i: _ordinal(ms[i].get('tick')) for i in g}
        if any(v is None for v in tk_.values()):
            partes = [g]
        else:
            por_tick = {}
            for i in g:
                por_tick.setdefault(tk_[i], []).append(i)
            partes = []
            for tk in sorted(por_tick):
                h = por_tick[tk]
                sq = {i: _ordinal(ms[i].get('seq')) for i in h}
                if len(h) == 1 or (all(x is not None for x in sq.values()) and len(set(sq.values())) == len(h)):
                    partes.append([tuple(sorted(h, key=lambda i: sq[i]))])
                else:
                    partes.append(h)
        n = 1
        for p in partes:
            n *= 1 if isinstance(p[0], tuple) else math.factorial(len(p))

        def gera(partes=partes):
            opc = [p if isinstance(p[0], tuple) else list(itertools.permutations(p)) for p in partes]
            for combo in itertools.product(*opc):
                yield sum(combo, ())
        out.append((g, n, gera))
    return out


def _dimensoes(base, contexto, janela):
    """O que a fonte não registra neste round, como dimensões de mundos:
    [(motivo, opções, aplica(linhas, opção), índices das linhas envolvidas)].
    A ambiguidade é por lado da linha (`amb_a`/`amb_v`): o outro lado continua conhecido."""
    ctx = contexto or {}
    equipes = dict(ctx.get('equipes') or {})
    for m in base:   # sem contexto (uso direto da regra): equipes vistas nas próprias linhas
        for q, tq in (('a', 'ta'), ('v', 'tv')):
            if not _vazia(m.get(q)) and not m[f'amb_{q}'] and not _vazia(m.get(tq)):
                equipes.setdefault(m[q], m[tq])
    rotulos = sorted({e for e in equipes.values() if not _vazia(e)} | set(ctx.get('rotulos') or ()))
    while len(rotulos) < 2:
        rotulos.append(f'\x00equipe{len(rotulos)}')
    # candidatos a uma identidade ausente: os do elenco e TODA identidade observada nos eventos do round (inclusive fora
    # do elenco), sem presumir equipe — a de quem não tem equipe reconhecida segue aberta (opções por rótulo)
    vistos = sorted({m[q] for m in base for q in ('a', 'v') if not _vazia(m.get(q)) and not m[f'amb_{q}']})
    cand = list(ctx.get('candidatos') or ())
    cand += [sid for sid in vistos if sid not in set(cand)]
    # uma identidade ausente também pode ser alguém fora do placar: um "outro" de cada equipe, distinto de todos
    for r in rotulos:
        equipes[f'\x00outro:{r}'] = r
        cand.append(f'\x00outro:{r}')
    homon = ctx.get('homonimos') or {}
    dims = []

    def opcoes_id(lista):
        out = []
        for sid in lista:
            e = equipes.get(sid)
            out += [(sid, e)] if not _vazia(e) else [(sid, r) for r in rotulos]
        return out

    # equipe desconhecida de identidade conhecida (em qualquer linha, inclusive com o outro lado ambíguo)
    sem_eq = sorted({m[q] for m in base for q, tq in (('a', 'ta'), ('v', 'tv')) if not m.get('_so_autoria')
                     and not _vazia(m.get(q)) and not m[f'amb_{q}'] and _vazia(m.get(tq)) and _vazia(equipes.get(m[q]))})
    for sid in sem_eq:
        def ap(ms, eq, sid=sid):
            for m in ms:
                if m.get('a') == sid and not m['amb_a']:
                    m['ta'] = eq
                if m.get('v') == sid and not m['amb_v']:
                    m['tv'] = eq
        dims.append(('equipe desconhecida', list(rotulos), ap, {m['_i'] for m in base if sid in (m.get('a'), m.get('v'))}))
    # identidade ausente ou ambígua
    for m in base:
        i = m['_i']
        if m.get('_so_autoria'):
            continue
        for q, tq, mot in (('a', 'ta', 'matador ausente'), ('v', 'tv', 'vítima ausente')):
            if q == 'a' and m.get('mundo') is True:
                continue
            if m[f'amb_{q}'] and not _vazia(m.get(q)) and m.get(q) in homon:
                opc, motivo = opcoes_id(homon[m[q]]), 'identidade ambígua'
            elif m[f'amb_{q}']:
                opc, motivo = opcoes_id(cand), 'identidade ambígua'   # homônimos desconhecidos: qualquer candidato
            elif _vazia(m.get(q)):
                opc, motivo = opcoes_id(cand) + ([(_MUNDO, None)] if q == 'a' else []), mot
            else:
                continue

            def ap(ms, o, i=i, q=q, tq=tq):
                x = next(x for x in ms if x['_i'] == i)
                if o[0] == _MUNDO:
                    x['a'], x['mundo'] = '', True
                else:
                    x[q], x[tq] = o
                x[f'amb_{q}'] = False
                x['ambigua'] = x['amb_a'] or x['amb_v']
            dims.append((motivo, opc, ap, {i}))
    # tempo inválido: posições equivalentes em relação aos tempos válidos e às fronteiras da janela
    validos = sorted({_exato(m.get('t')) for m in base if not m.get('tempo_invalido') and _exato(m.get('t')) is not None})
    jan = _exato(janela)
    pontos = sorted(set(validos) | {t + jan for t in validos} | {t - jan for t in validos}) or [Decimal(0)]
    meios = [(x + y) / 2 for x, y in zip(pontos, pontos[1:])]
    cands = sorted(set(pontos) | set(meios) | {pontos[0] - 1, pontos[-1] + 1})
    for m in base:
        if m.get('tempo_invalido') or _exato(m.get('t')) is None:
            def ap(ms, t, i=m['_i']):
                x = next(x for x in ms if x['_i'] == i)
                x['t'], x['tempo_invalido'] = float(t), False
            dims.append(('tempo inválido', cands, ap, {m['_i']}))
    return dims


def _mundos(base, janela, dims):
    """Aplica a regra em cada mundo. Devolve (resultados, completo): resultados = [(atribuição, ordem, classificação
    por índice original, empates só entre tempos registrados)], com a atribuição = índice da opção de cada dimensão."""
    import itertools
    total = 1
    for _m, opc, _a, _l in dims:
        total *= max(1, len(opc))
        if total > LIMITE_MUNDOS:
            return [], False
    res, runs = [], 0
    inval = {m['_i']: bool(m.get('tempo_invalido') or _exato(m.get('t')) is None) for m in base}
    for atr in itertools.product(*[range(len(opc)) for _m, opc, _a, _l in dims]):
        ms = [dict(m) for m in base]
        for (_m, opc, ap, _l), k in zip(dims, atr):
            ap(ms, opc[k])
        ms.sort(key=lambda m: (_exato(m.get('t')) if _exato(m.get('t')) is not None else Decimal(0)))
        tx = [_exato(m.get('t')) for m in ms]
        grupos = _grupos_mesmo_tempo(ms, tx)
        # empate só entre tempos registrados: a variação vem da ordem; com um tempo atribuído, vem do tempo inválido
        puros = all(not inval[ms[idx]['_i']] for g, _n, _g in grupos for idx in g)
        n_ord = 1
        for _g, n, _gen in grupos:
            n_ord *= n
        runs += n_ord
        if runs > LIMITE_MUNDOS:
            return [], False
        for oi, combo in enumerate(itertools.product(*[list(g()) for _, _n, g in grupos]) if grupos else [()]):
            ordem = list(range(len(ms)))
            for (pos, _n, _g), arr in zip(grupos, combo):
                for slot, idx in zip(sorted(pos), arr):
                    ordem[slot] = idx
            cl = classifica([dict(ms[k]) for k in ordem], janela)
            por = {}
            for m in cl:
                vp, vg = m['vingada_por'], m['vinga']
                por[m['_i']] = dict(estado=_estado_no_mundo(m), trade_kill=bool(m['trade_kill']) and m['tipo'] == 'inimigo',
                                    vinga=cl[vg['indice']]['_i'] if vg else None,
                                    vingada_por=cl[vp['indice']]['_i'] if vp else None,
                                    autor_relacao=vp['autor_relacao'] if vp else None, postumo=vp['postumo'] if vp else None,
                                    abate_do_matador=next((q['_i'] for q in cl if q['trade_kill'] and q['tipo'] == 'inimigo' and q['v'] == m['a']
                                                           and m['tipo'] == 'inimigo'), None))
            for m in base:   # linha que, neste mundo, vira duplicata de outra: desconhecida
                por.setdefault(m['_i'], dict(estado='desconhecido', trade_kill=False, vinga=None, vingada_por=None, autor_relacao=None,
                                             postumo=None, abate_do_matador=None))
            res.append((atr, oi, por, puros))
    return res, True


def _unico(vals):
    vals = set(vals)
    return next(iter(vals)) if len(vals) == 1 else None


def verificavel(cl, janela=JANELA_PADRAO, contexto=None):
    """Evidência verificável de cada eliminação já classificada por `classifica` (mesma lista, sem alterar nada dela).
    Devolve uma lista paralela a `cl` de dict:
      estado, estatistico, motivos — estado verificável da MORTE (ver ESTADOS_VERIFICAVEIS) e a marca histórica;
      troca_kill — o ABATE é troca em todo mundo ('comprovada'), em algum ('indeterminada') ou em nenhum (None),
                   independentemente de qual morte ele vingou;
      vinga — índice da morte vingada, se o abate é troca comprovada e a morte é a mesma em todo mundo;
      vingada_por — se a morte é comprovadamente trocada e o abate de resposta é o mesmo em todo mundo:
                    dict(indice, autor_relacao, postumo); postumo None quando não é o mesmo em todo mundo;
      sem_par — se a morte é comprovadamente vingada sem par: dict(indice do abate de resposta, pareada_com) quando únicos.
    `contexto` (opcional, montado por correcoes.corrige_troca): equipes por identidade, rótulos, candidatos a uma
    identidade ausente e homônimos de cada nome ambíguo. Sem ele, usa o que as próprias linhas mostram.

    Se o round inteiro passa de LIMITE_MUNDOS, cada eliminação é avaliada só com a vizinhança que a regra pode
    alcançar (eventos a até uma janela dela, com as mortes dos autores e os de tempo inválido); se nem assim cabe, só
    ela fica indeterminada."""
    base = []
    for i, m in enumerate(cl):
        x = dict({k: v for k, v in m.items() if k not in _CAMPOS_CLASSIFICA}, _i=i)
        if 'amb_a' not in x or 'amb_v' not in x:   # sem a indicação do lado: os dois lados são ambíguos
            x['amb_a'] = x['amb_v'] = bool(x.get('ambigua'))
        x['ambigua'] = bool(x['amb_a'] or x['amb_v'])
        base.append(x)
    dims = _dimensoes(base, contexto, janela)
    res, completo = _mundos(base, janela, dims)
    if completo:
        return [_resultado(i, cl, res, dims) for i in range(len(cl))]
    out = []
    for i in range(len(cl)):
        sub = _vizinhanca(base, i, janela)
        sb = [dict(m) for m in sub]
        dims_i = _dimensoes(sb, contexto, janela)
        res_i, ok = _mundos(sb, janela, dims_i)
        if ok:
            r = _resultado(i, cl, res_i, dims_i)
            # autoria póstuma: uma morte de vítima ausente/ambígua fora da vizinhança pode ser a do autor, e um autor
            # ausente/ambíguo pode ser qualquer um — sem essas mortes nos mundos, a autoria não é comprovada
            if r['vingada_por']:
                q = base[r['vingada_por']['indice']]
                tq = None if q.get('tempo_invalido') else _exato(q.get('t'))
                dentro = {m['_i'] for m in sub if not m.get('_so_autoria')}

                def pode_ser_antes(m):   # comprovadamente posterior ao abate de resposta não importa à autoria
                    tm = None if m.get('tempo_invalido') else _exato(m.get('t'))
                    return tq is None or tm is None or tm <= tq
                if (_vazia(q.get('a')) or q['amb_a']
                        or any((_vazia(m.get('v')) or m['amb_v']) and pode_ser_antes(m) for m in base if m['_i'] not in dentro)):
                    r['vingada_por'] = dict(r['vingada_por'], autor_relacao=None, postumo=None)
            out.append(r)
        else:
            d = cl[i]
            out.append(dict(estado='nao_aplicavel' if d['tipo'] in ('team_kill', 'suicidio', 'mundo') else 'indeterminado',
                            estatistico=_estado_estatistico(d), motivos=sorted({mo for mo, _o, _a, _l in dims_i} | {'ordem não comprovada'}
                                                                               if _grupos_mesmo_tempo(sb, [_exato(m.get('t')) for m in sb]) else
                                                                               {mo for mo, _o, _a, _l in dims_i}),
                            troca_kill='indeterminada' if d['tipo'] in ('inimigo', 'desconhecido') else None, vinga=None, vingada_por=None, sem_par=None))
    return out


def _vizinhanca(base, i, janela):
    """Eventos que a regra pode ligar à eliminação i: tempo válido a até uma janela dela (trocas, disputas pelo par),
    tempo inválido (podem estar em qualquer lugar) e as mortes dos autores desses eventos (autoria póstuma)."""
    jan = _exato(janela)
    ti = _exato(base[i].get('t'))
    inval = lambda m: m.get('tempo_invalido') or _exato(m.get('t')) is None   # noqa: E731
    if inval(base[i]):
        sub = list(base)
    else:
        sub = [m for m in base if inval(m) or abs(_exato(m.get('t')) - ti) <= 2 * jan]
    autores = {m.get('a') for m in sub}
    ids_ = {m['_i'] for m in sub}
    # mortes dos autores fora da vizinhança: só servem à autoria póstuma (importa o tempo, não quem matou)
    sub += [dict(m, _so_autoria=True) for m in base if m['_i'] not in ids_ and m.get('v') in autores]
    return sorted(sub, key=lambda m: m['_i'])


def _resultado(i, cl, res, dims):
    d = cl[i]
    est = _estado_estatistico(d)
    r = dict(estado=None, estatistico=est, motivos=[], troca_kill=None, vinga=None, vingada_por=None, sem_par=None)
    vs = [p[i] for _a, _o, p, _pu in res]
    estado = _unico(v['estado'] for v in vs)
    if estado == 'desconhecido':
        estado = None
    mot = set()
    mortes = {}
    for m in cl:
        if not _vazia(m.get('v')) and not m.get('ambigua'):
            mortes[m['v']] = mortes.get(m['v'], 0) + 1
    if d['tipo'] == 'inimigo' and (mortes.get(d.get('a'), 0) > 1 or mortes.get(d['v'], 0) > 1):
        mot.add('morte duplicada')
    if estado is None or mot:
        mot |= _motivos(i, res, dims, d, cl)
        estado = 'indeterminado'
    r.update(estado=estado, motivos=sorted(mot))
    tks = {v['trade_kill'] for v in vs}
    r['troca_kill'] = 'comprovada' if tks == {True} else ('indeterminada' if True in tks else None)
    if r['troca_kill'] == 'comprovada':
        r['vinga'] = _unico(v['vinga'] for v in vs)
    if estado == 'trocada':
        tk = _unico(v['vingada_por'] for v in vs)
        if tk is not None:
            pos = {v['postumo'] for v in vs}
            r['vingada_por'] = dict(indice=tk, autor_relacao=_unico(v['autor_relacao'] for v in vs),
                                    postumo=_unico(pos) if None not in pos else None)
    elif estado == 'vingada_sem_par':
        ab = _unico(v['abate_do_matador'] for v in vs)
        if ab is not None:
            r['sem_par'] = dict(indice=ab, pareada_com=_unico(p[ab]['vinga'] for _a, _o, p, _pu in res))
    return r


def _motivos(i, res, dims, d, cl):
    """Que parte do desconhecido muda o estado da morte i: comparando mundos que diferem só nessa parte."""
    mot = set()
    por_atr = {}
    for atr, oi, p, puros in res:
        if puros:
            por_atr.setdefault(atr, set()).add(p[i]['estado'])
    if any(len(v) > 1 for v in por_atr.values()):
        mot.add('ordem não comprovada')
    for k, (motivo, _o, _a, _l) in enumerate(dims):
        grupos = {}
        for atr, oi, p, _pu in res:
            if oi == 0:   # mesma ordem de referência: só esta dimensão muda
                grupos.setdefault(atr[:k] + atr[k + 1:], set()).add(p[i]['estado'])
        if any(len(v) > 1 for v in grupos.values()):
            mot.add(motivo)
    if not mot and all(p[i]['estado'] == 'desconhecido' for _a, _o, p, _pu in res):
        mot.add(_motivo_desconhecido(d))   # desconhecida em todo mundo: o motivo é a própria linha
    if not mot:
        # só a combinação muda o resultado: os motivos das linhas que a regra pode ligar a esta
        perto = {m['_i'] for m in _vizinhanca([dict(x, _i=n) for n, x in enumerate(cl)], i, JANELA_PADRAO)}
        mot |= {motivo for motivo, _o, _a, lin in dims if lin & perto} or {motivo for motivo, _o, _a, _l in dims}
        if len({oi for _a, oi, _p, _pu in res}) > 1:
            mot.add('ordem não comprovada')
    return mot


def distribuicao(dts, janela=JANELA_PADRAO):
    """Trocas por faixa de tempo entre a morte e a troca: até 1 s, 1–2, 2–3, 3–4, 4–5 e acima de 5 s (se a janela passar de 5)."""
    out = []
    for a in range(0, 5):
        if a >= janela:
            break
        b = min(a + 1, janela)
        n = sum(1 for d in dts if (d <= b if a == 0 else a < d <= b))
        out.append(dict(de=a, ate=b, rotulo=f'até {b:g} s' if a == 0 else f'{a}–{b:g} s', n=n))
    if janela > 5:
        out.append(dict(de=5, ate=janela, rotulo=f'acima de 5 s (até {janela:g})', n=sum(1 for d in dts if 5 < d <= janela)))
    return out


# Cobertura da fonte (P2, etapa 6): quando o round tem eliminações ausentes comprovadas (as notas registram eventos que
# a tabela não tem: correcoes.cobertura_rounds), uma lacuna pode criar a troca que não aparece ou tomar o par de uma
# troca registrada (a morte mais recente leva o par). Nesses casos o estado verificável vira indeterminado. Ficam os
# estados que nenhuma eliminação ausente muda: vingada sem par (a morte mais recente que levou o par está registrada,
# e o assassino só morre uma vez), não se aplica (team kill, suicídio, mundo), evento fora do round, duplicado ou
# inválido. É a regra única: o KAST (T) e o fato de troca das telas (app/fato_troca) a usam.
MUDA_COM_LACUNA = frozenset({'trocada', 'nao_trocada'})


def na_cobertura(estado, cobertura):
    """Estado verificável da morte considerando a cobertura do round ('completa' | 'parcial' | 'sem_eventos' | None)."""
    if cobertura in (None, 'completa') or estado not in MUDA_COM_LACUNA:
        return estado
    return 'indeterminado'


def troca_kill_na_cobertura(troca_kill, cobertura):
    """Existência da trade kill considerando a cobertura: a comprovada continua comprovada (a morte que ela vinga está
    registrada e nenhuma eliminação ausente a desfaz); a ausência de troca deixa de ser comprovada (uma morte ausente
    de colega pelo mesmo assassino faria do abate uma troca)."""
    if cobertura in (None, 'completa') or troca_kill == 'comprovada':
        return troca_kill
    return 'indeterminada'
