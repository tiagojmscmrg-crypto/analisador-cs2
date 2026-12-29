# IGL — dicionário de dados

## Confiança: quatro coisas separadas
| Conceito | Campo | Significado |
|---|---|---|
| Qualidade do dado | `origem`, `cobertura` | OBSERVADO (direto da demo), CALCULADO (conta sobre dado observado), INFERIDO (regra sobre sinais indiretos), MANUAL (você), IA (não usado), INDISPONÍVEL (`valor = null`, nunca 0) |
| Quantidade de observações | `n`, `num`, `den`, `confianca` | nenhuma (0), baixa (< mínimo), moderada (< mínimo × múltiplo), alta. Mínimo 5 e múltiplo 3 por padrão (configuráveis) |
| Incerteza estatística | `ic` | intervalo de Wilson de 95%. Rounds da mesma partida não são independentes: a incerteza real é maior |
| Interpretação tática | `interpretacao` | só em leituras INFERIDAS (retake tentado, save); "não se aplica" nas demais |

Uma prioridade ou ponto forte cujo objetivo ainda cabe no intervalo aparece como **indicativo** e vai para o fim da lista.

## Identidade (`app/estat/ids.py`)
- Chave permanente: SteamID64 (17 dígitos, começa com 7656). Nome = Unicode NFC sem espaços nas pontas, comparação exata.
- Nome repetido no elenco com SteamIDs diferentes: **ambíguo**, não associado; as mortes dele não mudam a contagem e ficam fora das trocas.
- Sem SteamID64 (bot, 0, temporário): identidade só dentro da partida.
- Presença por round: jogadores com posição no replay naquele round. Saída, entrada e reconexão mudam os vivos iniciais.

## Troca (`app/estat/trocas.py`)
**Duas leituras, sempre separadas (P2 etapa 7).** Os indicadores históricos de trades (`trocadas`, `kills_troca`, `adv_trocadas`), a distribuição dos tempos e o estudo de sensibilidade das janelas usam a regra estatística abaixo, pela ordem da lista de eliminações: são a mesma regra do Placar e das referências anteriores. As **avaliações táticas** leem só a camada verificável do contrato de trocas (`rounds.verificavel`, a partir de `synq._canonico`: o mesmo contrato e a mesma cobertura do round do servidor e da Central):
- `analise.taticas`: taxas `tat_trocadas`, `tat_apoio`, `tat_kills_troca` e `tat_adv_trocadas`, com a base só nas trocas conhecidas (houve ou não houve; no apoio, só com a autoria conhecida), e as categorias das mortes do seu time (trocada por colega vivo, as duas póstumas, autoria incerta, resposta não identificada, vingada sem par, sem troca, desconhecida e não se aplica), cada uma com as evidências que abrem no Replay. Sem objetivo: não gera prioridade;
- funções dos jogadores: Trader e "trocas comprovadas feitas" contam só a trade kill comprovada feita por colega vivo, sobre os abates sem troca ou com a autoria conhecida (as póstumas não são a ação de trocar; autoria incerta ou não identificada fica fora da base); "mortes trocadas por colega vivo", sobre as mortes sem troca ou trocadas com a autoria conhecida;
- mapas de calor: "mortes isoladas" só com a falta de troca comprovada; "trocas" só com trade kill comprovada feita por colega vivo;
- killfeed do Academy e dos snapshots: "(troca)" só com trade kill comprovada.

A falta de informação no registro (eliminações ausentes, ordem sem tick, equipe desconhecida) nunca vira falta de troca nem penaliza o jogador.

A eliminação Q (A mata V) é **trade kill** quando vinga uma morte anterior X, no mesmo round, tal que: X foi eliminação de um colega de A por adversário; o matador de X é V; 0 ≤ t(Q) − t(X) ≤ janela; X ainda não vingada. Mortes no mesmo instante valem se X veio antes na ordem dos eventos. **Várias candidatas:** vinga só a mais recente (mesma regra do placar). A morte X é a **trade death**; as outras do mesmo matador contam como "vingadas sem par". Fora: suicídio/mundo, team kill, ambíguo, duplicada (mesmo round, segundo, matador e vítima), morte inválida ou depois do fim do round.
Janela padrão 5 s; opções 1–7 s ou personalizada (0,5–15 s). Distribuição: até 1 s, 1–2, 2–3, 3–4, 4–5, acima de 5 s.

## Compra (`app/estat/economia.py`)
Fonte: `eco_jog` — equipamento e caixa de cada jogador no evento `buytime_ended` (fim do tempo de compra, 20 s depois
do freeze), média por time; OBSERVADO. Sem ela, a tabela `economia` (0,5 s depois do freeze). `compra_incerta` = as
duas leituras dão classes diferentes. Conferência: economia × replay no mesmo instante (0,5 s) 402/402; eco_jog ×
replay em 20 s 1992/1994 jogadores-round. Classe: pistol (1º round de cada metade); eco < 1500; full ≥ 3500; entre os dois, force se o caixa médio < 1000, senão half buy (`semi`). Limites configuráveis. O valor gravado antes da correção fica em `compra_meu_gravada`/`compra_adv_gravada`/`tipo_gravado`.

## Modelo de round (`app/igl/rounds.py`)
| Campo | Origem | Descrição |
|---|---|---|
| partida, r, mapa, lado, ganhou, motivo, t_fim | OBSERVADO | |
| compra_meu/adv, compra_origem, eq_*, caixa_* | CALCULADO / OBSERVADO | classe única; valores do jogo |
| plant_t, plant_time, plant_xy, site, defuse_t | OBSERVADO | site pela posição no radar |
| vivos_plant | CALCULADO | (seu time, adversário) no plant |
| estados | CALCULADO | {meu, adv, t, pos_plant}, começando pela presença observada |
| mortes | OBSERVADO + CALCULADO | nomes, SteamIDs, times, tipo, troca, trocado, dt_troca (históricos), arma; `troca_estado`, `troca_autoria`, `troca_por`, `troca_t`, `troca_dt`, `troca_motivos`, `vinga_estado`, `vinga_identificada`, `vinga_autoria`, `vinga_vitima`, `vinga_dt`, `vinga_motivos` (camada verificável) |
| primeira, primeira_t | CALCULADO | quem fez a primeira eliminação entre os times |
| pp | OBSERVADO (posições) | CT vivos no plant, dano e acertos de CT em TR depois do plant, menor distância de CT vivo à bomba, CT vivos no fim e se estavam longe |

## Vantagens (`analise.vantagens`)
Cada indicador conta o round uma vez, no instante em que a situação apareceu: primeira eliminação, conversão após ela, recuperação após primeira morte, conversão após +2 e +3, perdidos após +2, vencidos após −2, vantagem devolvida (voltou a igualdade ou pior, independente do resultado), recuperação da igualdade, conversão final, vitória após desvantagem; tempos de manutenção, até perder a vantagem e até igualar; distribuição de maior vantagem/desvantagem e situação inicial. Quebras: lado, antes/depois do plant (pelo instante da ocorrência), compra, mapa, bombsite.

## Pós-plant e retake (`analise.posplant`)
- Vitória após plant próprio; **taxa geral de recuperação** = rounds CT vencidos ÷ rounds com plant adversário.
- **Tentativa de retake** (configurável): desarme, dano de CT em TR depois do plant, ou CT vivo a até 12 m da bomba.
- Classes: concluído, tentado sem sucesso, abandonado — save inferido (CT vivo no fim, todos a mais de 20 m, sem dano), sem defensores vivos no plant, inconclusivo (sem posições ou intenção não visível). Round perdido sem tentativa **nunca** vira "retake fracassado".
- **Sucesso em retakes tentados** = concluídos ÷ tentados (INFERIDO). Também: plant seguido de eliminação de todos os defensores.
- Tudo separado por bombsite e pela situação no plant (5x5, 4x3…).

## Funções dos jogadores (`app/igl/funcoes.py`)
Por SteamID64, INFERIDO, confiança por rounds (< 20 baixa, < 60 moderada). Regras: AWPer 35%+ das eliminações de AWP (mín. 8); Entry 25%+ dos rounds TR na primeira eliminação/morte; Second Entry 20%+ na segunda; Trader 25%+ de trade kills comprovadas feitas por colega vivo, sobre os abates sem troca ou com a autoria conhecida; Lurker distância média ao colega vivo mais próximo nos primeiros 60 s ≥ 14 m; Support 0,15+ assistências de flash ou 1,2+ flashes por round; Anchor A/B 55%+ dos rounds CT a até 18 m do bombsite aos 20 s; Rotator troca de bombsite (20/45/70 s) em 30%+ dos rounds CT. IGL e caller secundário: só manual.

## Playbook
Estratégia: identificador, código, nome, descrição, mapa, versão do mapa, lado, categoria, objetivo, dificuldade, ritmo, compra, jogadores recomendados, tags, regiões, recursos, condições (início, cancelamento, adaptação), planos (principal, alternativo, emergência), responsável pela chamada, comunicação, erros comuns, pós-plant, recuperação, observações do treinador, referências, situação (oficial, modelo, observada, importada, em treino, aprovada), favorita, variação de, experimental + aviso, histórico (até 40 versões com resumo da mudança). Quadro: 5 jogadores (função, responsabilidade, região) e etapas (nome, segundo do round, descrição, posições por jogador com andar, desenhos: seta, trajetória, região, texto, marca, utilitária). Coordenadas = pixels do radar 1024. Estatísticas por estratégia vêm dos rounds ligados (usos, V/D, taxa, IC, última utilização).

## Snapshot (Academy)
`estado(k, r, t, perspectiva)` só com eventos até t; perspectiva `time` mostra adversário visto (neblina), última posição vista com idade ou desconhecido; `jogador` = aproximação pela do time (a demo não guarda visão individual); `espectador` mostra tudo e vem marcado como revisão.

## Situação inicial × conquistada
`estados[0]` é a situação inicial do round pela presença observada. Indicadores de situação trazem `grupos`:
"conquistada durante o round" (ocorrência depois de t = 0) e "round já começou assim" (t = 0; saída ou ausência).
O nome do indicador vira "… (agregado: conquistado ou desde o início)" quando o segundo grupo existe. Desconexão
nunca conta como eliminação (primeira eliminação vem só de mortes entre os times).

## Academy (`academy/tentativas.json`)
id, modo (manual/automático), criada, tempo_limite, estado (aberta/respondida), categoria ("Estudo livre"), versão
(`academy-1`), perspectiva (`time`), rubrica (nenhuma), pergunta, opções, pergunta de justificativa; segredo (só
depois da resposta): partida, round, t do corte, assinatura da demo, mapa, ordem_evento, rótulos (quem era quem),
contexto; resposta (opção, outra, justificativa, tempos, expirou), respondida, resumo (coincide, venceu, observado),
reflexão, favorito.

## Fase 4 (arquivos novos na pasta de dados)
- `regioes/<radar>.json`: `regioes[]` (id, nome, aliases, poligono, ponto, andar, altura, categoria, zona, status,
  vizinhas, historico), `versao_mapa`, `origem`, `removidas` (id antigo → novo), `versoes[]` (até 50).
- `padroes/classificacao.json`: chave → {status: tendência|confirmado|descartado, nota, quando}.
- `academy/revisoes.json` (origem, nível, próxima data, histórico), `academy/memoria.json` (verdade do fim da janela,
  respostas, resultado), `academy/sessoes.json`, `academy/guiados.json` (pontos, tentativas).
- Tentativa (`academy/tentativas.json`) ganhou: `modalidade`, `tipo` (primeira|inedita|revisao|semelhante), `selecao`
  (metodo, pedido, resultado, revela_resultado), `resposta.confianca`, `reflexao2`, `reflexoes_anteriores`, `grupo`,
  `ponto`, `grupo_revelado`, `revisao`, `estrategia`.
