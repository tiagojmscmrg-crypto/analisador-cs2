"""IGL Coach — infraestrutura inicial do treinador virtual (determinístico).

Monta, para uma tentativa respondida do Academy, uma análise em que cada item tem um tipo e a origem dos dados:
- fato: registrado na demo ou na resposta do usuário;
- calculo: valor derivado dos fatos por uma regra descrita;
- interpretacao: leitura feita por uma regra explícita (com o limite usado), nunca uma nota;
- hipotese: possibilidade que os dados não confirmam (vira pergunta);
- recomendacao: sugestão de estudo, sempre ligada aos dados que a motivaram.
Sem dados suficientes, a seção diz isso em vez de inventar. Nenhuma nota estratégica é atribuída.

Integração futura com modelos de linguagem (locais ou externos): `prompt_llm(analise)` gera o pedido com as regras
(citar os ids dos itens, não criar fatos) e `PROVEDORES` registra quem atende. Por padrão não há provedor: nada sai do PC.
"""
from . import academy as ac
from . import academy2 as a2

TIPOS = dict(fato='Fato observado', calculo='Valor calculado', interpretacao='Interpretação', hipotese='Hipótese', recomendacao='Recomendação')
PROVEDORES = {'nenhum': None}   # ex.: 'local': função(prompt) -> texto. Registrado só por configuração explícita.


class _Itens:
    def __init__(self):
        self.n = 0

    def item(self, tipo, texto, *origem, regra=None):
        self.n += 1
        d = dict(id=f'c{self.n}', tipo=tipo, texto=texto, origem=[o for o in origem if o])
        if regra:
            d['regra'] = regra
        return d


def _ref(fonte, campo, valor=None, **kw):
    d = dict(fonte=fonte, campo=campo)
    if valor is not None:
        d['valor'] = valor
    d.update({k: v for k, v in kw.items() if v is not None})
    return d


def analisar(pasta, partidas, tid):
    t = next((x for x in ac._le(pasta) if x['id'] == tid), None)
    if not t:
        return dict(erro='Tentativa não encontrada.')
    if t['estado'] != 'respondida' or (t.get('grupo') and not t.get('grupo_revelado')):
        return dict(erro='A análise só existe depois da resposta.')
    I = _Itens()
    resp = t.get('resposta') or {}
    k, r, tc = ac._k_atual(t), t['r'], t['t']
    sit = {}
    if k is not None:
        est, err = ac.estado_no_corte(pasta, partidas, k, r, tc)
        if not err:
            est.pop('_rotulos', None)
            sit = est
    loc = dict(partida=k, r=r, t=tc)
    rev = ac.revelacao(pasta, partidas, t) if k is not None else dict(disponivel=False, motivo='demo ausente neste PC')
    secoes = {}

    # estado conhecido no instante
    est = []
    if sit:
        est.append(I.item('fato', f"{sit['vivos'][0]} x {sit['vivos'][1]} jogadores vivos, relógio {sit['relogio_txt']}", _ref('demo', 'vivos', sit['vivos'], **loc), _ref('demo', 'relogio', sit['relogio_txt'], **loc)))
        if sit.get('placar_corte'):
            est.append(I.item('fato', f"Placar {sit['placar_corte']}", _ref('demo', 'placar', sit['placar_corte'], **loc)))
        advs = [a for a in sit.get('adversarios') or [] if a['vivo']]
        vis = [a['rotulo'] for a in advs if a['conhecimento'] == 'visto agora']
        ult = [f"{a['rotulo']} (há {a['idade_s']} s)" for a in advs if a['conhecimento'] == 'última posição vista']
        sem = [a['rotulo'] for a in advs if a['conhecimento'] == 'desconhecido']
        est.append(I.item('fato', f"Informação do time: vistos agora {', '.join(vis) or 'nenhum'}; última posição {', '.join(ult) or 'nenhuma'}; sem informação {', '.join(sem) or 'nenhum'}",
                          _ref('demo', 'neblina (visibilidade pelo time)', **loc)))
        if sit.get('compra_time'):
            est.append(I.item('fato', f"Compra do time: {sit['compra_time']}", _ref('demo', 'economia no fim da compra', sit['compra_time'], **loc)))
        c4 = sit.get('c4') or {}
        est.append(I.item('fato', 'C4 plantada' + (f" no {c4.get('site')}" if c4.get('site') else '') if c4.get('plantada') else 'C4 não plantada', _ref('demo', 'c4', **loc)))
    else:
        est.append(I.item('fato', 'Dados insuficientes: o estado do corte não foi guardado nesta tentativa.'))
    secoes['estado'] = est

    # decisão do usuário
    dec = [I.item('fato', f"Decisão registrada: {resp.get('opcao_texto') or resp.get('outra') or '—'}", _ref('resposta', 'opcao', resp.get('opcao')))]
    if resp.get('justificativa'):
        dec.append(I.item('fato', f"Justificativa: {resp['justificativa']}", _ref('resposta', 'justificativa')))
    dec.append(I.item('fato', f"Confiança: {str(resp['confianca']) + '%' if resp.get('confianca') else 'não informada'}", _ref('resposta', 'confianca', resp.get('confianca'))))
    tp = t.get('tempos') or {}
    if resp.get('tempo_resposta_s') is not None:
        dec.append(I.item('calculo', f"Tempo até a primeira escolha: {resp['tempo_resposta_s']} s" + (f"; alterações: {tp.get('alteracoes')}" if tp.get('alteracoes') is not None else '') + (' (fora do tempo)' if resp.get('expirou') else ''),
                          _ref('resposta', 'tempo_resposta_s', resp['tempo_resposta_s']), _ref('servidor', 'tempos', tp.get('decisao_definitiva_s')), regra='relógio monotônico da tela, desde que o exercício ficou utilizável'))
    secoes['decisao'] = dec

    seq, mud, evid, perg, rec, interp, hip = [], [], [], [], [], [], []
    if not rev.get('disponivel'):
        seq.append(I.item('fato', f"Dados insuficientes para a sequência: {rev.get('motivo') or 'replay indisponível'}."))
    else:
        for pz in rev.get('periodos') or []:
            if pz['eventos']:
                seq.append(I.item('fato', f"{pz['nome']}: " + '; '.join(f"+{e['depois_s']} s {e['texto']}" for e in pz['eventos'][:6]) + f" (vivos ao fim {pz['vivos_ao_fim'][0]}x{pz['vivos_ao_fim'][1]})",
                                  *[_ref('demo', e['tipo'], partida=k, r=r, t=e['t']) for e in pz['eventos'][:6]]))
        seq.append(I.item('fato', f"Resultado: {'vitória' if rev['ganhou'] else 'derrota'} ({rev['motivo']})", _ref('demo', 'fim do round', partida=k, r=r)))
        comp = {c['janela']: c for c in rev.get('comparativo') or []}
        c10 = comp.get(10)
        if c10:
            a, b = c10['corte'], c10['fim']
            mud.append(I.item('calculo', f"Do corte até +10 s: {a['situacao']} → {b['situacao']}, vida somada dos aliados {a['hp_aliados']} → {b['hp_aliados']}, utilitárias {a['utilitarias_aliados']} → {b['utilitarias_aliados']}, adversários já vistos {a['adversarios_conhecidos']} → {b['adversarios_conhecidos']}",
                              _ref('calculo', 'comparativo[10 s]', partida=k, r=r, t=tc), regra='estado no corte × estado 10 s depois (ou no fim do round)'))
            if c10['abates_meu'] + c10['abates_adv'] >= 3:
                interp.append(I.item('interpretacao', f"Momento de alta volatilidade: {c10['abates_meu'] + c10['abates_adv']} abates nos 10 s seguintes ao corte.", _ref('calculo', 'comparativo[10 s].abates'), regra='3 ou mais abates em 10 s'))
            va, vb = a['vivos'], b['vivos']
            if va[0] > va[1] and vb[0] <= vb[1]:
                mud.append(I.item('calculo', f"A vantagem numérica do seu time ({a['situacao']}) não estava mais lá 10 s depois ({b['situacao']}).", _ref('calculo', 'comparativo[10 s].vivos')))
                rec.append(I.item('recomendacao', 'Estudar os primeiros 10 s no replay da revelação (visão do espectador) e treinar a modalidade "Vantagens desperdiçadas".', _ref('calculo', 'comparativo[10 s].vivos')))
            if va[0] < va[1] and vb[0] >= vb[1]:
                mud.append(I.item('calculo', f"O seu time saiu da desvantagem ({a['situacao']} → {b['situacao']}) em 10 s.", _ref('calculo', 'comparativo[10 s].vivos')))
        for e in (rev.get('eventos_pos') or [])[:12]:
            evid.append(I.item('fato', f"+{e['depois_s']} s ({e['relogio']}): {e['texto']}", _ref('demo', e['tipo'], partida=k, r=r, t=e['t'])))
        info10 = [e for e in rev.get('novas_informacoes') or [] if e['t'] - tc <= 10]
        if info10:
            perg.append(I.item('hipotese', f"A informação que surgiu aos +{round(info10[0]['t'] - tc, 1)} s ({info10[0]['texto']}) mudaria a sua decisão?", _ref('demo', 'neblina', partida=k, r=r, t=info10[0]['t'])))
        if rev.get('coincide') is False:
            perg.append(I.item('hipotese', 'O time fez diferente de você logo depois do corte. Que informação ele tinha ou que plano seguia?', _ref('calculo', 'comparação dentro do horizonte de 20 s')))
        if rev.get('acao_t_depois') is not None and rev['acao_t_depois'] > ac.HORIZONTE:
            hip.append(I.item('hipotese', f"A ação registrada aconteceu {round(rev['acao_t_depois'])} s depois: muita coisa mudou no meio, então ela não serve para julgar a decisão do corte.", _ref('calculo', 'horizonte', ac.HORIZONTE), regra=f'horizonte de comparação de {int(ac.HORIZONTE)} s'))
    if (resp.get('confianca') or 0) >= 80:
        perg.append(I.item('hipotese', f"Você marcou {resp['confianca']}% de confiança. Quais fatos da tela sustentavam essa certeza?", _ref('resposta', 'confianca', resp['confianca'])))
    if not resp.get('justificativa'):
        perg.append(I.item('hipotese', 'Qual era o fato principal que sustentava a decisão?', _ref('resposta', 'justificativa', '')))
    if resp.get('expirou'):
        perg.append(I.item('hipotese', 'A escolha passou do limite de tempo. O que demorou: ler o radar, lembrar a informação ou escolher entre duas opções?', _ref('resposta', 'expirou', True)))
    # recomendações a partir do histórico do usuário (só contagens reais)
    hist = [x for x in ac._le(pasta) if (x.get('reflexao2') or {}).get('decisao') in ('mudaria_parcial', 'mudaria_total', 'estudar')]
    if sit and hist:
        v = sit['vivos']
        mesmos = [x for x in hist if (x.get('contexto') or {}).get('lado') == sit['lado'] and ((x.get('contexto') or {}).get('vivos') or [0, 0])[0] - ((x.get('contexto') or {}).get('vivos') or [0, 0])[1] == v[0] - v[1]]
        if len(mesmos) >= 2:
            rec.append(I.item('recomendacao', f"Você marcou \"mudaria\" ou \"preciso estudar\" em {len(mesmos)} situações parecidas ({sit['lado']}, diferença {v[0] - v[1]:+d}). Use \"Treinar dificuldades\".", _ref('historico', 'reflexões', len(mesmos))))
    lim = [I.item('fato', 'Sem paredes, linha de visão nem altura nos dados: "observado" e posições por região são aproximações.'),
           I.item('fato', 'As regiões automáticas são propostas geométricas, não limites validados.'),
           I.item('fato', 'Não há rubrica validada para dizer qual decisão era melhor; nada aqui é nota.'),
           I.item('fato', 'A sequência da demo é histórica: não mostra o que aconteceria com a sua escolha.')]
    if not rev.get('disponivel'):
        lim.append(I.item('fato', 'Replay indisponível: sequência, mudanças e evidências ficaram vazias.'))
    secoes.update(sequencia=seq or [I.item('fato', 'Sem eventos depois do corte.')], mudancas=mud or [I.item('fato', 'Dados insuficientes para medir mudanças.')],
                  evidencias=evid, interpretacoes=interp, hipoteses=hip, perguntas=perg, recomendacoes=rec, limitacoes=lim)
    an = dict(id=tid, versao='coach-0', secoes=secoes, titulos=dict(estado='Estado conhecido no instante', decisao='Decisão do usuário', sequencia='Sequência histórica', mudancas='Mudanças observadas',
                                                                   evidencias='Evidências', interpretacoes='Interpretações (por regra)', hipoteses='Hipóteses', perguntas='Perguntas de reflexão',
                                                                   recomendacoes='Recomendações de estudo', limitacoes='Limitações'),
              tipos=TIPOS,
              aviso='Análise determinística: cada item mostra de onde veio. Não há nota estratégica.', llm=dict(provedor='nenhum', disponivel=False))
    return an


def prompt_llm(analise):
    """Pedido para um modelo de linguagem futuro: só reorganizar e explicar os itens, citando os ids."""
    linhas = ['Você é um treinador de IGL de CS2. Use SOMENTE os itens abaixo; cite o id de cada item usado entre colchetes.',
              'Não crie fatos novos, não dê nota, separe fatos, cálculos, interpretações, hipóteses e recomendações.', '']
    for sec, itens in analise['secoes'].items():
        linhas.append(f"## {analise['titulos'].get(sec, sec)}")
        for it in itens:
            linhas.append(f"[{it['id']}] ({it['tipo']}) {it['texto']}")
    return '\n'.join(linhas)


def gerar_texto(analise, provedor='nenhum'):
    f = PROVEDORES.get(provedor)
    if not f:
        return dict(erro='Nenhum modelo de linguagem configurado: a análise determinística é a resposta.', prompt=prompt_llm(analise))
    return dict(texto=f(prompt_llm(analise)))


__all__ = ['analisar', 'prompt_llm', 'gerar_texto', 'PROVEDORES', 'a2']
