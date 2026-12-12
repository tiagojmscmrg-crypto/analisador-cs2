# IGL — Central estratégica: roteiro

Fases do documento de especificação, com o estado em 12/12/2026 (versão 0.1.44).

| Fase | Conteúdo | Estado |
|---|---|---|
| 1 | Infraestrutura: aba, navegação, filtros, modelo de round, confiabilidade, cache, API `/api/igl` | Feita |
| 2 | Situações numéricas, conversões, tempo, pós-plant/retake, economia básica, trades, visão geral com fortes e prioridades, evidências no Replay | Feita (ver pendências) |
| 3 | Playbook do time e editor de estratégias (biblioteca de execs, presets da Mirage) | Não iniciada |
| 4 | Controle de mapa por regiões e utilitárias do time | Não iniciada — exige posição de todos por tick por região e cruzamento com granadas |
| 5 | Simulador de decisões / treino de leitura do IGL | Não iniciada |
| 6 | IGL Score e regularidade/previsibilidade/adaptação | Não iniciada — precisa de amostra maior e definição validada |
| 7 | Coach (recomendações) e relatórios exportáveis | Não iniciada |

## Pendências da fase 2
- Objetivos editáveis pelo usuário (hoje fixos em `app/igl/analise.py:METAS`).
- Janela de troca configurável (fixa em 5 s, `app/igl/rounds.py:TROCA_S`).
- Unificar `estudo.situacoes` (tela Estudar) com a matriz numérica do IGL.
- Identificar jogadores por SteamID nos eventos do replay (hoje os eventos trazem o nome; o elenco faz a ponte nome→SteamID).

## Próximo passo sugerido
Fase 3: playbook — cadastrar execs por mapa/lado e associar rounds a elas (manual, origem MANUAL), o que destrava a análise por estratégia sem inventar classificação automática.
