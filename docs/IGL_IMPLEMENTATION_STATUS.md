# IGL — estado da implementação (0.1.44)

## Feito
- Aba "IGL — Central estratégica" (barra lateral, grupo IGL) com navegação Análise (Visão geral, Situações numéricas, Tempo dos rounds, Pós-plant e retake, Economia, Trades e jogo coletivo) e Módulo (Status e próximas etapas).
- Filtros mapa / lado / últimas N / período, guardados no navegador (`igl.prefs`).
- API `/api/igl` e cache por partida.
- Sistema de confiabilidade em todos os números (origem, confiança, amostra, método, limitações, versão).
- Evidências: gaveta com os rounds; "Abrir" leva ao Replay 5 s antes.
- Correção de `kills_all.troca` na análise nova e na leitura das partidas antigas.

## Listado como indisponível (com motivo, na tela)
Controle de mapa, utilitárias do time, regularidade, previsibilidade, adaptação, mudanças de estratégia, desempenho da equipe completa.

## Não iniciado
Fases 3 a 7 (playbook, editor, presets da Mirage, controle de mapa, simulador, IGL Score, coach, relatórios).

## Verificado
Ver `IGL_TEST_RESULTS.md`. Não testado no Windows instalado.
