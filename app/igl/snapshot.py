"""Snapshots temporais (preparação do IGL Academy / Simulador de Decisões, seção 34 do roadmap).

estado(k, r, t, perspectiva) devolve o round congelado no segundo t, SEM nada que aconteceu depois de t:
- 'espectador': tudo o que a demo mostra até t (posições de todos);
- 'time': o que o seu time sabia — os seus jogadores e, dos adversários, só os que estavam vistos pelo time em t
  (tabela de neblina: intervalos em que o jogo marcou o adversário como visto) ou a última posição vista, com a idade;
- 'jogador': o que um jogador sabia. A demo gravada guarda a visão do TIME, não a de cada jogador; por isso, por
  enquanto, é igual à do time e vem marcada como aproximação.
O resultado do round nunca entra em 'time' nem em 'jogador'. Checkpoints de decisão e antes/depois de um evento
usam a mesma função. Exercícios ficam em <dados>/academy/exercicios.json, ligados a (partida, round, segundo).
"""
import json
import os
import time
import uuid

from . import replaydata
from . import rounds as rounds_m
from .rounds import TEMPO_C4, TEMPO_ROUND

PERSPECTIVAS = ('espectador', 'time', 'jogador')


def _modelo(partidas, pasta, k):
    from . import modelos
    return next((m for m in modelos([p for p in partidas if int(p['partida']) == int(k)], pasta)), None)


def _neblina(pasta, k):
    try:
        d = json.load(open(os.path.join(pasta, 'rp', f'deb_{k}.json'), encoding='utf-8'))
    except (OSError, ValueError):
        return {}
    from .rounds import da_partida, _r
    from ..estat.ids import do_arquivo
    if not do_arquivo(d, k):   # deb de outra partida: sem a neblina dele
        return {}
    out = {}
    for x in da_partida(d, k).get('neblina') or []:
        if _r(x) is None:
            continue
        iv = []
        for par in str(x.get('iv') or '').split(';'):
            try:
                a, b = par.split('-')
                iv.append((float(a), float(b)))
            except ValueError:
                pass
        out[(_r(x), str(x.get('nome')).strip())] = iv
    return out


def estado(pasta, partidas, k, r, t, perspectiva='time'):
    k, r, t = int(k), int(r), float(t)
    if perspectiva not in PERSPECTIVAS:
        perspectiva = 'time'
    m = _modelo(partidas, pasta, k)
    rp = replaydata.carrega(pasta, k)
    if not m or not rp:
        return dict(erro='partida sem modelo ou sem replay')
    rd = next((x for x in m['rounds'] if x['r'] == r), None)
    if not rd:
        return dict(erro='round não encontrado')
    el = {x['nome']: x for x in m['elenco']}
    neb = _neblina(pasta, k)
    jog, avisos = [], []
    for (rr, p), _ in rp['quadros'].items():
        if rr != r:
            continue
        nome = rp['nomes'].get(p, '')
        e = el.get(nome, {})
        lado_time = e.get('time')
        pos = replaydata.posicao(rp, r, p, t)
        morto = any(x['vitima'] == nome and x['t'] <= t for x in rd['mortes'])
        item = dict(p=p, nome=nome, steamid=e.get('steamid', ''), time=lado_time, vivo=not morto,
                    x=pos[0] if pos else None, y=pos[1] if pos else None, hp=pos[3] if pos else None,
                    conhecimento='visível ao espectador' if perspectiva == 'espectador' and lado_time == 'adv' else 'visto')
        if perspectiva != 'espectador' and lado_time == 'adv' and not morto:
            iv = neb.get((r, nome), [])
            agora = any(a <= t <= b for a, b in iv)
            if not agora:
                vistos = [b for a, b in iv if b <= t]
                if vistos:
                    tv = max(vistos)
                    pv = replaydata.posicao(rp, r, p, tv)
                    item.update(x=pv[0] if pv else None, y=pv[1] if pv else None, hp=None, conhecimento='última posição vista', idade_s=round(t - tv, 2))
                else:
                    item.update(x=None, y=None, hp=None, conhecimento='desconhecido')
        jog.append(item)
    mortes = [dict(t=x['t'], matador=x['matador'], vitima=x['vitima'], troca=rounds_m.trade_kill(x)) for x in rd['mortes'] if x['t'] <= t]
    es = [e for e in rd['estados'] if e['t'] <= t]
    vivos = (es[-1]['meu'], es[-1]['adv']) if es else None
    plantada = rd['plant_t'] is not None and rd['plant_t'] <= t
    relogio = max(0.0, TEMPO_C4 - (t - rd['plant_t'])) if plantada else max(0.0, TEMPO_ROUND - t)
    if perspectiva == 'jogador':
        avisos.append('A demo guarda a visão do time, não a de cada jogador: esta perspectiva é aproximada pela do time.')
    out = dict(partida=k, r=r, t=t, perspectiva=perspectiva, mapa=m['mapa'], radar=rp.get('radar'), lado=rd['lado'],
               relogio=round(relogio, 1), relogio_tipo='bomba' if plantada else 'round', plantada=plantada,
               site=rd['site'] if plantada else None, vivos=vivos, jogadores=jog, mortes=mortes,
               compra=dict(meu=rd['compra_meu'], adv=rd['compra_adv'] if perspectiva == 'espectador' else None),
               sem_futuro=True, avisos=avisos)
    if perspectiva == 'espectador':
        out['aviso_espectador'] = 'Inclui posições de adversários que o seu time não via: use só para revisão, não para treino de decisão.'
    return out


def checkpoints(rd):
    """Momentos relevantes do round para decisão (sem olhar o resultado): primeiro contato, mudanças de vantagem
    numérica, plant e 10 s antes do fim do tempo."""
    cps = []
    if rd['mortes']:
        cps.append(dict(t=max(0.0, rd['mortes'][0]['t'] - 3), tipo='antes do primeiro contato'))
    for e in rd['estados'][1:]:
        if e['meu'] > 0 and e['adv'] > 0:
            cps.append(dict(t=e['t'] + 0.5, tipo=f"situação {e['meu']}x{e['adv']}"))
    if rd['plant_t'] is not None:
        cps.append(dict(t=max(0.0, rd['plant_t'] - 2), tipo='antes do plant'))
        cps.append(dict(t=rd['plant_t'] + 1, tipo='depois do plant'))
    elif rd['t_fim'] is not None and rd['t_fim'] > 95:
        cps.append(dict(t=TEMPO_ROUND - 25, tipo='25 s para o fim sem plant'))
    return sorted(cps, key=lambda c: c['t'])


def _ex_arq(pasta):
    d = os.path.join(pasta, 'academy')
    os.makedirs(d, exist_ok=True)
    return os.path.join(d, 'exercicios.json')


def api(metodo, rota, q, corpo, partidas, pasta):
    g = lambda n: ((q.get(n) or [''])[0] if isinstance(q.get(n), list) else q.get(n)) or ''  # noqa: E731
    if rota == 'snapshot' and metodo == 'GET':
        return estado(pasta, partidas, g('k'), g('r'), g('t') or 0, g('perspectiva') or 'time')
    if rota == 'snapshot/antes_depois' and metodo == 'GET':
        t, d = float(g('t') or 0), float(g('delta') or 1)
        return dict(antes=estado(pasta, partidas, g('k'), g('r'), max(0.0, t - d), g('perspectiva') or 'time'),
                    depois=estado(pasta, partidas, g('k'), g('r'), t + d, g('perspectiva') or 'time'))
    if rota == 'snapshot/checkpoints' and metodo == 'GET':
        m = _modelo(partidas, pasta, g('k'))
        rd = next((x for x in (m or {}).get('rounds', []) if x['r'] == int(g('r') or 0)), None)
        return dict(checkpoints=checkpoints(rd)) if rd else dict(erro='round não encontrado')
    if rota == 'snapshot/exercicios' and metodo == 'GET':
        try:
            return dict(exercicios=json.load(open(_ex_arq(pasta), encoding='utf-8')))
        except (OSError, ValueError):
            return dict(exercicios=[])
    if rota == 'snapshot/exercicio' and metodo == 'POST':
        try:
            xs = json.load(open(_ex_arq(pasta), encoding='utf-8'))
        except (OSError, ValueError):
            xs = []
        c = corpo or {}
        x = dict(id=c.get('id') or uuid.uuid4().hex[:12], partida=int(c['partida']), r=int(c['r']), t=float(c['t']),
                 perspectiva=c.get('perspectiva') if c.get('perspectiva') in PERSPECTIVAS else 'time',
                 pergunta=str(c.get('pergunta', ''))[:500], opcoes=[str(o)[:200] for o in (c.get('opcoes') or [])][:6],
                 origem=c.get('origem') or 'MANUAL', criado=time.strftime('%Y-%m-%dT%H:%M:%S'))
        xs = [e for e in xs if e['id'] != x['id']] + [x]
        f = _ex_arq(pasta)
        json.dump(xs, open(f + '.tmp', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        os.replace(f + '.tmp', f)
        return dict(exercicio=x)
    return dict(erro=f'rota desconhecida: {rota}')
