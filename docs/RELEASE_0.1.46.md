# Analisador CS2 0.1.46 — resumo para publicação (aguardando autorização)

| Item | Valor |
|---|---|
| Versão | 0.1.46 (compilação final, **não publicada**) |
| Commit do instalador | `67d35f1728a82b5ca73a191d04eca5dd16d0302f` |
| Instalador | `AnalisadorCS2-Setup-0.1.46.exe` (91 221 678 bytes; cópia idêntica `AnalisadorCS2-Setup.exe`) |
| SHA-256 | `82b83ff94eb68b45596925bf64cfbb8d6aecff9267f91293a45c078474183043` |
| Compilação | https://github.com/tiagojmscmrg-crypto/analisador-cs2/actions/runs/49058053465 (artefato `instalador-0.1.46`) |
| Testes automáticos (CI) | https://github.com/tiagojmscmrg-crypto/analisador-cs2/actions/runs/49058049683 |
| Migração em Windows descartável | https://github.com/tiagojmscmrg-crypto/analisador-cs2/actions/runs/49058711506 |
| Conferência do SHA-256 | https://github.com/tiagojmscmrg-crypto/analisador-cs2/actions/runs/49058744465 |

**Como publicar quando você autorizar:** rodar o workflow "Publicar candidata validada" (`publicar.yml`) com
`run_compilacao=49058053465`, `versao=0.1.46` e o SHA-256 acima. Ele baixa o arquivo testado, confere o SHA-256 e cria a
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
barra lateral a 420 px; Academy reconhecendo a partida pela assinatura da demo.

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
