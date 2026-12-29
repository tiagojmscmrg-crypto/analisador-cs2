"""IGL Academy — Decisão rápida (primeiro fluxo funcional da seção 34; ver docs/IGL_ACADEMY_34.md).

Fluxo: escolher (manual ou automático) um momento elegível de uma demo sua já analisada -> o servidor monta o
estado no corte com a LISTA PERMITIDA de campos (perspectiva do time, sem nada posterior ao corte) e devolve só
um identificador opaco -> você responde (opção, "Outra decisão", justificativa) -> a resposta original é gravada
-> só então o servidor revela a sequência real, o resultado e a partida, e a tentativa fica no histórico.

Regras de corte (34.3 e item 4 da entrega):
- eventos: só os ESTRITAMENTE anteriores ao corte (um evento no mesmo instante do corte fica de fora);
- posições, vida e equipamento: último quadro estritamente anterior ao corte (nunca arredonda para frente);
- adversário: visto pelo time no instante (neblina), última posição vista com horário e idade, ou omitido;
- nomes trocados por rótulos ("Aliado 1", "Adversário 2", "Você"); sem data, partida, resultado, duração, compra
  do adversário ou estatística final; alternativas fixas pelo lado e pela C4 (não dependem do que aconteceu).
Sem pontuação: categoria "Estudo livre" (34.15), comparação só descritiva (34.5), rating "Em calibração" (34.6).
Limite: o programa é local; o segredo de cada tentativa fica no arquivo do Academy, que o próprio usuário pode abrir.
"""
import json
import math
import os
import random
import time
import uuid

from . import replaydata
from . import rounds as rounds_m
from .rounds import TEMPO_C4, TEMPO_ROUND

VERSAO = 'academy-1'
FIM_COMPRA = 20.0  # s depois do freeze (conferido no replay: caixa estável a partir daqui em 1992 de 1994 casos)
TEMPOS = (0, 5, 10, 15, 30)
PERGUNTAS_JUST = [('fatos', 'Quais fatos que você via sustentam a decisão?'), ('falta', 'Que informação estava faltando?'),
                  ('risco', 'Qual é o maior risco dessa decisão?'), ('gatilho', 'O que faria você mudar de plano?'),
                  ('economia', 'Qual é o efeito econômico dessa decisão?'), ('prioridade', 'Qual é a prioridade do time agora?')]
OPCOES = {
    ('TR', False): [('exec_a', 'Executar no A agora'), ('exec_b', 'Executar no B agora'), ('default', 'Continuar o default e controlar o mapa'),
                    ('info', 'Buscar informação ou uma eliminação de abertura'), ('rotacionar', 'Rotacionar o time para o outro bomb'), ('save', 'Recuar e salvar'), ('manter', 'Manter o plano atual')],
    ('TR', True): [('segurar', 'Segurar o pós-plant em posições cruzadas'), ('cobrir', 'Reposicionar para cobrir o desarme'),
                   ('duelo', 'Buscar duelo para aumentar a vantagem'), ('save', 'Salvar as armas'), ('manter', 'Manter o plano atual')],
    ('CT', False): [('segurar', 'Manter as posições'), ('rot_a', 'Rotacionar para o A'), ('rot_b', 'Rotacionar para o B'),
                    ('info', 'Buscar informação ou agressão'), ('recuar', 'Recuar e jogar o retake'), ('save', 'Salvar as armas'), ('manter', 'Manter o plano atual')],
    ('CT', True): [('retake', 'Retake imediato'), ('esperar', 'Esperar reforço e retomar juntos'), ('util', 'Usar utilitária antes de entrar'),
                   ('save', 'Salvar as armas'), ('manter', 'Manter o plano atual')],
}
TEXTOS = {'exec_a': 'Executar no A agora', 'exec_b': 'Executar no B agora', 'default': 'Continuar o default e controlar o mapa',
          'info': 'Buscar informação ou uma eliminação de abertura', 'rotacionar': 'Rotacionar o time para o outro bomb', 'save': 'Recuar e salvar',
          'buscar_c4': 'Recuperar a C4 antes de executar', 'segurar_pp': 'Segurar o pós-plant em posições cruzadas', 'cobrir': 'Reposicionar para cobrir o desarme',
          'duelo': 'Buscar duelo para aumentar a vantagem', 'save_pp': 'Salvar as armas', 'segurar': 'Manter as posições', 'rot_a': 'Rotacionar para o A',
          'rot_b': 'Rotacionar para o B', 'info_ct': 'Buscar informação ou agressão', 'recuar': 'Recuar e jogar o retake', 'save_ct': 'Salvar as armas',
          'retake': 'Retake imediato', 'esperar': 'Esperar reforço e retomar juntos', 'util': 'Usar utilitária antes de entrar', 'preservar': 'Jogar pelo dinheiro: evitar trocas e preservar armas'}
ID_PUBLICO = {'segurar_pp': 'segurar', 'save_pp': 'save', 'info_ct': 'info', 'save_ct': 'save'}   # mantém os ids antigos das respostas


def alternativas(est, modalidade=None, estrategia=None):
    """Alternativas do exercício escolhidas SÓ pelo estado no corte (lado, C4, vivos, relógio, compra, utilitárias, C4 com
    o time) e pela estratégia registrada para o round. Ordem fixa por família; nenhuma é destacada. Devolve
    (opções, omitidas com o motivo). "Manter o plano" só aparece quando existe uma estratégia registrada, para não repetir
    "Manter as posições"."""
    lado, plant = est['lado'], est['c4']['plantada']
    a, b = est['vivos']
    rel = est['relogio']
    util = any(any(g in i.lower() for g in ('smoke', 'flash', 'molotov', 'incendiary', 'grenade', 'he')) for x in est['aliados'] if x['vivo'] for i in x.get('inventario') or [])
    regras = []
    if lado == 'TR' and not plant:
        sem_c4 = est['c4'].get('com_aliado') is False
        regras = [('buscar_c4', sem_c4, 'a C4 está com um aliado vivo'), ('exec_a', True, ''), ('exec_b', True, ''), ('default', rel > 40, 'menos de 40 s no relógio'),
                  ('info', b > 0, ''), ('rotacionar', rel > 25, 'menos de 25 s no relógio'),
                  ('preservar', modalidade == 'economia', 'só na modalidade economia'),
                  ('save', a < b or a <= 2 or rel <= 25, 'sem desvantagem numérica e com tempo')]
    elif lado == 'TR':
        regras = [('segurar_pp', True, ''), ('cobrir', True, ''), ('duelo', a >= b, 'o seu time não tem vantagem nem igualdade'), ('save_pp', a < b, 'o seu time não está em desvantagem')]
    elif not plant:
        regras = [('segurar', True, ''), ('rot_a', True, ''), ('rot_b', True, ''), ('info_ct', rel > 15, 'menos de 15 s no relógio'), ('recuar', True, ''),
                  ('preservar', modalidade == 'economia', 'só na modalidade economia'),
                  ('save_ct', a <= b - 2 or (a == 1 and b >= 2), 'sem desvantagem de 2 ou mais (ou 1 contra vários)')]
    else:
        regras = [('retake', True, ''), ('esperar', a >= 2, 'só um CT vivo'), ('util', util, 'o time não tem utilitárias'), ('save_ct', a < b or rel <= 10, 'sem desvantagem e com mais de 10 s de C4')]
    ops, omit = [], []
    for k, ok, motivo in regras:
        (ops if ok else omit).append((k, motivo))
    out = [dict(id=ID_PUBLICO.get(k, k), texto=TEXTOS[k]) for k, _ in ops]
    if estrategia:
        out.append(dict(id='manter', texto=f"Seguir a estratégia registrada ({estrategia})"))
    else:
        omit.append(('manter', 'nenhuma estratégia registrada para este round (seria o mesmo que manter as posições)'))
    out.append(dict(id='outra', texto='Outra decisão'))
    return out, [dict(id=ID_PUBLICO.get(k, k), texto=TEXTOS.get(k, 'Seguir a estratégia registrada'), motivo=m) for k, m in omit]


ROT_MOTIVO = {'bomb_exploded': 'C4 explodiu', 'bomb_defused': 'C4 desarmada', 't_killed': 'TR eliminados', 'ct_killed': 'CT eliminados',
              'time_ran_out': 'tempo esgotado', 'target_saved': 'tempo esgotado', 'terrorists_win': 'TR venceram', 'cts_win': 'CT venceram'}


# ---------------------------------------------------------------- arquivo
def _arq(pasta):
    d = os.path.join(pasta, 'academy')
    os.makedirs(d, exist_ok=True)
    return os.path.join(d, 'tentativas.json')


def _le(pasta):
    try:
        return json.load(open(_arq(pasta), encoding='utf-8'))
    except (OSError, ValueError):
        return []


def _grava(pasta, xs):
    f = _arq(pasta)
    json.dump(xs, open(f + '.tmp', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    os.replace(f + '.tmp', f)


def _k_atual(t):
    """Número local atual da partida da tentativa: pela assinatura da demo (estável), senão o número gravado.
    Se a demo foi removida, devolve None (histórico preservado, replay indisponível)."""
    sig = t.get('assinatura')
    if sig:
        try:
            from .. import backup as bk
            for k, d in bk.assinaturas()['mapa'].items():
                if d.get('sig') == sig:
                    return int(k)
            return None
        except Exception:
            pass
    return t.get('partida')


def _assinatura(k):
    try:
        from .. import backup as bk
        return (bk.assinaturas()['mapa'].get(str(k)) or {}).get('sig', '')
    except Exception:
        return ''


# ---------------------------------------------------------------- momentos elegíveis
def _modelo(partidas, pasta, k):
    from . import modelos
    return next((m for m in modelos([p for p in partidas if int(p['partida']) == int(k)], pasta)), None)


def _vivos_antes(rd, t):
    es = [e for e in rd['estados'] if e['t'] < t]
    return (es[-1]['meu'], es[-1]['adv']) if es else (rd['estados'][0]['meu'], rd['estados'][0]['adv'])


def elegivel(rd, t):
    """O round ainda está em jogo no corte e há gente viva dos dois lados. Só o que aconteceu ANTES do corte decide:
    o fim do round só torna o momento inelegível se aconteceu antes do corte (senão duas demos com o mesmo começo
    responderiam diferente e isso já seria uma pista)."""
    if t < 3 or t > TEMPO_ROUND + TEMPO_C4:
        return False
    if rd['t_fim'] is not None and rd['t_fim'] < t:
        return False
    a, b = _vivos_antes(rd, t)
    return a > 0 and b > 0


def momentos(rd):
    """Cortes sugeridos (2,5 s antes de cada momento de decisão), já filtrados pela elegibilidade."""
    from .snapshot import checkpoints
    out = []
    for c in checkpoints(rd):
        t = round(max(3.0, c['t'] - 2.5), 1)
        # a seleção pode usar folga (não vai para a tela): longe do fim do round
        if elegivel(rd, t) and (rd['t_fim'] is None or t < rd['t_fim'] - 3) and all(abs(t - o) >= 4 for o in out):
            out.append(t)
    if elegivel(rd, 25.0) and not any(abs(t - 25.0) < 4 for t in out):
        out.append(25.0)
    return sorted(out)


# ---------------------------------------------------------------- estado no corte (lista permitida)
def _mm(s):
    """Relógio m:ss com a mesma regra do Replay 2D (e do HUD do jogo): segundos restantes arredondados para CIMA.
    Ex.: 87,6 s restantes = 1:28; 87,0 s = 1:27. Os cálculos usam o tempo exato (0,01 s nos eventos, 0,25 s nas posições)."""
    s = max(0, int(math.ceil(round(s, 6))))
    return f'{s // 60}:{s % 60:02d}'


def relogio_em(rd, tt):
    """(segundos restantes, texto, tipo) no instante tt: relógio do round ou, depois do plant, tempo até a C4 explodir."""
    if rd.get('plant_t') is not None and rd['plant_t'] < tt:
        rest = TEMPO_C4 - (tt - rd['plant_t'])
        return rest, _mm(rest), 'bomba'
    rest = TEMPO_ROUND - tt
    return rest, _mm(rest), 'round'


def _neblina(pasta, k):
    from .snapshot import _neblina as nb
    return nb(pasta, k)


def estado_no_corte(pasta, partidas, k, r, t, rotulo_seed=None):
    """Situação do round em `t` vista pelo time. Só campos da lista permitida; nada de depois do corte."""
    m = _modelo(partidas, pasta, k)
    rp = replaydata.carrega(pasta, k)
    if not m or not rp:
        return None, 'partida sem replay gravado'
    rd = next((x for x in m['rounds'] if x['r'] == int(r)), None)
    if not rd:
        return None, 'round não encontrado'
    if not elegivel(rd, t):
        return None, 'momento não elegível'
    el = {x['nome']: x for x in m['elenco']}
    neb = _neblina(pasta, k)
    ps = sorted(p for (rr, p) in rp['quadros'] if rr == int(r))
    eu = None
    try:
        sid_eu = next((x['steamid'] for x in m['elenco'] if x.get('steamid') and x['time'] == 'meu' and x['steamid'] == _eu_sid(pasta)), None)
        eu = next((n for n, x in el.items() if sid_eu and x['steamid'] == sid_eu), None)
    except Exception:
        eu = None
    rot, ia, ib = {}, 0, 0
    for p in ps:  # rótulos pela ordem fixa dos jogadores no replay (independe do que acontece no round)
        nome = rp['nomes'].get(p, '')
        if el.get(nome, {}).get('time') == 'meu':
            ia += 1
            rot[nome] = 'Você' if nome == eu else f'Aliado {ia}'
        else:
            ib += 1
            rot[nome] = f'Adversário {ib}'
    def instante(tt):
        """Estado visto pelo time em tt (tt <= t): só eventos e quadros ANTES de tt; a visibilidade é cortada em tt."""
        mortos = {x['vitima']: x['t'] for x in rd['mortes'] if x['t'] < tt}
        aliados, advs, pos_q = [], [], []
        for p in ps:
            nome = rp['nomes'].get(p, '')
            meu = el.get(nome, {}).get('time') == 'meu'
            vivo = nome not in mortos
            pos = replaydata.posicao_antes(rp, int(r), p, tt)
            if meu:
                st = replaydata.estado_antes(rp, int(r), p, tt) if vivo else None
                yaw = replaydata.yaw_antes(rp, int(r), p, tt) if vivo else None
                aliados.append(dict(rotulo=rot[nome], voce=nome == eu, vivo=vivo, x=pos[0] if pos and vivo else None, y=pos[1] if pos and vivo else None,
                                    vida=pos[3] if pos and vivo else 0, arma=(st or {}).get('arma') or None, inventario=(st or {}).get('inventario') or [],
                                    colete=bool((st or {}).get('colete')), capacete=bool((st or {}).get('capacete')), kit=bool((st or {}).get('kit')),
                                    c4=bool((st or {}).get('c4')), dinheiro=(st or {}).get('dinheiro'), yaw=yaw))
                if vivo and pos:
                    pos_q.append([rot[nome], round(pos[0], 1), round(pos[1], 1), 'a'])
            else:
                item = dict(rotulo=rot[nome], vivo=vivo, conhecimento='desconhecido', x=None, y=None, visto_relogio=None, idade_s=None)
                if vivo:
                    ivs = [(a_, min(b_, tt)) for a_, b_ in neb.get((int(r), nome), []) if a_ < tt]
                    agora = any(a_ < tt <= b_ + 0.26 for a_, b_ in neb.get((int(r), nome), []) if a_ < tt and b_ >= tt - 0.26)
                    if agora and pos:
                        item.update(conhecimento='visto agora', x=pos[0], y=pos[1])
                        pos_q.append([rot[nome], round(pos[0], 1), round(pos[1], 1), 'v'])
                    elif ivs:
                        tv = max(b_ for a_, b_ in ivs)
                        pv = replaydata.posicao_antes(rp, int(r), p, tv + 1e-3)
                        if pv:
                            item.update(conhecimento='última posição vista', x=pv[0], y=pv[1], visto_relogio=relogio_em(rd, tv)[1], idade_s=round(tt - tv, 1))
                advs.append(item)
        feed = [dict(relogio=relogio_em(rd, x['t'])[1], matador=rot.get(x['matador'], 'mundo') if x['matador'] else 'mundo', vitima=rot.get(x['vitima'], '?'),
                     troca=rounds_m.trade_kill(x)) for x in rd['mortes'] if x['t'] < tt]
        rest, txt, tipo = relogio_em(rd, tt)
        plantada = tipo == 'bomba'
        return dict(t_rel=round(tt - t, 2), relogio=round(rest, 2), relogio_txt=txt, relogio_tipo=tipo, vivos=list(_vivos_antes(rd, tt)), aliados=aliados,
                    adversarios=advs, abates=feed, pos=pos_q,
                    c4=dict(plantada=plantada, site=rd['site'] if plantada else None,
                            com_aliado=any(a['c4'] for a in aliados) if rd['lado'] == 'TR' and not plantada else None))
    agora = instante(t)
    aliados, advs, feed = agora['aliados'], agora['adversarios'], agora['abates']
    relogio = agora['relogio']
    if t >= FIM_COMPRA and not rd.get('compra_incerta'):
        compra = rd['compra_meu']
    else:
        compra = None
    vivos = _vivos_antes(rd, t)
    # revisão dos 5 s anteriores: o estado COMPLETO de cada quadro (posições, vida, vivos, equipamento, abates, última
    # informação e a idade dela), calculado no próprio quadro e nunca depois do corte
    rev = [instante(t - i * 0.5) for i in range(10, 0, -1) if t - i * 0.5 >= 0]
    lado = rd['lado']
    return dict(mapa=m['mapa'], radar=rp.get('radar'), lado=lado, round=rd['r'], placar_corte=rd.get('placar_antes') or '',
                relogio=round(relogio, 1), relogio_txt=agora['relogio_txt'], relogio_tipo=agora['relogio_tipo'], c4=agora['c4'], t_rel=0.0,
                vivos=list(vivos), aliados=aliados, adversarios=advs, abates=feed, compra_time=compra,
                compra_aviso=None if compra else ('tempo de compra ainda aberto no corte' if t < FIM_COMPRA else 'compra incerta: as leituras do jogo divergem'),
                revisao=rev, perspectiva='time', _rotulos={v: k for k, v in rot.items()},
                aviso_perspectiva='Visão coletiva do time: o que algum jogador do seu time via, segundo a demo. Não é a visão individual de um jogador.'), None


def _eu_sid(pasta):
    try:
        from .. import config
        return str(config.ler().get('steam_id') or '')
    except Exception:
        return ''


# ---------------------------------------------------------------- revelação (só depois da resposta)
def revelacao(pasta, partidas, tent):
    k, r, t = _k_atual(tent), tent['r'], tent['t']
    if k is None:
        return dict(disponivel=False, motivo='A demo desta tentativa não está neste PC: o histórico foi preservado, o replay está indisponível.')
    m = _modelo(partidas, pasta, k)
    rd = next((x for x in (m or {}).get('rounds', []) if x['r'] == r), None)
    if not rd:
        return dict(disponivel=False, motivo='A partida não está mais disponível neste PC: o histórico foi preservado, o replay está indisponível.')
    pl = rd['plant_t']
    rel = lambda tt: ('C4 ' + _mm(TEMPO_C4 - (tt - pl))) if pl is not None and tt > pl else _mm(TEMPO_ROUND - tt)  # noqa: E731
    seq = []
    for x in rd['mortes']:
        if x['t'] >= t:
            seq.append(dict(t=x['t'], relogio=rel(x['t']), tipo='abate', texto=f"{x['matador'] or 'mundo'} eliminou {x['vitima']}" + (' (troca)' if rounds_m.trade_kill(x) else ''),
                            lado=x['time_vitima']))
    if rd['plant_t'] is not None and rd['plant_t'] >= t:
        seq.append(dict(t=rd['plant_t'], relogio=_mm(TEMPO_ROUND - rd['plant_t']), tipo='plant', texto=f"C4 plantada{' no ' + rd['site'] if rd['site'] else ''}"))
    if rd['defuse_t'] is not None and rd['defuse_t'] >= t:
        seq.append(dict(t=rd['defuse_t'], relogio=rel(rd['defuse_t']), tipo='defuse', texto='C4 desarmada'))
    seq.sort(key=lambda e: e['t'])
    if rd['t_fim'] is not None:
        seq.append(dict(t=rd['t_fim'], relogio='', tipo='fim', texto=f"Fim do round: {'seu time venceu' if rd['ganhou'] else 'seu time perdeu'} ({ROT_MOTIVO.get(rd['motivo'], rd['motivo'] or '—')})"))
    # ação observada do time (descritiva) e comparação com a escolha, só dentro do horizonte
    obs, coincide = _observado(rd, t), None
    op = tent['resposta'].get('opcao')
    mapa_obs = {'exec_a': 'plant_A', 'exec_b': 'plant_B', 'save': 'save'}
    longe = obs.get('t') is not None and obs['t'] - t > HORIZONTE
    if op in mapa_obs and obs['codigo'] and not longe:
        coincide = obs['codigo'] == mapa_obs[op]
    p = next((x for x in partidas if int(x['partida']) == int(k)), {})
    try:
        det = _detalhe_pos_corte(pasta, k, m, rd, t, tent.get('rotulos') or {})
    except Exception as e:  # o detalhe nunca derruba a revelação
        det = dict(periodos=[], consequencias=None, novas_informacoes=[], erro_detalhe=str(e))
    return dict(disponivel=True, partida=k, r=r, t=t, mapa=m['mapa'], data=p.get('data', ''), placar_final=p.get('placar', ''),
                ganhou=rd['ganhou'], motivo=ROT_MOTIVO.get(rd['motivo'], rd['motivo']), sequencia=seq, rotulos=tent.get('rotulos') or {}, observado=obs['texto'], coincide=coincide,
                comparacao=('A sua escolha coincide com o que o time fez.' if coincide else
                            'A sua escolha é diferente do que o time fez. Uma decisão diferente da demo não é necessariamente um erro.' if coincide is False else
                            (f"Sem comparação automática: o evento registrado aconteceu {round(obs['t'] - t)} s depois do corte, tempo demais para ligá-lo a esta decisão. Veja o desenvolvimento por períodos." if longe else
                             'Não há como comparar esta escolha automaticamente com a demo: veja a sequência real.')),
                horizonte_s=HORIZONTE, acao_t_depois=round(obs['t'] - t, 1) if obs.get('t') is not None else None, **det,
                aviso='Comparação descritiva: não há avaliação nem nota (sem rubrica validada). O resultado do round não diz se a decisão era boa.')


HORIZONTE = 20.0   # s: uma ação do time mais de 20 s depois do corte não é atribuída à decisão do corte
PERIODOS = [(0, 5, 'Primeiros 5 s'), (5, 10, 'De 5 a 10 s'), (10, 20, 'De 10 a 20 s'), (20, 40, 'De 20 a 40 s'), (40, 999, 'Depois de 40 s')]


def _detalhe_pos_corte(pasta, k, m, rd, t, rotulos):
    """Desenvolvimento do round depois do corte, em períodos, só com fatos da demo (abates, plant, desarme, adversários
    vistos pela primeira vez depois do corte, deslocamento do time). Nada é avaliado."""
    from . import regioes as reg
    rp = replaydata.carrega(pasta, k)
    rot = {v: kk for kk, v in rotulos.items()}   # nome -> rótulo
    nm = lambda n: f"{rot[n]} ({n})" if n in rot else (n or 'mundo')  # noqa: E731
    idx = reg.indice(pasta, rp.get('radar')) if rp else []
    nome_reg = {z[1]: z[4]['nome'] for z in idx}
    zonas = reg.zonas_macro(idx) if idx else {}
    onde = lambda x, y: nome_reg.get(reg.localizar(idx, x, y)) if idx else None  # noqa: E731
    pidx = {rp['nomes'].get(p, ''): p for (rr, p) in rp['quadros'] if rr == rd['r']} if rp else {}
    el = {x['nome']: x['time'] for x in m['elenco']}
    ev = []
    for x in rd['mortes']:
        if x['t'] >= t:
            pos = replaydata.posicao_antes(rp, rd['r'], pidx[x['vitima']], x['t']) if rp and x['vitima'] in pidx else None
            ev.append(dict(t=x['t'], tipo='abate', lado=x['time_vitima'], fato=True,
                           texto=f"{nm(x['matador'])} eliminou {nm(x['vitima'])}" + (' (troca)' if rounds_m.trade_kill(x) else '') + (f" · {onde(pos[0], pos[1])}" if pos and onde(pos[0], pos[1]) else '')))
    if rd['plant_t'] is not None and rd['plant_t'] >= t:
        ev.append(dict(t=rd['plant_t'], tipo='plant', fato=True, texto=f"C4 plantada{' no ' + rd['site'] if rd['site'] else ''}"))
    if rd.get('defuse_t') is not None and rd['defuse_t'] >= t:
        ev.append(dict(t=rd['defuse_t'], tipo='defuse', fato=True, texto='C4 desarmada'))
    novas = []
    from .snapshot import _neblina
    neb = _neblina(pasta, k)
    mortes = {x['vitima']: x['t'] for x in rd['mortes']}
    for n, p in pidx.items():
        if el.get(n) == 'meu':
            continue
        ivs = sorted(a for a, b in neb.get((rd['r'], n), []) if a >= t and a < mortes.get(n, 1e9))
        if ivs:
            a = ivs[0]
            pos = replaydata.posicao_antes(rp, rd['r'], p, a + 0.3)
            novas.append(dict(t=a, tipo='info', fato=True, texto=f"{nm(n)} visto pelo seu time" + (f" em {onde(pos[0], pos[1])}" if pos and onde(pos[0], pos[1]) else '')))
    ev += novas
    ev.sort(key=lambda e: e['t'])
    for e in ev:
        e['depois_s'] = round(e['t'] - t, 1)
        e['relogio'] = relogio_em(rd, e['t'])[1]
    fim = rd['t_fim'] if rd['t_fim'] is not None else t
    periodos = []
    for a, b, nome in PERIODOS:
        if t + a > fim:
            break
        es = [e for e in ev if a <= e['depois_s'] < b]
        vv = _vivos_antes(rd, min(t + b, fim + 0.01))
        periodos.append(dict(nome=nome, de=a, ate=b if b < 999 else round(fim - t, 1), eventos=es, vivos_ao_fim=list(vv),
                             relogio_fim=relogio_em(rd, min(t + b, fim))[1]))
    # consequências imediatas: o que mudou nos 10 s seguintes (fatos)
    cons = None
    if rp:
        mpp = replaydata.m_por_px(rp)
        movs = []
        for n, p in pidx.items():
            if el.get(n) != 'meu' or mortes.get(n, 1e9) < t:
                continue
            a0 = replaydata.posicao_antes(rp, rd['r'], p, t)
            t1 = min(t + 10, mortes.get(n, 1e9) - 0.01, fim)
            a1 = replaydata.posicao_antes(rp, rd['r'], p, t1)
            if a0 and a1:
                z0 = zonas.get(reg.localizar(idx, a0[0], a0[1])) if idx else None
                z1 = zonas.get(reg.localizar(idx, a1[0], a1[1])) if idx else None
                movs.append(dict(jogador=nm(n), metros=round(math.hypot(a1[0] - a0[0], a1[1] - a0[1]) * mpp, 1), de=onde(a0[0], a0[1]), para=onde(a1[0], a1[1]),
                                 zona_de=z0, zona_para=z1, ate_s=round(t1 - t, 1)))
        cons = dict(eventos=[e for e in ev if e['depois_s'] < 10], vivos_10s=list(_vivos_antes(rd, min(t + 10, fim + 0.01))), deslocamentos=movs,
                    nota='Deslocamento em linha reta entre o corte e 10 s depois (ou a morte/fim do round). Zonas e regiões vêm do cadastro de regiões.')
    # tabela comparativa: instante da decisão × fim de cada janela (fatos e valores calculados; nada causal)
    GRAN = ('smoke', 'flash', 'he', 'molotov', 'incendiary', 'decoy', 'Smoke', 'Flash', 'High Explosive', 'Molotov', 'Incendiary', 'Decoy')
    vistos_ate = lambda tt: sorted({rot.get(n, n) for n, p in pidx.items() if el.get(n) == 'adv' and any(a < tt for a, b in neb.get((rd['r'], n), []))})  # noqa: E731 — equipe desconhecida não é inimiga

    def foto(tt):
        tt = min(tt, fim)
        vv = _vivos_antes(rd, tt + 1e-6)
        hp, util, zs = 0, 0, {}
        if rp:
            for n, p in pidx.items():
                if el.get(n) != 'meu' or mortes.get(n, 1e9) <= tt:
                    continue
                pos = replaydata.posicao_antes(rp, rd['r'], p, tt + 1e-6)
                if pos and pos[3] is not None:
                    hp += pos[3]
                stx = replaydata.estado_antes(rp, rd['r'], p, tt + 1e-6) or {}
                util += sum(1 for i in stx.get('inventario') or [] if any(g in i for g in GRAN))
                if pos and idx:
                    z = zonas.get(reg.localizar(idx, pos[0], pos[1])) or onde(pos[0], pos[1])
                    if z:
                        zs[z] = zs.get(z, 0) + 1
        plant = rd['plant_t'] is not None and rd['plant_t'] < tt + 1e-6
        c4 = ('desarmada' if rd.get('defuse_t') is not None and rd['defuse_t'] <= tt + 1e-6 else
              'explodiu' if plant and tt >= rd['plant_t'] + TEMPO_C4 - 0.05 else f"plantada{' no ' + rd['site'] if rd['site'] else ''}" if plant else 'não plantada')
        return dict(vivos=list(vv), situacao=f'{vv[0]}x{vv[1]}', c4=c4, hp_aliados=int(hp), utilitarias_aliados=util,
                    zonas_aliados=', '.join(f'{c} em {z}' for z, c in sorted(zs.items(), key=lambda kv: -kv[1])) or '—',
                    adversarios_conhecidos=len(vistos_ate(tt + 1e-6)), relogio=relogio_em(rd, tt)[1])
    base = foto(t)
    comp = []
    for w in (5, 10, 20, 40):
        f = foto(t + w)
        es = [e for e in ev if e['depois_s'] < w]
        comp.append(dict(janela=w, nome=f'Primeiros {w} s', fim_round_antes=fim < t + w, corte=base, fim=f,
                         eventos=len(es), abates_meu=sum(1 for e in es if e['tipo'] == 'abate' and e.get('lado') == 'adv'),
                         abates_adv=sum(1 for e in es if e['tipo'] == 'abate' and e.get('lado') == 'meu'),
                         info_nova=sum(1 for e in es if e['tipo'] == 'info')))
    comp.append(dict(janela=None, nome='Resultado histórico', fim_round_antes=True, corte=base, fim=foto(fim), eventos=len(ev),
                     abates_meu=sum(1 for e in ev if e['tipo'] == 'abate' and e.get('lado') == 'adv'), abates_adv=sum(1 for e in ev if e['tipo'] == 'abate' and e.get('lado') == 'meu'),
                     info_nova=sum(1 for e in ev if e['tipo'] == 'info')))
    return dict(periodos=periodos, consequencias=cons, novas_informacoes=novas, eventos_pos=ev, comparativo=comp,
                aviso_historico='A sequência da demo é histórica: aconteceu do mesmo jeito qualquer que fosse a resposta registrada no treino. Nada aqui indica que a sua escolha causaria estes efeitos.')


def _observado(rd, t):
    """O que o time fez depois do corte, só com o que a demo registra (sem atribuir intenção ou chamada)."""
    onde = f" no {rd['site']}" if rd['site'] else ''
    if rd['lado'] == 'TR':
        if rd['plant_t'] is not None and rd['plant_t'] < t:
            return dict(codigo=None, texto=f'A C4 já estava plantada{onde}.')
        if rd['plant_t'] is not None:
            return dict(codigo=f"plant_{rd['site']}" if rd['site'] in ('A', 'B') else None, texto=f"O time plantou{onde} aos {_mm(TEMPO_ROUND - rd['plant_t'])}.", t=rd['plant_t'])
        if rd['motivo'] in ('time_ran_out', 'target_saved') and rd['estados'][-1]['meu'] > 0:
            return dict(codigo='save', texto='O time não plantou e o tempo acabou com jogadores vivos (save ou falta de tempo: a demo não diz qual).', t=rd['t_fim'])
        return dict(codigo='sem_plant', texto='O time não plantou depois do corte.')
    if rd['plant_t'] is not None and rd['plant_t'] >= t:
        return dict(codigo=None, texto=f"O adversário plantou{onde} aos {_mm(TEMPO_ROUND - rd['plant_t'])}.", t=rd['plant_t'])
    return dict(codigo=None, texto='Veja na sequência real e no Replay como o time se moveu (a demo não registra a intenção da chamada).')


# ---------------------------------------------------------------- API
def _publico(t, est=None):
    """Tentativa sem os campos secretos (antes da resposta) ou completa (depois)."""
    base = dict(id=t['id'], modo=t['modo'], criada=t['criada'], tempo_limite=t['tempo_limite'], favorito=t.get('favorito', False),
                pergunta=t['pergunta'], opcoes=t['opcoes'], pergunta_just=t['pergunta_just'], estado=t['estado'], categoria=t['categoria'],
                rating='Em calibração', modalidade=t.get('modalidade', 'decisao_rapida'), tipo=t.get('tipo', 'primeira'),
                grupo=t.get('grupo'), ponto=t.get('ponto'))
    if est is not None:
        base['situacao'] = est
    if t['estado'] == 'aberta':   # o relógio já começou (recarregar/voltar): a tela não repete a preparação
        base['iniciado'] = (t.get('tempos') or {}).get('utilizavel_srv') is not None
    if t['estado'] == 'respondida' and t.get('grupo') and not t.get('grupo_revelado'):
        base.update(resposta=t['resposta'], respondida=t.get('respondida'))   # round guiado em andamento: nada que identifique a partida
    elif t['estado'] == 'respondida':
        base['tempos'] = {k: v for k, v in (t.get('tempos') or {}).items() if k != 'utilizavel_srv'}
        base['alternativas_omitidas'] = t.get('alternativas_omitidas') or []
        base.update(resposta=t['resposta'], reflexao=t.get('reflexao', ''), reflexao2=t.get('reflexao2'), reflexoes_anteriores=t.get('reflexoes_anteriores') or [], respondida=t.get('respondida'),
                    selecao=t.get('selecao'), revisao=t.get('revisao'),
                    partida=t['partida'], r=t['r'], t=t['t'], mapa=t.get('mapa'), resumo=t.get('resumo'))
    return base


def iniciar(pasta, partidas, corpo):
    corpo = corpo or {}
    tl = int(corpo.get('tempo_limite') or 0)
    tl = tl if tl in TEMPOS else 0
    proprias = [p for p in partidas if not p.get('pro') and not p.get('exemplo_pro')]
    if corpo.get('partida'):
        k, r = int(corpo['partida']), int(corpo.get('r') or 0)
        m = _modelo(partidas, pasta, k)
        rd = next((x for x in (m or {}).get('rounds', []) if x['r'] == r), None)
        if not rd:
            return dict(erro='Round não encontrado nesta partida.')
        if corpo.get('sugerido'):  # o servidor escolhe o corte; a tela não recebe a lista (ela depende do que acontece depois)
            ms = momentos(rd)
            if not ms:
                return dict(erro='Este round não tem momento sugerido elegível; escolha o relógio ou outro round.')
            t = round(random.choice(ms) - random.uniform(0, 1.5), 1)
        else:
            rel = str(corpo.get('relogio') or '')
            try:
                mi, se = rel.split(':')
                t = TEMPO_ROUND - (int(mi) * 60 + int(se))
            except ValueError:
                return dict(erro='Relógio inválido (use o formato 1:30).')
        modo = 'manual'
    else:
        recentes = {(x['partida'], x['r']) for x in _le(pasta)[-30:]}
        cand = []
        for p in proprias:
            m = _modelo(partidas, pasta, p['partida'])
            if not m or not m.get('replay'):
                continue
            for rd in m['rounds']:
                if (m['partida'], rd['r']) in recentes:
                    continue
                for t in momentos(rd):
                    cand.append((m['partida'], rd['r'], t))
        if not cand:
            return dict(erro='Não há momentos disponíveis: analise ao menos uma demo sua (Início › importar demos) ou libere rounds já usados recentemente.', sem_dados=not proprias)
        k, r, t = random.choice(cand)
        t = round(t - random.uniform(0, 1.5), 1)  # pequena variação: o corte não fica sempre à mesma distância do evento
        modo = 'automatico'
    return criar(pasta, partidas, k, r, t, modo, tl)


def _estrategia_do_round(pasta, k, r):
    """Nome da estratégia registrada no Playbook para o round (é o plano, conhecido antes do round), ou None."""
    try:
        assoc = json.load(open(os.path.join(pasta, 'playbook', 'rounds.json'), encoding='utf-8')).get(f'{k}:{r}') or {}
        es = json.load(open(os.path.join(pasta, 'playbook', 'estrategias.json'), encoding='utf-8'))
    except (OSError, ValueError):
        return None
    e = next((x for x in es if x.get('id') == assoc.get('estrategia')), None)
    return (e.get('nome') or None) if e else None


def criar(pasta, partidas, k, r, t, modo, tl, extra=None):
    """Cria e grava a tentativa no corte (k, r, t). `extra` guarda campos internos (seleção, sessão, grupo): nunca vão
    para a tela antes da resposta (ver _publico)."""
    est, err = estado_no_corte(pasta, partidas, k, r, t)
    if err:
        return dict(erro='Momento não elegível; escolha outro ou use um sugerido.' if err == 'momento não elegível' else err)
    rotulos = est.pop('_rotulos')
    xs = _le(pasta)
    plant = est['c4']['plantada']
    q = PERGUNTAS_JUST[len(xs) % len(PERGUNTAS_JUST)]
    tent = dict(id=uuid.uuid4().hex, modo=modo, criada=time.strftime('%Y-%m-%dT%H:%M:%S'), tempo_limite=tl, estado='aberta',
                categoria='Estudo livre', versao=VERSAO, perspectiva='time', rubrica=None,
                pergunta='O que o seu time deve fazer agora?', opcoes=None,
                pergunta_just=dict(id=q[0], texto=q[1]),
                # segredo (só sai na revelação):
                partida=k, r=r, t=t, assinatura=_assinatura(k), mapa=est['mapa'], ordem_evento=None)
    m = _modelo(partidas, pasta, k)
    rd = next(x for x in m['rounds'] if x['r'] == r)
    tent['ordem_evento'] = sum(1 for x in rd['mortes'] if x['t'] < t)  # quantos eventos de morte antes do corte
    tent['rotulos'] = rotulos  # segredo: quem é cada rótulo (sai só na revelação)
    estr = _estrategia_do_round(pasta, k, r)
    tent['opcoes'], tent['alternativas_omitidas'] = alternativas(est, (extra or {}).get('modalidade'), estr)
    tent['contexto'] = dict(relogio=est['relogio_txt'], vivos=est['vivos'], lado=est['lado'], plantada=plant)
    if extra:
        tent.update(extra)
    xs.append(tent)
    _grava(pasta, xs)
    return _publico(tent, est)


# ---------------------------------------------------------------- temporizador
# O relógio do exercício começa quando a tela avisa que dados, radar e alternativas estão prontos (`pronto`). O servidor
# guarda esse instante (relógio de parede, porque precisa sobreviver a recarregar/fechar) e recebe cada escolha
# (`escolha`). No modo cronometrado, a escolha que existir no limite fica travada; sem escolha até o limite, a primeira
# escolha depois dele é aceita (marcada "fora do tempo") e trava. A justificativa pode ser concluída depois.
def _seg_desde(t):
    u = (t.get('tempos') or {}).get('utilizavel_srv')
    return None if u is None else max(0.0, time.time() - u)


def pronto(pasta, corpo):
    xs = _le(pasta)
    t = next((x for x in xs if x['id'] == corpo.get('id')), None)
    if not t:
        return dict(erro='Tentativa não encontrada.')
    tp = t.setdefault('tempos', {})
    if t['estado'] == 'aberta':
        if tp.get('utilizavel_srv') is None:
            tp.update(utilizavel_srv=time.time(), utilizavel=time.strftime('%Y-%m-%dT%H:%M:%S'),
                      carregamento_ms=corpo.get('carregamento_ms'), aberturas=1)
        else:
            tp['aberturas'] = int(tp.get('aberturas') or 1) + 1   # recarregou ou voltou: o tempo continua de onde estava
        _grava(pasta, xs)
    return dict(decorrido_s=round(_seg_desde(t) or 0.0, 3), limite_s=t.get('tempo_limite') or 0, escolha=_escolha_travada(t), aberturas=tp.get('aberturas', 1))


def _escolha_travada(t):
    lim = t.get('tempo_limite') or 0
    es = (t.get('tempos') or {}).get('escolhas') or []
    if not lim or not es:
        return None
    antes = [e for e in es if e['s'] <= lim]
    if antes:
        return dict(opcao=antes[-1]['opcao'], fora_do_tempo=False)
    return dict(opcao=es[0]['opcao'], fora_do_tempo=True)


def escolha(pasta, corpo):
    xs = _le(pasta)
    t = next((x for x in xs if x['id'] == corpo.get('id')), None)
    if not t or t['estado'] != 'aberta':
        return dict(erro='Tentativa não encontrada ou já respondida.')
    if corpo.get('opcao') not in [o['id'] for o in t['opcoes']]:
        return dict(erro='Alternativa inválida.')
    tp = t.setdefault('tempos', {})
    if tp.get('utilizavel_srv') is None:
        tp.update(utilizavel_srv=time.time(), utilizavel=time.strftime('%Y-%m-%dT%H:%M:%S'), aberturas=1)
    s = round(_seg_desde(t), 3)
    lim = t.get('tempo_limite') or 0
    trav = _escolha_travada(t)
    if lim and s > lim and trav:
        tp['bloqueadas'] = int(tp.get('bloqueadas') or 0) + 1
        _grava(pasta, xs)
        return dict(travada=True, escolha=trav, decorrido_s=s)
    tp.setdefault('escolhas', []).append(dict(opcao=corpo['opcao'], s=s, cliente_s=corpo.get('cliente_s')))
    _grava(pasta, xs)
    return dict(ok=True, decorrido_s=s, escolha=_escolha_travada(t))


def responder(pasta, partidas, corpo):
    xs = _le(pasta)
    t = next((x for x in xs if x['id'] == corpo.get('id')), None)
    if not t:
        return dict(erro='Tentativa não encontrada.')
    if t['estado'] == 'respondida':
        return dict(erro='Esta tentativa já foi respondida; a resposta original não muda.', tentativa=_publico(t))
    op = corpo.get('opcao')
    tp = t.setdefault('tempos', {})
    trav = _escolha_travada(t)
    lim = t.get('tempo_limite') or 0
    agora_s = _seg_desde(t)
    enviada = op
    if lim and trav and agora_s is not None and agora_s > lim:
        op = trav['opcao']   # depois do limite vale a escolha travada
        corpo = dict(corpo, expirou=corpo.get('expirou') or trav['fora_do_tempo'])
    es = tp.get('escolhas') or []
    tp.update(limite_s=lim, decisao_definitiva_s=round(agora_s, 3) if agora_s is not None else None,
              primeira_escolha_s=es[0]['s'] if es else None, ultima_alteracao_s=es[-1]['s'] if es else None,
              alteracoes=max(0, len(es) - 1), opcao_enviada=enviada if enviada != op else None,
              cliente=dict((k, corpo.get(k)) for k in ('tempo_resposta_s', 'tempo_ultima_escolha_s', 'tempo_definitivo_s', 'tempo_justificativa_s', 'mudancas',
                                                       'tempo_oculto_s', 'maior_travamento_ms', 'carregamento_ms')))
    if op not in [o['id'] for o in t['opcoes']] and not corpo.get('expirou'):
        return dict(erro='Escolha uma alternativa (ou "Outra decisão").')
    t['resposta'] = dict(opcao=op, opcao_texto=next((o['texto'] for o in t['opcoes'] if o['id'] == op), None),
                         outra=str(corpo.get('outra') or '')[:1000], justificativa=str(corpo.get('justificativa') or '')[:2000],
                         pergunta_just=t['pergunta_just']['texto'], tempo_resposta_s=corpo.get('tempo_resposta_s'),
                         tempo_justificativa_s=corpo.get('tempo_justificativa_s'), expirou=bool(corpo.get('expirou')),
                         confianca=corpo.get('confianca') if corpo.get('confianca') in (20, 40, 60, 80, 100) else None,
                         tempo_ultima_escolha_s=corpo.get('tempo_ultima_escolha_s'), mudancas=int(corpo.get('mudancas') or 0))
    t['estado'] = 'respondida'
    t['respondida'] = time.strftime('%Y-%m-%dT%H:%M:%S')
    _grava(pasta, xs)  # a resposta original é gravada ANTES de montar a revelação
    if t.get('grupo') and not corpo.get('_revelar'):
        return dict(tentativa=_publico(t), revelacao=None, aguarda_fim_do_round=True)
    rev = revelacao(pasta, partidas, t)
    t['resumo'] = dict(coincide=rev.get('coincide'), ganhou=rev.get('ganhou'), observado=rev.get('observado'))
    _grava(pasta, xs)
    return dict(tentativa=_publico(t), revelacao=rev)


def api(metodo, rota, q, corpo, partidas, pasta):
    g = lambda n: ((q.get(n) or [''])[0] if isinstance(q.get(n), list) else q.get(n)) or ''  # noqa: E731
    corpo = corpo or {}
    if rota == 'academy/pronto' and metodo == 'POST':
        return pronto(pasta, corpo)
    if rota == 'academy/escolha' and metodo == 'POST':
        return escolha(pasta, corpo)
    if rota == 'academy/partidas' and metodo == 'GET':
        out = []
        for p in sorted(partidas, key=lambda p: -(p.get('ts') or 0)):
            if p.get('pro'):
                continue
            m = _modelo(partidas, pasta, p['partida'])
            if m and m.get('replay'):
                out.append(dict(partida=p['partida'], mapa=p.get('mapa', ''), data=p.get('data', ''),
                                rounds=[dict(r=rd['r'], lado=rd['lado']) for rd in m['rounds']]))
        return dict(partidas=out)
    if rota == 'academy/iniciar' and metodo == 'POST':
        return iniciar(pasta, partidas, corpo)
    if rota == 'academy/responder' and metodo == 'POST':
        return responder(pasta, partidas, corpo)
    if rota == 'academy/reflexao' and metodo == 'POST':
        xs = _le(pasta)
        for x in xs:
            if x['id'] == corpo.get('id') and x['estado'] == 'respondida':
                x['reflexao'] = str(corpo.get('texto') or '')[:3000]
                x['reflexao_em'] = time.strftime('%Y-%m-%dT%H:%M:%S')
        _grava(pasta, xs)
        return dict(ok=True)
    if rota == 'academy/favorito' and metodo == 'POST':
        xs = _le(pasta)
        for x in xs:
            if x['id'] == corpo.get('id'):
                x['favorito'] = bool(corpo.get('valor'))
        _grava(pasta, xs)
        return dict(ok=True)
    if rota == 'academy/abrir' and metodo == 'GET':
        x = next((x for x in _le(pasta) if x['id'] == g('id')), None)
        if not x:
            return dict(erro='Tentativa não encontrada.')
        ka = _k_atual(x)
        if x['estado'] == 'aberta':  # retomar sem revelar nada
            est, err = estado_no_corte(pasta, partidas, ka, x['r'], x['t']) if ka is not None else (None, 'a demo desta tentativa não está mais neste PC')
            if est:
                est.pop('_rotulos', None)
            return _publico(x, est) if not err else dict(erro='Não foi possível reabrir esta tentativa: ' + err)
        est = None
        if ka is not None:
            est, _ = estado_no_corte(pasta, partidas, ka, x['r'], x['t'])
            if est:
                est.pop('_rotulos', None)
        return dict(tentativa=_publico(x, est), revelacao=revelacao(pasta, partidas, x))
    if rota == 'academy/historico' and metodo == 'GET':
        xs = _le(pasta)
        out = []
        for x in reversed(xs):
            ka = _k_atual(x)
            disp = ka is not None and os.path.exists(os.path.join(pasta, 'rp', f"deb_{ka}.json"))
            item = dict(id=x['id'], criada=x['criada'], modo=x['modo'], estado=x['estado'], favorito=x.get('favorito', False), categoria=x['categoria'],
                        tempo_limite=x['tempo_limite'], replay_disponivel=disp)
            item.update(modalidade=x.get('modalidade', 'decisao_rapida'), tipo=x.get('tipo', 'primeira'), confianca=(x.get('resposta') or {}).get('confianca'),
                        reflexao2=bool(x.get('reflexao2')))
            if x.get('grupo') and not x.get('grupo_revelado'):
                item.update(estado='guiado_em_andamento')
            elif x['estado'] == 'respondida':
                item.update(mapa=x.get('mapa'), r=x['r'], relogio=x.get('contexto', {}).get('relogio'), lado=x.get('contexto', {}).get('lado'),
                            decisao=x['resposta'].get('opcao_texto') or x['resposta'].get('outra') or ('tempo esgotado' if x['resposta'].get('expirou') else '—'),
                            coincide=(x.get('resumo') or {}).get('coincide'), ganhou=(x.get('resumo') or {}).get('ganhou'), reflexao=bool(x.get('reflexao') or x.get('reflexao2')))
            out.append(item)
        return dict(tentativas=out, rating='Em calibração', aviso='Sem pontuação: os exercícios ainda não têm rubrica validada (categoria "Estudo livre").')
    return dict(erro=f'rota desconhecida: {rota}')
