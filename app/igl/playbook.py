"""Playbook (Fase 3): biblioteca de estratégias, presets, editor tático, rounds x estratégia e plano x execução.

Arquivos (na pasta de dados do programa):
- playbook/estrategias.json   lista de estratégias (com histórico de versões, até 40 por estratégia)
- playbook/excluidas.json     estratégias excluídas (recuperáveis)
- playbook/rounds.json        "partida:round" -> {estrategia, nota, origem: MANUAL, quando}
- playbook/*.anterior.json    cópia anterior de cada arquivo, feita antes de cada gravação

Coordenadas: as mesmas do analisador (pixels do radar 1024x1024 de /radar/<radar>.png). Em mapas de vários andares
(Nuke, Vertigo, Train) cada ponto guarda o andar ('superior'/'inferior'); nada é projetado de um andar no outro.
"""
import copy
import itertools
import json
import os
import time
import uuid

from . import replaydata

TIPOS_ORIGEM = {'oficial': 'Oficial (cadastrada por você)', 'sugerida': 'Sugerida pelo sistema (modelo)', 'observada': 'Observada em demo',
                'importada': 'Importada', 'treino': 'Em treinamento', 'aprovada': 'Aprovada pelo time'}
MAPAS = {'Mirage': 'de_mirage', 'Dust2': 'de_dust2', 'Nuke': 'de_nuke', 'Inferno': 'de_inferno', 'Ancient': 'de_ancient',
         'Anubis': 'de_anubis', 'Overpass': 'de_overpass', 'Train': 'de_train', 'Vertigo': 'de_vertigo'}
ANDARES = {'de_nuke': 'de_nuke_lower', 'de_vertigo': 'de_vertigo_lower', 'de_train': 'de_train_lower'}
CAMPOS_TEXTO = ['codigo', 'nome', 'descricao', 'mapa', 'versao_mapa', 'lado', 'categoria', 'objetivo', 'dificuldade', 'ritmo', 'compra',
                'recursos', 'condicao_inicio', 'condicao_cancelamento', 'condicao_adaptacao', 'plano_principal', 'plano_alternativo',
                'plano_emergencia', 'responsavel_chamada', 'comunicacao', 'erros_comuns', 'posplant', 'recuperacao', 'obs_treinador', 'tipo_origem']
AVISO_MODELO = ('Modelo inicial do programa: só a estrutura (código, nome, lado, tipo). Posições, etapas e responsabilidades não foram '
                'preenchidas por suposição — defina com o seu time. Trate como proposta experimental até ser validada.')

# ---------------------------------------------------------------- presets (seção 7 e 8 da especificação)
P_TR = [('D1', 'Default', 'Default', 'médio', 'full'), ('D2', 'Default lento', 'Default', 'lento', 'full'), ('D3', 'Default agressivo', 'Default', 'rápido', 'full'),
        ('D4', 'Default aberto', 'Default', 'médio', 'full'), ('D5', 'Controle central', 'Controle de mapa', 'médio', 'full'),
        ('E1', 'Exec A', 'Execução', 'médio', 'full'), ('E2', 'Exec B', 'Execução', 'médio', 'full'), ('E3', 'Exec rápida A', 'Execução', 'rápido', 'full'),
        ('E4', 'Exec rápida B', 'Execução', 'rápido', 'full'), ('S1', 'Split A', 'Split', 'médio', 'full'), ('S2', 'Split B', 'Split', 'médio', 'full'),
        ('F1', 'Fake A com finalização B', 'Fake', 'médio', 'full'), ('F2', 'Fake B com finalização A', 'Fake', 'médio', 'full'),
        ('C1', 'Contact A', 'Contact', 'lento', 'full'), ('C2', 'Contact B', 'Contact', 'lento', 'full'), ('R1', 'Rush A', 'Rush', 'rápido', 'qualquer'),
        ('R2', 'Rush B', 'Rush', 'rápido', 'qualquer'), ('A1', 'Anti-agressão', 'Anti-estratégia', 'médio', 'full'), ('A2', 'Anti-eco', 'Anti-estratégia', 'médio', 'full'),
        ('P1', 'Pistol A', 'Pistol', 'médio', 'pistol'), ('P2', 'Pistol B', 'Pistol', 'médio', 'pistol'), ('EC1', 'Eco', 'Economia', 'rápido', 'eco'),
        ('EC2', 'Half Buy', 'Economia', 'médio', 'semi'), ('EC3', 'Force Buy', 'Economia', 'rápido', 'force'), ('EC4', 'Hero Buy', 'Economia', 'médio', 'semi')]
P_CT = [('CT1', 'Defesa padrão', 'Defesa', 'médio', 'full'), ('CT2', 'Defesa passiva', 'Defesa', 'lento', 'full'), ('CT3', 'Disputa de controle de mapa', 'Controle de mapa', 'rápido', 'full'),
        ('CT4', 'Reforço A', 'Reforço', 'médio', 'full'), ('CT5', 'Reforço B', 'Reforço', 'médio', 'full'), ('CT6', 'Retake A', 'Retake', 'médio', 'qualquer'),
        ('CT7', 'Retake B', 'Retake', 'médio', 'qualquer'), ('CT8', 'Anti-rush', 'Anti-estratégia', 'rápido', 'full'), ('CT9', 'Stack', 'Defesa', 'médio', 'full'),
        ('CT10', 'Anti-eco', 'Anti-estratégia', 'médio', 'full'), ('CT11', 'Pistol', 'Pistol', 'médio', 'pistol'), ('CT12', 'Defesa adaptativa', 'Defesa', 'médio', 'full')]
P_MIRAGE_TR = [('M01', 'Default 1-3-1', 'Default'), ('M02', 'Default aberto 2-2-1', 'Default'), ('M03', 'Default com presença B', 'Default'), ('M04', 'Exec A', 'Execução'),
               ('M05', 'Exec B', 'Execução'), ('M06', 'Split A', 'Split'), ('M07', 'Split B', 'Split'), ('M08', 'Contact B', 'Contact'), ('M09', 'Fake A', 'Fake'),
               ('M10', 'Fake B', 'Fake'), ('M11', 'Anti-agressão', 'Anti-estratégia'), ('M12', 'Controle central', 'Controle de mapa')]
P_MIRAGE_CT = [('MC01', 'Defesa padrão', 'Defesa'), ('MC02', 'Reforço A', 'Reforço'), ('MC03', 'Reforço B', 'Reforço'), ('MC04', 'Controle central', 'Controle de mapa'),
               ('MC05', 'Defesa passiva', 'Defesa'), ('MC06', 'Retake A', 'Retake'), ('MC07', 'Retake B', 'Retake'), ('MC08', 'Anti-rush', 'Anti-estratégia')]
# apelidos de regiões da Mirage (nome oficial do radar -> outros nomes). Não substituem os apelidos que você já deu.
ALIASES_MIRAGE = {'Window': ['Janela'], 'Connector': ['Conector'], 'Apartments': ['Tapete', 'Apartamentos'], 'Market': ['Mercado'], 'Palace|Interior': ['Palácio', 'Palace'],
                  'Ramp': ['Rampa'], 'Catwalk': ['Ligação B', 'Short'], 'Underpass': ['Passagem inferior']}


def presets():
    gerais = [dict(codigo=c, nome=n, lado='TR', categoria=cat, ritmo=rt, compra=cp) for c, n, cat, rt, cp in P_TR] + \
             [dict(codigo=c, nome=n, lado='CT', categoria=cat, ritmo=rt, compra=cp) for c, n, cat, rt, cp in P_CT]
    mirage = [dict(codigo=c, nome=n, lado='TR', categoria=cat, mapa='Mirage') for c, n, cat in P_MIRAGE_TR] + \
             [dict(codigo=c, nome=n, lado='CT', categoria=cat, mapa='Mirage') for c, n, cat in P_MIRAGE_CT]
    return dict(gerais=gerais, mirage=mirage)


# ---------------------------------------------------------------- armazenamento
def _dir(pasta):
    d = os.path.join(pasta, 'playbook')
    os.makedirs(d, exist_ok=True)
    return d


def _le(pasta, nome, padrao):
    try:
        return json.load(open(os.path.join(_dir(pasta), nome), encoding='utf-8'))
    except (OSError, ValueError):
        return copy.deepcopy(padrao)


def _grava(pasta, nome, dados):
    f = os.path.join(_dir(pasta), nome)
    if os.path.exists(f):
        try:
            os.replace(f, f.replace('.json', '.anterior.json'))
        except OSError:
            pass
    tmp = f + '.tmp'
    json.dump(dados, open(tmp, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    os.replace(tmp, f)


def nova(**kw):
    agora = time.strftime('%Y-%m-%dT%H:%M:%S')
    e = {c: '' for c in CAMPOS_TEXTO}
    e.update(id=uuid.uuid4().hex[:12], tipo_origem='oficial', tags=[], regioes=[], referencias=[], favorito=False, jogadores_rec=5,
             variacao_de='', experimental=False, aviso='', criada=agora, atualizada=agora, versoes=[],
             quadro=dict(jogadores=[dict(slot=i + 1, funcao='', responsabilidade='', regiao='') for i in range(5)],
                         etapas=[dict(id='e1', nome='Saída', t=0.0, descricao='', posicoes={}, desenhos=[])]))
    e.update({k: v for k, v in kw.items() if v is not None})
    return e


def _limpa(e):
    """Mantém só campos conhecidos e tipos válidos (uma importação não pode quebrar o arquivo)."""
    base = nova()
    out = {k: e.get(k, base[k]) for k in base}
    for c in CAMPOS_TEXTO:
        out[c] = str(out[c] or '')[:4000]
    out['tags'] = [str(t)[:40] for t in (out['tags'] or [])][:30]
    out['regioes'] = [str(t)[:60] for t in (out['regioes'] or [])][:30]
    out['referencias'] = [str(t)[:300] for t in (out['referencias'] or [])][:30]
    out['favorito'] = bool(out['favorito'])
    out['experimental'] = bool(out['experimental'])
    try:
        out['jogadores_rec'] = max(1, min(5, int(out['jogadores_rec'] or 5)))
    except (TypeError, ValueError):
        out['jogadores_rec'] = 5
    q = out['quadro'] if isinstance(out['quadro'], dict) else base['quadro']
    js = q.get('jogadores') if isinstance(q.get('jogadores'), list) else base['quadro']['jogadores']
    js = [dict(slot=int(j.get('slot', i + 1)), funcao=str(j.get('funcao', ''))[:60], responsabilidade=str(j.get('responsabilidade', ''))[:400],
               regiao=str(j.get('regiao', ''))[:60]) for i, j in enumerate(js[:5])]
    ets = []
    for i, et in enumerate((q.get('etapas') or [])[:30]):
        pos = {}
        for sl, p in (et.get('posicoes') or {}).items():
            try:
                pos[str(int(sl))] = dict(x=float(p['x']), y=float(p['y']), andar=str(p.get('andar') or 'superior'))
            except (TypeError, ValueError, KeyError):
                pass
        des = []
        for d in (et.get('desenhos') or [])[:200]:
            try:
                des.append(dict(tipo=str(d.get('tipo', 'seta'))[:12], pts=[[float(a), float(b)] for a, b in (d.get('pts') or [])][:200],
                                texto=str(d.get('texto', ''))[:200], cor=str(d.get('cor', ''))[:16], slot=d.get('slot'), util=str(d.get('util', ''))[:12],
                                andar=str(d.get('andar') or 'superior')))
            except (TypeError, ValueError):
                pass
        try:
            t = float(et.get('t') or 0)
        except (TypeError, ValueError):
            t = 0.0
        ets.append(dict(id=str(et.get('id') or f'e{i + 1}')[:20], nome=str(et.get('nome', ''))[:80], t=max(0.0, min(160.0, t)),
                        descricao=str(et.get('descricao', ''))[:1000], posicoes=pos, desenhos=des))
    out['quadro'] = dict(jogadores=js, etapas=ets or base['quadro']['etapas'])
    out['versoes'] = out['versoes'][-40:] if isinstance(out['versoes'], list) else []
    if out['tipo_origem'] not in TIPOS_ORIGEM:
        out['tipo_origem'] = 'oficial'
    return out


def _resumo_mudanca(a, b):
    if a is None:
        return 'criada'
    ch = [k for k in CAMPOS_TEXTO + ['tags', 'regioes', 'referencias', 'jogadores_rec'] if a.get(k) != b.get(k)]
    if a.get('quadro') != b.get('quadro'):
        ch.append('quadro tático')
    return ('alterou: ' + ', '.join(ch)) if ch else 'sem mudança de conteúdo'


def salvar(pasta, e):
    es = _le(pasta, 'estrategias.json', [])
    e = _limpa(e)
    ant = next((x for x in es if x['id'] == e['id']), None)
    e['versoes'] = (ant or {}).get('versoes', [])
    resumo = _resumo_mudanca(ant, e)
    if ant is not None and resumo == 'sem mudança de conteúdo':
        return ant
    e['criada'] = (ant or e)['criada']
    e['atualizada'] = time.strftime('%Y-%m-%dT%H:%M:%S')
    snap = {k: copy.deepcopy(v) for k, v in e.items() if k != 'versoes'}
    e['versoes'] = (e['versoes'] + [dict(v=len(e['versoes']) + 1, quando=e['atualizada'], resumo=resumo, dados=snap)])[-40:]
    es = [x for x in es if x['id'] != e['id']] + [e]
    _grava(pasta, 'estrategias.json', es)
    return e


# ---------------------------------------------------------------- posições iniciais observadas (spawn)
def spawn_observado(partidas, pasta, mapa, lado):
    """Posições dos jogadores do seu time no início do round mais recente desse mapa e lado (OBSERVADO nas suas demos)."""
    from . import modelos
    alvo = 'TR' if lado == 'TR' else 'CT'
    for m in reversed(modelos([p for p in partidas if p.get('mapa') == mapa], pasta)):
        rp = replaydata.carrega(pasta, m['partida'])
        if not rp:
            continue
        el = {x['nome']: x['time'] for x in m['elenco']}
        for rd in reversed(m['rounds']):
            if rd['lado'] != alvo:
                continue
            pos = []
            for (r, p) in rp['quadros']:
                if r != rd['r'] or el.get(rp['nomes'].get(p)) != 'meu':
                    continue
                x = replaydata.posicao(rp, r, p, 0.0)
                if x:
                    pos.append((x[0], x[1]))
            if len(pos) >= 3:
                pos.sort()
                return dict(posicoes={str(i + 1): dict(x=round(x, 1), y=round(y, 1), andar='superior') for i, (x, y) in enumerate(pos[:5])},
                            fonte=f"posições observadas no início do round {rd['r']} da partida de {m['data']} (#{m['partida']})", origem='OBSERVADO')
    return None


def _de_preset(pr, mapa, partidas, pasta):
    e = nova(codigo=pr['codigo'], nome=pr['nome'], lado=pr['lado'], categoria=pr.get('categoria', ''), ritmo=pr.get('ritmo', ''),
             compra=pr.get('compra', ''), mapa=mapa or pr.get('mapa', ''), tipo_origem='sugerida', experimental=True, aviso=AVISO_MODELO)
    if e['mapa']:
        sp = spawn_observado(partidas, pasta, e['mapa'], e['lado'])
        if sp:
            e['quadro']['etapas'][0].update(posicoes=sp['posicoes'], descricao='Posições iniciais: ' + sp['fonte'] + '.')
    return e


# ---------------------------------------------------------------- estatísticas e rounds
def _rounds_igl(partidas, pasta):
    from . import modelos
    return {(rd['partida'], rd['r']): rd for m in modelos(partidas, pasta) for rd in m['rounds']}


def estatisticas(es, assoc, rds):
    from ..estat.prop import wilson
    por = {}
    for ch, a in assoc.items():
        k, r = (int(x) for x in ch.split(':'))
        rd = rds.get((k, r))
        if rd is None or not a.get('estrategia'):
            continue
        por.setdefault(a['estrategia'], []).append(rd)
    out = {}
    for e in es:
        xs = por.get(e['id'], [])
        v = sum(1 for rd in xs if rd['ganhou'])
        out[e['id']] = dict(usos=len(xs), vitorias=v, derrotas=len(xs) - v, taxa=round(100.0 * v / len(xs), 1) if xs else None,
                            ic=wilson(v, len(xs)) if xs else None, ultima=max((rd.get('data') or '' for rd in xs), default='') if xs else '',
                            ultima_ts=max((rd.get('ts') or 0 for rd in xs), default=0) if xs else 0,
                            rounds=[dict(partida=rd['partida'], r=rd['r'], ganhou=rd['ganhou'], data=rd.get('data', ''), mapa=rd['mapa']) for rd in xs])
    return out


def execucao(pasta, partidas, e, k, r, mapa_slots=None):
    """Planejamento x execução real num round: trajetórias do seu time e distância de cada jogador planejado ao real em cada etapa."""
    from . import modelos
    rp = replaydata.carrega(pasta, k)
    m = next((x for x in modelos([p for p in partidas if int(p['partida']) == int(k)], pasta)), None)
    if not rp or not m:
        return dict(erro='Partida sem replay gravado.')
    el = {x['nome']: x['time'] for x in m['elenco']}
    meus = [p for (rr, p) in rp['quadros'] if rr == int(r) and el.get(rp['nomes'].get(p)) == 'meu']
    trilhas = {}
    for p in meus:
        tr = replaydata.trilha(rp, int(r), p)
        trilhas[p] = [x for i, x in enumerate(tr) if i % 2 == 0]  # 0,5 s
    etapas = e['quadro']['etapas']
    mpp = replaydata.m_por_px(rp)
    # associação jogador planejado -> jogador real: pela primeira etapa com posições (menor soma de distâncias)
    ref = next((et for et in etapas if et['posicoes']), None)
    slots = sorted(ref['posicoes'], key=int) if ref else []
    assoc = {}
    if mapa_slots:
        assoc = {str(s): int(p) for s, p in mapa_slots.items()}
    elif ref and meus:
        def pos_real(p, t):
            x = replaydata.posicao(rp, int(r), p, t)
            return (x[0], x[1]) if x else None
        melhor = None
        for perm in itertools.permutations(meus, min(len(meus), len(slots))):
            soma = 0.0
            for s, p in zip(slots, perm):
                pr = pos_real(p, ref['t'])
                pl = ref['posicoes'][s]
                soma += ((pr[0] - pl['x']) ** 2 + (pr[1] - pl['y']) ** 2) ** 0.5 if pr else 1e4
            if melhor is None or soma < melhor[0]:
                melhor = (soma, dict(zip(slots, perm)))
        assoc = melhor[1] if melhor else {}
    linhas = []
    for et in etapas:
        ds = {}
        for s, pl in et['posicoes'].items():
            p = assoc.get(s)
            x = replaydata.posicao(rp, int(r), p, et['t']) if p is not None else None
            ds[s] = None if not x else round(((x[0] - pl['x']) ** 2 + (x[1] - pl['y']) ** 2) ** 0.5 * mpp, 1)
            if x and x[3] is not None and x[3] <= 0:
                ds[s] = None
        vals = [v for v in ds.values() if v is not None]
        linhas.append(dict(etapa=et['nome'], t=et['t'], dist=ds, media=round(sum(vals) / len(vals), 1) if vals else None))
    rd = next((x for x in m['rounds'] if x['r'] == int(r)), None)
    multi = rp.get('radar') in ANDARES
    return dict(partida=int(k), r=int(r), radar=rp.get('radar'), ganhou=rd['ganhou'] if rd else None, lado=rd['lado'] if rd else None,
                jogadores={str(p): rp['nomes'].get(p, '') for p in meus}, associacao={s: p for s, p in assoc.items()},
                trilhas={str(p): [[t, x, y] for t, x, y, hp in tr if hp is None or hp > 0] for p, tr in trilhas.items()}, etapas=linhas,
                limitacoes=['Associação jogador planejado → real pela menor distância na primeira etapa com posições (você pode trocar).'] +
                (['Mapa de vários andares sem altura nos quadros: a distância é no plano e pode juntar andares.'] if multi else []))


# ---------------------------------------------------------------- API
def api(metodo, rota, q, corpo, partidas, pasta):
    g = lambda n: ((q.get(n) or [''])[0] if isinstance(q.get(n), list) else q.get(n)) or ''  # noqa: E731
    corpo = corpo or {}
    es = _le(pasta, 'estrategias.json', [])
    if rota == 'playbook' and metodo == 'GET':
        try:
            from .backup import religa_pendentes
            religa_pendentes(pasta)
        except Exception:
            pass
        assoc = _le(pasta, 'rounds.json', {})
        rds = _rounds_igl(partidas, pasta)
        return dict(estrategias=[{k: v for k, v in e.items() if k != 'versoes'} | dict(n_versoes=len(e.get('versoes', []))) for e in es],
                    excluidas=[dict(id=e['id'], nome=e['nome'], codigo=e['codigo'], mapa=e['mapa'], lado=e['lado']) for e in _le(pasta, 'excluidas.json', [])],
                    estatisticas=estatisticas(es, assoc, rds), associacoes=assoc, presets=presets(), tipos_origem=TIPOS_ORIGEM,
                    mapas=MAPAS, andares=ANDARES, aliases_mirage=ALIASES_MIRAGE, aviso_modelo=AVISO_MODELO)
    if rota == 'playbook/estrategia' and metodo == 'GET':
        e = next((x for x in es if x['id'] == g('id')), None)
        return dict(estrategia=e) if e else dict(erro='estratégia não encontrada')
    if rota == 'playbook/salvar' and metodo == 'POST':
        e = corpo.get('estrategia') or {}
        if not e.get('id'):
            e = nova(**{k: v for k, v in e.items() if k in nova()})
        return dict(estrategia=salvar(pasta, e))
    if rota == 'playbook/duplicar' and metodo == 'POST':
        o = next((x for x in es if x['id'] == corpo.get('id')), None)
        if not o:
            return dict(erro='estratégia não encontrada')
        c = copy.deepcopy(o)
        c.update(id=uuid.uuid4().hex[:12], versoes=[], favorito=False)
        if corpo.get('variacao'):
            c.update(variacao_de=o['id'], nome=o['nome'] + ' (variação)', codigo=(o['codigo'] + 'v') if o['codigo'] else '')
        else:
            c.update(nome=o['nome'] + ' (cópia)')
        return dict(estrategia=salvar(pasta, c))
    if rota == 'playbook/excluir' and metodo == 'POST':
        o = next((x for x in es if x['id'] == corpo.get('id')), None)
        if not o:
            return dict(erro='estratégia não encontrada')
        ex = _le(pasta, 'excluidas.json', [])
        _grava(pasta, 'excluidas.json', [x for x in ex if x['id'] != o['id']] + [o])
        _grava(pasta, 'estrategias.json', [x for x in es if x['id'] != o['id']])
        return dict(ok=True)
    if rota == 'playbook/recuperar' and metodo == 'POST':
        ex = _le(pasta, 'excluidas.json', [])
        o = next((x for x in ex if x['id'] == corpo.get('id')), None)
        if not o:
            return dict(erro='não está entre as excluídas')
        _grava(pasta, 'estrategias.json', [x for x in es if x['id'] != o['id']] + [o])
        _grava(pasta, 'excluidas.json', [x for x in ex if x['id'] != o['id']])
        return dict(ok=True)
    if rota == 'playbook/favorito' and metodo == 'POST':
        for x in es:
            if x['id'] == corpo.get('id'):
                x['favorito'] = bool(corpo.get('valor'))
        _grava(pasta, 'estrategias.json', es)
        return dict(ok=True)
    if rota == 'playbook/restaurar_versao' and metodo == 'POST':
        o = next((x for x in es if x['id'] == corpo.get('id')), None)
        v = next((x for x in (o or {}).get('versoes', []) if x['v'] == corpo.get('v')), None)
        if not v:
            return dict(erro='versão não encontrada')
        d = copy.deepcopy(v['dados'])
        d['id'] = o['id']
        return dict(estrategia=salvar(pasta, d))
    if rota == 'playbook/preset' and metodo == 'POST':
        pr = presets()
        cods = corpo.get('codigos') or [corpo.get('codigo')]
        fonte = pr['mirage'] if corpo.get('conjunto') == 'mirage' else pr['gerais']
        criadas = []
        for c in cods:
            p = next((x for x in fonte if x['codigo'] == c), None)
            if p:
                criadas.append(salvar(pasta, _de_preset(p, corpo.get('mapa') or p.get('mapa', ''), partidas, pasta)))
        return dict(criadas=[dict(id=e['id'], nome=e['nome']) for e in criadas])
    if rota == 'playbook/associar' and metodo == 'POST':
        assoc = _le(pasta, 'rounds.json', {})
        ch = f"{int(corpo['partida'])}:{int(corpo['r'])}"
        if corpo.get('estrategia'):
            assoc[ch] = dict(estrategia=corpo['estrategia'], nota=str(corpo.get('nota', ''))[:400], origem='MANUAL', quando=time.strftime('%Y-%m-%dT%H:%M:%S'))
        else:
            assoc.pop(ch, None)
        _grava(pasta, 'rounds.json', assoc)
        return dict(ok=True)
    if rota == 'playbook/rounds' and metodo == 'GET':
        assoc = _le(pasta, 'rounds.json', {})
        rds = _rounds_igl([p for p in partidas if not g('mapa') or p.get('mapa') == g('mapa')], pasta)
        out = []
        for (k, r), rd in sorted(rds.items(), key=lambda kv: (-(kv[1].get('ts') or 0), kv[0][1])):
            if g('lado') and rd['lado'] != g('lado'):
                continue
            a = assoc.get(f'{k}:{r}') or {}
            out.append(dict(partida=k, r=r, mapa=rd['mapa'], data=rd.get('data', ''), lado=rd['lado'], ganhou=rd['ganhou'], compra=rd['compra_meu'],
                            plant=rd['site'] if rd['plant_time'] == 'meu' else None, estrategia=a.get('estrategia', ''), nota=a.get('nota', '')))
        return dict(rounds=out)
    if rota == 'playbook/execucao' and metodo == 'GET':
        e = next((x for x in es if x['id'] == g('id')), None)
        if not e:
            return dict(erro='estratégia não encontrada')
        ms = json.loads(g('slots')) if g('slots') else None
        return execucao(pasta, partidas, e, int(g('k')), int(g('r')), ms)
    if rota == 'playbook/spawn' and metodo == 'GET':
        return spawn_observado(partidas, pasta, g('mapa'), g('lado')) or dict(erro='sem round desse mapa e lado nas suas demos')
    if rota == 'playbook/exportar' and metodo == 'GET':
        sel = set(filter(None, g('ids').split(',')))
        return dict(formato='analisador-cs2/playbook', versao=1, estrategias=[{k: v for k, v in e.items() if k != 'versoes'} for e in es if not sel or e['id'] in sel])
    if rota == 'playbook/importar' and metodo == 'POST':
        ids = {e['id'] for e in es}
        n = 0
        for e in (corpo.get('estrategias') or [])[:500]:
            e = dict(e)
            if e.get('id') in ids:
                e['id'] = uuid.uuid4().hex[:12]
            e['tipo_origem'] = 'importada'
            e['versoes'] = []
            salvar(pasta, e)
            n += 1
        return dict(importadas=n)
    if rota.startswith('playbook/funcoes'):
        from . import funcoes
        return funcoes.api(metodo, rota, q, corpo, partidas, pasta)
    return dict(erro=f'rota desconhecida: {rota}')
