"""Configurações do IGL (persistidas em <dados>/igl_config.json; o arquivo original nunca é apagado ao restaurar,
vira igl_config.anterior.json).

Cada parâmetro diz o que invalida: 'modelo' refaz o modelo de round (cache por partida), 'leitura' só muda
comparações/objetivos (recalculado a cada consulta, sem custo).
"""
import copy
import json
import math
import os

PADRAO = {
    'janela_troca': 5.0,
    'metas': {'c5x4': 70.0, 'c5x3': 85.0, 'posplant': 65.0, 'retake': None, 'retake_tentado': None, 'antieco': 85.0, 'por_tempo': 5.0},
    'amostra_minima': 5,
    'confianca_alta_multiplo': 3,
    'fases': [['Abertura', 0, 20], ['Desenvolvimento', 20, 45], ['Decisão', 45, 65], ['Preparação', 65, 85], ['Finalização', 85, 116]],
    'retake': {'raio_tentativa_m': 12.0, 'raio_save_m': 20.0, 'usar_dano': True, 'usar_aproximacao': True},
    'economia': {'eco': 1500, 'full': 3500, 'caixa_force': 1000},
    'jogador_principal': '',
    'equipe_principal': [],
    'mapas_favoritos': [],
    'aliases_posicoes': {},
}

# janela_troca: só o estudo de sensibilidade de trades (lido a cada consulta); os indicadores usam a janela estatística
# fixa de 5 s (estat.trocas.JANELA_ESTATISTICA)
AFETA = {'janela_troca': 'leitura', 'retake': 'modelo', 'economia': 'modelo', 'metas': 'leitura', 'amostra_minima': 'leitura',
         'confianca_alta_multiplo': 'leitura', 'fases': 'leitura', 'jogador_principal': 'leitura', 'equipe_principal': 'leitura',
         'mapas_favoritos': 'leitura', 'aliases_posicoes': 'leitura'}


def _arq(pasta):
    return os.path.join(pasta, 'igl_config.json')


def _mescla(base, novo):
    out = copy.deepcopy(base)
    for k, v in (novo or {}).items():
        if k not in base:
            continue
        if isinstance(base[k], dict) and isinstance(v, dict):
            out[k] = {**base[k], **{a: b for a, b in v.items()}}
        else:
            out[k] = v
    return out


JANELA_MIN, JANELA_MAX = 0.5, 15.0


def _janela(v):
    """Janela do estudo de sensibilidade: número finito entre 0,5 e 15 s (vírgula aceita); vazio, zero, texto, NaN ou
    infinito voltam ao padrão de 5 s."""
    try:
        x = float(str(v).replace(',', '.')) if v not in (None, '') else None
    except (TypeError, ValueError):
        x = None
    if x is None or not math.isfinite(x) or x == 0:
        return PADRAO['janela_troca']
    return min(JANELA_MAX, max(JANELA_MIN, x))


def valida(c):
    c['janela_troca'] = _janela(c.get('janela_troca'))
    c['amostra_minima'] = max(1, int(c.get('amostra_minima') or 5))
    c['confianca_alta_multiplo'] = max(1, int(c.get('confianca_alta_multiplo') or 3))
    for k, v in list(c['metas'].items()):
        c['metas'][k] = None if v in (None, '') else min(100.0, max(0.0, float(v)))
    fs = []
    for f in c.get('fases') or []:
        try:
            fs.append([str(f[0]), float(f[1]), float(f[2])])
        except (TypeError, ValueError, IndexError):
            pass
    c['fases'] = sorted(fs, key=lambda f: f[1]) or copy.deepcopy(PADRAO['fases'])
    for k in ('raio_tentativa_m', 'raio_save_m'):
        c['retake'][k] = max(1.0, float(c['retake'].get(k) or PADRAO['retake'][k]))
    for k in ('eco', 'full', 'caixa_force'):
        c['economia'][k] = max(0, int(c['economia'].get(k) or PADRAO['economia'][k]))
    c['equipe_principal'] = [str(s) for s in c.get('equipe_principal') or [] if str(s).strip()]
    c['mapas_favoritos'] = [str(s) for s in c.get('mapas_favoritos') or []]
    return c


def carrega(pasta):
    try:
        d = json.load(open(_arq(pasta), encoding='utf-8'))
    except (OSError, ValueError):
        d = {}
    return valida(_mescla(PADRAO, d))


def salva(pasta, novo):
    atual = carrega(pasta)
    c = valida(_mescla(atual, novo))
    mudou = sorted(k for k in PADRAO if json.dumps(c[k], sort_keys=True) != json.dumps(atual[k], sort_keys=True))
    os.makedirs(pasta, exist_ok=True)
    tmp = _arq(pasta) + '.tmp'
    json.dump(c, open(tmp, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    os.replace(tmp, _arq(pasta))
    return c, dict(mudou=mudou, recalcula_modelo=any(AFETA[k] == 'modelo' for k in mudou))


def restaura(pasta):
    f = _arq(pasta)
    if os.path.exists(f):
        os.replace(f, os.path.join(pasta, 'igl_config.anterior.json'))
    return carrega(pasta)


def chave_modelo(c):
    """Parte da configuração que muda o modelo de round (entra na chave do cache)."""
    return json.dumps([c['retake'], c['economia']], sort_keys=True)  # a janela não muda o modelo (D1)
