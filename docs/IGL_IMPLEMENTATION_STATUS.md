# IGL — estado da implementação (0.1.45 publicada + código não publicado)

Quadro completo por seção (1–34) com estado, arquivos e testes: [`IGL_REQUISITOS.md`](IGL_REQUISITOS.md).

## 0.1.46 (pronta, não publicada) — consolidação final
- Killfeed acumulado na continuação; preparação antes do relógio (mapa ajustável, situação oculta); abas sem corte no
  celular; Coach em seções claras com "Ver detalhes técnicos"; revisão assistida das regiões e avaliação das
  alternativas (locais, com histórico, no backup); limitações da geometria na tela e em IGL_GEOMETRIA.md;
  `publicar.yml` publica o instalador validado sem recompilar.

## Consolidação do Academy (candidata 0.1.46-rc3)
- Temporizador auditado: começa quando o exercício está utilizável; escolha travada no limite; recarregar/voltar
  continua o tempo; tempos gravados separadamente (IGL_ACADEMY_UI.md §6b).
- Revelação em 4 áreas (Decisão, Execução real, Análise, Aprendizado) com tabela comparativa por período e player da
  continuação dentro do Academy (visão do time × espectador, só depois da resposta).
- Alternativas contextuais sem redundância, com as omitidas e o motivo depois da resposta.
- Celular: mapa compacto/grande/recolhido, alternativas compactas.
- `web/cs_jogador.js` com perfis explícitos; Replay 2D usa o bloco de equipamento compartilhado.
- Motor espacial: altura opcional nas demos novas, andares oficiais, células observadas, confiabilidade e editor
  assistido (IGL_FASE4.md §11).
- IGL Coach determinístico (`app/igl/coach.py`) com origem de cada item e interface para modelo de linguagem desligada.
- Teste de migração 0.1.44 → 0.1.45 → candidata e restauração de backup atual/antigo num Windows descartável
  (`.github/workflows/migracao.yml`).

## Novo (não publicado) — refinamento do Academy (detalhes em IGL_ACADEMY_UI.md)
- Modo imersivo, layout em grade que cabe na janela (radar de ~900 px em 1920×1080), cabeçalho em forma de placar,
  cartões com os ícones do Replay (componente compartilhado `web/cs_jogador.js`), radar configurável, revisão anterior
  ao corte com o estado completo de cada quadro, regra única de relógio (para cima, como o Replay), tempo de decisão até
  a primeira escolha, revelação por períodos com horizonte de comparação, central de treino, matriz → Academy,
  navegação para celular (hambúrguer, filtros e telas recolhidos).

## Novo (não publicado) — Fase 4 e Academy 2.0 (detalhes em IGL_FASE4.md)
- **Regiões táticas** com editor (criar, vértices, renomear, aliases, zona, dividir, mesclar, importar/exportar, versões),
  proposta automática para os mapas com nomes de posição, sobreposições detectadas.
- **Controle de mapa**: 8 estados por região e segundo, ocupação × controle efetivo, visão do time × espectador, confiança;
  controle médio por região e lado.
- **Mapas de calor** (16 camadas, 10 filtros, 3 normalizações, A × B), **padrões do adversário**, **previsibilidade** (com
  diversidade documentada e "Como o adversário enxergaria nosso time?") e **ritmo/sincronização** (categorias relativas).
- **Academy 2.0**: 13 modalidades + round completo guiado, seleção aleatório/evento/misto (método só depois da resposta;
  teste estatístico de pistas), modo cego, confiança, reflexão estruturada, biblioteca de aprendizados, revisão espaçada,
  memória tática com indicadores objetivos, painel de evolução.
- **Playbook × Execs × Replay**: mesma biblioteca nas duas abas; bloco no Replay (associar, plano × execução, variação,
  nota, salvar como exercício).
- **Backup** inclui regiões, classificações de padrões e os dados novos do Academy; backups antigos continuam válidos.
- Correções: barra lateral a 420 px, telas do IGL a 1366/1920, Academy reconhece a partida pela assinatura da demo depois
  de mudanças no histórico de partidas; compilação candidata com manifesto.

## Novo (não publicado, rodada anterior)
- **IGL Academy — Decisão rápida**: desafio automático ou partida/round escolhidos (momento sugerido ou relógio),
  visão da equipe com informação oculta, tempo opcional, alternativas + "Outra decisão", justificativa, resposta
  gravada antes da revelação, sequência real, comparação descritiva, Replay a partir do corte, reflexão, favoritos,
  histórico que sobrevive a reiniciar, retomar tentativa aberta. Sem nota ("Em calibração").
- **Backup**: Playbook (com versões), lixeira, vínculos round × estratégia (pela assinatura da demo), funções,
  configurações do IGL e Academy dentro do backup de "Meus dados", com prévia, conflitos, tudo-ou-nada e cópia prévia.
- **Compra** classificada no fim do tempo de compra (eco_jog), com marca de compra incerta.
- **Situação inicial**: indicadores mostram o agregado com nome claro e os grupos "conquistada" × "desde o início".
- **Validação**: trocas comparadas evento a evento; economia comparada no mesmo instante.
- **Kit de teste isolado no Windows** (Sandbox) e modo `--teste-restauracao`.


## Completo
- **Motor estatístico único** (`app/estat`): troca, compra, estados numéricos, identidade e Wilson usados por IGL, Debrief, Estudar e pelas telas que leem `kills_all`, `rounds_deb` e `economia`.
- **Identidade**: SteamID64 pelo elenco; Unicode normalizado; ambíguos isolados; bots; presença por round (saídas, entradas, reconexões) pelo replay. Sem reanálise.
- **Trocas**: regra documentada, trade kills e trade deaths separados, janela 1–7 s ou personalizada, distribuição temporal, impacto da janela, casos fora da conta, evidências com os dois eventos.
- **Vantagens**: 11 indicadores com num/den e IC, 3 tempos, distribuições, quebras por lado, momento, compra, mapa e bombsite.
- **Pós-plant/retake**: taxas geral e de tentados, 5 classes, eliminação total, por bombsite e por situação no plant.
- **Economia**: matriz compra × compra (5×5) com IC, conversões, tabela de origem de cada valor, diferença de equipamento em vitórias e derrotas.
- **Configurações do IGL**: janela, metas, amostra e confiança, retake, compra, fases, jogador e equipe principal, mapas favoritos, apelidos de posições; restaurar padrão; recálculo só do que muda.
- **Confiabilidade**: qualidade, observações, incerteza e interpretação separadas; prioridades "indicativas".
- **Qualidade dos dados**: por partida (mortes identificadas, compra observada, pós-plant com posições, ambíguos, sem SteamID, avisos).
- **Playbook**: biblioteca com filtros (mapa, lado, categoria, dificuldade, compra, tag, origem, busca, favoritas), criar, editar, duplicar, variação, excluir/recuperar, favoritos, histórico de versões com restauração, exportar/importar; presets gerais (TR D1–EC4, CT1–CT12) e playbook da Mirage (M01–M12, MC01–MC08) com posição inicial observada; editor no radar com 5 jogadores arrastáveis, trajetórias, setas, regiões, textos, marcas, utilitárias, etapas com relógio, linha do tempo, animação, andares, filtros por jogador/função/etapa; responsabilidades; rounds × estratégias; estatísticas por estratégia; planejamento × execução (trajetórias reais, diferenças, distância por etapa, Replay).
- **Funções dos jogadores**: indicadores, função observada principal/secundária (TR e CT), sua definição, recomendada, pontos fortes e de melhoria, evidências, montagem da equipe.
- **Preparação Academy**: snapshots sem futuro por perspectiva, checkpoints, antes/depois, exercícios ligados a demos.

## Parcial
- Identidade nos eventos gravados continua por nome (resolvida pelo elenco); migração do núcleo para SteamID pendente.
- KAST do Debrief/placar fora do motor único.
- Perspectiva "jogador" aproximada pela do time.
- Funções: limiares fixos (documentados), não editáveis; rotação CT por 3 instantes.

## Pendente
- Loss bonus e projeção econômica.
- Fase 4: tick/SteamID nas demos novas; linha de visão; malha de navegação oficial. Fases 5 (restante), 6 e 7.
- Todos os testes no Windows instalado (ver IGL_TEST_RESULTS.md).
