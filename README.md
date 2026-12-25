# MARÉ NEON

Jogo original de mundo aberto em 3D, no navegador. Você controla Nara e Téo Quental em Porto Solar, uma cidade litorânea fictícia, atrás do pai desaparecido.

É uma obra independente: nomes, história, mapa, modelos, texturas, sons e músicas foram criados para este projeto (modelos em scripts do Blender, o resto por código). Não usa nem recria material de nenhuma outra franquia.

## Jogar

Abra `dist/index.html` com dois cliques (Chrome, Edge, Firefox ou Safari com WebGL 2). Não precisa instalar nada nem de internet.

Para desenvolver: `npm install`, `npm run dev` e abra http://localhost:5173. `npm run build` regenera o arquivo único.

## Controles

| Tecla | Ação |
|---|---|
| WASD / setas | mover, dirigir |
| Mouse | câmera |
| Shift / Espaço / C | correr / pular, escalar, freio de mão / agachar |
| Clique ou Q | empurrar |
| E / F | interagir / entrar e sair do veículo |
| T / G | trocar de personagem / chamar o parceiro |
| R / H / L | rádio / buzina / faróis |
| V / B | câmera / olhar para trás |
| J / X | aceitar bico / desvirar o veículo |
| M / I / Esc | mapa / inventário / pausa |

Também funciona com controle (gamepad) e toque.

## Modelos (Blender)

Personagens, veículos, fachadas, vegetação, objetos e marcos foram modelados por scripts em `assets/blender/` (Blender 5.x). Fontes `.blend` em `assets/blend/`, GLB em `assets/glb/`, texturas em `assets/tex/` e renders em `assets/renders/`.

Para alterar um modelo: `blender -b -P assets/blender/characters.py` (ou `vehicles.py`, `facades.py`, `props.py`, `flora.py`, `flora2.py`, `landmarks.py`), depois `npm run pack` e `npm run build`. Superfícies PBR: `surfaces.py -- walk wood tile grass asphalt fabric rock`. Animações: `anim.py`, sempre depois de `characters.py`. Tela de abertura: `keyart.py`. Os veículos são exportados em grupos: `TAG=a blender -b -P assets/blender/vehicles.py -- raio veleiro maraja joana ronda` (grupo b: jatoba sertao mula blindado taxi; grupo c: jamanta colibri tainha saveiro).

## Código

- `src/world/`: mapa (relevo, malha viária, GPS), cidade por regiões, céu e clima, água, texturas
- `src/physics.js`: colisores e consultas espaciais
- `src/entities/`: jogador, personagens, veículos, tráfego, pedestres, polícia, partículas
- `src/systems/`: missões, economia, parceiro, salvamento, interface, câmera, entrada, áudio
- `tests/`: `npm test` (unitários), `npm run test:e2e` (jogo no Chromium), `node tests/tour.mjs a` e `node tests/close.mjs a` (capturas)

Os testes de navegador precisam do Playwright instalado na máquina.
