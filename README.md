# Miniband — o jogo

Jogo HTML5, feito para o celular (retrato 9:16). Abra `index.html` num navegador, de preferência por um servidor local (`python3 -m http.server`) para o áudio e o modo offline (PWA) funcionarem bem.

## Como jogar
- Toque a **metade esquerda** da parte de baixo da tela para a conga grave, a **direita** para a aguda. No computador: teclas **F** e **J**, ou as setas.
- Toque no **suporte do triângulo** para ligar ou desligar. Quando ligado, ele entra sozinho no ritmo da música (não precisa ficar tocando).
- O anel que fecha no couro da conga (marcador B) mostra a hora de tocar: verde é na hora, amarelo e vermelho avisam antes. No Fácil o anel começa a fechar mais cedo, para dar mais tempo de leitura.
- Um toque longe de qualquer nota (fora da janela de Bom) conta como **Errou** e zera o combo.
- A barra da **galera** sobe nos acertos e desce nos erros. Se chegar a zero, a música acaba.
- **Calibrar áudio** (no menu ou na pausa) compensa o atraso do fone.
- Na primeira partida (e pelo botão **Tutorial** do menu) uma mão aponta a conga certa. As 8 primeiras notas são só prática: não valem ponto e não contam como erro.

## Níveis
Em cada música você escolhe o nível. O **Médio** libera com 2 estrelas no Fácil; o **Difícil**, com 2 estrelas no Médio.

| Nível    | Notas                         | Janela Perfeito | Janela Bom | Anel (tempos) |
|----------|-------------------------------|-----------------|------------|---------------|
| Fácil    | Tempos fortes, uma conga (4 a cada 8 tempos) | ±90 ms  | ±200 ms | 4,0 |
| Médio    | Os dois lados, densidade média (8 a cada 8 tempos) | ±70 ms  | ±150 ms | 3,0 |
| Difícil  | Mapa completo                 | ±55 ms          | ±110 ms    | 2,5 |

Notas por minuto, por música:

| Música                | Fácil | Médio | Difícil |
|-----------------------|------:|------:|--------:|
| Baião Preto de Sol    |  45,0 |  90,0 |   165,9 |
| Reza Regueada         |  42,0 |  84,0 |   147,0 |
| Xote da Lua Nova      |  47,0 |  94,0 |   180,7 |
| Filhos do Vento       |  48,0 |  96,0 |   177,0 |
| Jongo da Roça         |  40,0 |  80,0 |   140,0 |
| Coco da Maré Cheia    |  50,0 | 100,0 |   215,6 |

Áudio nosso, CC0. Arte do palco v11 aprovada, sem alteração (só compressão WebP e reencode do áudio). A mão do tutorial é arte nova, em pixel, só para a dica.
