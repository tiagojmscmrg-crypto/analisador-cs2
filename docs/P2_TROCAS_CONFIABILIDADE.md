# P2 — Trocas: estatística histórica e evidência verificável

Este documento registra o contrato de trocas da P2 (etapas 3, 3.1, 3.2 e a preparação da etapa 4) e as pendências obrigatórias para fechar a P2. O KAST, que lê este contrato, está em `docs/P2_KAST.md`.

## As duas camadas (sempre separadas)

| Camada | Onde | O que é | Para que serve |
|---|---|---|---|
| **Estatística histórica** | `estat.trocas.classifica`; no `kills_all` corrigido: `troca`, `trocado`, `vinga`, `vingada_por`, `vingada_sem_par` | Regra oficial (janela de 5 s, intervalo [0, 5], uma troca por morte, pareada com a morte mais recente), aplicada na ordem da lista e com o que a fonte registra | Totais e referências: placar, IGL, P1 (237/356 trocas, 61 cadeias, 139 oportunidades). Não muda. |
| **Evidência verificável** | `estat.trocas.verificavel`, chamado por `correcoes.corrige_troca`; no `kills_all`: `troca_verificavel`, `troca_motivos`, `troca_kill_verificavel`, `vinga_verificavel`, `vingada_por_verificavel`, `vingada_sem_par_verificavel` | A mesma regra aplicada a todo mundo compatível com a fonte. O mundo fixa o que a fonte não registra: a ordem no mesmo tempo registrado (sem tick, ou mesmo tick sem sequência), a equipe desconhecida, a identidade ausente ou ambígua e o tempo inválido. Um fato só é comprovado quando é o mesmo em todos os mundos | Interpretações táticas: a Central e, a partir da etapa 4, o KAST |

**Regras de uso:**
- Nenhum consumidor cria regra paralela de confiabilidade: todos leem o contrato.
- Uma interpretação tática (apoio, resposta, falta de troca) só usa a camada verificável.
- A marca histórica só aparece como nota e nunca prova ordem.

## Decisões de produto

- **Vingada sem par:** na estatística não é trocada, mas fica distinguível de uma morte sem resposta, porque houve resposta. Não serve como evidência de falta de apoio tático e fica fora da base de "Morte sem troca".
- **Ordem não comprovada:** quando a classificação depende de uma ordem que a fonte não comprova, o estado verificável é indeterminado, qualquer que seja a ordem da lista.
- **Equipe desconhecida:** nunca é presumida como adversário. `estat.ids.equipe` reconhece só `meu` e `inimigo`/`adv`/`adversario`.
- **Mundo:** só é reconhecido com evidência explícita (arma `world` ou `planted_c4`). Matador ausente não comprova mundo nem suicídio.
- **Pós-round:** um evento pós-round (`correcoes.fora_do_round`) fica fora do pareamento e dos indicadores de round. Um abate comprovadamente posterior ao encerramento não gera troca, mesmo dentro de 5 s.

## Candidatos e deduplicação na camada verificável (etapa 4)

- **Identidade ausente:** os candidatos são os jogadores do elenco e toda identidade observada nos eventos do round, inclusive a de quem está fora do placar. A equipe dela não é presumida: sem equipe reconhecida, fica aberta (as duas opções nos mundos).
- **Tempo inválido:** na camada histórica, o tempo inválido vale 0 e a linha que repete matador e vítima de uma eliminação no instante 0 é descartada como repetição (compatibilidade). Na camada verificável, esse 0 artificial não prova que é o mesmo evento: a linha é avaliada (`classifica(..., tempo_marcado=True)`), e as duas mortes da mesma vítima ficam indeterminadas (`morte duplicada`, `tempo inválido`). A repetição com o mesmo tempo válido continua `duplicada`.
- **Partida da linha (etapa 4.1):** gramática única de inteiro exato (`estat.ids.partida`); linha com partida ilegível fica `invalida` (motivo `partida ilegível`), e um round que falha na leitura fica sem troca, com o motivo, sem derrubar os demais.
- **Acima do limite de mundos:** a avaliação por vizinhança só afirma o que vale em todo mundo. `troca_kill_verificavel` None é uma afirmação (o abate comprovadamente não é troca) e o oráculo dos testes a confere.

## Leitura única da fonte e efeito na camada histórica

As duas camadas leem a fonte do mesmo jeito:
- **Identidade** (`correcoes.identidade`): None, texto vazio, booleano, NaN e inf são identidade ausente; um número finito é legítimo (0 → '0').
- **Exclusão** (`correcoes.fora_do_round` com `correcoes.logico`): valida falso ou pos_round verdadeiro, aceitos como booleano, 1/0 (inclusive em texto), `true`/`false` ou `sim`/`não`.
- **Tempo e round** (`correcoes.tempo`/`rodada`): a mesma gramática da Central e do Replay.

Por isso a marca histórica só muda em entradas que a fonte não sustenta, e nenhuma delas aparece nos dados reais (237/356 trocas, IGL, 61 cadeias e 139 oportunidades da P1 continuam iguais):
- um nome NaN ou booleano antes era um jogador "nan"/"True" e agora é identidade ausente;
- valida 0/'0' ou pos_round 1/'1'/' true' antes entravam no pareamento e agora ficam fora (decisão de produto: abate depois do encerramento não gera troca, nem estatística).

## Telas que leem o fato de troca (etapa 5)

`app/fato_troca.py` é a única tradução do contrato para as telas. A Central (`synq`) usa as mesmas funções (`ESTADO`, `estatistica`, `autoria`, `troca`, `sem_par`, `historica`).

| Tela | Fonte servida (`servidor._deb`) | O que muda | Gravado preservado em |
|---|---|---|---|
| Replay, painel do lance ("Apoio e troca") | `kills_all.troca_fato` (localizado por `web/js/troca.js`) | Sai a regra JS própria (`onda15.js`, colega elimina o matador em (t, t+5]) | não se aplica (não havia campo) |
| Coach do Replay, `all_momentos` e Treino | `fato_troca.corrige_momentos` (abate com `vinga_fato`; morte sua com `troca_fato`) | "Trade do colega" só com troca comprovada e com a morte vingada que o contrato registrou (abates simultâneos: desempate pela vítima do texto gravado); sem troca, "Kill depois da morte do colega". O erro "Sozinho" ("ninguém trocou") só com `nao_houve`; nos demais estados vira neutro ("Longe do time") | `cat_gravado`, `tipo_gravado`, `titulo_gravado`, `texto_gravado`, `rotulo_gravado` |
| Debrief: lances (duelos) | `fato_troca.corrige_lances` | `t_troca` / `quem_troca` só em `houve`; `troca_estado`, `troca_autoria`, `troca_fato` | `t_troca_gravado`, `quem_troca_gravado` |
| Debrief: rounds | `fato_troca.corrige_rounds` | `trocas` / `f_troca` contam só `houve`; `trocas_incertas` à parte | `trocas_gravado`, `f_troca_gravado` |
| Debrief: momentos para rever | `fato_troca.corrige_decisoes` | `troca` do lance ligado; na abertura em que você morreu, `desfecho_bom` pelo fato (None quando a troca não é conhecida) | `troca_gravado`, `quem_troca_gravado`, `desfecho_bom_gravado` |
| Nota da partida, item "sozinho, sem troca" | `notas` (lê `mortes_causa`) | numerador só com `nao_houve`; base só com as mortes de troca conhecida (houve ou não houve) | não se aplica |
| Causas de morte (`mortes_causa`) | `fato_troca.corrige_mortes_causa` | `trocado` = True (houve), False (não houve comprovado) ou None; a equipe vem do placar (não muda na troca de lado) | `trocado_gravado`; marca histórica em `trocado_estatistica` |

Regras: frase tática só pela camada verificável (`troca_estado`); "sem troca" só com `nao_houve`; vingada sem par, desconhecida e não se aplica nunca entram como falta de troca; as póstumas (`auto_vinganca_postuma`, `colega_ja_morto`) contam como troca no placar e nunca como apoio de colega; a autoria incerta é dita como tal. Eliminação de uma tabela que não se localiza no `kills_all` (tempo até 0,006 s, mesma vítima e matador) fica `incerto`. Sem o contrato, todas essas tabelas ficam com a troca desconhecida (nunca o valor gravado sem marca).

## Cobertura da fonte, compartilhada (etapa 6)

`correcoes.cobertura_rounds` é a cobertura que o KAST já usava, agora exposta a todos. Ela aponta a lacuna, mas não decide o que muda: isso fica com `estat.trocas.na_cobertura`. Todos os consumidores leem as duas por `fato_troca.prepara`: servidor, Central e, na migração tática, o IGL.

**Quando o round fica parcial:**
- o contrato não leu alguma linha do round; ou
- as notas registram mortes ou abates que os eventos distintos da tabela não explicam. A atribuição é conjunta (`_atribuicao_conjunta`): um evento serve a no máximo um abate e uma morte, nunca do mesmo jogador nem o abate de um e a morte de um colega dele (a nota só conta abate de adversário).

Sem notas, não há prova de lacuna.

**Com lacuna comprovada:**
- **Trocada e sem troca** viram desconhecidas. Uma eliminação ausente pode criar a troca ou tomar o par, porque a morte mais recente leva o par. A resposta comprovada ao assassino continua em `troca_fato.resposta`.
- **Ficam como estão:** vingada sem par, não se aplica, fora do round, duplicada e inválida.
- **Trade kill comprovada:** continua comprovada, mas a morte vingada e a autoria deixam de ser identificadas.
- **Abate sem troca:** deixa de ser comprovado.

**Trade kill com a morte vingada não identificável** (por exemplo, duas mortes no mesmo instante): `vinga_fato.estado` é `houve`, `identificada` é False e não se escolhe vítima.

**Localização de uma eliminação:** a regra é a mesma no servidor (`fato_troca._Indice.acha`) e no Replay (`web/js/troca.js`):
- mesma gramática numérica e de identidade (números só com dígitos e espaços ASCII; `str.strip` do Python; partida pelo inteiro exato);
- tolerância de 0,006 s;
- quando há mais de uma linha compatível, só se resolve se as demais forem repetição registrada (`duplicada`).

Os termos que as telas usam estão em `docs/P2_TROCAS_TERMOS.md`.

## Pendências obrigatórias para o fechamento da P2

1. **IGL: interpretações táticas na camada verificável (etapa 7): feito.** Taxas e categorias táticas, funções, mapas de calor e killfeed do Academy e dos snapshots leem a camada verificável; os indicadores históricos e o estudo de sensibilidade continuam à parte (`docs/IGL_DATA_DICTIONARY.md`).
2. **Equipe desconhecida na origem (`app/motor/extras.py`) (etapa 7): feito.** O motor compara a equipe do jogador com a do dono dos dados no round mais recente em que os dois times são conhecidos; sem isso, grava `desconhecido`, nunca `inimigo` por omissão. Vale para as análises novas; os dados reais não têm equipe desconhecida.
3. **KAST (etapa 4):** feito. O componente T lê o contrato (`troca_verificavel`), sem regra própria (ver `docs/P2_KAST.md`).
4. **Leituras com a normalização única de partida (etapa 7): feito.** `estat.ids.da_partida` (linhas) e `estat.ids.do_arquivo` (arquivo) são a regra do servidor e da Central, usadas pelo IGL (`rounds`, `funcoes`, `snapshot`, `replaydata`), pela economia (`estat/economia.py`) e por `estudo.py` (`_tiros`, `_rp`, `round_detalhe`, `trilhas_pro`). Linha de outra partida fica de fora; ausente ou ilegível vale a partida do arquivo; round ilegível não pertence a round nenhum; arquivo de outra partida é recusado. **A identidade do arquivo vem antes das linhas (R7-A):** `estat.ids.identidade_arquivo` recusa o `deb_<k>.json`/`rp_<k>.json` cujo cabeçalho `partida` é de outra partida ou ilegível, no servidor (kills_all, placar, KAST, Coach, treino, Replay e assistências do KAST), na Central e no IGL; a exclusão fica registrada em `exclusoes` (tabela `*` para o Debrief, `replay` para o Replay). Sem o cabeçalho (arquivos antigos), vale o número do arquivo.
5. **Remoção segura da variável legada com nome fixo (etapa 7): feito.** A variável sem uso de `web/js/onda11.js` saiu; `web/js/onda17.js` grava o jogador do placar da partida. No pacote, a mudança vai como script por padrão (sem o nome como linha removida nem como contexto); um teste impede nome fixo nas telas.
6. **Validação no Windows/WebView2 e CI remota.** Seguem obrigatórias e não foram disparadas.
7. **Textos do IGL (etapa 7): feito.** As evidências do estudo de trades usam o vocabulário único.

## Limite registrado: momentos do Coach que o motor antigo não gravou

A leitura corrige o texto dos momentos gravados, mas não cria momentos. O motor só gravava "Trade do colega" e "Sozinho" pela regra própria dele e com outros critérios: chance do time, primeira morte, kill recente. A chance e o resto do contexto só existem na reanálise da demo.

Medição nos dados reais (`coach_limite.json`):
- as 33 trade kills suas têm momento de troca;
- das 128 mortes suas sem troca comprovada e longe do time, 63 têm "Sozinho", 23 têm outro momento (abertura, entrada, troca favorável, bolso) e 42 não têm momento nenhum;
- nenhuma morte ficou sem "Sozinho" por causa da regra antiga de troca.

Para criar esses momentos é preciso reanalisar as demos.

**Decisão (etapa 7, aceita na revisão da etapa 6):** a leitura não cria momentos táticos retrospectivamente, sem a informação que o motor usou para decidir (chance do time, primeira morte, kill recente). Os 42 casos sem momento ficam registrados como limite conhecido. Se esses momentos forem gerados no futuro, será na reanálise da demo e pelos critérios do motor, nunca por inferência na leitura.
