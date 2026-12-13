"""Backup e restauração do IGL dentro do backup de "Meus dados".

O bloco `igl` do arquivo de backup leva: configurações do IGL, estratégias (com o histórico de versões), lixeira,
vínculos round × estratégia, funções definidas por você e o Academy (tentativas, favoritos, exercícios).
Partidas são gravadas pela assinatura da demo (igual em qualquer PC): "assinatura|round". Vínculos de partidas que
ainda não estão neste PC ficam "aguardando demo" (playbook/rounds_pendentes.json) e voltam sozinhos quando a demo
chega. Antes de restaurar, os arquivos atuais são copiados para <dados>/igl_restauracoes/<data>/; a gravação é
tudo-ou-nada (se algo falha no meio, a cópia volta).
"""
import copy
import json
import os
import shutil
import time

VERSAO = 1
ARQS = {  # nome lógico -> caminho relativo na pasta de dados
    'config': 'igl_config.json',
    'estrategias': 'playbook/estrategias.json',
    'excluidas': 'playbook/excluidas.json',
    'rounds': 'playbook/rounds.json',
    'rounds_pendentes': 'playbook/rounds_pendentes.json',
    'funcoes': 'playbook/funcoes.json',
    'tentativas': 'academy/tentativas.json',
    'exercicios': 'academy/exercicios.json',
    'revisoes': 'academy/revisoes.json',
    'memoria': 'academy/memoria.json',
    'sessoes': 'academy/sessoes.json',
    'guiados': 'academy/guiados.json',
    'padroes_cls': 'padroes/classificacao.json',
    'aval_alternativas': 'academy/avaliacao_alternativas.json',
    'revisao_regioes': 'regioes/revisao.json',
}
RADARES = ['de_mirage', 'de_dust2', 'de_nuke', 'de_nuke_lower', 'de_inferno', 'de_ancient', 'de_anubis', 'de_overpass', 'de_train', 'de_train_lower',
           'de_vertigo', 'de_vertigo_lower', 'de_cache']
for _r in RADARES:   # regiões táticas de cada mapa (Fase 4)
    ARQS['regioes:' + _r] = f'regioes/{_r}.json'
LISTAS = ('tentativas', 'exercicios', 'revisoes', 'memoria', 'sessoes', 'guiados', 'aval_alternativas', 'revisao_regioes')   # listas de itens com "id": entram só os ids novos
PADRAO = {'config': None, 'estrategias': [], 'excluidas': [], 'rounds': {}, 'rounds_pendentes': {}, 'funcoes': {}, 'tentativas': [], 'exercicios': [],
          'revisoes': [], 'memoria': [], 'sessoes': [], 'guiados': [], 'padroes_cls': {}, 'aval_alternativas': [], 'revisao_regioes': []}
PADRAO.update({'regioes:' + _r: None for _r in RADARES})
ROTULO = {'config': 'Configurações do IGL', 'estrategias': 'Estratégias do Playbook (com versões)', 'excluidas': 'Lixeira do Playbook',
          'rounds': 'Rounds ligados a estratégias', 'funcoes': 'Funções definidas por você', 'tentativas': 'Academy: tentativas e favoritos',
          'exercicios': 'Academy: exercícios', 'revisoes': 'Academy: revisão espaçada', 'memoria': 'Academy: memória tática',
          'sessoes': 'Academy: sessões', 'guiados': 'Academy: rounds guiados', 'padroes_cls': 'Padrões: classificações manuais',
          'regioes': 'Regiões táticas dos mapas', 'aval_alternativas': 'Academy: sua avaliação das alternativas',
          'revisao_regioes': 'Revisão das regiões'}


def _le(pasta, nome):
    try:
        return json.load(open(os.path.join(pasta, ARQS[nome]), encoding='utf-8'))
    except (OSError, ValueError):
        return copy.deepcopy(PADRAO[nome])


def _assinaturas():
    from .. import backup as bk
    m = bk.assinaturas()['mapa']
    return {k: d['sig'] for k, d in m.items()}, {d['sig']: int(k) for k, d in m.items()}, m


def exporta(pasta):
    k2s, _, desc = _assinaturas()
    rounds, refs = {}, set()
    for ch, v in _le(pasta, 'rounds').items():
        k, r = ch.split(':')
        sig = k2s.get(k)
        if sig:
            rounds[f'{sig}|{r}'] = v
            refs.add(sig)
    rounds.update(_le(pasta, 'rounds_pendentes'))
    refs.update(c.split('|')[0] for c in _le(pasta, 'rounds_pendentes'))
    tent = []
    for t in _le(pasta, 'tentativas'):
        t = dict(t)
        sig = t.get('assinatura') or k2s.get(str(t.get('partida')))
        if sig:
            t['assinatura'] = sig
            refs.add(sig)
        tent.append(t)
    extras = {}
    for n in LISTAS[1:]:
        xs = []
        for e in _le(pasta, n):
            e = dict(e)
            if 'partida' in e or e.get('assinatura'):
                sig = e.get('assinatura') or k2s.get(str(e.get('partida')))
                if sig:
                    e['assinatura'] = sig
                    refs.add(sig)
            xs.append(e)
        extras[n] = xs
    exs = extras.pop('exercicios')
    regs = {r: _le(pasta, 'regioes:' + r) for r in RADARES if _le(pasta, 'regioes:' + r)}
    partidas = {d['sig']: {x: d.get(x) for x in ('mapa', 'data', 'ano', 'placar', 'partida_id')} for d in desc.values() if d['sig'] in refs}
    bloco = dict(versao=VERSAO, config=_le(pasta, 'config'), estrategias=_le(pasta, 'estrategias'), excluidas=_le(pasta, 'excluidas'),
                 rounds=rounds, funcoes=_le(pasta, 'funcoes'), tentativas=tent, exercicios=exs, partidas=partidas,
                 padroes_cls=_le(pasta, 'padroes_cls'), regioes=regs, **extras)
    bloco['contagem'] = {ROTULO[n]: (len(bloco[n]) if bloco.get(n) is not None else 0) for n in ROTULO if n != 'config'}
    bloco['contagem'][ROTULO['config']] = 1 if bloco['config'] else 0
    return bloco


# ---------------------------------------------------------------- validação e plano
def valida(b):
    if not isinstance(b, dict):
        raise ValueError('o bloco do IGL não é um objeto')
    if int(b.get('versao') or 0) > VERSAO:
        raise ValueError('o bloco do IGL foi feito por uma versão mais nova do programa')
    for n, tipo in (('estrategias', list), ('excluidas', list), ('rounds', dict), ('funcoes', dict), ('padroes_cls', dict), ('regioes', dict)) + tuple((x, list) for x in LISTAS):
        if n in b and b[n] is not None and not isinstance(b[n], tipo):
            raise ValueError(f'"{ROTULO[n]}" está num formato inesperado')
    for e in (b.get('estrategias') or []) + (b.get('excluidas') or []):
        if not isinstance(e, dict) or not e.get('id'):
            raise ValueError('há uma estratégia sem identificador')
    if b.get('config') is not None and not isinstance(b['config'], dict):
        raise ValueError('as configurações do IGL estão num formato inesperado')
    return True


def _norm(v):
    """Números iguais escritos de jeitos diferentes (0.0 no Python, 0 no navegador) contam como iguais."""
    if isinstance(v, float) and v.is_integer():
        return int(v)
    if isinstance(v, dict):
        return {k: _norm(x) for k, x in v.items()}
    if isinstance(v, list):
        return [_norm(x) for x in v]
    return v


def _canon(v):
    return json.dumps(_norm(v), sort_keys=True, ensure_ascii=False)


def _sem_meta(e):
    return {k: v for k, v in e.items() if k not in ('versoes', 'atualizada')}


def plano(pasta, b):
    valida(b)
    _, s2k, _ = _assinaturas()
    cats = []
    loc = {e['id']: e for e in _le(pasta, 'estrategias')}
    exc = {e['id'] for e in _le(pasta, 'excluidas')}
    c = dict(cat='estrategias', rotulo=ROTULO['estrategias'], novos=0, iguais=0, diferentes=[], aguardando=0)
    for e in b.get('estrategias') or []:
        a = loc.get(e['id'])
        if a is None:
            c['novos'] += 1
        elif _canon(_sem_meta(a)) == _canon(_sem_meta(e)):
            c['iguais'] += 1
        else:
            c['diferentes'].append(dict(id=e['id'], aqui=f"{a.get('codigo', '')} {a.get('nome', '')} (atualizada {a.get('atualizada', '')[:16].replace('T', ' ')})",
                                        backup=f"{e.get('codigo', '')} {e.get('nome', '')} (atualizada {str(e.get('atualizada', ''))[:16].replace('T', ' ')})"))
    cats.append(c)
    c = dict(cat='excluidas', rotulo=ROTULO['excluidas'], novos=0, iguais=0, diferentes=[], aguardando=0)
    for e in b.get('excluidas') or []:
        if e['id'] in exc or e['id'] in loc:
            c['iguais'] += 1
        else:
            c['novos'] += 1
    cats.append(c)
    rl = _le(pasta, 'rounds')
    c = dict(cat='rounds', rotulo=ROTULO['rounds'], novos=0, iguais=0, diferentes=[], aguardando=0)
    for ch, v in (b.get('rounds') or {}).items():
        sig, r = ch.rsplit('|', 1)
        k = s2k.get(sig)
        if k is None:
            c['aguardando'] += 1
            continue
        a = rl.get(f'{k}:{r}')
        if a is None:
            c['novos'] += 1
        elif a.get('estrategia') == v.get('estrategia'):
            c['iguais'] += 1
        else:
            c['diferentes'].append(dict(id=f'{k}:{r}', aqui=f"estratégia {a.get('estrategia')}", backup=f"estratégia {v.get('estrategia')}"))
    cats.append(c)
    fl = _le(pasta, 'funcoes')
    c = dict(cat='funcoes', rotulo=ROTULO['funcoes'], novos=0, iguais=0, diferentes=[], aguardando=0)
    for sid, v in (b.get('funcoes') or {}).items():
        a = fl.get(sid)
        if a is None:
            c['novos'] += 1
        elif (a.get('funcao'), a.get('funcao_ct')) == (v.get('funcao'), v.get('funcao_ct')):
            c['iguais'] += 1
        else:
            c['diferentes'].append(dict(id=sid, aqui=f"{a.get('funcao') or '—'} / {a.get('funcao_ct') or '—'}", backup=f"{v.get('funcao') or '—'} / {v.get('funcao_ct') or '—'}"))
    cats.append(c)
    pc = _le(pasta, 'padroes_cls')
    c = dict(cat='padroes_cls', rotulo=ROTULO['padroes_cls'], novos=0, iguais=0, diferentes=[], aguardando=0)
    for ch, v in (b.get('padroes_cls') or {}).items():
        if ch not in pc:
            c['novos'] += 1
        elif (pc[ch] or {}).get('status') == (v or {}).get('status'):
            c['iguais'] += 1
        else:
            c['diferentes'].append(dict(id=ch, aqui=str((pc[ch] or {}).get('status')), backup=str((v or {}).get('status'))))
    cats.append(c)
    c = dict(cat='regioes', rotulo=ROTULO['regioes'], novos=0, iguais=0, diferentes=[], aguardando=0)
    for rad, v in (b.get('regioes') or {}).items():
        if rad not in RADARES:
            continue
        a = _le(pasta, 'regioes:' + rad)
        if not a:
            c['novos'] += 1
        elif _canon(a.get('regioes')) == _canon((v or {}).get('regioes')):
            c['iguais'] += 1
        else:
            c['diferentes'].append(dict(id=rad, aqui=f"{len(a.get('regioes') or [])} regiões neste PC", backup=f"{len((v or {}).get('regioes') or [])} regiões no backup"))
    cats.append(c)
    for n in LISTAS:
        ids = {x.get('id') for x in _le(pasta, n)}
        c = dict(cat=n, rotulo=ROTULO[n], novos=0, iguais=0, diferentes=[], aguardando=0)
        for x in b.get(n) or []:
            if x.get('id') in ids:
                c['iguais'] += 1
            else:
                c['novos'] += 1
                if x.get('assinatura') and x['assinatura'] not in s2k:
                    c['aguardando'] += 1
        cats.append(c)
    c = dict(cat='config', rotulo=ROTULO['config'], novos=0, iguais=0, diferentes=[], aguardando=0)
    if b.get('config'):
        atual = _le(pasta, 'config')
        if atual is None:
            c['novos'] = 1
        elif _canon(atual) == _canon(b['config']):
            c['iguais'] = 1
        else:
            c['diferentes'].append(dict(id='config', aqui='configuração atual deste PC', backup='configuração do backup'))
    cats.append(c)
    return dict(cats=cats, nada=not any(c['novos'] or c['diferentes'] or c['aguardando'] for c in cats))


# ---------------------------------------------------------------- restauração tudo-ou-nada
def _copia(pasta):
    d0 = os.path.join(pasta, 'igl_restauracoes', time.strftime('%Y-%m-%d-%H%M%S'))
    d, i = d0, 2
    while os.path.exists(d):
        d, i = f'{d0}-{i}', i + 1
    os.makedirs(d)
    for n, rel in ARQS.items():
        f = os.path.join(pasta, rel)
        if os.path.exists(f):
            os.makedirs(os.path.dirname(os.path.join(d, rel)) or d, exist_ok=True)
            shutil.copy2(f, os.path.join(d, rel))
    json.dump(dict(criado=time.strftime('%Y-%m-%dT%H:%M:%S'), arquivos=[r for r in ARQS.values() if os.path.exists(os.path.join(pasta, r))]),
              open(os.path.join(d, 'indice.json'), 'w', encoding='utf-8'))
    return d


def desfaz(pasta, copia):
    """Volta os arquivos do IGL ao estado da cópia (os que não existiam na cópia são removidos)."""
    copia = os.path.abspath(copia)
    raiz = os.path.abspath(os.path.join(pasta, 'igl_restauracoes'))
    if not copia.startswith(raiz + os.sep) or not os.path.isdir(copia):
        raise ValueError('cópia inválida')
    ind = json.load(open(os.path.join(copia, 'indice.json'), encoding='utf-8'))
    for rel in ARQS.values():
        f = os.path.join(pasta, rel)
        if rel in ind['arquivos']:
            os.makedirs(os.path.dirname(f), exist_ok=True)
            shutil.copy2(os.path.join(copia, rel), f)
        elif os.path.exists(f):
            os.remove(f)
    return True


def restaura(pasta, b, acoes=None, simular_falha=False):
    """Aplica o bloco. `acoes`: {'<cat>:<id>': 'manter'|'usar'|'ambos'} para os itens diferentes (padrão: manter o daqui)."""
    valida(b)
    acoes = acoes or {}
    _, s2k, _ = _assinaturas()
    novo = {n: _le(pasta, n) for n in ARQS}
    mudou = set()
    # estratégias
    loc = {e['id']: e for e in novo['estrategias']}
    for e in b.get('estrategias') or []:
        a = loc.get(e['id'])
        if a is None:
            novo['estrategias'].append(e)
            mudou.add('estrategias')
        elif _canon(_sem_meta(a)) != _canon(_sem_meta(e)):
            ac = acoes.get(f"estrategias:{e['id']}", 'manter')
            if ac == 'usar':
                hist = list(e.get('versoes') or [])
                hist.append(dict(v=len(hist) + 1, quando=time.strftime('%Y-%m-%dT%H:%M:%S'), resumo='versão deste PC guardada ao restaurar o backup',
                                 dados={k: v for k, v in a.items() if k != 'versoes'}))
                e = dict(e, versoes=hist[-40:])
                novo['estrategias'] = [e if x['id'] == e['id'] else x for x in novo['estrategias']]
                mudou.add('estrategias')
            elif ac == 'ambos':
                c = copy.deepcopy(e)
                c['id'] = e['id'][:9] + 'bkp'
                c['nome'] = (e.get('nome') or '') + ' (do backup)'
                if c['id'] not in loc:
                    novo['estrategias'].append(c)
                    mudou.add('estrategias')
    ids = {e['id'] for e in novo['estrategias']} | {e['id'] for e in novo['excluidas']}
    for e in b.get('excluidas') or []:
        if e['id'] not in ids:
            novo['excluidas'].append(e)
            mudou.add('excluidas')
    # vínculos
    for ch, v in (b.get('rounds') or {}).items():
        sig, r = ch.rsplit('|', 1)
        k = s2k.get(sig)
        if k is None:
            if ch not in novo['rounds_pendentes']:
                novo['rounds_pendentes'][ch] = v
                mudou.add('rounds_pendentes')
            continue
        kk = f'{k}:{r}'
        a = novo['rounds'].get(kk)
        if a is None or (a.get('estrategia') != v.get('estrategia') and acoes.get(f'rounds:{kk}') == 'usar'):
            novo['rounds'][kk] = v
            mudou.add('rounds')
    for sid, v in (b.get('funcoes') or {}).items():
        a = novo['funcoes'].get(sid)
        if a is None or ((a.get('funcao'), a.get('funcao_ct')) != (v.get('funcao'), v.get('funcao_ct')) and acoes.get(f'funcoes:{sid}') == 'usar'):
            novo['funcoes'][sid] = v
            mudou.add('funcoes')
    for ch, v in (b.get('padroes_cls') or {}).items():
        if ch not in novo['padroes_cls'] or ((novo['padroes_cls'][ch] or {}).get('status') != (v or {}).get('status') and acoes.get(f'padroes_cls:{ch}') == 'usar'):
            novo['padroes_cls'][ch] = v
            mudou.add('padroes_cls')
    for rad, v in (b.get('regioes') or {}).items():
        n = 'regioes:' + rad
        if rad not in RADARES or not isinstance(v, dict):
            continue
        a = novo[n]
        if not a:
            novo[n] = v
            mudou.add(n)
        elif _canon(a.get('regioes')) != _canon(v.get('regioes')) and acoes.get(f'regioes:{rad}') == 'usar':
            hist = list(a.get('versoes') or [])
            hist.append(dict(v=(hist[-1]['v'] + 1) if hist else 1, quando=time.strftime('%Y-%m-%dT%H:%M:%S'), resumo='configuração deste PC guardada ao restaurar o backup',
                             dados={kk: vv for kk, vv in a.items() if kk != 'versoes'}))
            novo[n] = dict(v, versoes=hist[-50:])
            mudou.add(n)
    for n in LISTAS:
        ids = {x.get('id') for x in novo[n]}
        for x in b.get(n) or []:
            if x.get('id') in ids:
                continue
            x = dict(x)
            if x.get('assinatura') in s2k and 'partida' in x:
                x['partida'] = s2k[x['assinatura']]
            elif x.get('assinatura') and 'partida' in x:
                x['partida'] = None  # demo ausente: histórico preservado, replay indisponível
            novo[n].append(x)
            mudou.add(n)
    if b.get('config'):
        if novo['config'] is None or acoes.get('config:config') == 'usar':
            if _canon(novo['config']) != _canon(b['config']):
                novo['config'] = b['config']
                mudou.add('config')
    if not mudou:
        return dict(ok=True, mudou=[], copia=None)
    copia = _copia(pasta)
    tmp = []
    try:
        for n in sorted(mudou):
            f = os.path.join(pasta, ARQS[n])
            os.makedirs(os.path.dirname(f) or pasta, exist_ok=True)
            json.dump(novo[n], open(f + '.rest', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
            tmp.append((f + '.rest', f))
        for i, (a, f) in enumerate(tmp):
            if simular_falha and i == len(tmp) - 1 and len(tmp) > 1:
                raise OSError('falha simulada no meio da restauração')
            os.replace(a, f)
    except Exception as ex:
        for a, _ in tmp:
            if os.path.exists(a):
                os.remove(a)
        desfaz(pasta, copia)
        return dict(ok=False, erro=f'Não foi possível restaurar o IGL ({ex}). Os arquivos voltaram ao estado anterior.', copia=copia)
    return dict(ok=True, mudou=sorted({ROTULO.get(n.split(':')[0], n) for n in mudou}), copia=copia)


def religa_pendentes(pasta):
    """Vínculos que esperavam a demo: entram em rounds.json quando a partida aparece neste PC."""
    pend = _le(pasta, 'rounds_pendentes')
    if not pend:
        return 0
    _, s2k, _ = _assinaturas()
    rl = _le(pasta, 'rounds')
    n = 0
    for ch in list(pend):
        sig, r = ch.rsplit('|', 1)
        if sig in s2k:
            rl.setdefault(f'{s2k[sig]}:{r}', pend.pop(ch))
            n += 1
    if n:
        for nome, val in (('rounds', rl), ('rounds_pendentes', pend)):
            f = os.path.join(pasta, ARQS[nome])
            json.dump(val, open(f + '.tmp', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
            os.replace(f + '.tmp', f)
    return n


def api(metodo, rota, q, corpo, pasta):
    if rota == 'backup' and metodo == 'GET':
        return exporta(pasta)
    corpo = corpo or {}
    try:
        if rota == 'backup/plano' and metodo == 'POST':
            return plano(pasta, corpo.get('igl') or {})
        if rota == 'backup/restaurar' and metodo == 'POST':
            return restaura(pasta, corpo.get('igl') or {}, corpo.get('acoes'), bool(corpo.get('simular_falha')))
        if rota == 'backup/desfazer' and metodo == 'POST':
            return dict(ok=desfaz(pasta, corpo.get('copia') or ''))
    except ValueError as e:
        return dict(erro=str(e))
    return dict(erro=f'rota desconhecida: {rota}')
