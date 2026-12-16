# IGL — quadro consolidado dos requisitos (seções 1–34)

Estado em 12/12/2026: versão **0.1.46 pronta para publicação, aguardando a sua autorização** (compilação final e
migração em IGL_TEST_RESULTS.md). Este quadro substitui
afirmações soltas de "fase concluída": uma seção só aparece como validada quando o que ela pede foi conferido com
testes automáticos **e** com as partidas reais do perfil de teste. Nada foi validado ainda no Windows instalado de uso
diário (por regra, não é tocado); a migração entre versões roda num Windows descartável do GitHub (`migracao.yml`).

Legenda: **Validado** = implementado e validado · **Parcial** = implementado parcialmente · **Sem validação real** =
implementado, falta uso/validação com dados reais ou por você · **Em desenvolvimento** · **Dependente de dados** ·
**Pendente** · **Bloqueado** (falta algo que não depende de código, ex.: rubrica validada).

## Seções 1–33

| # | Seção | Estado | Arquivos principais | Testes / evidência |
|---|---|---|---|---|
| 1 | Diretrizes obrigatórias | Validado | todo o módulo (offline, sem nota inventada, dados originais preservados) | test_igl, test_academy*, test_backup.mjs |
| 2 | Identidade visual e experiência | Parcial | web/igl*.css/js, cs_jogador.js, igl_academy_im.css | visual.py (12 tamanhos); o restante do programa não foi revisto |
| 3 | Navegação | Validado | web/igl.js, mobile_nav.js | test_painel (1920/420) |
| 4 | Dashboard do IGL | Validado | app/igl/analise.py, web/igl.js | test_igl, test_painel |
| 5 | Playbook | Validado | app/igl/playbook.py, web/igl_playbook.js | test_igl, test_backup.mjs |
| 6 | Editor tático | Sem validação real | web/igl_playbook.js | test_painel (monta); falta uso real por você |
| 7 | Presets estratégicos | Dependente de dados | app/igl/playbook.py | posições de mapa vazias até haver dados validados |
| 8 | Primeiro Playbook — Mirage | Parcial | app/igl/playbook.py | M01–M12/MC01–MC08 com posição inicial observada |
| 9 | Funções dos jogadores | Parcial | app/igl/funcoes.py | limiares fixos, não editáveis |
| 10 | Mid-round calling | Parcial | app/igl/ritmo.py, academy2 (round guiado) | sem detecção de calls (não há comunicação nas demos) |
| 11 | Análise temporal | Validado | app/igl/analise.py, ritmo.py | test_igl, test_igl_validacao |
| 12 | Vantagem e desvantagem | Validado | app/estat, app/igl/analise.py | test_igl_validacao (10 partidas, 201 rounds) |
| 13 | Economia avançada | Parcial | app/estat, analise.py | loss bonus e projeção pendentes |
| 14 | Controle de mapa | Sem validação real | app/igl/regioes.py, espacial.py, navegavel.py, validacao.py | test_fase4, test_espacial_nav, test_validacao; revisão assistida pronta, regiões da Mirage ainda não revisadas por você; sem linha de visão (IGL_GEOMETRIA.md) |
| 15 | Leitura adversária | Sem validação real | app/igl/padroes.py | test_fase4 (rótulos por amostra; confirmado só manual) |
| 16 | Previsibilidade | Sem validação real | app/igl/padroes.py | test_fase4 |
| 17 | Trades | Validado | app/estat | conferência evento a evento (IGL_TEST_RESULTS) |
| 18 | Pós-plant e retake | Parcial | app/igl/analise.py | retake por aproximação (IGL_KNOWN_ISSUES) |
| 19 | Comunicação e liderança | Dependente de dados | — | as demos não têm comunicação |
| 20 | Qualidade das decisões | Em desenvolvimento | app/igl/coach.py, academy.py | Coach determinístico sem nota; falta rubrica |
| 21 | Sistema de avaliação (IGL Score) | Bloqueado | — | exige rubrica validada por revisão humana |
| 22 | Simulador interativo | Parcial | app/igl/academy.py, academy2.py, web/igl_academy*.js | ver 34.x |
| 23 | Assistente / IA | Em desenvolvimento | app/igl/coach.py (`prompt_llm`, `PROVEDORES`) | test_academy_tempo; Coach em seções claras com "Ver detalhes técnicos"; nenhum provedor ligado (sem serviço pago) |
| 24 | Plano de treino personalizado | Parcial | academy2 (treinar dificuldades, revisão espaçada) | adaptativo (34.7) pendente |
| 25 | Metas personalizadas | Parcial | app/igl/config.py | metas nas configurações; sem acompanhamento semanal |
| 26 | Relatórios automáticos | Pendente | — | — |
| 27 | Confiabilidade dos dados | Validado | app/igl/confiab.py, navegavel.py (regiões) | test_igl, test_espacial_nav |
| 28 | Arquitetura e desempenho | Validado | app/igl/__init__.py (cache por partida) | IGL_TEST_RESULTS › Desempenho |
| 29 | Testes e validação | Parcial | tests/, .github/workflows | navegador e CI ok; Windows instalado: só no ambiente descartável |
| 30 | Ordem de implementação | Seguida | IGL_ROADMAP.md | — |
| 31 | Continuidade | Validado | docs/IGL_*.md | este quadro |
| 32 | Formato de entrega | Seguido | relatório de cada rodada | — |
| 33 | Objetivo final | Em desenvolvimento | — | — |

## Seção 34 — IGL Academy

| Sub | Requisito | Estado | Arquivos | Testes |
|---|---|---|---|---|
| 34.1 | Modos (18) | Parcial — 13 modalidades + round guiado funcionando; comunicação, competitiva, desafio profissional e sessões pendentes | academy2.py, igl_academy.js | test_fase4 |
| 34.2 | Demos profissionais | Pendente | — | — |
| 34.3 | Informação imperfeita | Validado (equipe); jogador **bloqueado** (só há visão coletiva); analista após a resposta (inclusive no player da continuação) | academy.py, academy2.continuacao | test_academy, test_academy_tela, test_academy_tempo |
| 34.4 | Respostas | Parcial — múltipla escolha contextual (com a sua avaliação por alternativa), "Outra decisão", justificativa, confiança, reflexão, anotações; faltam distribuição no radar, responsabilidades, voz, plano B | academy.py (`alternativas`) | test_academy_tempo |
| 34.5 | Avaliação multidimensional | Bloqueado (sem rubrica validada); comparação descritiva + Coach com origem de cada item | coach.py | test_academy_tempo |
| 34.6 | Rating | Bloqueado — "Em calibração" | — | test_academy |
| 34.7 | Adaptativo | Pendente | — | — |
| 34.8 | Repetição espaçada | Validado | academy2.py | test_fase4 |
| 34.9 | Memória tática | Validado (sem altura: nada de erro de andar) | academy2.py | test_fase4 |
| 34.10 | Round completo | Parcial — guiado com checkpoints; hipotético desativado (sem mecanismo validado) | academy2.py | test_fase4 |
| 34.11 | Voz | Pendente | — | — |
| 34.12 | Perfil de liderança | Pendente | — | — |
| 34.13 | Sessões | Parcial — histórico, favoritos, sessões, evolução; desafio diário/objetivos pendentes | academy2.py | test_fase4 |
| 34.14 | Interface | Validado no navegador (imersivo, 4 áreas, player da continuação com killfeed acumulado, preparação antes do relógio, celular 360–412 e paisagem) | igl_academy_im.js/.css | test_academy_tela, visual.py |
| 34.15 | Validação/registro | Validado; tick exato indisponível (posições a 0,25 s) | academy.py | test_academy |

## Rodada "Consolidação do IGL Academy" (este pedido)

| Item | Estado | Arquivos | Testes |
|---|---|---|---|
| 1. Auditoria do temporizador | Validado no navegador | academy.py (`pronto`, `escolha`, `responder`), igl_academy_im.js | test_academy_tempo (4), test_academy_tempo_tela |
| 2. Revelação em 4 áreas | Validado no navegador | igl_academy_im.js (`AREAS`) | test_academy_tela (todas as seções não vazias) |
| 3. Eventos imediatos e tabela comparativa | Validado | academy.py (`comparativo`) | test_academy_tela, partida real #10 R9 |
| 4. Replay dentro da revelação | Validado no navegador | academy2.continuacao, igl_academy_im.js | test_academy_tempo, test_academy_tela |
| 5. Alternativas contextuais | Validado (regras); validação tática por você pendente | academy.py (`alternativas`) | test_academy, test_academy_tempo |
| 6. Celular | Validado no navegador (360: 4 alternativas inteiras + 5ª parcial; 390: 6) | igl_academy_im.js/.css | visual.py, scripts/mob.py |
| 7. Cartões no Replay e Playbook | Parcial — Replay migrado (bloco de equipamento idêntico, conferido ícone a ícone); Playbook ganhou o cartão de função, mas o editor ainda desenha os próprios marcadores | cs_jogador.js, onda15.js | test_cs_jogador |
| 8. Motor espacial | Parcial — Z opcional nas demos novas, andares oficiais, células observadas, editor assistido, confiabilidade; malha oficial do jogo indisponível offline | motor/replay.py, pacote.py, replaydata.py, navegavel.py, igl_mapa.js | test_espacial_nav |
| 9. IGL Coach | Em desenvolvimento — determinístico com origem; interface de LLM preparada e desligada | coach.py | test_academy_tempo |
| 10. Candidata e migração | Ver IGL_TEST_RESULTS (rodada de consolidação) | build.yml, migracao.yml, build/teste_migracao.py, teste_isolado.py | migracao.yml (Windows descartável) |
| 11. Documentação | Feito | docs/ | — |

## Rodada "Consolidação final da 0.1.46"

| Item | Estado | Arquivos | Testes |
|---|---|---|---|
| 1. Histórico de abates na continuação | Corrigido e validado (killfeed acumulado por quadro; "indisponível" sem dados) | academy2.continuacao, igl_academy_im.js | test_academy_tempo (regressão), test_academy_tela (avanço, fim, retrocesso, perspectiva, período, reinício) |
| 2. Interface móvel | Validado no navegador (360, 390, 412, Galaxy S23 360×780 e 780×360, 844×390) | igl_academy_im.js/.css | scripts/mob.py, visual.py |
| 3. Coach | Validado (apresentação); continua determinístico, sem nota | coach.py, igl_academy_im.js | test_academy_tempo |
| 4. Geometria | Documentado; limitações na tela | docs/IGL_GEOMETRIA.md, igl_mapa.js | test_espacial_nav |
| 5. Validação assistida da Mirage | Implementado e testado; **revisão por você pendente** (só você pode aprovar) | validacao.py, igl_mapa.js, igl_academy_im.js | test_validacao |
| 6. Instalador | Ver IGL_TEST_RESULTS.md | build.yml, migracao.yml | migracao.yml |
| 7. Publicação | Preparada; **não publicada** (workflow `publicar.yml` publica o arquivo validado sem recompilar, só com autorização) | publicar.yml, NOVIDADES.md | — |
| 8. Próximo ciclo | Registrado abaixo | — | — |

## Próximo ciclo (0.1.47+) — nada disto está concluído
| Item | Estado | Observação |
|---|---|---|
| Altura (Z) nas distâncias | Pendente | dados gravados desde 0.1.46; precisa de demos reprocessadas |
| Geometria navegável | **Prioridade 1** — diagnóstico, arquitetura, riscos e critérios em IGL_GEOMETRIA_PLANO.md; PoC só na Mirage | aguarda aprovação da PoC |
| Refinamento das regiões | Pendente — depende da sua revisão | revisão assistida pronta |
| Cartões do Playbook (editor tático) com `cs_jogador.js` | Pendente | cartão de função existe; o editor ainda desenha marcadores próprios |
| Replay 2D imersivo | Pendente | reaproveitar o modo imersivo do Academy |
| Modo apresentação | Pendente | — |
| Histórico de padrões de decisão do usuário | Pendente | dados de tentativas, confiança e reflexões já existem |
| Treinamento adaptativo (34.7) | Pendente | — |
| Desafios diários (34.13) | Pendente | — |
| Evolução do IGL Coach | Em desenvolvimento | sem rubrica validada continua sem nota |
| Demos profissionais (34.2) | Pendente | — |
