"""KAST: definição única (P2 etapa 4). Um round conta para o jogador se ele fez um abate (K), deu uma assistência (A),
sobreviveu (S) ou teve a morte trocada (T).

Cada componente é verdadeiro, falso ou desconhecido (None), e a falta de informação nunca vira falso:
  K  abate de adversário dentro do round (identidades e equipes conhecidas). Desconhecido se, sem um abate comprovado,
     algum abate pode ser dele contra um adversário (matador ausente ou homônimo, vítima sem equipe ou ausente).
  A  assistência em abate de adversário dentro do round, como a fonte informar: 'demo' (assistente do player_death,
     verificada), 'eventos' (nenhum abate do round que ele pudesse ter assistido, verificada) ou 'replay' (contador do
     placar ao longo do round, estimada). Sem fonte que comprove: desconhecida.
  S  não morreu no round. Desconhecido se uma morte de vítima ausente ou homônima pode ser a dele.
  T  a morte é trocada pelo contrato verificável (estat.trocas.verificavel: 'trocada'); não trocada, vingada sem par,
     team kill, suicídio ou queda = falso; indeterminada = desconhecido. Quem sobreviveu: não se aplica.
Os eventos depois do fim do round (pós-round, gravados no round seguinte com t < 0) não entram em round nenhum: o
jogador que estava vivo no fim do round sobreviveu, e o abate pós-round não é abate do round seguinte.

Resultado do round: conta se algum componente é verdadeiro; não conta se todos são falsos; senão é indeterminado.
Qualidade: 'verificado' quando o resultado não depende de estimativa; 'estimado' quando depende da assistência
estimada; 'indeterminado' quando não dá para saber.

Cobertura dos eventos do round ('completa', 'parcial' ou 'sem_eventos' — tabela de eliminações ausente ou inválida):
fora da cobertura completa, a fonte não prova ausência. Só fica o que um evento gravado comprova (o abate de adversário,
K verdadeiro; a própria morte, S falso); K falso e S verdadeiro viram desconhecidos, e T segue a regra única da
cobertura (estat.trocas.na_cobertura): trocada e não trocada viram desconhecidas; vingada sem par e não se aplica ficam.

Este módulo não lê arquivos: recebe os eventos de um round já resolvidos (identidade, equipe, estado da troca) —
correcoes.corrige_kast monta essa entrada a partir de kills_all (contrato de trocas) e de nota_rounds."""

from . import trocas as _trocas  # noqa: E402

VERSAO = 2   # v1: placar gravado pelo motor (extras/debrief); v2: esta definição, calculada na leitura
COMPONENTES = ('K', 'A', 'S', 'T')
QUALIDADES = ('verificado', 'estimado', 'indeterminado')

_T_FALSO = frozenset({'nao_trocada', 'vingada_sem_par', 'nao_aplicavel'})
_T_TXT = {'indeterminado': 'troca desconhecida (a fonte não comprova se houve)', 'duplicada': 'evento duplicado no registro',
          'invalida': 'round ou partida ilegível no registro', 'fora_do_round': 'morte depois do fim do round', None: 'sem o contrato de trocas'}


def _vazia(x):
    return x is None or (isinstance(x, str) and not x.strip())


def round_jogador(jog, eventos, assist=None, cobertura='completa'):
    """Componentes e resultado do KAST de um jogador num round.

    jog: dict(id, equipe, chave_ambigua) — `id` é a identidade usada nos eventos (SteamID64 ou 'nome:…'); `equipe`
         'meu'/'adv' ou None; `chave_ambigua` a identidade do nome dele nos eventos quando o nome é de homônimos.
    eventos: eliminações DENTRO do round (sem pós-round nem repetição), cada uma dict(a, v, ta, tv, amb_a, amb_v,
         mundo, troca) — `troca` é o estado verificável da morte (contrato de trocas).
    assist: dict(valor=True/False/None, fonte='demo'|'eventos'|'replay'|None, motivo=texto opcional).
    cobertura: 'completa' | 'parcial' | 'sem_eventos' (ver o topo do módulo).
    Devolve dict(K, A, S, T, A_fonte, kast, qualidade, motivos); T é 'n/a' quando sobreviveu."""
    me, eq, amb = jog['id'], jog.get('equipe'), jog.get('chave_ambigua')
    motivos = []

    def pode_ser_eu(e, q):
        if e.get(f'amb_{q}'):
            return amb is not None and e.get(q) == amb
        if q == 'a' and e.get('mundo') is True:
            return False   # morte pelo mundo com evidência explícita: não é abate de ninguém
        return _vazia(e.get(q))

    def sou(e, q):
        return not e.get(f'amb_{q}') and not _vazia(e.get(q)) and e.get(q) == me

    def adversario(e):   # a vítima é comprovadamente adversária dele (True), comprovadamente não (False) ou não se sabe
        if e.get('amb_v') or _vazia(e.get('v')) or _vazia(e.get('tv')) or eq is None:
            return None if not sou(e, 'v') else False
        if e.get('v') == me:
            return False
        return e['tv'] != eq

    # K
    K = False
    for e in eventos:
        if e.get('mundo') is True:
            continue
        adv = adversario(e)
        if sou(e, 'a') and adv is True:
            K = True
            break
        if (sou(e, 'a') or pode_ser_eu(e, 'a')) and adv is not False and K is False:
            K = None
    if K is None:
        motivos.append('K: abate que pode ser dele contra adversário (identidade ou equipe desconhecida)')
    # S e T
    proprias = [e for e in eventos if sou(e, 'v')]
    if proprias:
        S = False
        if len(proprias) > 1:
            T = None
            motivos.append('T: mais de uma morte registrada no round')
        else:
            st = proprias[0].get('troca')
            T = True if st == 'trocada' else (False if st in _T_FALSO else None)
            if T is None:
                motivos.append('T: ' + _T_TXT.get(st, 'troca desconhecida (a fonte não comprova se houve)'))
    elif any(pode_ser_eu(e, 'v') for e in eventos):
        S, T = None, None
        motivos.append('S: morte de vítima ausente ou homônima pode ser a dele')
    else:
        S, T = True, 'n/a'
    # fora da cobertura completa, a ausência de um evento não prova nada
    if cobertura != 'completa':
        texto = 'sem a tabela de eliminações' if cobertura == 'sem_eventos' else 'eliminações do round sem cobertura completa'
        if K is False:
            K = None
            motivos.append(f'K: {texto}')
        if S is True:
            S, T = None, None
            motivos.append(f'S: {texto}')
        elif S is False and T is not None:
            # a regra única da cobertura (estat.trocas.na_cobertura): trocada ou não trocada podem mudar com a lacuna;
            # vingada sem par e não se aplica continuam (nenhuma eliminação ausente as desfaz)
            st = proprias[0].get('troca') if len(proprias) == 1 else None
            if _trocas.na_cobertura(st, cobertura) != st:
                T = None
                motivos.append(f'T: {texto}')
    # A
    assist = assist or {}
    A, fonte = assist.get('valor'), assist.get('fonte') if assist.get('valor') is not None else None
    if A is None:
        motivos.append('A: ' + (assist.get('motivo') or 'sem fonte de assistência'))
    comps = [(K, 'verificado'), (A, 'estimado' if fonte == 'replay' else 'verificado'), (S, 'verificado'),
             (False if T == 'n/a' else T, 'verificado')]
    if any(v is True and q == 'verificado' for v, q in comps):
        kast, qual = True, 'verificado'
    elif any(v is True for v, _q in comps):
        kast, qual = True, 'estimado'
    elif any(v is None for v, _q in comps):
        kast, qual = None, 'indeterminado'
    elif any(q == 'estimado' for _v, q in comps):
        kast, qual = False, 'estimado'
    else:
        kast, qual = False, 'verificado'
    return dict(K=K, A=A, S=S, T=T, A_fonte=fonte, kast=kast, qualidade=qual, motivos=motivos)


def resumo(linhas, base=None):
    """Totais de um jogador numa partida a partir dos seus rounds: rounds (a base, denominador único), kast (rounds que
    contam, verificados ou estimados), verificados/estimados/indeterminados (pela qualidade do resultado; os rounds da
    base sem registro — lacunas — são indeterminados), pct (sobre a base), pct_max (se todos os indeterminados
    contassem) e estado: 'verificado' | 'estimado' | 'indeterminado'. `base`: rounds presentes (≥ len(linhas))."""
    n = max(len(linhas), base or 0)
    lac = n - len(linhas)
    kast = sum(1 for x in linhas if x['kast'] is True)
    q = {k: sum(1 for x in linhas if x['qualidade'] == k) for k in QUALIDADES}
    q['indeterminado'] += lac
    estado = 'indeterminado' if q['indeterminado'] else ('estimado' if q['estimado'] else 'verificado')
    return dict(rounds=n, kast=kast, verificados=q['verificado'], estimados=q['estimado'], indeterminados=q['indeterminado'], lacunas=lac,
                pct=round(100 * kast / n) if n else None, pct_max=round(100 * (kast + q['indeterminado']) / n) if n else None,
                estado=estado if n else 'indeterminado')
