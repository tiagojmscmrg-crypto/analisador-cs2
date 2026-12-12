"""Análises fundamentais do módulo IGL (Fase 2), todas determinísticas e auditáveis.

Entram rounds no modelo de `rounds.py`; saem métricas no formato de `confiab.metrica`.
Nenhuma conclusão usa o resultado do round para julgar a decisão: aqui só se mede o que aconteceu.
"""
from collections import defaultdict

from .confiab import CALCULADO, INFERIDO, OBSERVADO, evidencia, indisponivel, metrica, taxa
from .rounds import TEMPO_ROUND, vivos_no_fim

# fases do round TR (segundos desde o fim do freeze; 1:55 = 0 s). Referência de treino, não regra.
FASES = [('Abertura', 0, 20), ('Desenvolvimento', 20, 45), ('Decisão', 45, 65), ('Preparação', 65, 85), ('Finalização', 85, TEMPO_ROUND + 1)]

# objetivos experimentais do projeto (editáveis na tela de metas, numa fase futura). Não são médias profissionais.
METAS = {'c5x4': 70.0, 'c5x3': 85.0, 'posplant': 65.0, 'antieco': 85.0, 'por_tempo': 5.0}

FONTE_ESTADOS = ('Sequência de mortes válidas do round (kills_all), times pelo elenco do placar. '
                 'Cada estado numérico conta uma vez por round: a primeira vez em que aparece.')


def fase_de(t):
    for nome, a, b in FASES:
        if t is not None and a <= t < b:
            return nome
    return None


def filtra(modelos, mapa=None, lado=None, ultimas=None, de=None, ate=None):
    """Rounds das partidas escolhidas. `modelos` em ordem cronológica; `ultimas` = só as N mais recentes do recorte."""
    ms = [m for m in modelos if not mapa or m['mapa'] == mapa]
    if de is not None:
        ms = [m for m in ms if m.get('ts') and m['ts'] >= de]
    if ate is not None:
        ms = [m for m in ms if m.get('ts') and m['ts'] <= ate]
    if ultimas:
        ms = ms[-int(ultimas):]
    rs = [r for m in ms for r in m['rounds'] if not lado or r['lado'] == lado]
    return ms, rs


# ---------------------------------------------------------------- situações numéricas
def _primeiras(rd, momento):
    """Primeira ocorrência de cada estado (meu, adv) no round, respeitando antes/depois do plant."""
    vistos = {}
    for e in rd['estados']:
        if momento == 'antes' and e['pos_plant']:
            continue
        if momento == 'depois' and not e['pos_plant']:
            continue
        if e['meu'] <= 0 or e['adv'] <= 0:
            continue
        vistos.setdefault((e['meu'], e['adv']), e['t'])
    return vistos


def situacoes(rounds, momento='todos'):
    """Matriz 5x5 de estados numéricos: ocorrências (rounds), vitórias, taxa, tempo médio do round em que surgiu."""
    acc = defaultdict(lambda: dict(n=0, v=0, ts=[], ev=[]))
    for rd in rounds:
        for (a, b), t in _primeiras(rd, momento).items():
            c = acc[(a, b)]
            c['n'] += 1
            c['v'] += 1 if rd['ganhou'] else 0
            c['ts'].append(t)
            c['ev'].append(evidencia(rd['partida'], rd['r'], t, f"{a}x{b} aos {_mmss(t)} · {'venceu' if rd['ganhou'] else 'perdeu'}"))
    cel = []
    for a in range(5, 0, -1):
        for b in range(5, 0, -1):
            c = acc.get((a, b))
            if not c:
                cel.append(dict(meu=a, adv=b, n=0, v=0, taxa=None, t_medio=None, evidencias=[]))
                continue
            cel.append(dict(meu=a, adv=b, n=c['n'], v=c['v'], taxa=round(100.0 * c['v'] / c['n'], 1),
                            t_medio=round(sum(c['ts']) / len(c['ts']), 1), evidencias=c['ev'][-60:]))
    return cel


def _conv(rounds, a, b, chave, nome, momento='todos', alvo=None):
    casos = [(rd, _primeiras(rd, momento).get((a, b))) for rd in rounds]
    casos = [(rd, t) for rd, t in casos if t is not None]
    v = sum(1 for rd, _ in casos if rd['ganhou'])
    perdidos = [evidencia(rd['partida'], rd['r'], t, f'{a}x{b} aos {_mmss(t)} e perdeu') for rd, t in casos if not rd['ganhou']]
    ganhos = [evidencia(rd['partida'], rd['r'], t, f'{a}x{b} aos {_mmss(t)} e venceu') for rd, t in casos if rd['ganhou']]
    m = taxa(chave, nome, v, len(casos), metodo=f'rounds que chegaram a {a}x{b} (primeira vez no round) e terminaram em vitória ÷ rounds que chegaram a {a}x{b}. ' + FONTE_ESTADOS,
             evidencias=perdidos if a >= b else ganhos,
             limitacoes=['Não considera a posição dos jogadores nem a economia no momento.', 'Saídas e entradas de jogadores no meio do round não são acompanhadas.'])
    m['alvo'] = alvo
    m['perdidos'], m['ganhos'] = perdidos, ganhos
    return m


def indicadores_numericos(rounds, momento='todos'):
    out = [
        _conv(rounds, 5, 4, 'c5x4', 'Conversão de 5x4', momento, METAS['c5x4']),
        _conv(rounds, 5, 3, 'c5x3', 'Conversão de 5x3', momento, METAS['c5x3']),
        _conv(rounds, 4, 3, 'c4x3', 'Conversão de 4x3', momento),
        _conv(rounds, 3, 2, 'c3x2', 'Conversão de 3x2', momento),
        _conv(rounds, 4, 5, 'r4x5', 'Recuperação de 4x5', momento),
        _conv(rounds, 3, 5, 'r3x5', 'Recuperação de 3x5', momento),
        _conv(rounds, 2, 3, 'r2x3', 'Recuperação de 2x3', momento),
    ]
    # vantagens devolvidas / desvantagens recuperadas
    vant, vant_perd, desv, desv_rec, v2, v2p, d2, d2r = [], [], [], [], 0, [], 0, []
    for rd in rounds:
        es = [e for e in rd['estados'] if e['meu'] > 0 and e['adv'] > 0]
        dif = [(e['meu'] - e['adv'], e['t']) for e in es]
        mx = max(dif, default=(0, 0))
        mn = min(dif, default=(0, 0))
        if mx[0] >= 1:
            vant.append(rd)
            if not rd['ganhou']:
                vant_perd.append(evidencia(rd['partida'], rd['r'], mx[1], f'teve +{mx[0]} aos {_mmss(mx[1])} e perdeu'))
        if mx[0] >= 2:
            v2 += 1
            if not rd['ganhou']:
                v2p.append(evidencia(rd['partida'], rd['r'], mx[1], f'teve +{mx[0]} e perdeu'))
        if mn[0] <= -1:
            desv.append(rd)
            if rd['ganhou']:
                desv_rec.append(evidencia(rd['partida'], rd['r'], mn[1], f'esteve {mn[0]} aos {_mmss(mn[1])} e venceu'))
        if mn[0] <= -2:
            d2 += 1
            if rd['ganhou']:
                d2r.append(evidencia(rd['partida'], rd['r'], mn[1], f'esteve {mn[0]} e venceu'))
    met = 'diferença de vivos depois de cada morte válida; conta o round uma vez.'
    out += [
        taxa('conv_vant', 'Conversão de vantagens', len(vant) - len(vant_perd), len(vant), metodo='rounds com vantagem numérica em algum momento que terminaram em vitória ÷ rounds com vantagem; ' + met, evidencias=vant_perd),
        taxa('rec_desv', 'Recuperação de desvantagens', len(desv_rec), len(desv), metodo='rounds com desvantagem numérica em algum momento que terminaram em vitória ÷ rounds com desvantagem; ' + met, evidencias=desv_rec),
        taxa('devolvidas2', 'Rounds perdidos após vantagem de 2+', len(v2p), v2, metodo='rounds com vantagem de dois ou mais jogadores que terminaram em derrota ÷ rounds com essa vantagem; ' + met, evidencias=v2p),
        taxa('recuperados2', 'Rounds recuperados após desvantagem de 2+', len(d2r), d2, metodo='rounds com desvantagem de dois ou mais que terminaram em vitória ÷ rounds com essa desvantagem; ' + met, evidencias=d2r),
    ]
    return out


# ---------------------------------------------------------------- tempo dos rounds
def tempo(rounds):
    tr = [rd for rd in rounds if rd['lado'] == 'TR']
    nossos = [rd for rd in tr if rd['plant_t'] is not None and rd['plant_time'] == 'meu']
    por_fase = []
    for nome, a, b in FASES:
        rs = [rd for rd in nossos if a <= rd['plant_t'] < b]
        v = sum(1 for rd in rs if rd['ganhou'])
        por_fase.append(dict(fase=nome, de=a, ate=min(b, TEMPO_ROUND), n=len(rs), v=v, taxa=round(100.0 * v / len(rs), 1) if rs else None,
                             evidencias=[evidencia(rd['partida'], rd['r'], rd['plant_t'], f"plant aos {_mmss(rd['plant_t'])} · {'venceu' if rd['ganhou'] else 'perdeu'}") for rd in rs]))
    sem_plant = [rd for rd in tr if rd['plant_t'] is None]
    por_tempo = [rd for rd in tr if not rd['ganhou'] and rd['motivo'] in ('time_ran_out', 'target_saved')]
    primeiro = lambda rd: next((m['t'] for m in rd['mortes']), None)  # noqa: E731

    def media(vals):
        vals = [v for v in vals if v is not None]
        return (round(sum(vals) / len(vals), 1), len(vals)) if vals else (None, 0)

    pm_v, n_pv = media([rd['plant_t'] for rd in nossos if rd['ganhou']])
    pm_p, n_pp = media([rd['plant_t'] for rd in nossos if not rd['ganhou']])
    fk_v, n_fv = media([primeiro(rd) for rd in tr if rd['ganhou']])
    fk_p, n_fp = media([primeiro(rd) for rd in tr if not rd['ganhou']])
    tp, n_tp = media([rd['plant_t'] for rd in nossos])
    dur, n_dur = media([rd['t_fim'] for rd in rounds])
    ms = [
        metrica('t_plant', 'Tempo médio até o plant (TR)', tp, unidade='s', n=n_tp, metodo='média do segundo do round em que o seu time plantou (0 s = fim do freeze; 1:55 de round).', origem=OBSERVADO),
        taxa('por_tempo', 'Rounds TR perdidos por tempo', len(por_tempo), len(tr), metodo='rounds TR perdidos com o motivo "tempo esgotado" ÷ rounds TR.',
             evidencias=[evidencia(rd['partida'], rd['r'], rd['t_fim'], 'perdeu por tempo') for rd in por_tempo], origem=OBSERVADO),
        taxa('tr_sem_plant', 'Rounds TR sem plant', len(sem_plant), len(tr), metodo='rounds TR em que o seu time não plantou ÷ rounds TR.', origem=OBSERVADO),
        metrica('duracao', 'Duração média dos rounds', dur, unidade='s', n=n_dur, metodo='média do segundo em que o round terminou.', origem=OBSERVADO),
    ]
    ms[1]['alvo'], ms[1]['menor_melhor'] = METAS['por_tempo'], True
    ritmo = dict(plant_vencidos=pm_v, n_plant_vencidos=n_pv, plant_perdidos=pm_p, n_plant_perdidos=n_pp,
                 contato_vencidos=fk_v, n_contato_vencidos=n_fv, contato_perdidos=fk_p, n_contato_perdidos=n_fp)
    linha = [dict(partida=rd['partida'], r=rd['r'], ganhou=rd['ganhou'], plant_t=rd['plant_t'] if rd['plant_time'] == 'meu' else None,
                  fim=rd['t_fim'], primeiro=primeiro(rd), motivo=rd['motivo']) for rd in tr]
    return dict(metricas=ms, fases=por_fase, ritmo=ritmo, linha=linha, fases_def=[dict(fase=n, de=a, ate=min(b, TEMPO_ROUND)) for n, a, b in FASES])


# ---------------------------------------------------------------- pós-plant e retake
def posplant(rounds):
    nossos = [rd for rd in rounds if rd['lado'] == 'TR' and rd['plant_t'] is not None and rd['plant_time'] == 'meu']
    deles = [rd for rd in rounds if rd['lado'] == 'CT' and rd['plant_t'] is not None and rd['plant_time'] == 'adv']

    def ev(rd, txt):
        return evidencia(rd['partida'], rd['r'], rd['plant_t'], txt)

    v = [rd for rd in nossos if rd['ganhou']]
    ms = [taxa('posplant', 'Conversão de pós-plant', len(v), len(nossos), metodo='rounds em que o seu time plantou e venceu ÷ rounds em que o seu time plantou.',
               evidencias=[ev(rd, 'plantou e perdeu') for rd in nossos if not rd['ganhou']], origem=CALCULADO)]
    ms[0]['alvo'] = METAS['posplant']
    rv = [rd for rd in deles if rd['ganhou']]
    ms.append(taxa('retake', 'Eficiência de retake', len(rv), len(deles), metodo='rounds CT com C4 plantada pelo adversário que o seu time venceu (desarme ou eliminação) ÷ rounds CT com C4 plantada.',
                   evidencias=[ev(rd, 'retomou o bomb') for rd in rv]))
    salv = [rd for rd in deles if not rd['ganhou'] and vivos_no_fim(rd)[0] > 0 and rd['motivo'] == 'bomb_exploded']
    ms.append(taxa('saves_ct', 'Rounds CT com C4 explodida e sobreviventes', len(salv), len(deles), origem=INFERIDO,
                   metodo='rounds CT com C4 plantada que terminaram com a explosão e com jogador seu vivo ÷ rounds CT com C4 plantada.',
                   limitacoes=['Não separa save combinado de retake que não chegou a tempo: as duas situações terminam iguais na demo.'],
                   evidencias=[ev(rd, 'C4 explodiu com jogador vivo') for rd in salv]))

    def grupo(rs, chave):
        g = defaultdict(list)
        for rd in rs:
            g[chave(rd)].append(rd)
        return [dict(grupo=k, n=len(x), v=sum(1 for rd in x if rd['ganhou']), taxa=round(100.0 * sum(1 for rd in x if rd['ganhou']) / len(x), 1),
                     evidencias=[ev(rd, ('venceu' if rd['ganhou'] else 'perdeu') + f" · {rd['vivos_plant'][0]}x{rd['vivos_plant'][1]} no plant" if rd['vivos_plant'] else '') for rd in x])
                for k, x in sorted(g.items(), key=lambda kv: str(kv[0]))]

    def num(rd, nosso=True):
        if not rd['vivos_plant']:
            return 'sem dado'
        a, b = rd['vivos_plant']
        d = a - b
        return 'em vantagem' if d > 0 else 'em igualdade' if d == 0 else 'em desvantagem'

    return dict(metricas=ms,
                por_site=grupo(nossos, lambda rd: rd['site'] or 'região não identificada'),
                por_numero=grupo(nossos, num),
                retake_por_site=grupo(deles, lambda rd: rd['site'] or 'região não identificada'),
                retake_por_numero=grupo(deles, num))


# ---------------------------------------------------------------- economia e trades
def economia(rounds):
    def conv(chave, nome, filtro, metodo, alvo=None):
        rs = [rd for rd in rounds if filtro(rd)]
        v = [rd for rd in rs if rd['ganhou']]
        m = taxa(chave, nome, len(v), len(rs), metodo=metodo,
                 limitacoes=['Tipo de compra classificado pelo analisador a partir do valor do equipamento no início do round.'],
                 evidencias=[evidencia(rd['partida'], rd['r'], 0, f"{rd['compra_meu']} x {rd['compra_adv']} · {'venceu' if rd['ganhou'] else 'perdeu'}") for rd in (rs if alvo is None else [x for x in rs if not x['ganhou']])])
        m['alvo'] = alvo
        return m
    return [
        conv('pistol', 'Eficiência em pistol rounds', lambda rd: rd['compra_meu'] == 'pistol', 'pistol rounds vencidos ÷ pistol rounds.'),
        conv('antieco', 'Conversão de anti-eco', lambda rd: rd['compra_adv'] == 'eco' and rd['compra_meu'] in ('full', 'semi'),
             'rounds com o adversário em eco e o seu time com compra cheia ou parcial, vencidos ÷ esses rounds.', METAS['antieco']),
        conv('force', 'Vitórias em force buy', lambda rd: rd['compra_meu'] == 'force', 'rounds em force buy vencidos ÷ rounds em force buy.'),
        conv('eco_v', 'Vitórias em eco', lambda rd: rd['compra_meu'] == 'eco', 'rounds em eco vencidos ÷ rounds em eco.'),
        conv('full_vs_full', 'Vitórias em compra cheia x compra cheia', lambda rd: rd['compra_meu'] == 'full' and rd['compra_adv'] == 'full', 'rounds full x full vencidos ÷ esses rounds.'),
    ]


def trades(rounds):
    mortes = [(rd, m) for rd in rounds for m in rd['mortes'] if m['time_vitima'] == 'meu' and m['time_matador'] == 'adv']
    troc = [(rd, m) for rd, m in mortes if m['trocado']]
    nao = [(rd, m) for rd, m in mortes if not m['trocado']]
    kills = [(rd, m) for rd in rounds for m in rd['mortes'] if m['time_matador'] == 'meu' and m['time_vitima'] == 'adv']
    tk = [(rd, m) for rd, m in kills if m['troca']]
    lim = ['Critério do analisador: um colega de quem morreu elimina o matador em até 5 s (janela ainda não configurável).',
           'Não diferencia tentativa de troca de ausência de possibilidade; para isso, use a condição estimada de troca em Debrief.']
    return [
        taxa('trocadas', 'Mortes do seu time trocadas', len(troc), len(mortes), metodo='mortes do seu time vingadas em até 5 s ÷ mortes do seu time pelo adversário.', limitacoes=lim,
             evidencias=[evidencia(rd['partida'], rd['r'], m['t'], f"{m['vitima']} morreu para {m['matador']} sem troca") for rd, m in nao]),
        taxa('kills_troca', 'Eliminações que foram trocas', len(tk), len(kills), metodo='eliminações do seu time que vingaram um colega em até 5 s ÷ eliminações do seu time.', limitacoes=lim),
    ]


# ---------------------------------------------------------------- visão geral
INDISPONIVEIS = [
    ('controle_mapa', 'Controle de mapa', 'Fase 4: precisa das regiões do mapa e de visibilidade por round.'),
    ('eficiencia_util', 'Eficiência de utilitárias do time', 'Fase 4: hoje há só a contagem individual (aba Utilitárias), sem ligação com o objetivo do round.'),
    ('regularidade', 'Regularidade das estratégias', 'Fase 3/4: depende do Playbook e de rounds com estratégia registrada.'),
    ('previsibilidade', 'Previsibilidade tática', 'Fase 4: depende do reconhecimento de distribuições iniciais.'),
    ('adaptacao', 'Capacidade de adaptação', 'Fase 4: depende da comparação entre planejamento e execução.'),
    ('mudancas', 'Frequência de mudanças de estratégia', 'Precisa de chamadas registradas (anotações manuais ou comunicação).'),
    ('equipe', 'Partidas com equipe completa x aleatórios', 'Defina a sua equipe (SteamIDs) para separar as partidas; ainda não há esse cadastro.'),
]


def _mmss(t):
    if t is None:
        return '—'
    s = max(0, int(round(TEMPO_ROUND - float(t))))
    return f'{s // 60}:{s % 60:02d}'


def visao_geral(modelos, rounds):
    v = [rd for rd in rounds if rd['ganhou']]
    tr = [rd for rd in rounds if rd['lado'] == 'TR']
    ct = [rd for rd in rounds if rd['lado'] == 'CT']
    base = [
        metrica('partidas', 'Partidas analisadas', len(modelos), n=len(modelos), origem=OBSERVADO, metodo='partidas no recorte.'),
        metrica('rounds', 'Rounds analisados', len(rounds), n=len(rounds), origem=OBSERVADO, metodo='rounds no recorte.'),
        taxa('win', 'Taxa de vitória (rounds)', len(v), len(rounds), metodo='rounds vencidos ÷ rounds.', origem=CALCULADO),
        taxa('win_tr', 'Vitória no TR', sum(1 for rd in tr if rd['ganhou']), len(tr), metodo='rounds TR vencidos ÷ rounds TR.'),
        taxa('win_ct', 'Vitória no CT', sum(1 for rd in ct if rd['ganhou']), len(ct), metodo='rounds CT vencidos ÷ rounds CT.'),
    ]
    num = indicadores_numericos(rounds)
    tem = tempo(rounds)
    pp = posplant(rounds)
    eco = economia(rounds)
    trd = trades(rounds)
    todas = base + num + tem['metricas'] + pp['metricas'] + eco + trd
    fortes, prioridades = _leitura(todas, modelos)
    avisos = sorted({a for m in modelos for a in m.get('avisos', [])})
    return dict(metricas=todas, fortes=fortes, prioridades=prioridades,
                indisponiveis=[indisponivel(k, n, mt) for k, n, mt in INDISPONIVEIS], avisos=avisos)


FACIL = {'trocadas': 'alta', 'antieco': 'alta', 'por_tempo': 'média', 'posplant': 'média', 'c5x4': 'média', 'c5x3': 'média', 'conv_vant': 'média', 'retake': 'baixa'}


def _leitura(metricas, modelos, minimo=5):
    """Pontos fortes e até 5 prioridades, só com objetivos explícitos (METAS) e amostra mínima."""
    fortes, prio = [], []
    for m in metricas:
        alvo = m.get('alvo')
        if alvo is None or m['valor'] is None or (m['n'] or 0) < minimo:
            continue
        menor = m.get('menor_melhor')
        bom = m['valor'] <= alvo if menor else m['valor'] >= alvo
        ev = m.get('evidencias') or []
        recorr = len({e['partida'] for e in ev})
        if bom:
            fortes.append(dict(chave=m['chave'], texto=f"{m['nome']}: {m['valor']:.1f}% ({m['num']} de {m['den']}), dentro do objetivo de {'até ' if menor else ''}{alvo:.0f}%.",
                               confianca=m['confianca'], metrica=m['chave']))
        else:
            falta = abs(m['valor'] - alvo) / 100.0
            casos = len(ev)
            prio.append(dict(chave=m['chave'], titulo=m['nome'],
                             texto=f"{m['valor']:.1f}% ({m['num']} de {m['den']}); objetivo experimental {'até ' if menor else ''}{alvo:.0f}%.",
                             frequencia=casos, impacto=round(falta * (m['den'] or 0), 1), recorrencia=recorr, facilidade=FACIL.get(m['chave'], 'média'),
                             confianca=m['confianca'], evidencias=ev, metrica=m['chave']))
    prio.sort(key=lambda p: (-p['impacto'], -p['recorrencia']))
    return fortes, prio[:5]
