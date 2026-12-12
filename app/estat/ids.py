"""Identidade permanente dos jogadores.

Os eventos gravados pelo analisador (kills_all, replay_eventos) trazem o nome do jogador; o elenco da partida
(placar, lido da demo por SteamID) liga nome -> SteamID64 e time. Regras:
- o nome é comparado depois de normalizar Unicode (NFC) e tirar espaços nas pontas; nada de comparação aproximada;
- nome repetido no elenco com SteamIDs diferentes é AMBÍGUO: não é associado a ninguém e as mortes dele contam como
  de jogador desconhecido (a partida fica marcada);
- SteamID que não é um SteamID64 (bot, '0', vazio) não vira identidade permanente;
- entre partidas, o jogador é sempre o SteamID64, nunca o nome.
"""
import unicodedata


def norm(nome):
    return unicodedata.normalize('NFC', str(nome if nome is not None else '')).strip()


def steamid64(sid):
    s = str(sid or '').strip()
    return s if s.isdigit() and len(s) == 17 and s.startswith('7656') else ''


def elenco(placar, k=None):
    """Elenco de uma partida. Devolve dict(time, sid, ambiguos, bots, avisos, n_meu, n_adv)."""
    linhas = [x for x in placar if k is None or int(x.get('partida', k)) == int(k)]
    vistos = {}
    for x in linhas:
        vistos.setdefault(norm(x.get('nome')), []).append(x)
    time, sid, amb, bots, avisos = {}, {}, set(), set(), []
    for nm, xs in vistos.items():
        ids = {str(x.get('steamid') or '') for x in xs}
        if len(xs) > 1 and len(ids) > 1:
            amb.add(nm)
            avisos.append(f'nome repetido com SteamIDs diferentes: "{nm}" ({len(xs)} jogadores) — eventos desse nome não foram associados')
            continue
        x = xs[0]
        time[nm] = 'meu' if x.get('time') == 'meu' else 'adv'
        s = steamid64(x.get('steamid'))
        sid[nm] = s
        if not s:
            bots.add(nm)
    n_meu = sum(1 for v in time.values() if v == 'meu') + sum(1 for nm in amb for x in vistos[nm] if x.get('time') == 'meu')
    n_adv = sum(1 for v in time.values() if v == 'adv') + sum(1 for nm in amb for x in vistos[nm] if x.get('time') != 'meu')
    if bots:
        avisos.append(f'{len(bots)} jogador(es) sem SteamID64 (bot ou identificador temporário): {", ".join(sorted(bots))}')
    if (n_meu, n_adv) != (5, 5):
        avisos.append(f'elenco com {n_meu} x {n_adv} jogadores: substituições e reconexões com outro nome não são acompanhadas')
    return dict(time=time, sid=sid, ambiguos=amb, bots=bots, avisos=avisos, n_meu=n_meu, n_adv=n_adv)


def cobertura(kills, el):
    """Quantas mortes têm vítima e matador identificados no elenco (o matador pode faltar: mundo/queda)."""
    n = len(kills)
    vit = sum(1 for x in kills if norm(x.get('v')) in el['time'])
    mat = sum(1 for x in kills if norm(x.get('a')) in el['time'] or not norm(x.get('a')))
    return dict(mortes=n, vitima_identificada=vit, matador_identificado=mat,
                pct=round(100.0 * min(vit, mat) / n, 1) if n else None)


def presentes_por_round(rp, el):
    """{round: (vivos_meu_no_início, vivos_adv_no_início)} pela presença observada no replay (jogador com posição no
    round). Cobre desconexões, substituições e reconexões. Sem replay, devolve {} (usa o tamanho do elenco)."""
    if not rp:
        return {}
    cont = {}
    for (r, p) in rp['quadros']:
        nm = norm(rp['nomes'].get(p))
        t = el['time'].get(nm)
        if t is None:
            continue
        c = cont.setdefault(r, [0, 0])
        c[0 if t == 'meu' else 1] += 1
    return {r: tuple(v) for r, v in cont.items()}
