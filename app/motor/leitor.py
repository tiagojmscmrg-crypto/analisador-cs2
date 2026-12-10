"""Leitor de demo compartilhado e com memória.

Cada parte da análise (replay, momentos, coach, debrief, extras…) pedia os mesmos eventos ao demoparser
separadamente, e cada pedido percorre o arquivo inteiro (~1 s numa demo de 200 MB). Aqui todos os eventos
usados pelo programa são lidos numa única passada, com a união das propriedades pedidas, e cada chamada
recebe só as colunas que pediria sozinha — o resultado é o mesmo de antes, sem as passadas repetidas.

Pedidos de ticks idênticos e o parse_grenades também são guardados (só os pequenos, para não pesar na memória).
O leitor vale para uma demo de cada vez: abrir() devolve o mesmo objeto enquanto for a mesma demo e fechar()
libera a memória ao terminar.
"""
import os
import threading

import pandas as pd

EVENTOS = ['player_death', 'player_hurt', 'player_blind', 'weapon_fire', 'weapon_reload', 'item_pickup',
           'round_freeze_end', 'round_prestart', 'buytime_ended', 'round_end', 'round_officially_ended', 'cs_win_panel_match',
           'bomb_planted', 'bomb_defused', 'bomb_exploded',
           'smokegrenade_detonate', 'smokegrenade_expired', 'inferno_startburn', 'inferno_expire',
           'hegrenade_detonate', 'flashbang_detonate', 'decoy_started']
JOGADOR = ['X', 'Y', 'Z', 'pitch', 'yaw', 'velocity_X', 'velocity_Y', 'is_airborne', 'team_num', 'last_place_name']
OUTROS = ['total_rounds_played', 'is_warmup_period']
PREF = ('user', 'attacker', 'assister')
MAX_LINHAS_TICKS = 60000  # resultados de ticks maiores que isso não ficam guardados
# propriedades leves lidas uma vez em todos os ticks (~85 MB numa demo de 200 MB): os pedidos de ticks só com elas
# saem dessa tabela em vez de percorrer o arquivo de novo
DENSO = ['X', 'Y', 'Z', 'yaw', 'pitch', 'team_num', 'is_alive', 'health', 'ducking', 'current_equip_value', 'balance', 'CCSPlayerPawn.m_bSpottedByMask']

_atual = None
_trava = threading.Lock()


def abrir(dem):
    """O leitor da demo `dem` (o mesmo objeto enquanto for a mesma demo)."""
    global _atual
    chave = _chave(dem)
    with _trava:
        if _atual is None or _atual.chave != chave:
            _atual = Leitor(dem, chave)
        return _atual


def fechar():
    global _atual
    _atual = None


def _chave(dem):
    try:
        st = os.stat(dem)
        return (os.path.abspath(dem), st.st_size, int(st.st_mtime))
    except (OSError, TypeError):
        return (str(dem), 0, 0)


class Leitor:
    def __init__(self, dem, chave=None):
        from demoparser2 import DemoParser
        self.p = DemoParser(dem)
        self.dem = dem
        self.chave = chave or _chave(dem)
        self._ev = None
        self._fora = {}
        self._tk = {}
        self._gr = None
        self._hd = None
        self._denso = None
        self.passadas = 0  # quantas vezes o arquivo foi percorrido (para medir)
        self.log = []

    def __getattr__(self, nome):  # demais métodos do demoparser seguem direto
        return getattr(self.p, nome)

    def parse_header(self):
        if self._hd is None:
            self._hd = self.p.parse_header()
        return dict(self._hd)

    def parse_grenades(self, *a, **kw):
        if a or kw:
            self.passadas += 1
            return self.p.parse_grenades(*a, **kw)
        if self._gr is None:
            self.passadas += 1
            self._gr = self.p.parse_grenades()
        return self._gr.copy()

    def _carrega_eventos(self):
        self.passadas += 1
        self._ev = {}
        for nome, df in self.p.parse_events(EVENTOS, player=JOGADOR, other=OUTROS):
            self._ev[nome] = df

    def parse_event(self, nome, player=None, other=None):
        player, other = list(player or []), list(other or [])
        extra_j = [x for x in player if x not in JOGADOR]
        extra_o = [x for x in other if x not in OUTROS]
        if nome not in EVENTOS or extra_j or extra_o:
            return self._direto(nome, player, other)
        if self._ev is None:
            self._carrega_eventos()
        df = self._ev.get(nome)
        if df is None:  # evento que não aparece na demo: pergunta do jeito antigo (mesma resposta, inclusive erro)
            return self._direto(nome, player, other)
        sobra_o = set(OUTROS) - set(other)
        sobra_j = {f'{pf}_{x}' for pf in PREF for x in set(JOGADOR) - set(player)}
        cols = [c for c in df.columns if c not in sobra_o and c not in sobra_j]
        return df[cols].copy()

    def _direto(self, nome, player, other):
        k = (nome, tuple(player), tuple(other))
        if k not in self._fora:
            self.passadas += 1
            self.log.append(('evento', nome, tuple(player), tuple(other)))
            kw = {}
            if player:
                kw['player'] = player
            if other:
                kw['other'] = other
            try:
                self._fora[k] = ('ok', self.p.parse_event(nome, **kw))
            except Exception as e:
                self._fora[k] = ('erro', e)
        st, v = self._fora[k]
        if st == 'erro':
            raise v
        return v.copy() if isinstance(v, pd.DataFrame) else v

    def parse_ticks(self, props, ticks=None, **kw):
        k = (tuple(props), tuple(int(t) for t in ticks) if ticks is not None else None, tuple(sorted(kw.items())))
        if k in self._tk:
            return self._tk[k].copy()
        if ticks is not None and not kw and set(props) <= set(DENSO) | {'name'}:
            return self._do_denso(props, ticks)
        self.passadas += 1
        self.log.append(('ticks', tuple(props), len(ticks) if ticks is not None else -1))
        df = self.p.parse_ticks(props, ticks=ticks, **kw) if ticks is not None else self.p.parse_ticks(props, **kw)
        if isinstance(df, pd.DataFrame) and len(df) <= MAX_LINHAS_TICKS:
            self._tk[k] = df
            return df.copy()
        return df

    def _do_denso(self, props, ticks):
        if self._denso is None:
            self.passadas += 1
            self.log.append(('denso', len(DENSO)))
            self._denso = self.p.parse_ticks(DENSO)
        D = self._denso
        cols = [c for c in D.columns if c in props and c not in ('tick', 'steamid', 'name')] + ['tick', 'steamid', 'name']
        return D.loc[D['tick'].isin([int(t) for t in ticks]), cols].reset_index(drop=True)
