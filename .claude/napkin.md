# Napkin — MARÉ NEON
- Modelos: `assets/blender/*.py` → `assets/glb` → `npm run pack` → `npm run build`. A frente do modelo é -Y no Blender e +Z no jogo.
- Personagens: malha com braços a 24°; o jogo gira os ossos 5 e 8 antes de criar o esqueleto. `Col` = (região/20, sombra, 0).
- Veículos: três grupos por TAG (a, b, c); cada um leva cerca de 2 a 4 min por causa da oclusão.
- Em iframe isolado, ler `localStorage` lança erro; não usar fetch de blob (CSP). Texturas vão como data URI.
- `media.sketchfab.com` e hosts da Roblox são bloqueados pela rede.
- `anim.py` grava `assets/pack/clips.json` (IK, pés plantados); refazer sempre que o esqueleto mudar.
- UV do glTF tem V invertido: o carregador faz 1 - v.
- Superfícies levam 2 a 4 min cada: rodar em segundo plano. Conferir se o build passou antes de confiar nos testes.
