"""Regiões táticas dos mapas (Fase 4 — motor espacial).

Arquivo por radar: <dados>/regioes/<radar>.json. Coordenadas = pixels do radar 1024x1024 (as mesmas do Replay).

Proposta inicial (sem inventar delimitação): uma célula por nome de posição que o programa já mostra no radar
(nomenclatura da MWHS em web/js/cs_callouts_mw.js, com os apelidos do usuário aplicados na tela), recortada pela
"posição mais próxima" (diagrama de Voronoi) dentro do quadro do radar. É uma divisão geométrica, não um traçado das
paredes: toda região nasce com status "proposta" e o usuário corrige e valida no editor. Os nomes oficiais em inglês
(recursos/callouts.json) que caem dentro de uma região viram apelidos dela.

Cada região: id permanente, nome, apelidos, polígono, mapa, versão do mapa, andar (mapas de vários níveis),
altura (indisponível: os dados gravados não têm Z), vizinhas, categoria, status e histórico. O arquivo guarda até
50 versões completas para restaurar. Localização de um ponto: menor região que o contém (empate determinístico).
"""
import copy
import json
import os
import re
import time
import uuid

from ..motor.recursos import recurso, web as recurso_web

VERSAO = 1
MAX_VERSOES = 50
CATEGORIAS = ['bombsite', 'base', 'rota', 'meio', 'conector', 'área']
_CACHE = {}


# ---------------------------------------------------------------- nomes do radar
def _callouts_tela():
    """Nomes de posição que o programa desenha no radar (mesma base do painel)."""
    for f in (recurso_web('js', 'cs_callouts_mw.js'), os.path.join(os.path.dirname(__file__), '..', '..', 'web', 'js', 'cs_callouts_mw.js')):
        try:
            t = open(f, encoding='utf-8').read()
            return json.loads(re.search(r'window\.CS_CALLOUTS\s*=\s*(\{.*\})\s*;', t, re.S).group(1))
        except (OSError, AttributeError, ValueError):
            continue
    return {}


def _callouts_oficiais():
    try:
        return json.load(open(recurso('callouts.json'), encoding='utf-8'))
    except (OSError, ValueError):
        return {}


# ---------------------------------------------------------------- geometria (pura, sem dependências)
def area(p):
    return abs(sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p)))) / 2.0


def centroide(p):
    a = 0.0
    cx = cy = 0.0
    for i in range(len(p)):
        x0, y0 = p[i]
        x1, y1 = p[(i + 1) % len(p)]
        c = x0 * y1 - x1 * y0
        a += c
        cx += (x0 + x1) * c
        cy += (y0 + y1) * c
    if abs(a) < 1e-9:
        return (sum(x for x, _ in p) / len(p), sum(y for _, y in p) / len(p))
    return (cx / (3 * a), cy / (3 * a))


def contem(p, x, y):
    dentro = False
    j = len(p) - 1
    for i in range(len(p)):
        xi, yi = p[i]
        xj, yj = p[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / ((yj - yi) or 1e-12) + xi:
            dentro = not dentro
        j = i
    return dentro


def _corta(poly, a, b, c):
    """Mantém a parte do polígono com a*x + b*y <= c (Sutherland–Hodgman com um semiplano)."""
    out = []
    n = len(poly)
    for i in range(n):
        p, q = poly[i], poly[(i + 1) % n]
        fp, fq = a * p[0] + b * p[1] - c, a * q[0] + b * q[1] - c
        if fp <= 0:
            out.append(p)
        if (fp <= 0) != (fq <= 0):
            t = fp / (fp - fq)
            out.append((p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])))
    return out


def voronoi(sites, caixa=(0, 0, 1024, 1024)):
    x0, y0, x1, y1 = caixa
    cels = []
    for i, (sx, sy) in enumerate(sites):
        poly = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
        for j, (tx, ty) in enumerate(sites):
            if i == j or (sx, sy) == (tx, ty):
                continue
            # pontos mais perto de s que de t: (t - s) . p <= (|t|^2 - |s|^2) / 2
            poly = _corta(poly, tx - sx, ty - sy, (tx * tx + ty * ty - sx * sx - sy * sy) / 2.0)
            if not poly:
                break
        cels.append([[round(x, 1), round(y, 1)] for x, y in poly])
    return cels


def _seg_comum(p, q, tol=1.5):
    """Duas regiões são vizinhas quando compartilham um trecho de borda (dois vértices próximos em comum)."""
    perto = 0
    for a in p:
        if any(abs(a[0] - b[0]) <= tol and abs(a[1] - b[1]) <= tol for b in q):
            perto += 1
            if perto >= 2:
                return True
    try:
        from shapely.geometry import Polygon
        inter = Polygon(p).buffer(0).intersection(Polygon(q).buffer(0))
        return inter.length > 3 if hasattr(inter, 'length') else False
    except Exception:
        return False


def vizinhas(regs):
    for r in regs:
        r['vizinhas'] = sorted(o['id'] for o in regs if o['id'] != r['id'] and (o.get('andar') or 'superior') == (r.get('andar') or 'superior')
                               and _seg_comum(r['poligono'], o['poligono']))


def sobreposicoes(regs, minimo=4.0):
    """Pares de regiões do mesmo andar que se sobrepõem (área em px²). Usa shapely quando disponível."""
    try:
        from shapely.geometry import Polygon
    except Exception:
        return []
    out = []
    ps = [(r, Polygon(r['poligono']).buffer(0)) for r in regs if len(r['poligono']) >= 3]
    for i in range(len(ps)):
        for j in range(i + 1, len(ps)):
            a, pa = ps[i]
            b, pb = ps[j]
            if (a.get('andar') or 'superior') != (b.get('andar') or 'superior'):
                continue
            ar = pa.intersection(pb).area
            if ar > minimo:
                out.append(dict(a=a['id'], b=b['id'], area_px2=round(ar, 1)))
    return out


# ---------------------------------------------------------------- proposta e arquivo
def _slug(s):
    import unicodedata
    s = re.sub(r'[^a-z0-9]+', '-', unicodedata.normalize('NFKD', s.lower()).encode('ascii', 'ignore').decode()).strip('-')
    return s or 'regiao'


def _categoria(nome, oficiais):
    t = ' '.join([nome] + oficiais).lower()
    if 'bombsite' in t or re.search(r'\bbomb\b', t):
        return 'bombsite'
    if 'spawn' in t or 'base ' in t or t.startswith('base'):
        return 'base'
    if 'mid' in t or 'meio' in t or 'middle' in t:
        return 'meio'
    if 'connector' in t or 'ligação' in t or 'catwalk' in t:
        return 'conector'
    return 'área'


def proposta(radar):
    tela = _callouts_tela().get(radar) or []
    ofi = _callouts_oficiais().get(radar) or []
    if not tela and not ofi:
        return None
    base = tela or ofi
    andar = 'inferior' if radar.endswith('_lower') else 'superior'
    cels = voronoi([(x, y) for x, y, _ in base])
    regs, usados = [], {}
    for (x, y, n), pol in zip(base, cels):
        nome = n.replace('|', ' ')
        sl = _slug(nome)
        usados[sl] = usados.get(sl, 0) + 1
        rid = f'{radar}:{sl}' + (f'-{usados[sl]}' if usados[sl] > 1 else '')
        al = sorted({o.replace('|', ' ') for ox, oy, o in ofi if contem(pol, ox, oy) and o.replace('|', ' ') != nome})
        regs.append(dict(id=rid, nome=nome, aliases=al, poligono=pol, ponto=[x, y], andar=andar, altura=None, categoria=_categoria(nome, al),
                         status='proposta', historico=[dict(quando=time.strftime('%Y-%m-%dT%H:%M:%S'), acao='proposta',
                                                            resumo='célula do nome de posição mais próximo (Voronoi); não validada')]))
    vizinhas(regs)
    return dict(versao=VERSAO, radar=radar, versao_mapa='', origem='proposta automática a partir dos nomes do radar (não validada)',
                regioes=regs, removidas={}, versoes=[])


def _arq(pasta, radar):
    d = os.path.join(pasta, 'regioes')
    os.makedirs(d, exist_ok=True)
    return os.path.join(d, re.sub(r'[^a-z0-9_]', '', radar) + '.json')


def carrega(pasta, radar):
    f = _arq(pasta, radar)
    try:
        mt = os.path.getmtime(f)
        c = _CACHE.get((pasta, radar))
        if c and c[0] == mt:
            return c[1]
        d = json.load(open(f, encoding='utf-8'))
        _CACHE[(pasta, radar)] = (mt, d)
        return d
    except (OSError, ValueError):
        p = proposta(radar)
        return p


def _grava(pasta, radar, d, resumo):
    d = copy.deepcopy(d)
    snap = {k: v for k, v in d.items() if k != 'versoes'}
    d['versoes'] = (d.get('versoes') or []) + [dict(v=len(d.get('versoes') or []) + 1, quando=time.strftime('%Y-%m-%dT%H:%M:%S'), resumo=resumo, dados=snap)]
    d['versoes'] = d['versoes'][-MAX_VERSOES:]
    f = _arq(pasta, radar)
    if os.path.exists(f):
        try:
            os.replace(f, f.replace('.json', '.anterior.json'))
        except OSError:
            pass
    json.dump(d, open(f + '.tmp', 'w', encoding='utf-8'), ensure_ascii=False)
    os.replace(f + '.tmp', f)
    _CACHE.pop((pasta, radar), None)
    return d


def _hist(r, acao, resumo):
    r.setdefault('historico', []).append(dict(quando=time.strftime('%Y-%m-%dT%H:%M:%S'), acao=acao, resumo=resumo))
    r['historico'] = r['historico'][-30:]


def _valida_poligono(p):
    if not isinstance(p, list) or len(p) < 3:
        raise ValueError('o polígono precisa de pelo menos 3 pontos')
    out = [[max(0.0, min(1024.0, float(a))), max(0.0, min(1024.0, float(b)))] for a, b in p][:200]
    if area(out) < 4:
        raise ValueError('o polígono está degenerado (área quase zero)')
    return out


# ---------------------------------------------------------------- localização
def indice(pasta, radar):
    d = carrega(pasta, radar)
    if not d:
        return []
    return sorted(((area(r['poligono']), r['id'], r['poligono'], r.get('andar') or 'superior', r) for r in d['regioes'] if len(r['poligono']) >= 3),
                  key=lambda z: (z[0], z[1]))


def localizar(idx, x, y, andar=None):
    """Id da menor região que contém o ponto (no andar, quando informado)."""
    if x is None or y is None:
        return None
    for ar, rid, pol, an, _ in idx:
        if andar and an != andar:
            continue
        if contem(pol, x, y):
            return rid
    return None


# ---------------------------------------------------------------- edição
def _resolve(d, rid):
    """Id atual (segue regiões mescladas ou divididas)."""
    vistos = set()
    while rid in (d.get('removidas') or {}) and rid not in vistos:
        vistos.add(rid)
        rid = d['removidas'][rid]
    return rid


def api(metodo, rota, q, corpo, pasta):
    g = lambda n: ((q.get(n) or [''])[0] if isinstance(q.get(n), list) else q.get(n)) or ''  # noqa: E731
    corpo = corpo or {}
    radar = re.sub(r'[^a-z0-9_]', '', (corpo.get('radar') or g('radar') or ''))
    if not radar:
        return dict(erro='informe o radar')
    if rota == 'regioes' and metodo == 'GET':
        d = carrega(pasta, radar)
        if not d:
            return dict(erro='Sem nomes de posição para este radar: crie as regiões no editor.', regioes=[], radar=radar)
        out = {k: v for k, v in d.items() if k != 'versoes'}
        out['versoes'] = [dict(v=x['v'], quando=x['quando'], resumo=x['resumo']) for x in d.get('versoes') or []]
        out['sobreposicoes'] = sobreposicoes(d['regioes'])
        out['categorias'] = CATEGORIAS
        try:
            out['zonas_macro'] = zonas_macro([(None, r['id'], None, None, r) for r in out.get('regioes') or []])
        except Exception:
            out['zonas_macro'] = {}
        out['salvo'] = os.path.exists(_arq(pasta, radar))
        return out
    try:
        d = copy.deepcopy(carrega(pasta, radar) or dict(versao=VERSAO, radar=radar, versao_mapa='', origem='criado no editor', regioes=[], removidas={}, versoes=[]))
        regs = d['regioes']
        por = {r['id']: r for r in regs}
        if rota == 'regioes/salvar' and metodo == 'POST':
            r0 = corpo.get('regiao') or {}
            rid = r0.get('id')
            if rid and rid in por:
                r = por[rid]
                mud = []
                for k in ('nome', 'categoria', 'status', 'andar', 'altura', 'zona'):
                    if k in r0 and r0[k] != r.get(k):
                        r[k] = r0[k] if k not in ('nome', 'zona') else str(r0[k] or '')[:60]
                        mud.append(k)
                if 'aliases' in r0:
                    al = sorted({str(a).strip()[:60] for a in r0['aliases'] if str(a).strip()})
                    if al != r.get('aliases'):
                        r['aliases'] = al
                        mud.append('apelidos')
                if 'poligono' in r0:
                    pol = _valida_poligono(r0['poligono'])
                    if pol != r['poligono']:
                        r['poligono'] = pol
                        mud.append('polígono')
                        if r.get('status') == 'proposta' and 'status' not in r0:
                            r['status'] = 'editada'
                if not mud:
                    return dict(ok=True, mudou=[])
                _hist(r, 'edição', 'alterou ' + ', '.join(mud))
                resumo = f"{r['nome']}: " + ', '.join(mud)
            else:
                pol = _valida_poligono(r0.get('poligono'))
                nome = str(r0.get('nome') or 'Nova região')[:60]
                r = dict(id=f'{radar}:{_slug(nome)}-{uuid.uuid4().hex[:6]}', nome=nome, aliases=[], poligono=pol, ponto=list(centroide(pol)),
                         andar=r0.get('andar') or ('inferior' if radar.endswith('_lower') else 'superior'), altura=None,
                         categoria=r0.get('categoria') or 'área', status='validada', historico=[])
                _hist(r, 'criação', 'criada no editor')
                regs.append(r)
                resumo = f"criou {nome}"
            vizinhas(regs)
            d = _grava(pasta, radar, d, resumo)
            return dict(ok=True, regiao=next(x for x in d['regioes'] if x['id'] == r['id']), sobreposicoes=sobreposicoes(d['regioes']))
        if rota == 'regioes/excluir' and metodo == 'POST':
            rid = corpo.get('id')
            if rid not in por:
                return dict(erro='região não encontrada')
            d['regioes'] = [r for r in regs if r['id'] != rid]
            vizinhas(d['regioes'])
            _grava(pasta, radar, d, f"excluiu {por[rid]['nome']}")
            return dict(ok=True)
        if rota == 'regioes/dividir' and metodo == 'POST':
            from shapely.geometry import LineString, Polygon
            from shapely.ops import split
            r = por.get(corpo.get('id'))
            if not r:
                return dict(erro='região não encontrada')
            (ax, ay), (bx, by) = corpo['linha'][:2]
            # estende a linha para atravessar a região inteira
            dx, dy = bx - ax, by - ay
            ln = LineString([(ax - dx * 50, ay - dy * 50), (bx + dx * 50, by + dy * 50)])
            partes = [p for p in split(Polygon(r['poligono']).buffer(0), ln).geoms if p.area > 4]
            if len(partes) != 2:
                return dict(erro='a linha precisa cortar a região em exatamente duas partes')
            partes.sort(key=lambda p: -p.area)
            r['poligono'] = [[round(x, 1), round(y, 1)] for x, y in list(partes[0].exterior.coords)[:-1]]
            _hist(r, 'divisão', 'dividida; esta é a parte maior (mantém o id)')
            n2 = dict(copy.deepcopy(r), id=f"{r['id']}-b{uuid.uuid4().hex[:4]}", nome=r['nome'] + ' (parte 2)', aliases=[],
                      poligono=[[round(x, 1), round(y, 1)] for x, y in list(partes[1].exterior.coords)[:-1]], status='editada', historico=[])
            n2['ponto'] = list(centroide(n2['poligono']))
            _hist(n2, 'divisão', f"criada ao dividir {r['nome']}")
            regs.append(n2)
            vizinhas(regs)
            _grava(pasta, radar, d, f"dividiu {r['nome']}")
            return dict(ok=True, ids=[r['id'], n2['id']])
        if rota == 'regioes/mesclar' and metodo == 'POST':
            from shapely.geometry import Polygon
            from shapely.ops import unary_union
            ids = [i for i in corpo.get('ids') or [] if i in por]
            if len(ids) < 2:
                return dict(erro='escolha pelo menos duas regiões')
            u = unary_union([Polygon(por[i]['poligono']).buffer(0.6) for i in ids]).buffer(-0.6)
            if u.geom_type != 'Polygon':
                return dict(erro='as regiões precisam ser vizinhas (a união tem de formar uma área só)')
            u = u.simplify(0.5)
            r = por[ids[0]]
            r['poligono'] = [[round(x, 1), round(y, 1)] for x, y in list(u.exterior.coords)[:-1]]
            r['aliases'] = sorted(set(r.get('aliases') or []) | {por[i]['nome'] for i in ids[1:]} | {a for i in ids[1:] for a in por[i].get('aliases') or []})
            _hist(r, 'mesclagem', 'recebeu ' + ', '.join(por[i]['nome'] for i in ids[1:]))
            for i in ids[1:]:
                d.setdefault('removidas', {})[i] = r['id']
            d['regioes'] = [x for x in regs if x['id'] not in ids[1:]]
            vizinhas(d['regioes'])
            _grava(pasta, radar, d, f"mesclou {', '.join(por[i]['nome'] for i in ids)}")
            return dict(ok=True, id=r['id'])
        if rota == 'regioes/restaurar' and metodo == 'POST':
            v = next((x for x in d.get('versoes') or [] if x['v'] == corpo.get('v')), None)
            if not v:
                return dict(erro='versão não encontrada')
            nd = copy.deepcopy(v['dados'])
            nd['versoes'] = d.get('versoes') or []
            _grava(pasta, radar, nd, f"restaurou a versão {v['v']}")
            return dict(ok=True)
        if rota == 'regioes/proposta' and metodo == 'POST':
            p = proposta(radar)
            if not p:
                return dict(erro='sem nomes de posição para este radar')
            p['versoes'] = d.get('versoes') or []
            _grava(pasta, radar, p, 'voltou à proposta automática (a configuração anterior fica no histórico)')
            return dict(ok=True)
        if rota == 'regioes/exportar' and metodo == 'GET':
            return {**{k: v for k, v in d.items() if k != 'versoes'}, 'formato': 'analisador-cs2/regioes', 'versao': VERSAO}
        if rota == 'regioes/importar' and metodo == 'POST':
            imp = corpo.get('dados') or {}
            if imp.get('formato') != 'analisador-cs2/regioes' or not isinstance(imp.get('regioes'), list):
                return dict(erro='arquivo não é uma configuração de regiões do Analisador CS2')
            novas = []
            for r in imp['regioes']:
                novas.append(dict(id=str(r.get('id') or f'{radar}:{uuid.uuid4().hex[:8]}'), nome=str(r.get('nome') or 'Região')[:60],
                                  aliases=[str(a)[:60] for a in r.get('aliases') or []][:30], poligono=_valida_poligono(r.get('poligono')),
                                  ponto=r.get('ponto'), andar=r.get('andar') or 'superior', altura=r.get('altura'),
                                  categoria=r.get('categoria') if r.get('categoria') in CATEGORIAS else 'área', zona=str(r.get('zona') or '')[:60],
                                  status=r.get('status') if r.get('status') in ('proposta', 'editada', 'validada') else 'editada',
                                  historico=(r.get('historico') or [])[-30:] + [dict(quando=time.strftime('%Y-%m-%dT%H:%M:%S'), acao='importação', resumo='importada de arquivo')]))
            nd = dict(versao=VERSAO, radar=radar, versao_mapa=str(imp.get('versao_mapa') or ''), origem='importada', regioes=novas,
                      removidas=imp.get('removidas') or {}, versoes=d.get('versoes') or [])
            vizinhas(nd['regioes'])
            _grava(pasta, radar, nd, f'importou {len(novas)} regiões (a configuração anterior fica no histórico)')
            return dict(ok=True, importadas=len(novas))
        if rota == 'regioes/versao_mapa' and metodo == 'POST':
            d['versao_mapa'] = str(corpo.get('versao_mapa') or '')[:40]
            _grava(pasta, radar, d, f"versão do mapa: {d['versao_mapa']}")
            return dict(ok=True)
    except ValueError as e:
        return dict(erro=str(e))
    except ImportError:
        return dict(erro='Esta operação precisa da biblioteca de geometria (shapely), que não está disponível nesta instalação.')
    return dict(erro=f'rota desconhecida: {rota}')


def zonas_macro(idx):
    """Zona macro de cada região (Bomb A, Bomb B, Meio, Base TR, Base CT), para distribuições comparáveis entre rounds.

    Usa o campo 'zona' da região quando o usuário definiu; senão, a âncora mais próxima pelo centro: regiões cujo nome ou
    nome alternativo é Bombsite A/B, Base TR/CT (T/CT Spawn) e Meio (Mid/Middle ou categoria meio). Heurística
    geométrica: corrija no editor quando não fizer sentido.
    """
    anc = {}
    for z in idx:
        r = z[4]
        nomes = [r['nome']] + list(r.get('aliases') or [])
        low = ' | '.join(nomes).lower()
        c = centroide(r['poligono'])
        if 'bombsite a' in low:
            anc.setdefault('Bomb A', []).append(c)
        elif 'bombsite b' in low:
            anc.setdefault('Bomb B', []).append(c)
        elif 'ct spawn' in low or 'base ct' in low:
            anc.setdefault('Base CT', []).append(c)
        elif re.search(r'(^|[^c])t spawn', low) or 'base tr' in low:
            anc.setdefault('Base TR', []).append(c)
        elif r.get('categoria') == 'meio' or re.search(r'\bmid(dle)?\b|\bmeio\b', low):
            anc.setdefault('Meio', []).append(c)
    out = {}
    for z in idx:
        r = z[4]
        if r.get('zona'):
            out[z[1]] = r['zona']
            continue
        if not anc:
            out[z[1]] = r['nome']
            continue
        cx, cy = centroide(r['poligono'])
        out[z[1]] = min(((nm, min((cx - a) ** 2 + (cy - b) ** 2 for a, b in cs)) for nm, cs in anc.items()), key=lambda kv: kv[1])[0]
    return out
