# Papelaria — front-end (loja virtual + painel 3D)

React + TypeScript + Vite. Duas áreas totalmente diferentes no mesmo app:

| Rota | Quem | O que é |
|---|---|---|
| `/` | Cliente | Loja virtual: vitrine, busca, carrinho, checkout, meus pedidos, conta (2FA, sessões, LGPD) |
| `/admin` | Só a dona | **Maquete 3D ao vivo** + painel de números; pedidos, produtos/estoque, dashboard, frete, segurança, auditoria |
| `/admin/entrar` | Dona | Login da área da loja (com código do 2FA) |
| `/admin/mapa` | Dona | **Mapa de pedidos** (Mapbox): Brasil fixo, clique no estado para ver as cidades |

O código do 3D (Three.js) só é baixado em `/admin`: o cliente da loja nunca carrega essa parte.

## Como rodar

Pré-requisitos: Node 20+ e a API rodando (veja o README do `3d-project-api`).

```powershell
npm install
npm run dev        # http://localhost:5173
```

O Vite repassa `/api` e `/uploads` para `http://localhost:8080` (mude com `VITE_API_TARGET`).
Assim navegador e API ficam na mesma origem: sem CORS e com o cookie de sessão funcionando.

Outros comandos: `npm test` (testes unitários) · `npm run typecheck` · `npm run build`.

### Primeiro acesso (ambiente de desenvolvimento)
- Dona: `http://localhost:5173/admin/entrar` com `admin@papelaria.local` e a senha de `application-dev.yaml` da API.
- Cliente: crie uma conta em `/cadastro`. Nenhum e-mail sai de verdade: o **link de confirmação aparece no terminal da API**.
- Pagamentos são simulados: no pedido aparece o botão "Simular pagamento aprovado".

## Mapa de pedidos (Mapbox)

- **Token e limite ficam na API**, não no front: o token público (`pk.…`) só chega ao navegador de quem é ADMIN e abre o mapa. Defina `MAPBOX_ACCESS_TOKEN` na API (ou `config/application-local.yaml` da API, fora do git) e reinicie a API (ela cria as tabelas na migração V3).
- **Limite de aberturas**: cada clique em **Abrir mapa** reserva uma abertura na API (padrão 40 por dia e 1.000 por mês, tabela `mapbox_settings`). Passou do limite, a API responde 429 e o botão fica desativado até o contador virar. Recarregar a página, mexer no mapa ou trocar a aparência não gasta outra. O mapa fecha sozinho depois de 11h55 aberto.
- **Brasil fixo**: o que está fora do país (ou, dentro de um estado, fora dele) fica coberto por uma máscara. Clique num estado para travar nele e ver todos os municípios; **Esc** ou o botão **Brasil** volta.
- **Botões do mapa**: configurações (iluminação, tema, nomes), visualização 3D e tela cheia. No **3D** os estados sobem conforme os pedidos (dentro de um estado, as cidades): quanto mais alto, mais pedidos (altura pela raiz quadrada, só para mostrar a hierarquia). A iluminação tem **Hora atual** (segue a hora e o nascer/pôr do sol da loja, como a maquete 3D), Dia, Tarde, Entardecer e Noite.
- **Girar** é o modo inicial em 3D. Arraste para os lados para girar e na vertical para inclinar. Selecione **Mover** para deslocar o mapa. Com dois dedos, gire para mudar a orientação ou arraste os dois juntos para inclinar. Os botões de câmera também permitem ajustar e restaurar o ângulo.
- O resumo de uma região exibe vendas, pedidos, ticket médio e a participação nos pedidos do Brasil ou do estado. A intensidade do lilás e a altura acompanham o volume de pedidos.
- Contornos de estados e municípios vêm da API pública de malhas do IBGE, carregados na hora (municípios só ao abrir o estado).
- Por enquanto os números são **de exemplo** (`src/admin/map/origins.ts`, função `loadOrigins`). Para usar os pedidos reais, some os pedidos por `address.state` / `address.city` e devolva `buildOriginData(linhas, 'orders')`.

## Nome da loja

O nome é editado em **Configurações → Nome da papelaria** e vale em todo lugar assim que a dona salva, sem recarregar a página: título da aba do navegador (só o nome, sem sufixo), menu do painel, cabeçalho/rodapé da loja virtual, telas de login e o letreiro da maquete 3D. A fonte única é `src/shared/useStoreInfo.ts` (relê a API ao salvar e quando a aba volta ao foco). O nome não fica escrito em nenhum componente.

## A maquete 3D

- Hora, nascer/pôr do sol e chuva vêm do **clima estimado de Parque Taipas, São Paulo** (Open-Meteo via API). A cena muda de manhã a noite com transição suave. A chuva é ativada a partir de 0,2 mm nos últimos 15 minutos estimados. No desenvolvimento, se a API ainda não fornecer o bairro, o Vite permite a consulta pelo navegador.
- Use o botão junto à marca para recolher o menu, e o botão de resumo no cabeçalho para ampliar a maquete. O tema claro ou escuro e a posição dos painéis ficam salvos no navegador.
- A maquete recebe pagamentos simulados em tempo real. Os personagens continuam entrando, comprando e saindo com a sacola. A atividade da maquete é independente do faturamento.
- O dashboard e o resumo 3D exibem valores de vendas reais. Passe o mouse, toque ou use Tab nos gráficos para consultar os valores. Esc fecha os detalhes.
- Em **Configurações**, o limite de estoque baixo controla os avisos na vitrine e no painel. Use zero para desativá-los. O aviso de preparo e envio também é editável e pode ficar vazio.
  Pedidos online pagos aumentam o contador "a preparar" e aparecem como caixinhas na bancada.
- Use **Loja** para ver os corredores, **Fachada** para a entrada de vidro, **Bairro** para o entorno e **Balcão** para acompanhar o caixa. Arraste para girar, use a roda para aproximar e clique em centralizar para voltar ao enquadramento original.
- Em **Simulação**, no canto superior direito da maquete, é possível mudar a hora, a chuva e gerar visitas. Essas ações são locais e não registram vendas. Selecione **Hora real** e **Automática** para restaurar o relógio e o clima.
- Nas ruas circulam carros, **motos** (pelo corredor entre os carros, algumas com baú de entregas) e **bicicletas** (na beirada, com o ciclista pedalando). Todos obedecem ao **semáforo** (cada cruzamento tem 2 mastros de esquina com semáforo de braço sobre a pista, uma cabeça horizontal por sentido mostrando a cor da própria rua; há uma pausa de 3 s com todos vermelhos) e mantêm distância de quem vai à frente (simulação em `src/scene/traffic.ts`, com teste que roda 20 minutos e garante que nenhum veículo encosta em outro). Entre os pedestres, sempre há alguém passeando com **cachorro ou gato na guia**.
- **Loja fechada (fora das 8h–20h) = loja vazia**: ninguém novo aparece, quem está na loja ou na calçada vai embora em poucos segundos (some de vez em até 30 s), a atendente sai do balcão, as **luzes de dentro apagam** (luminárias, luzes do teto, luz da porta e brilho dos letreiros, com um fade de ~1 s) e os pedidos de visita da Simulação ficam desativados. Só carros, motos e bicicletas continuam circulando. Ao abrir, tudo volta.
- As pessoas **desviam umas das outras** (pela direita, como na calçada), entram na loja aos poucos, escolhem lugares diferentes diante da prateleira e, se a fila do caixa (3 vagas) estiver cheia, esperam em vagas livres do piso. A lógica está em `src/scene/crowd.ts`.
- Personagens e cenário são gerados em Three.js. Para substituir peças por modelos GLB, consulte [o guia de arte](docs/ASSETS.md).

## Estrutura

```
src/
  api/        cliente HTTP (renova a sessão sozinho), tipos, leitor de eventos em tempo real (SSE)
  auth/       sessão do usuário (token só em memória; refresh em cookie HttpOnly)
  store/      loja virtual (layout, carrinho, páginas)
  admin/      área da dona (layout, páginas, tela 3D carregada sob demanda)
  scene/      maquete 3D: mundo, loja, pessoas, chuva, dia/noite, painel de canto, ponte para os .glb
  shared/     componentes comuns (modal, 2FA, sessões…)
```

## Segurança no front-end
- Access token **só em memória** (nada em `localStorage`); refresh token em cookie `HttpOnly` que o JavaScript não lê.
- Renovação única (várias chamadas simultâneas compartilham um só `refresh`).
- O carrinho guarda só "o quê e quanto": **o preço e o frete valem sempre os do servidor**.
- Nenhum dado de cartão é coletado (o checkout é simulado; num gateway real o cartão é digitado no provedor).
- A área `/admin` é protegida também pela API (papel `ADMIN` + 2FA); esconder a tela não é a proteção.

## Dashboard de vendas

Acesse `/admin/dashboard` com a API atualizada. Os indicadores do topo sempre vêm da loja. Se os últimos 14 dias estiverem sem vendas ao abrir, a área de gráficos inicia em **Demonstração**. O seletor de origem permite consultar apenas as vendas reais. Os exemplos ficam no navegador e usam os produtos do catálogo.

- Selecione de hoje até 90 dias. Em **Produtos**, pesquise por nome, SKU ou categoria e ordene por volume ou receita. O filtro **Sem vendas** mostra produtos sem giro.
- **Expandir** abre uma visão ampliada com tabela de valores. Use as setas sobre o gráfico para inspecionar os pontos. Feche com Esc ou pelo botão de fechar.
- Em **Personalizar**, escolha um dos botões em **Tipo de gráfico**, confira a prévia e use **Salvar** para confirmar. Fechar sem salvar descarta a edição.
- As receitas de produto e categoria excluem frete. O ticket médio por dia usa o valor total dividido pela quantidade de vendas daquele dia. Nos gráficos com duas séries, pizza e rosca comparam os totais dos canais no período.

A visibilidade dos gráficos é administrada no banco pelo campo `visible` da tabela `dashboard_charts`. As preferências ficam em `dashboard_charts` e o histórico em `dashboard_chart_history` no PostgreSQL. O README da API inclui consultas para monitoramento.

## Publicação (homologação)

O plano completo está em `docs/PLANO-DE-PUBLICACAO.md`. Resumo:

- **Node**: `.node-version` (24). O Vite 8 e o Wrangler pedem Node 22.19 ou mais novo.
- **Worker** (`worker/index.ts`, config em `wrangler.jsonc`): serve `dist/`, encaminha `/api/*` para a API (`API_ORIGIN`) com o segredo `ORIGIN_SECRET`, e entrega fotos de `/uploads/products/*` direto do bucket privado R2 (`PRODUCT_IMAGES`).
- **Desenvolvimento local não muda**: `npm run dev` continua com o proxy do Vite para a API em `localhost:8080`.
- **Testes**: `npm test` (inclui o Worker). `npm run build` também confere os tipos do Worker.
- **Testar o Worker localmente**: copie `.dev.vars.example` para `.dev.vars` (ignorado pelo Git), rode `npm run build` e `npx wrangler dev --local` com uma API de teste em `API_ORIGIN`.
- **Segredos**: nunca no repositório. `ORIGIN_SECRET` entra como *secret* do Worker (painel da Cloudflare ou `npx wrangler secret put ORIGIN_SECRET`). Variáveis `VITE_*` são públicas.
- **Deploy**: Workers Builds (GitHub) com build `npm run build` e deploy `npx wrangler deploy`. Antes do primeiro deploy, preencha `API_ORIGIN` em `wrangler.jsonc` com a origem HTTPS do Render.
