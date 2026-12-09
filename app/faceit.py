"""FACEIT: lista as suas partidas recentes pela Data API (chave gratuita criada pelo próprio jogador).

A FACEIT só libera o download automático de demos para empresas aprovadas, então o programa mostra as
partidas, diz quais já foram analisadas e abre a sala da partida no navegador para baixar a demo; a demo
baixada é trazida sozinha da pasta Downloads."""
import json
import time
import urllib.error
import urllib.parse
import urllib.request

from . import config

API = 'https://open.faceit.com/data/v4'
_CACHE = {}


def _get(caminho, chave):
    req = urllib.request.Request(API + caminho, headers={'Authorization': f'Bearer {chave}', 'Accept': 'application/json', 'User-Agent': 'AnalisadorCS2'})
    with urllib.request.urlopen(req, timeout=12) as r:
        return json.load(r)


def partidas(analisadas):
    c = config.ler()
    nick, chave = (c.get('faceit_nick') or '').strip(), (c.get('faceit_chave') or '').strip()
    if not nick or not chave:
        return {'configurado': False}
    k = (nick, chave)
    if _CACHE.get('k') == k and time.time() - _CACHE.get('t', 0) < 600:
        base = _CACHE['v']
    else:
        try:
            jog = _get('/players?' + urllib.parse.urlencode({'nickname': nick, 'game': 'cs2'}), chave)
            pid = jog['player_id']
            hist = _get(f'/players/{pid}/history?game=cs2&offset=0&limit=15', chave).get('items', [])
            out = []
            for h in hist:
                mid = h.get('match_id')
                mapa, placar = '', ''
                try:
                    m = _get(f'/matches/{mid}', chave)
                    pk = ((m.get('voting') or {}).get('map') or {}).get('pick') or []
                    mapa = pk[0] if pk else ''
                    sc = ((m.get('results') or {}).get('score')) or {}
                    meu = next((f for f, t in (m.get('teams') or {}).items() if any(p.get('player_id') == pid for p in t.get('roster', []))), None)
                    if meu and len(sc) == 2:
                        outro = next(f for f in sc if f != meu)
                        placar = f'{sc.get(meu)}-{sc.get(outro)}'
                    venceu = (m.get('results') or {}).get('winner') == meu if meu else None
                except Exception:
                    venceu = None
                out.append(dict(id=mid, quando=h.get('finished_at') or h.get('started_at'), mapa=mapa, placar=placar, venceu=venceu,
                                url=f'https://www.faceit.com/pt/cs2/room/{mid}'))
            base = dict(configurado=True, nick=jog.get('nickname', nick), elo=((jog.get('games') or {}).get('cs2') or {}).get('faceit_elo'),
                        nivel=((jog.get('games') or {}).get('cs2') or {}).get('skill_level'), partidas=out)
            _CACHE.update(k=k, t=time.time(), v=base)
        except urllib.error.HTTPError as e:
            return {'configurado': True, 'erro': 'Chave ou nick não aceitos pela FACEIT (confira os dois em Configurações).' if e.code in (401, 403, 404) else f'A FACEIT respondeu com erro {e.code}.'}
        except Exception as e:
            return {'configurado': True, 'erro': f'Sem resposta da FACEIT agora ({str(e)[:80]}).'}
    # marca as que já foram analisadas: mesmo mapa e terminada até 3 h antes da data da demo
    res = dict(base)
    lst = []
    for p in base.get('partidas', []):
        q = dict(p)
        nm = str(p['mapa']).replace('de_', '').lower()
        q['analisada'] = any(str(a.get('mapa', '')).lower() == nm and p.get('quando') and a.get('ts') and abs(a['ts'] - p['quando']) < 3 * 3600 for a in analisadas)
        lst.append(q)
    res['partidas'] = lst
    return res
