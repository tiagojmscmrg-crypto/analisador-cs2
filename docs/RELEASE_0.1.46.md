# Analisador CS2 0.1.46 — resumo para publicação (aguardando autorização)

| Item | Valor |
|---|---|
| Versão | 0.1.46 (compilação final revisada, **não publicada**; substitui a compilação de 13/12, que tinha a lista de abates cortada) |
| Commit do instalador | `8a1f61ce16f3a5c307606389c449a88c34923d22` |
| Instalador | `AnalisadorCS2-Setup-0.1.46.exe` (91 202 896 bytes; cópia idêntica `AnalisadorCS2-Setup.exe`) |
| SHA-256 | `7b0b846d88ab8ede8469e671e7856a12797e928a47d1f94d0df0f807dbc1d09f` |
| Compilação | https://github.com/tiagojmscmrg-crypto/analisador-cs2/actions/runs/49696092984 (artefato `instalador-0.1.46`) |
| Testes automáticos (CI) | https://github.com/tiagojmscmrg-crypto/analisador-cs2/actions/runs/49696087333 |
| Migração em Windows descartável | https://github.com/tiagojmscmrg-crypto/analisador-cs2/actions/runs/49697091830 |
| Conferência do SHA-256 | https://github.com/tiagojmscmrg-crypto/analisador-cs2/actions/runs/49697088498 |

**Como publicar quando você autorizar:** rodar o workflow "Publicar candidata validada" (`publicar.yml`) com
`run_compilacao=49696092984`, `versao=0.1.46` e o SHA-256 acima. Ele baixa o arquivo testado, confere o SHA-256 e cria a
release `v0.1.46` no commit do instalador — sem recompilar, então o arquivo publicado é exatamente o validado.
Commits posteriores ao do instalador só mudam documentação e workflows de teste.

## Funcionalidades novas (desde a 0.1.45)
IGL Academy no modo imersivo (Decisão rápida e mais 12 modalidades, round guiado, memória tática, revisão espaçada,
confiança, reflexão, biblioteca de aprendizados, evolução), revelação em 4 áreas com tabela comparativa e continuação
histórica dentro do Academy, alternativas contextuais com avaliação sua, preparação antes do relógio, Coach
determinístico, regiões táticas com editor, revisão assistida, confiabilidade e contorno sugerido, controle de mapa,
mapas de calor, padrões e previsibilidade, ritmo, Playbook × Execs × Replay, backup do IGL em Meus dados, altura gravada
nas demos novas. Detalhes em NOVIDADES.md e docs/IGL_*.md.

## Correções
Compra lida no fim do tempo de compra; indicadores 5x4 "desde o início × conquistado"; economia comparada no mesmo
instante; relógio com uma regra só (para cima); revisão anterior ao corte acompanhando o quadro; temporizador (início
quando utilizável, travamento no limite, recarregar não zera); killfeed na continuação; abas cortadas no celular;
barra lateral a 420 px; lista de abates completa (antes cortava nos 6 últimos sem aviso); Academy reconhecendo a partida pela assinatura da demo.

## Limitações conhecidas (não impedem a publicação)
- Sem rubrica validada: nenhuma nota, rating "Em calibração".
- Regiões da Mirage ainda não revisadas por você (a revisão assistida está pronta).
- Demos antigas sem altura; altura ainda não usada nas distâncias; sem linha de visão; malha de navegação do jogo não
  incluída (IGL_GEOMETRIA.md §7).
- Celular: em 360×740/Galaxy S23 a 6ª alternativa e em paisagem 780×360 a 5ª e 6ª ficam abaixo da dobra (rolagem curta).
- Não testado no seu Windows de uso diário (por regra); testado em Windows descartável do GitHub.
- Lista completa: IGL_KNOWN_ISSUES.md e IGL_REQUISITOS.md.

## Resultados dos testes
Ver IGL_TEST_RESULTS.md › "Consolidação final da 0.1.46".
