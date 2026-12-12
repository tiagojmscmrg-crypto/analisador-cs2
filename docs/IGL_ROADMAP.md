# IGL — Central estratégica: roteiro

Estado em 12/12/2026 (versão 0.1.45).

| Fase | Conteúdo | Estado |
|---|---|---|
| 1 | Infraestrutura: aba, navegação, filtros, modelo de round, confiabilidade, cache, API `/api/igl` | Concluída (0.1.44) |
| 2 | Situações numéricas, conversões, tempo, pós-plant/retake, economia, trades, visão geral com prioridades e evidências | Concluída (0.1.44) |
| 2.5 | Confiabilidade e aprofundamento estatístico: motor único, identidade por SteamID64, auditoria de trocas, vantagens, retake, economia, configurações, Wilson, validação com demos reais | Concluída (0.1.45) — ver pendências |
| 3 | Playbook (seções 5–9): biblioteca, editor tático, presets gerais, playbook da Mirage, rounds × estratégia, plano × execução, funções dos jogadores | Concluída (0.1.45) — ver pendências |
| 4 | Controle de mapa, leitura adversária, previsibilidade, mid-round calling (seções 10, 14–16) | Não iniciada |
| 5 | Desenvolvimento do IGL: IGL Score, simulador, comunicação, treino, metas (seções 19–22, 24–25) e **IGL Academy (seção 34)** | Base preparada (snapshots) |
| 6 | Assistente / IGL Coach e relatórios (seções 23, 26) | Não iniciada |
| 7 | Refinamento: testes no Windows instalado, desempenho, documentação final | Não iniciada |

## Pendências da Fase 2.5
- Migração do núcleo de análise para SteamID nos eventos (kills_all e replay ainda trazem nomes). Hoje a identidade é resolvida pelo elenco e os nomes ambíguos ficam isolados; só partidas com nome repetido precisariam de reanálise depois dessa mudança — nenhuma no perfil de teste.
- KAST do Debrief e do placar ainda usam regras próprias de "morte trocada" (não passam pelo motor único).
- Loss bonus e projeção econômica: indisponíveis (reconstrução não implementada).
- Limiares das funções dos jogadores ainda não estão nas configurações.

## Pendências da Fase 3
- Integração com a aba "Execs e táticas" (execs detectadas → estratégia "observada"): não feita.
- Backup de "Meus dados" ainda não inclui Playbook nem configurações do IGL (use Exportar no Playbook).
- Posições de presets específicos de mapa: deliberadamente vazias (só a posição inicial observada nas suas demos), até haver dados validados.

## Seção 34 — IGL Academy e Simulador de Decisões (planejada, não implementada)
O texto completo da seção 34 **não estava** no arquivo de especificação recebido (que termina na seção 33). As 15 subseções abaixo vêm da lista enviada junto com o pedido da Fase 2.5 e ficam registradas como requisitos permanentes:

| # | Subseção | Base já pronta |
|---|---|---|
| 34.1 | Simulador de decisões | `snapshot.estado` (round congelado no instante t, sem futuro), `checkpoints` |
| 34.2 | Treinamento com demos profissionais | demos de profissionais já são analisadas (fila "pro"); falta selecionar momentos |
| 34.3 | Informação imperfeita | perspectivas `time` e `jogador` (adversário só quando visto, última posição com idade) |
| 34.4 | Respostas personalizadas | — |
| 34.5 | Avaliação multidimensional | — |
| 34.6 | Rating de treinamento | — |
| 34.7 | Treinamento adaptativo | — |
| 34.8 | Repetição espaçada | — |
| 34.9 | Memória tática | — |
| 34.10 | Simulação de round completo | snapshots em sequência + checkpoints |
| 34.11 | Comunicação por voz | — |
| 34.12 | Perfil comportamental | funções observadas (Fase 3) como insumo |
| 34.13 | Desafios diários | exercícios ligados a demos (`/api/igl/snapshot/exercicio`) |
| 34.14 | Interface do simulador | — |
| 34.15 | Validação dos exercícios | regra "sem futuro" testada em `test_snapshot_sem_informacao_futura` |

Modelos reutilizáveis já disponíveis: estado do round em um instante, informação do time × do jogador × do espectador, checkpoints de decisão, estado antes/depois de um evento (`snapshot/antes_depois`), associação de exercícios a (partida, round, segundo) e reprodução sem informação futura.

## Próximo passo sugerido
Fase 4 (controle de mapa por regiões, usando os quadros de posição e os callouts já disponíveis) ou, se preferir priorizar treino, o primeiro protótipo do simulador (34.1 + 34.3) sobre os snapshots.
