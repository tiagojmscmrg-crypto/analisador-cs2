# IGL — dicionário de dados

## Origem e confiança (`app/igl/confiab.py`)
| Origem | Significado |
|---|---|
| OBSERVADO | lido direto da demo (ex.: tempo do plant, motivo do fim do round) |
| CALCULADO | conta feita sobre dados observados (ex.: % de conversão) |
| INFERIDO | interpretação com regra explícita (ex.: save CT = CT vivo no fim de round perdido com a bomba explodindo) |
| MANUAL | informado pelo usuário (reservado para a fase 3) |
| IA | gerado por modelo (não usado) |
| INDISPONÍVEL | sem dado ou sem caso; valor `null`, nunca 0 |

Confiança pela amostra `n` (mínimo padrão 5): 0 → nenhuma; < mínimo → baixa; < 3×mínimo → moderada; senão alta.

## Modelo de round (`rounds.py`)
| Campo | Tipo | Origem | Descrição |
|---|---|---|---|
| partida, r | int | OBSERVADO | partida e número do round |
| mapa, lado | str | OBSERVADO | mapa; lado do seu time (CT/TR) |
| ganhou, motivo, t_fim | bool/str/float | OBSERVADO | resultado, motivo, duração (s desde o fim do freeze) |
| compra_meu, compra_adv | str | CALCULADO | tipo de compra (pistol, eco, force, full) da análise de economia |
| plant, plant_time, site | float/str | OBSERVADO | instante do plant, time que plantou (meu/adv), bombsite pela posição no radar |
| vivos_plant | (int,int) | CALCULADO | vivos (seu time, adversário) no plant |
| estados | lista | CALCULADO | sequência de {meu, adv, t, pos_plant}; começa em (tamanho do elenco) e muda a cada morte válida |
| mortes | lista | OBSERVADO + CALCULADO | matador/vítima (nome e SteamID), t, troca, trocado |
| eventos_sem_time | int | — | mortes cuja vítima não está no elenco (não alteram a contagem) |

Kills ignoradas: `valida = False` e marcadas como depois do fim do round.

**Troca** (janela `TROCA_S = 5`): a morte de X por A é *trocada* se A for morto por alguém do time de X em até 5 s; essa segunda morte é uma *troca*.

## Indicadores (`analise.py`)
Estado conta **uma vez por round, na primeira vez que acontece**.
| Chave | Definição | Objetivo experimental |
|---|---|---|
| c5x4, c5x3, c4x3, c3x2 | rounds que chegaram ao estado e venceram ÷ rounds que chegaram | c5x4 70%, c5x3 85% |
| r4x5, r3x5, r2x3 | recuperação: rounds vencidos após chegar ao estado de desvantagem | — |
| conv_vant / rec_desv | qualquer vantagem / desvantagem numérica convertida | — |
| devolvidas2 / recuperados2 | rounds perdidos após vantagem de 2+ / vencidos após desvantagem de 2+ | — |
| t_plant | tempo médio até o plant do seu time (TR) | — |
| por_tempo | rounds TR perdidos por tempo ÷ rounds TR (menor é melhor) | até 5% |
| tr_sem_plant, duracao | rounds TR sem plant; duração média | — |
| fases | plant por fase: Abertura 0–20 s, Desenvolvimento 20–45, Decisão 45–65, Preparação 65–85, Finalização 85–115 | — |
| posplant | rounds com plant do seu time vencidos | 65% |
| retake | rounds CT com plant adversário vencidos | — |
| saves_ct | INFERIDO: rounds CT perdidos com bomba explodida e CT vivo | — |
| pistol, antieco, force, eco_v, full_vs_full | vitória por tipo de compra | antieco 85% |
| trocadas, kills_troca | mortes do seu time trocadas; kills suas que foram troca | — |

Os objetivos são do projeto, não médias de profissionais.

## Prioridades (visão geral)
Impacto estimado = |valor − objetivo| / 100 × rounds no denominador. Também mostra recorrência (partidas diferentes) e facilidade de correção (tabela `FACIL`). No máximo 5.
