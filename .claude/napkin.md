# Napkin — MARÉ NEON
- Modelos: `assets/blender/*.py` → `assets/glb` → `npm run pack` → `npm run build`. A frente do modelo é -Y no Blender e +Z no jogo.
- Personagens: malha com braços a 45°; o jogo gira os ossos 5 e 8 antes de criar o esqueleto. `Col` = (região/20, sombra, 0).
- Veículos: três grupos por TAG (a, b, c); cada um leva cerca de 2 a 4 min por causa da oclusão.
- Em iframe isolado, ler `localStorage` lança erro; não usar fetch de blob (CSP). Texturas vão como data URI.
- `media.sketchfab.com` e hosts da Roblox são bloqueados pela rede.
