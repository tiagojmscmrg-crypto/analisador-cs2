# Animação de carregamento (neurônio)

`quadro_01.svg` é o ícone completo e `quadro_02` a `quadro_13` são os quadros-chave desenhados à mão: cada braço recolhe em etapas (cima 2–5, direita 6–8, baixo 9–10, esquerda 11–13).

Para gerar `web/carregando.svg` (com fundo) e `web/carregando_neuronio.svg` (sem fundo):

    python build/animacao/anim.py       # separa o braço que muda em cada grupo e o reamostra (partes.json)
    python build/animacao/svg_anim.py   # monta o SVG animado (SMIL): cada braço recolhe e volta, um de cada vez

O SVG fica vetorial, com cerca de 60 KB, e a transição entre os quadros-chave é suave (interpolação do contorno do braço).

## Versão atual (v2): pulso girando

`v2/quadro_1.svg` a `v2/quadro_4.svg`: em cada quadro um braço está comprido (cima, direita, baixo, esquerda) e os outros curtos. A animação passa de um quadro ao outro em 2 s, com o contorno de cada braço interpolado separadamente (corte nas diagonais do corpo e na ponta de cada braço).

    python build/animacao/v2/morph.py      # pontos correspondentes de cada braço (pontos.json)
    python build/animacao/v2/svg_anim.py   # grava web/carregando.svg e web/carregando_neuronio.svg
