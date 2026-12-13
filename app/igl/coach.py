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
COMPRA = dict(pistol='pistol', eco='eco', semi='half buy', force='force buy', full='full buy')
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

    # resumo da situação e informações disponíveis
    resumo, info = [], []
    if sit:
        advs = [a for a in sit.get('adversarios') or [] if a['vivo']]
        vis = [a['rotulo'] for a in advs if a['conhecimento'] == 'visto agora']
        ult = [f"{a['rotulo']} (visto há {str(a['idade_s']).replace('.', ',')} s)" for a in advs if a['conhecimento'] == 'última posição vista']
        sem = [a['rotulo'] for a in advs if a['conhecimento'] == 'desconhecido']
        c4 = sit.get('c4') or {}
        c4t = ('C4 plantada' + (f" no {c4.get('site')}" if c4.get('site') else '')) if c4.get('plantada') else 'C4 não plantada'
        resumo.append(I.item('fato', f"Seu time ({sit['lado']}) estava {sit['vivos'][0]} contra {sit['vivos'][1]}, com o relógio em {sit['relogio_txt']}"
                                     + (f" e placar {sit['placar_corte']}" if sit.get('placar_corte') else '') + f"; {c4t}.",
                             _ref('demo', 'vivos', sit['vivos'], **loc), _ref('demo', 'relogio', sit['relogio_txt'], **loc), _ref('demo', 'placar', sit.get('placar_corte'), **loc), _ref('demo', 'c4', **loc)))
        info.append(I.item('fato', 'Adversários vistos naquele instante: ' + (', '.join(vis) or 'nenhum') + '.', _ref('demo', 'neblina (visibilidade pelo time)', **loc)))
        info.append(I.item('fato', 'Última posição conhecida: ' + (', '.join(ult) or 'nenhuma') + '.', _ref('demo', 'neblina (última visão)', **loc)))
        info.append(I.item('fato', 'Sem nenhuma informação: ' + (', '.join(sem) or 'nenhum') + '.', _ref('demo', 'neblina', **loc)))
        if sit.get('compra_time'):
            info.append(I.item('fato', f"Compra do seu time no round: {COMPRA.get(sit['compra_time'], sit['compra_time'])}.", _ref('demo', 'economia no fim do tempo de compra', sit['compra_time'], **loc)))
    else:
        resumo.append(I.item('fato', 'Dados insuficientes: o estado do instante da decisão não pôde ser montado (demo ausente neste PC).'))
    secoes['resumo'], secoes['informacoes'] = resumo, info

    # decisão, justificativa e confiança — o que você registrou
    secoes['decisao'] = [I.item('fato', f"Você escolheu: {resp.get('opcao_texto') or resp.get('outra') or 'nenhuma alternativa'}" + ('.' if not resp.get('expirou') else ' (fora do tempo).'), _ref('resposta', 'opcao', resp.get('opcao')))]
    tp = t.get('tempos') or {}
    if resp.get('tempo_resposta_s') is not None:
        secoes['decisao'].append(I.item('calculo', f"Primeira escolha em {str(resp['tempo_resposta_s']).replace('.', ',')} s" + (f", com {tp['alteracoes']} alteração(ões) depois" if tp.get('alteracoes') else '') + '.',
                                        _ref('resposta', 'tempo_resposta_s', resp['tempo_resposta_s']), _ref('servidor', 'tempos.decisao_definitiva_s', tp.get('decisao_definitiva_s')), regra='relógio monotônico da tela, desde que o exercício ficou utilizável'))
    secoes['justificativa'] = [I.item('fato', f"“{resp['justificativa']}”", _ref('resposta', 'justificativa'))] if resp.get('justificativa') else [I.item('fato', 'Você não escreveu justificativa.', _ref('resposta', 'justificativa', ''))]
    secoes['confianca'] = [I.item('fato', f"Você marcou {resp['confianca']}% de confiança." if resp.get('confianca') else 'Você não marcou a confiança.', _ref('resposta', 'confianca', resp.get('confianca')))]

    seq, mud, evid, perg, rec, interp, hip = [], [], [], [], [], [], []
    if not rev.get('disponivel'):
        seq.append(I.item('fato', f"Dados insuficientes para a sequência: {rev.get('motivo') or 'replay indisponível'}."))
    else:
        for pz in rev.get('periodos') or []:
            if pz['eventos']:
                seq.append(I.item('fato', f"{pz['nome']}: {len(pz['eventos'])} evento(s); ao fim, {pz['vivos_ao_fim'][0]} contra {pz['vivos_ao_fim'][1]}.",
                                  *[_ref('demo', e['tipo'], partida=k, r=r, t=e['t']) for e in pz['eventos'][:6]]))
        seq.append(I.item('fato', f"O round terminou em {'vitória' if rev['ganhou'] else 'derrota'} do seu time ({rev['motivo']}).", _ref('demo', 'fim do round', partida=k, r=r)))
        comp = {c['janela']: c for c in rev.get('comparativo') or []}
        c10 = comp.get(10)
        if c10:
            a, b = c10['corte'], c10['fim']
            mud.append(I.item('calculo', f"Nos 10 s seguintes: {a['vivos'][0]} contra {a['vivos'][1]} virou {b['vivos'][0]} contra {b['vivos'][1]}; a vida somada do seu time foi de {a['hp_aliados']} para {b['hp_aliados']}, as utilitárias de {a['utilitarias_aliados']} para {b['utilitarias_aliados']}, e o time passou a ter visto {b['adversarios_conhecidos']} adversário(s) (antes, {a['adversarios_conhecidos']}).",
                              _ref('calculo', 'comparativo[10 s]', partida=k, r=r, t=tc), regra='estado no corte × estado 10 s depois (ou no fim do round)'))
            if c10['abates_meu'] + c10['abates_adv'] >= 3:
                interp.append(I.item('interpretacao', f"Leitura por regra: foi um momento de muita troca de abates ({c10['abates_meu'] + c10['abates_adv']} em 10 s). Isso não diz se a decisão era boa.", _ref('calculo', 'comparativo[10 s].abates'), regra='3 ou mais abates em 10 s'))
            va, vb = a['vivos'], b['vivos']
            if va[0] > va[1] and vb[0] <= vb[1]:
                mud.append(I.item('calculo', f"A vantagem numérica do seu time ({a['situacao']}) não estava mais lá 10 s depois ({b['situacao']}).", _ref('calculo', 'comparativo[10 s].vivos')))
                rec.append(I.item('recomendacao', 'Estudar os primeiros 10 s no replay da revelação (visão do espectador) e treinar a modalidade "Vantagens desperdiçadas".', _ref('calculo', 'comparativo[10 s].vivos')))
            if va[0] < va[1] and vb[0] >= vb[1]:
                mud.append(I.item('calculo', f"O seu time saiu da desvantagem ({a['situacao']} → {b['situacao']}) em 10 s.", _ref('calculo', 'comparativo[10 s].vivos')))
        for e in (rev.get('eventos_pos') or [])[:12]:
            evid.append(I.item('fato', f"+{str(e['depois_s']).replace('.', ',')} s ({e['relogio']}): {e['texto']}", _ref('demo', e['tipo'], partida=k, r=r, t=e['t'])))
        info10 = [e for e in rev.get('novas_informacoes') or [] if e['t'] - tc <= 10]
        if info10:
            perg.append(I.item('hipotese', f"A informação que surgiu aos +{str(round(info10[0]['t'] - tc, 1)).replace('.', ',')} s ({info10[0]['texto']}) mudaria a sua decisão?", _ref('demo', 'neblina', partida=k, r=r, t=info10[0]['t'])))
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
    lim = [I.item('fato', 'Os dados não têm paredes nem linha de visão; a altura só existe em demos novas e não é usada aqui. Posições por região são aproximações.'),
           I.item('fato', 'As regiões automáticas são propostas geométricas, não limites validados.'),
           I.item('fato', 'Não há rubrica validada para dizer qual decisão era melhor; nada aqui é nota.'),
           I.item('fato', 'A sequência da demo é histórica: não mostra o que aconteceria com a sua escolha.')]
    if not rev.get('disponivel'):
        lim.append(I.item('fato', 'Replay indisponível: sequência, mudanças e evidências ficaram vazias.'))
    # aprendizado: a sua reflexão (se existir) e sugestões de estudo ligadas aos dados
    apr = []
    r2 = t.get('reflexao2') or {}
    if r2.get('aprendi'):
        apr.append(I.item('fato', f"Você anotou que aprendeu: “{r2['aprendi']}”", _ref('reflexão', 'aprendi')))
    if r2.get('farei'):
        apr.append(I.item('fato', f"E que fará diferente: “{r2['farei']}”", _ref('reflexão', 'farei')))
    apr += rec
    if not apr:
        apr.append(I.item('fato', 'Ainda sem aprendizado registrado: use a Reflexão em Aprendizado.', _ref('reflexão', 'aprendi', '')))
    secoes.update(evidencias=(evid or []) + seq, alteracoes=(mud or [I.item('fato', 'Dados insuficientes para medir mudanças.')]) + interp + hip,
                  perguntas=perg, aprendizado=apr, limitacoes=lim)
    an = dict(id=tid, versao='coach-1', secoes=secoes, titulos=dict(resumo='Resumo da situação', informacoes='Informações disponíveis', decisao='Decisão registrada', justificativa='Justificativa',
                                                                   confianca='Confiança', evidencias='Evidências observadas', alteracoes='O que mudou depois', perguntas='Perguntas de reflexão',
                                                                   aprendizado='Aprendizado', limitacoes='Limitações'),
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
