# Guia de arte 3D (para você ou para a outra IA)

A maquete já funciona inteira com **formas simples** (placeholders). Cada peça abaixo pode ser trocada
por um modelo `.glb` **sem mexer em código**: basta colocar o arquivo em `public/models/` e listá-lo em
`public/models/manifest.json`. O que não estiver no manifesto continua usando o placeholder, então dá para
entregar a arte aos poucos (uma prateleira hoje, o balcão amanhã…).

## 1. Regras gerais (valem para todos os arquivos)

| Item | Regra |
|---|---|
| Formato | `.glb` (glTF 2.0 binário) |
| Eixos | **Y para cima**; o "frente" do objeto aponta para **+Z** (exceto onde indicado) |
| Escala | **1 unidade = 1 metro**. Exporte em tamanho real |
| Origem | No **centro da base** do objeto (pé do boneco, base do poste…), salvo `store_shell` |
| Estilo | "Massinha" (clay), low poly arredondado, cores chapadas, sem foto. Referência: diorama isométrico em corte, neon roxo à noite; bonecos cinza **sem rosto** |
| Texturas | Preferir só cor de material. Se houver textura: até 1024 px, sem fotografia |
| Materiais | PBR simples (`MeshStandardMaterial`): cor + roughness 0,6–0,95, metalness ~0 |
| Triângulos | Personagem ≤ 5 mil · objeto/prop ≤ 2 mil · `store_shell` ≤ 30 mil · cena toda ≈ 300 mil |
| Peças | Cada objeto é um arquivo separado, com nome em minúsculas e `_` |

### Materiais com nome especial (acendem sozinhos conforme a hora)
- Material cujo nome **começa com `neon`** (ex.: `neon_roxo`, `neon_rosa`): brilha mais à noite. Use cor emissiva.
- Material cujo nome **começa com `lamp`** (ex.: `lamp_bulbo`, `lamp_farol`): acende quando os postes acendem.
- O código aplica o brilho (Bloom) sozinho; basta o material ter **emissive** com a cor desejada.

## 2. Lista de modelos (nomes exatos do manifesto)

### Cenário
| Chave | O que é | Tamanho / posição |
|---|---|---|
| `store_shell` | Piso e paredes da loja em **corte** | Modelado **nas coordenadas do mundo** (origem 0,0,0). Piso: topo em `y = 0,15`, área x −6,15…6,15 · z −5,15…4,15. **Duas paredes de fundo** (norte `z = −5` e oeste `x = −6`), 3,2 m de altura. Frente (sul, `z = +4`) e lado leste (`x = +6`): só uma mureta de 0,4 m. **Vão da porta** de 2 m (x de 2 a 4) e 2,4 m de altura na frente. Tiras de neon nas bordas (material `neon_*`) |
| `sign_neon` | Letreiro (hoje mostra o nome da loja) | ~4,2 × 1,05 m, **de frente para +X** (fica na parede oeste, `x ≈ −5,94`, `y ≈ 2,55`) |
| `shelf_notebooks` `shelf_pens` `shelf_art` `shelf_office` `shelf_bags` | Uma prateleira por seção, já com produtos | 2,5 (largura) × 0,55 (fundo) × 2,15 m (altura). Frente para +Z (o código gira as duas da parede oeste) |
| `counter` | Balcão com caixa registradora e maquininha | 2,9 × 0,85 × 1,0 m. Lado do cliente para +Z; a atendente fica atrás (−Z) |
| `packing_table` | Mesa de embalagem | ~1,9 × 0,85 m, tampo a **0,94 m** do chão |
| `box_stack` | **Uma** caixa de papelão (o código coloca de 1 a 9 sobre a mesa, uma por pedido online a preparar) | ~0,42 × 0,26 × 0,28 m, origem na base |
| `lamp_street` | Poste de rua | 4,2 m. Braço aponta para **−X**; lâmpada em `(−0,8 ; 3,7 ; 0)` (material `lamp_*`) |
| `tree_01` | Árvore | ~3,6 m de altura, copa de até ~2,4 m de largura |
| `car_01` `car_02` | Carros (andam em loop na rua) | ~3,4 × 1,5 × 1,4 m, **frente para +X**, origem no chão no centro. Faróis: material `lamp_*` |
| `moto_01` | Moto **com o piloto** (circula no corredor entre os carros; algumas têm baú de entregas no código) | ~2,0 × 0,6 × 1,7 m, **frente para +X**, origem no chão no centro. Farol: material `lamp_*`. Com `.glb` as rodas não giram (só no placeholder) |
| `bike_01` | Bicicleta **com o ciclista** (circula na beirada da rua, junto ao meio-fio) | ~1,8 × 0,5 × 1,7 m, **frente para +X**, origem no chão no centro. Lanterna: material `lamp_*`. Com `.glb` rodas e pedal não animam |
| `pet_dog` `pet_small_dog` `pet_cat` | Cachorro grande, cachorro pequeno e gato que passeiam na guia com um pedestre | cachorro ~0,6 m na cernelha · pequeno ~0,35 m · gato ~0,3 m (modele no tamanho real, o código **não** reescala). **Frente para +Z**, origem no chão embaixo do corpo. A guia e a coleira vermelha são desenhadas pelo código; com `.glb` as pernas e o rabo não mexem |

> Ainda **sem** slot (ficam fixos no código): plantação, bancos, ruas e calçadas, e os **semáforos** (8 mastros com braço sobre a pista, cuja cor segue o semáforo real da simulação). Se quiser trocar,
> peça e acrescentamos a chave (é uma linha de código por peça).

### Personagens (opcional e mais trabalhoso)
Chaves: `char_adult_m`, `char_adult_f`, `char_child`, `char_elder`.

- Cinza "massinha", **sem rosto**. Alturas: adulto ~1,7 m · criança ~1,15 m · idoso ~1,6 m.
- Origem entre os pés, olhando para **+Z**, pose de repouso em **T** ou A.
- **Esqueleto humanoide** (compatível com Mixamo) e **4 animações em loop** com estes nomes exatos:
  `idle` (parado), `walk` (andar), `browse` (olhando a prateleira, braço levantado) e `pay` (pagando, estende o braço).
- **Materiais com nome**: `shirt` (camisa), `pants` (calça) e `hair` (cabelo) — o código pinta cada pessoa com
  cores diferentes (assim 4 corpos viram ~20 pessoas diferentes). O resto pode ter qualquer nome.
- Acessórios (mochila, boina…) por enquanto só existem no placeholder. Com modelo final, a sacola da loja e o
  guarda-chuva continuam sendo desenhados pelo código.

> Dica para IAs de texto-para-3D: elas costumam gerar malha sem esqueleto. Gere o corpo, depois use o
> **Mixamo** (gratuito) para fazer o rig e baixar `idle`/`walk`, e adapte `browse`/`pay` no Blender.
> Se isso for trabalhoso, **comece só pelo cenário** e deixe os bonecos de massinha do placeholder.

## 3. Como instalar um modelo

1. Copie o arquivo para `public/models/` (ex.: `public/models/shelf_pens.glb`).
2. Edite `public/models/manifest.json`:

```json
{
  "version": 1,
  "models": {
    "shelf_pens":   { "file": "shelf_pens.glb" },
    "counter":      { "file": "counter.glb", "scale": 1 },
    "lamp_street":  { "file": "lamp.glb", "scale": 1, "offset": [0, 0, 0], "rotationY": 0 }
  }
}
```

   `scale`, `offset` e `rotationY` são opcionais (ajuste fino sem reexportar o modelo).
3. Recarregue a página do painel (`/admin`). O console do navegador avisa se algum arquivo falhar e a cena
   volta ao placeholder daquela peça.
4. Use o **Painel de teste** (canto inferior esquerdo da tela 3D) para ver o modelo de manhã, à noite e na chuva.

## 4. Prompt pronto para colar na outra IA

> Crie modelos 3D no formato glTF binário (.glb) para uma maquete isométrica de uma papelaria, no estilo
> "massinha" (clay): low poly arredondado, cores chapadas e suaves, sem texturas fotográficas, aparência de
> miniatura de diorama. Escala real em metros, eixo Y para cima, frente do objeto para +Z, origem no centro da
> base. Cada objeto em arquivo separado e com poucos triângulos (props até 2 mil, personagens até 5 mil).
> Paleta: roxo/lilás (#7c4dff, #b44cff), rosa (#ff6b9d), madeira clara, branco gelo, verdes suaves.
> Materiais emissivos para neon devem se chamar `neon_*` e lâmpadas `lamp_*`.
> Objetos: (cole aqui a linha da tabela da seção 2 que quiser gerar, com o tamanho indicado).

## 5. Como testar sem a arte final

O projeto inclui um teste automático da lógica das pessoas (`npm test`). Para conferir que o carregamento de
`.glb` funciona no seu computador, gere um cubo de teste e aponte uma chave do manifesto para ele; o
placeholder correspondente some e o cubo aparece. (Foi exatamente assim que a ponte foi validada.)
