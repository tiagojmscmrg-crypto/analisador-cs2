# IGL — Central estratégica: roteiro

Estado em 12/12/2026: versão publicada 0.1.45; **0.1.46 pronta, aguardando autorização para publicar**. Quadro por seção: `IGL_REQUISITOS.md`.
Especificação: índice em `IGL_ESPECIFICACAO.md`; seção 34 em `IGL_ACADEMY_34.md`.

| Fase | Conteúdo | Estado |
|---|---|---|
| 1 | Infraestrutura: aba, navegação, filtros, modelo de round, confiabilidade, cache, API `/api/igl` | Concluída (0.1.44) |
| 2 | Situações numéricas, conversões, tempo, pós-plant/retake, economia, trades, visão geral com prioridades e evidências | Concluída (0.1.44) |
| 2.5 | Confiabilidade e aprofundamento estatístico: motor único, identidade por SteamID64, auditoria de trocas, vantagens, retake, economia, configurações, Wilson, validação com demos reais | Concluída (0.1.45) — ver pendências |
| 3 | Playbook (seções 5–9): biblioteca, editor tático, presets gerais, playbook da Mirage, rounds × estratégia, plano × execução, funções dos jogadores | Concluída (0.1.45) — ver pendências |
| 4 | Controle de mapa, leitura adversária, previsibilidade, mid-round calling (seções 10, 14–16) | Não iniciada |
| 5 | Desenvolvimento do IGL: IGL Score, simulador, comunicação, treino, metas (seções 19–22, 24–25) e **IGL Academy (seção 34)** | Academy: primeiro fluxo funcional (Decisão rápida) pronto, não publicado; demais subseções no roteiro |
| 6 | Assistente / IGL Coach e relatórios (seções 23, 26) | Não iniciada |
| 7 | Refinamento: testes no Windows instalado, desempenho, documentação final | Não iniciada |

## Pendências da Fase 2.5
- Migração do núcleo de análise para SteamID nos eventos (kills_all e replay ainda trazem nomes). Hoje a identidade é resolvida pelo elenco e os nomes ambíguos ficam isolados; só partidas com nome repetido precisariam de reanálise depois dessa mudança — nenhuma no perfil de teste.
- KAST do Debrief e do placar ainda usam regras próprias de "morte trocada" (não passam pelo motor único).
- Loss bonus e projeção econômica: indisponíveis (reconstrução não implementada).
- Limiares das funções dos jogadores ainda não estão nas configurações.

## Pendências da Fase 3
- Integração com a aba "Execs e táticas" (execs detectadas → estratégia "observada"): não feita.
- Backup do Playbook e das configurações do IGL em "Meus dados": **feito** (código não publicado).
- Posições de presets específicos de mapa: deliberadamente vazias (só a posição inicial observada nas suas demos), até haver dados validados.

## Seção 34 — IGL Academy e Simulador de Decisões
Especificação consolidada recebida e registrada em `IGL_ACADEMY_34.md` (com a lista de implementação e testes de cada
uma das 15 subseções). Primeiro fluxo funcional — Decisão rápida, perspectiva da equipe, sem pontuação — pronto.
Continuam planejadas e **não removidas**: os outros 17 modos (34.1), demos profissionais (34.2), perspectiva individual
(34.3, quando houver visão individual demonstrável), respostas ricas (34.4), avaliação por rubrica (34.5), rating
(34.6), treino adaptativo (34.7), repetição espaçada (34.8), memória tática completa (34.9), round completo (34.10),
voz (34.11), perfil de liderança (34.12), sessões e desafio diário (34.13).

## Itens que continuam no roteiro (não esquecer)
- Integração do Playbook com a aba **Execs e táticas**.
- **Loss bonus** e projeção econômica.
- **Altura** em mapas de vários andares (Nuke, Vertigo, Train): distâncias hoje são no plano.
- **Identidade ambígua em eventos antigos** (nomes nos eventos gravados; migração do núcleo para SteamID).
- **Fase 4** completa (controle de mapa, leitura adversária, previsibilidade, mid-round calling).
- Testes no Windows isolado (kit em `build/windows_teste_isolado/`).

## Fase 4 — feito nesta rodada
Regiões e editor, controle de mapa, mapas de calor, padrões, previsibilidade, ritmo, Academy 2.0, integração com
Execs/Replay. Próximo: validar as regiões da Mirage com você; gravar Z/tick/SteamID nas demos novas; linha de visão
com geometria do mapa; regiões de Overpass e Train.

## Consolidação do Academy — feito nesta rodada
Temporizador auditado, revelação em 4 áreas com tabela comparativa e player da continuação, alternativas contextuais,
celular compacto, perfis do componente de jogador e Replay migrado, motor espacial (altura, andares, células
observadas, confiabilidade, editor assistido), IGL Coach determinístico, teste de migração em Windows descartável.

## Próximo ciclo
Lista e estado em `IGL_REQUISITOS.md` › Próximo ciclo (Z nas distâncias, geometria navegável, regiões, cartões do
Playbook, Replay imersivo, modo apresentação, padrões de decisão, adaptativo, desafios diários, Coach, demos pro).

## Ordem sugerida a seguir (rodada anterior)
1. Você valida as alternativas contextuais e as regiões da Mirage (editor assistido) com uso real.
2. Rodar `migracao.yml` em cada candidata e, com a sua autorização, publicar a 0.1.46.
3. Usar a altura nas distâncias (retake, plano × execução) quando houver demos reprocessadas; linha de visão.
4. Editor tático do Playbook com os cartões de `cs_jogador.js`.
5. 34.13 (desafio diário/objetivos) e 34.7 (adaptativo); relatórios (26).

## Próximo passo sugerido (rodada anterior)
Avaliar a Decisão rápida com uso real (capturas na entrega) e rodar o kit do Windows isolado; depois, 34.13 (desafio
diário e sessões) e 34.8 (repetição espaçada), que reaproveitam o histórico já gravado, ou a Fase 4.
