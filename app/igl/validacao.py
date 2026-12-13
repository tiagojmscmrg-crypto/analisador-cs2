"""Validação assistida pelo usuário: regiões do mapa e alternativas do Academy.

Tudo fica neste PC, em listas só de acréscimo (o histórico nunca é apagado; a marcação atual é a mais recente).
Uma aprovação é a opinião de uma pessoa sobre um caso: não vira validação estatística nem muda regras sozinha.
- `academy/avaliacao_alternativas.json`: marcações das alternativas de uma tentativa respondida
  (adequada / redundante / inadequada) e sugestões de alternativa ausente, com observação e o contexto do corte.
- `regioes/revisao.json`: revisão de cada região (aprovar / corrigir / rejeitar / revisar depois), com observação.
  Aprovar marca a região como "validada" e corrigir grava o novo contorno como "editada" (pelo editor de regiões, com
  histórico de versões); rejeitar e adiar não mudam a região, só a revisão.
"""
import json
import os
import time
import uuid

MARCAS_ALT = ('adequada', 'redundante', 'inadequada', 'sugestao')
ACOES_REG = ('aprovar', 'corrigir', 'rejeitar', 'adiar')
ROT_REG = dict(aprovar='Aprovada', corrigir='Corrigida', rejeitar='Rejeitada', adiar='Revisar depois')
AVISO = 'A sua marcação vale para este caso, neste PC. Não é uma validação estatística e não muda as regras automaticamente.'


def _arq(pasta, rel):
    f = os.path.join(pasta, rel)
    os.makedirs(os.path.dirname(f), exist_ok=True)
    return f


def _le(pasta, rel):
    try:
        return json.load(open(_arq(pasta, rel), encoding='utf-8'))
    except (OSError, ValueError):
        return []


def _grava(pasta, rel, xs):
    f = _arq(pasta, rel)
    json.dump(xs, open(f + '.tmp', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    os.replace(f + '.tmp', f)


ALT = 'academy/avaliacao_alternativas.json'
REG = 'regioes/revisao.json'


# ---------------------------------------------------------------- alternativas
def marcar_alternativa(pasta, corpo):
    from . import academy as ac
    t = next((x for x in ac._le(pasta) if x['id'] == corpo.get('tentativa')), None)
    if not t or t['estado'] != 'respondida':
        return dict(erro='Só dá para avaliar as alternativas depois da resposta.')
    marca = corpo.get('marca')
    if marca not in MARCAS_ALT:
        return dict(erro='Marcação inválida.')
    op = corpo.get('opcao')
    textos = {o['id']: o['texto'] for o in t['opcoes']}
    if marca == 'sugestao':
        texto = str(corpo.get('texto') or '').strip()[:200]
        if not texto:
            return dict(erro='Escreva a alternativa que faltou.')
        op = None
    else:
        if op not in textos:
            return dict(erro='Alternativa desconhecida.')
        texto = textos[op]
    c = t.get('contexto') or {}
    xs = _le(pasta, ALT)
    x = dict(id=uuid.uuid4().hex[:12], quando=time.strftime('%Y-%m-%dT%H:%M:%S'), tentativa=t['id'], opcao=op, texto=texto, marca=marca,
             obs=str(corpo.get('obs') or '').strip()[:600], mapa=t.get('mapa'), lado=c.get('lado'), vivos=c.get('vivos'), plantada=c.get('plantada'),
             relogio=c.get('relogio'), modalidade=t.get('modalidade'), versao_regras='alternativas-1')
    xs.append(x)
    _grava(pasta, ALT, xs)
    return dict(ok=True, item=x)


def alternativas_da_tentativa(pasta, tid):
    xs = [x for x in _le(pasta, ALT) if x.get('tentativa') == tid]
    atual = {}
    for x in xs:
        if x['marca'] != 'sugestao':
            atual[x['opcao']] = x
    return dict(atual=atual, sugestoes=[x for x in xs if x['marca'] == 'sugestao'], historico=xs, aviso=AVISO)


def resumo_alternativas(pasta):
    """Contagem das marcações mais recentes por alternativa e situação (lado, antes/depois do plant). Só descreve."""
    ult = {}
    for x in _le(pasta, ALT):
        if x['marca'] != 'sugestao':
            ult[(x['tentativa'], x['opcao'])] = x
    tab = {}
    for x in ult.values():
        ch = (x['texto'], x.get('lado') or '?', 'depois do plant' if x.get('plantada') else 'antes do plant')
        d = tab.setdefault(ch, dict(texto=ch[0], lado=ch[1], fase=ch[2], adequada=0, redundante=0, inadequada=0))
        d[x['marca']] += 1
    sug = [dict(texto=x['texto'], lado=x.get('lado'), obs=x.get('obs'), quando=x['quando']) for x in _le(pasta, ALT) if x['marca'] == 'sugestao']
    return dict(tabela=sorted(tab.values(), key=lambda d: (d['lado'], d['fase'], d['texto'])), sugestoes=sug, aviso=AVISO)


# ---------------------------------------------------------------- regiões
def revisao_regioes(pasta, partidas, radar):
    from . import regioes, navegavel
    d = regioes.carrega(pasta, radar)
    if not d:
        return dict(erro='Sem regiões para este radar.')
    hist = [x for x in _le(pasta, REG) if x.get('radar') == radar]
    ult = {}
    for x in hist:
        ult[x['regiao']] = x
    try:
        conf = {x['id']: x for x in navegavel.relatorio(pasta, partidas, radar).get('regioes', [])}
    except Exception:
        conf = {}
    out = []
    for r in d['regioes']:
        u = ult.get(r['id'])
        c = conf.get(r['id']) or {}
        out.append(dict(id=r['id'], nome=r['nome'], status=r.get('status') or 'proposta', revisao=u['acao'] if u else None, rotulo=ROT_REG.get(u['acao']) if u else 'Pendente',
                        obs=u.get('obs') if u else '', quando=u.get('quando') if u else None, confiabilidade=c.get('rotulo'), cobertura=c.get('cobertura'), amostras=c.get('amostras')))
    pend = [x for x in out if x['revisao'] in (None, 'adiar')]
    # pendentes primeiro as de mais evidência (mais fáceis de julgar), depois as adiadas
    pend.sort(key=lambda x: (x['revisao'] == 'adiar', -(x['amostras'] or 0)))
    return dict(radar=radar, regioes=out, pendentes=[x['id'] for x in pend], feitas=sum(1 for x in out if x['revisao'] in ('aprovar', 'corrigir', 'rejeitar')),
                total=len(out), historico=hist[-200:], aviso=AVISO)


def revisar_regiao(pasta, corpo):
    from . import regioes
    radar = corpo.get('radar') or ''
    acao = corpo.get('acao')
    if acao not in ACOES_REG:
        return dict(erro='Ação inválida.')
    d = regioes.carrega(pasta, radar)
    r = next((x for x in (d or {}).get('regioes', []) if x['id'] == corpo.get('id')), None)
    if not r:
        return dict(erro='Região não encontrada.')
    if acao == 'aprovar':
        out = regioes.api('POST', 'regioes/salvar', {}, dict(radar=radar, regiao=dict(id=r['id'], status='validada')), pasta)
        if out.get('erro'):
            return out
    elif acao == 'corrigir':
        pol = corpo.get('poligono')
        if not pol:
            return dict(erro='Desenhe ou aplique o contorno corrigido antes.')
        out = regioes.api('POST', 'regioes/salvar', {}, dict(radar=radar, regiao=dict(id=r['id'], poligono=pol, status='editada')), pasta)
        if out.get('erro'):
            return out
    xs = _le(pasta, REG)
    x = dict(id=uuid.uuid4().hex[:12], quando=time.strftime('%Y-%m-%dT%H:%M:%S'), radar=radar, regiao=r['id'], nome=r['nome'], acao=acao,
             obs=str(corpo.get('obs') or '').strip()[:600], status_antes=r.get('status') or 'proposta')
    xs.append(x)
    _grava(pasta, REG, xs)
    return dict(ok=True, item=x)


def api(metodo, rota, q, corpo, partidas, pasta):
    g = lambda n: ((q.get(n) or [''])[0] if isinstance(q.get(n), list) else q.get(n)) or ''  # noqa: E731
    corpo = corpo or {}
    if rota == 'validacao/alternativa' and metodo == 'POST':
        return marcar_alternativa(pasta, corpo)
    if rota == 'validacao/alternativas':
        return alternativas_da_tentativa(pasta, g('tentativa')) if g('tentativa') else resumo_alternativas(pasta)
    if rota == 'validacao/regioes':
        return revisao_regioes(pasta, partidas, g('radar') or 'de_mirage')
    if rota == 'validacao/regiao' and metodo == 'POST':
        return revisar_regiao(pasta, corpo)
    if rota == 'validacao/celulas':
        from . import navegavel
        return navegavel.celulas_regiao(pasta, partidas, g('radar') or 'de_mirage', g('id'))
    return dict(erro=f'rota desconhecida: {rota}')
