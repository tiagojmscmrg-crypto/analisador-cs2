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


def sem_duplicadas(mortes):
    vistos, out = set(), []
    for i, m in enumerate(mortes):
        tx = _exato(m.get('t'))
        # tempo inválido: não há como saber se é a mesma morte; fica (sem pareamento, ver classifica)
        ch = ('?', i) if tx is None else (round(float(tx), 2), m.get('a'), m.get('v'))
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


def classifica(mortes, janela=JANELA_PADRAO):
    """`mortes`: um round, em ordem dos eventos; cada uma dict(t, a, v, ta, tv) com identidades já resolvidas
    (opcionais: `id`, identidade estável do evento, e `tick`).
    Acrescenta em cada uma: tipo, trade_kill, trade_death, par (índice da outra ponta), dt (s), vingada_sem_par e as
    relações independentes `vinga` e `vingada_por` (ver o topo do módulo)."""
    ms = sem_duplicadas(mortes)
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
# Confiabilidade (P2 etapa 3.1): o que a fonte COMPROVA sobre cada morte, separado da marca estatística histórica.
# A marca estatística (trade_kill/trade_death/vingada_sem_par, pares e relações) não muda. `verificavel` diz, para cada
# morte, se a fonte sustenta essa classificação independentemente do que ela não registra:
#   'trocada' | 'vingada_sem_par' | 'nao_trocada'  — a mesma classificação vale para toda ordem e todo valor compatível
#                                                    com a fonte;
#   'indeterminado'  — depende de algo que a fonte não registra (motivos em `motivos`);
#   'nao_aplicavel'  — suicídio, morte pelo mundo (evidência explícita) ou team kill: não há troca a avaliar.
# É o contrato compartilhado: a Central, o KAST e os demais consumidores leem daqui, sem regras paralelas.
ESTADOS_VERIFICAVEIS = ('trocada', 'vingada_sem_par', 'nao_trocada', 'indeterminado', 'nao_aplicavel')
LIMITE_ORDENS = 720   # ordens possíveis avaliadas por round; acima disso, as mortes ligadas aos empates ficam indeterminadas
_CAMPOS_CLASSIFICA = ('tipo', 'trade_kill', 'trade_death', 'vingada_sem_par', 'par', 'dt', 'vinga', 'vingada_por')


def _estado_estatistico(m):
    return 'trocada' if m['trade_death'] else ('vingada_sem_par' if m['vingada_sem_par'] else 'nao_trocada')


def _motivo_desconhecido(m):
    if m.get('ambigua'):
        return 'identidade ambígua'
    if _vazia(m.get('a')):
        return 'matador ausente'
    if _vazia(m.get('v')):
        return 'vítima ausente'
    return 'equipe desconhecida'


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


def _estados_por_ordem(ms, janela, grupos):
    """{índice original: conjunto de estados estatísticos} em todas as ordens compatíveis com a fonte; None se forem
    ordens demais (acima de LIMITE_ORDENS)."""
    import itertools
    total = 1
    for _, n, _g in grupos:
        total *= n
        if total > LIMITE_ORDENS:
            return None
    base = [{k: v for k, v in m.items() if k not in _CAMPOS_CLASSIFICA} for m in ms]
    est = {i: set() for i in range(len(ms))}
    for combo in itertools.product(*[list(g()) for _, _n, g in grupos]):
        ordem = list(range(len(ms)))
        for (pos, _n, _g), arr in zip(grupos, combo):
            for slot, idx in zip(sorted(pos), arr):
                ordem[slot] = idx
        cl = classifica([dict(base[i]) for i in ordem], janela)
        for slot, m in enumerate(cl):
            est[ordem[slot]].add(_estado_estatistico(m))
    return est


def verificavel(cl, janela=JANELA_PADRAO):
    """Confiabilidade de cada morte já classificada por `classifica` (mesma lista, sem alterar nada dela).
    Devolve uma lista paralela a `cl` de dict(estado, estatistico, motivos) — ver ESTADOS_VERIFICAVEIS.

    Fica indeterminada a morte cuja classificação depende de algo que a fonte não registra:
    - ordem não comprovada: eventos no mesmo tempo registrado sem tick (ou no mesmo tick sem sequência) mudam o
      resultado conforme a ordem, em qualquer posição da lista;
    - a própria morte com identidade ambígua, matador ou vítima ausente, equipe desconhecida ou tempo inválido;
    - um evento com tempo inválido, identidade ambígua ou equipe desconhecida que pode ser a morte do assassino na
      janela ou disputar o mesmo abate (outra vítima do assassino, ou de matador ausente, perto da troca);
    - o assassino ou a vítima morrem mais de uma vez no round (fonte inconsistente)."""
    jan = _exato(janela)
    tx = [_exato(m.get('t')) for m in cl]
    grupos = _grupos_mesmo_tempo(cl, tx)
    por_ordem = _estados_por_ordem(cl, janela, grupos) if grupos else {}
    nos_grupos = {i for g, _n, _g in grupos for i in g}
    mortes_de = {}
    for i, m in enumerate(cl):
        if not _vazia(m.get('v')):
            mortes_de.setdefault(m['v'], []).append(i)
    out = []
    for i, d in enumerate(cl):
        est = _estado_estatistico(d)
        if d['tipo'] in ('team_kill', 'suicidio', 'mundo'):
            out.append(dict(estado='nao_aplicavel', estatistico=est, motivos=[]))
            continue
        mot = set()
        if d['tipo'] == 'desconhecido':
            mot.add(_motivo_desconhecido(d))
        if d.get('tempo_invalido') or tx[i] is None:
            mot.add('tempo inválido')
        if mot:
            out.append(dict(estado='indeterminado', estatistico=est, motivos=sorted(mot)))
            continue
        K, tv, td = d['a'], d['tv'], tx[i]
        if len(mortes_de.get(K, ())) > 1 or len(mortes_de.get(d['v'], ())) > 1:
            mot.add('morte duplicada')
        if por_ordem is None:
            if i in nos_grupos or any(cl[o]['a'] == K or cl[o]['v'] == K for o in nos_grupos):
                mot.add('ordem não comprovada')
            v_est = est
        else:
            ests = por_ordem.get(i, {est})
            if len(ests) > 1:
                mot.add('ordem não comprovada')
            v_est = next(iter(ests)) if len(ests) == 1 else est   # a ordem da fonte (tick) prevalece sobre a da lista
        # tempo da troca que pode ser disputada (a troca deste assassino, se houver)
        t_troca = None
        for q in cl:
            if q['trade_kill'] and q['v'] == K and q['vinga'] and q['vinga']['matador'] == K:
                t_troca = _exato(q.get('t'))
                break
        for o, x in enumerate(cl):
            if o == i:
                continue
            inval = x.get('tempo_invalido') or tx[o] is None
            desc = x['tipo'] == 'desconhecido'
            if not (inval or desc):
                continue
            razao = 'tempo inválido' if inval else _motivo_desconhecido(x)
            # x pode ser a morte do assassino, por alguém do time da vítima (ou de time desconhecido)
            if (x.get('v') == K or _vazia(x.get('v'))) and x.get('a') != K and (x.get('ta') is None or _vazia(x.get('ta')) or x.get('ta') == tv
                                                                               or x.get('a') == d['v'] or x.get('ambigua')):
                if inval or 0 <= tx[o] - td <= jan:
                    mot.add(razao)
            # x pode disputar o mesmo abate: outra morte pelo assassino (ou por matador ausente/ambíguo), de alguém que pode
            # ser do time da vítima, antes da troca e dentro da janela dela
            if (est in ('trocada', 'vingada_sem_par') or v_est in ('trocada', 'vingada_sem_par')) and t_troca is not None:
                pode_k = x.get('a') == K or _vazia(x.get('a')) or (x.get('ambigua') and x.get('a') != d['v'])
                pode_time = x.get('tv') is None or _vazia(x.get('tv')) or x.get('tv') == tv or x.get('ambigua')
                # só uma morte igual ou mais recente que esta poderia levar o par (vai para a mais recente)
                if pode_k and pode_time and x.get('v') != d['v'] and (inval or (tx[o] >= td and 0 <= t_troca - tx[o] <= jan)):
                    mot.add(razao)
        out.append(dict(estado='indeterminado' if mot else v_est, estatistico=est, motivos=sorted(mot)))
    return out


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
