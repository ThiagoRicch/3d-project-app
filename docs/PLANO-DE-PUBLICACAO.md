# Papelaria Aurora • Plano de publicação

**Objetivo** — Publicar uma versão de homologação acessível pela internet, independente do computador do proprietário. Usar Cloudflare Workers com arquivos estáticos, Render com Java 21, Neon com PostgreSQL e Cloudflare R2 para fotos. Manter o desenvolvimento local funcionando.

**Estado inicial** — O proprietário já entrou na Cloudflare pelo GitHub. Ainda é preciso verificar os recursos existentes, a autorização dos repositórios e a ativação dos demais serviços. As caixas abaixo indicam trabalho pendente.

## Instrução para a IA que vai executar

> Leia o plano inteiro e confira o estado atual dos dois repositórios. Comece pelas etapas 1 a 3, implemente as mudanças e rode os testes locais. Continue com a homologação quando houver acesso e autorização para publicar. Atualize as caixas e o registro de entrega com evidências sem segredos. Se faltar acesso a um painel, informe a ação exata que depende do proprietário e avance nas demais tarefas independentes. Não peça senhas ou tokens no chat. Não contrate serviços pagos, altere DNS de produção, publique dados locais ou habilite cobranças reais sem autorização específica.

| Projeto | Repositório no GitHub | Base conhecida em `main` |
|---|---|---|
| Loja, 3D e painel | [ThiagoRicch/3d-project-app](https://github.com/ThiagoRicch/3d-project-app) | [dd2ed23](https://github.com/ThiagoRicch/3d-project-app/commit/dd2ed237323eeef9b9702c01fca33c34bc218883) |
| API e migrações | [ThiagoRicch/3d-project-api](https://github.com/ThiagoRicch/3d-project-api) | [252a80c](https://github.com/ThiagoRicch/3d-project-api/commit/252a80c2c79bc1e94b2237a75d01788a5cf5edd9) |

Na máquina original, os dois clones ativos estão em `%USERPROFILE%\Documents\`, cada um em uma pasta com o nome do repositório. A pasta Downloads contém cópias e pacotes antigos. Em outra máquina, clone os dois repositórios como pastas irmãs. Os hashes são referências para comparação. Preserve commits posteriores e alterações locais.

## Arquitetura e limites

```text
Navegador → HTTPS no mesmo endereço da Cloudflare
  / e rotas do React          → Worker Static Assets → dist/index.html
  /assets/* e arquivos da loja → Worker Static Assets → dist/
  /api/*                       → Worker → Render / Spring Boot → Neon PostgreSQL
  /uploads/products/*          → Worker → leitura do bucket privado R2

Administrador → POST da imagem na API → validação Java → escrita no R2
GitHub app → Workers Builds                     GitHub API → Render Docker
```

A loja usa URLs relativas e cookies de sessão. O Worker será a porta de entrada do navegador. A API continuará responsável por autenticação, estoque, pedidos e regras de negócio. O cliente nunca receberá acesso direto ao banco nem credenciais de escrita no R2.

**Decisão de disponibilidade.** Começar com homologação gratuita e dados fictícios. O [Render Free](https://render.com/docs/free) pode suspender o serviço após 15 minutos sem tráfego. A primeira chamada pode levar cerca de um minuto, e tarefas agendadas param durante a suspensão. A API possui uma rotina de expiração de pedidos a cada minuto. Para operar continuamente, prever uma instância sem suspensão, medir o consumo do banco e aprovar o custo antes de contratar. Não usar pings artificiais para manter a API acordada.

Revalidar franquias e faturamento antes de ativar recursos. Acompanhar [requisições do Worker](https://developers.cloudflare.com/workers/platform/limits/), [armazenamento e operações R2](https://developers.cloudflare.com/r2/pricing/), [horas e transferência do Render](https://render.com/docs/free) e [computação, armazenamento e tráfego do Neon](https://neon.com/pricing). Uma franquia gratuita pode ter excedentes cobrados. Começar pelo endereço `workers.dev`, sem mexer no domínio do proprietário.

## 1. Preparar e validar o ponto de partida

- [x] Em cada clone, executar `git status -sb`, `git remote -v` e `git fetch origin`. Conferir a origem e as diferenças com `origin/main`. Trabalhar em branches de implantação e preservar mudanças alheias. **Feito:** 21/12/2026: os dois clones ativos em `Documents` estão em `main`, alinhados com `origin/main` (API `252a80c`, app `dd2ed23`), origem `ThiagoRicch/*`. O único item não rastreado era este plano (`docs/`). O trabalho está em worktrees isoladas `Documents\_deploy\api` e `\app`, branch `deploy/homologacao`, para não tocar a API (8080) e o Vite (5173) que rodam localmente.
- [x] Conferir a versão de Node compatível com o Vite do lockfile e fixá-la no ambiente de build. Usar Java 21 e o Maven Wrapper do projeto. **Feito:** `.node-version` = 24 e `engines` `^22.19 || ^24 || >=26` (Vite 8 exige 20.19/22.12+, Vitest 5 e Wrangler 4 pedem 22.19+). Java 21.0.2 (`~/.jdks`) com o Maven Wrapper (Maven 3.10.2).
- [x] Rodar os comandos abaixo nas respectivas raízes. Anotar falhas preexistentes. Usar o banco isolado de testes. Não parar a API local para gerar a imagem Docker. **Feito:** Base antes das mudanças: app `npm ci`/`npm test` 66 testes/`npm run build` OK; API `mvnw test` 31 testes OK. Nenhuma falha preexistente. Depois das mudanças: app 82 testes e API 45 testes passando, JAR gerado sem o PostgreSQL embutido. `git diff --check` limpo nos dois.

| Projeto | Comandos para PowerShell |
|---|---|
| App | `npm ci` → `npm test` → `npm run build` |
| API | `.\mvnw.cmd test` → `.\mvnw.cmd -DskipTests package` |

Em Linux usar `./mvnw`. Comparar os resultados novamente após as alterações. Conferir `git diff --check` e o conteúdo staged nos dois clones antes de qualquer commit.

## 2. Preparar a API para Docker e armazenamento persistente

A raiz Java citada abaixo é `src/main/java/com/example/_d_project_api/`. As configurações ficam em `src/main/resources/`.

### 2.1. Docker, rede e perfil

- [x] Criar `Dockerfile` em dois estágios. Compilar com JDK 21 e Maven Wrapper, copiar somente o JAR executável para uma imagem com Java 21, executar como usuário sem privilégios e manter diretório temporário gravável. Rodar testes em uma etapa própria antes de publicar. **Feito:** `Dockerfile` com `build`, `test` (como usuário comum, o PostgreSQL embutido não roda como root) e `runtime` (JRE 21, usuário uid 10001, `/tmp` gravável, `JAVA_TOOL_OPTIONS` de memória). **Imagem ainda não construída: Docker não está instalado nesta máquina** (validar no passo 4 ou onde houver Docker).
- [x] Criar `.dockerignore`. Excluir Git, `target/`, `.embedded-pg/`, `uploads/`, `config/` da raiz, arquivos de ambiente, chaves, logs, backups e artefatos locais. Preservar `.mvn/` e as classes Java do pacote `config`. Não passar segredos ao build. **Feito:** exclui Git, `target/`, `.embedded-pg/`, `uploads/`, `/config/` da raiz, `.env*`, chaves, logs e backups; preserva `.mvn/` e o pacote Java `config`.
- [x] Em `application.yaml`, fazer `server.port` aceitar `${PORT:8080}`. No Render escutar em `0.0.0.0`. Manter `8080` local e usar `/actuator/health` como verificação de saúde sem detalhes internos. **Feito:** `server.port: ${PORT:8080}`, `server.address` 0.0.0.0, health em `/actuator/health` (sem detalhes, coberto por teste).
- [x] Em `application-prod.yaml`, mapear explicitamente `app.frontend-url` e a lista `app.security.allowed-origins` para a mesma variável proposta `PUBLIC_ORIGIN`. Usar a origem HTTPS exata do Worker, sem barra final. Preservar cookies seguros, 2FA administrativo obrigatório, Swagger desativado e simuladores desligados. **Feito:** `app.frontend-url` e `allowed-origins` vêm de `PUBLIC_ORIGIN` (sem padrão: a subida falha se faltar). Cookie seguro, 2FA admin, Swagger e simuladores desligados. Teste `ProdProfileTests` sobe o perfil `prod` com variáveis simuladas e confere tudo, inclusive `Set-Cookie` com `HttpOnly; Secure; SameSite=Strict; Path=/api/auth`.
- [x] Revisar `config/AdminBootstrap.java`. Hoje, sem senha inicial, ele pode gerar uma e imprimi-la no log. Em ambiente remoto, se ainda não existir admin, exigir credenciais explícitas e falhar com mensagem sem valores. Confirmar que reiniciar o serviço preserva o admin existente. **Feito:** fora do perfil `dev` não gera nem imprime senha; sem admin, `ADMIN_EMAIL` (diferente do padrão local) e `ADMIN_PASSWORD` são obrigatórios e a mensagem de falha não traz valores. Teste: falha sem credenciais, cria com credenciais e reinício sem elas preserva o único admin.
- [x] Proteger o endereço direto do Render. Na homologação, usar um segredo compartilhado `ORIGIN_SECRET` em um cabeçalho interno substituído pelo Worker e validado pela API em `/api/*`. Excluir a verificação de saúde e preservar a autenticação normal. Validar apenas no ambiente remoto. Garantir que o cabeçalho nunca chegue à resposta, aos logs ou a outro destino. **Feito:** `OriginGuardFilter`: `X-Origin-Auth` comparado em tempo constante com `ORIGIN_SECRET`; `/actuator/health` fica aberto; 403 sem detalhes; segredo obrigatório (32+ caracteres) no perfil `prod`; nunca devolvido nem registrado. Testes em `RemoteEnvironmentTests` e `ProdProfileTests`. **Validação no ambiente remoto: pendente.**
- [x] Revisar `common/RateLimitFilter.java`, `ClientInfo.java` e `RequestLogFilter.java`. Hoje usam `getRemoteAddr()`. Testar dois clientes distintos atrás do proxy. Só aceitar o IP encaminhado por uma origem autenticada e sobrescrever no Worker cabeçalhos enviados pelo cliente. **Feito:** `ClientIp` usa `X-Client-IP` somente quando a origem passou no filtro de segredo; `RateLimitFilter`, `ClientInfo` (auditoria) e `RequestLogFilter` passam a usar esse IP. O Worker remove cabeçalhos forjados e grava `cf-connecting-ip`. Teste: dois IPs distintos têm cotas separadas e o cabeçalho forjado sem segredo recebe 403.

### 2.2. Fotos dos produtos

- [x] Extrair a persistência de `catalog/AdminCatalogController.java` para uma interface de armazenamento. Manter disco no desenvolvimento e adaptar `config/WebConfig.java` para servir arquivos locais somente nesse modo. **Feito:** interface `ProductImageStorage` com `LocalProductImageStorage` (padrão local) e `R2ProductImageStorage` (`app.storage.type=r2`). `WebConfig` só serve `/uploads` do disco no modo local.
- [x] Implementar escrita no R2 via [API compatível com S3](https://developers.cloudflare.com/r2/get-started/s3/). Usar bucket privado, região `auto` e credencial restrita ao bucket de homologação. Manter validação pelo conteúdo, limite de 2 MB, formatos PNG, JPEG e WebP, nomes UUID e tipo MIME correto. **Feito:** cliente S3 sobre `HttpClient` com assinatura SigV4 própria (sem o SDK da AWS, mais leve para 512 MB), região `auto`, endpoint `https` obrigatório. Assinatura conferida com o vetor oficial da documentação do S3. Limite 2 MB, PNG/JPEG/WebP pelo conteúdo, nomes UUID. **Gravação real no R2: pendente (precisa do bucket).**
- [x] Gravar o objeto como `products/<uuid>.<ext>` e manter no banco a URL relativa `/uploads/products/<uuid>.<ext>`. Confirmar a nova gravação e a transação no banco antes de excluir a imagem anterior. Tratar falha no banco sem perder a imagem antiga. Testar falha do R2. **Feito:** a foto nova é gravada antes; a antiga só é apagada após o commit; se o banco falhar, a nova é removida e a antiga permanece; se o armazenamento falhar, responde 503 e mantém a antiga. Os três cenários têm teste (`ProductImageUploadTests`, com falha do banco simulada por gatilho).
- [x] As imagens que já ficam em `public/` no app continuam no build estático. Só transferir uploads locais existentes se o proprietário solicitar. Conferir chaves, tamanhos e referências antes de remover qualquer cópia. **Feito:** as imagens de `public/` seguem no build estático. Nenhum upload local foi transferido (não solicitado).

## 3. Preparar o app e o Worker

- [x] Ler `vite.config.ts`, `src/api/client.ts`, `src/api/sse.ts` e `src/App.tsx`. O proxy do Vite funciona durante `npm run dev`. O build estático precisa do Worker. Manter o proxy local de `/api` e `/uploads` e as chamadas relativas do navegador. **Feito:** proxy do Vite e chamadas relativas mantidos; `npm run dev` inalterado.
- [x] Adicionar Wrangler às dependências de desenvolvimento e atualizar `package-lock.json`. Criar `worker/index.ts` fora de `src/`, com tipagem e teste próprios. O `tsconfig.json` atual não cobre essa pasta. Adicionar verificação do Worker ao processo de build e ignorar `.wrangler/`, `.dev.vars` e variantes locais no Git. **Feito:** `wrangler` 4.176 e `@cloudflare/workers-types` nas devDependencies (lockfile atualizado); `worker/index.ts` com `worker/tsconfig.json` próprio; o `build` agora confere os tipos do Worker; `.wrangler/` e `.dev.vars*` ignorados (exceto `.dev.vars.example`). 16 testes do Worker.
- [x] Criar `wrangler.jsonc`. O exemplo é um ponto de partida. Substituir a data por uma data de compatibilidade suportada no formato AAAA-MM-DD, escolher nomes disponíveis e conferir a [configuração de SPA](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/) e a [prioridade das rotas](https://developers.cloudflare.com/workers/static-assets/routing/worker-script/). **Feito:** `compatibility_date` 2026-12-17 (a do workerd instalado, aceita pelo `wrangler dev`). Nome `3d-project-app` e bucket `aurora-produtos-hml` são sugestões: confirmar disponibilidade na conta. `API_ORIGIN` está com marcador e deve ser preenchido com a URL do Render.

```json
{
  "name": "3d-project-app",
  "main": "worker/index.ts",
  "compatibility_date": "<DATA_VALIDADA>",
  "assets": {
    "directory": "./dist",
    "not_found_handling": "single-page-application",
    "run_worker_first": ["/api", "/api/*", "/uploads", "/uploads/*"]
  },
  "r2_buckets": [
    { "binding": "PRODUCT_IMAGES", "bucket_name": "aurora-produtos-hml" }
  ]
}
```

### Contrato das rotas

| Rota | Implementação e critério de aceite |
|---|---|
| `/api/*` | Encaminhar somente para a origem HTTPS fixa `API_ORIGIN`. Construir a URL a partir da origem validada e atribuir caminho e consulta. Preservar método, corpo, upload multipart, `Authorization`, `Cookie`, `Origin`, `Idempotency-Key` e cabeçalhos necessários. Impedir redirecionamento automático de credenciais para outro host. |
| Respostas da API | Preservar códigos, corpo, todos os `Set-Cookie` e cabeçalhos de erro. Desligar cache de API e autenticação. Responder com erro apropriado se o backend estiver indisponível. Nunca servir o HTML do React em uma rota de API. |
| `/api/admin/events/stream` | Repassar o fluxo SSE sem ler o corpo inteiro. Testar chegada progressiva dos eventos do painel, reconexão e renovação de sessão. |
| `/uploads/products/*` | Permitir leitura pública por GET e HEAD apenas de chaves de fotos válidas via [binding privado do R2](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/). Retornar tipo correto, ETag e 404 para objeto ausente. Bloquear listagem, escrita e caminhos externos. |
| Página e assets | Servir `dist/`. Abrir diretamente e atualizar `/cadastro`, `/produto/1` com ID válido e `/admin/dashboard`. Confirmar carregamento de modelos 3D, fontes e imagens. |

**Validação local do Worker.** Executar `npm run build` e `npx wrangler dev --local` com bucket local e uma API de teste isolada. Manter a exceção para HTTP local restrita aos testes. Testar uma rota React, um 404 de foto, um erro de API e um arquivo estático antes de usar recursos remotos.

**Resultado (21/12/2026): concluído.** `wrangler dev --local` com uma API falsa em `127.0.0.1` e R2 local: `/`, `/cadastro`, `/produto/1` e `/admin/dashboard` devolvem o HTML do React; `/aurora.png` e `/models/manifest.json` saem de `dist/`; foto existente 200 com `image/png` e ETag, ausente 404, `POST` 405, listagem 404; `/api/store/info` e `/api/catalog/products?size=1` retornam JSON; erro 500 e redirecionamento 302 da API passam sem serem seguidos; dois `Set-Cookie` preservados; cabeçalhos `x-origin-auth`, `x-client-ip` e `x-forwarded-for` forjados pelo cliente são substituídos; eventos SSE chegam um a um (primeiro em 41 ms, os seguintes a cada ~400 ms); com a API parada o Worker responde 502 em JSON. O HTTP local só é aceito com `ALLOW_LOCAL_HTTP=true` em `.dev.vars` e apenas para `localhost`/`127.0.0.1`/`[::1]`. Os processos e arquivos de teste foram removidos.

## 4. Provisionar homologação e configurar os ambientes

Usar recursos e segredos separados de produção. Se a conexão do Git iniciar um deploy automático, preparar as variáveis antes de liberar tráfego. O primeiro deploy pode usar uma página de manutenção enquanto o endereço definitivo do Worker é confirmado.

1. **Neon.** *(pendente: depende do proprietário)* Criar um projeto PostgreSQL vazio próximo da região do Render. Usar conexão direta com TLS e URL JDBC para o Flyway e, inicialmente, para o pool pequeno da API. Configurar o tamanho do pool de acordo com os limites. Conferir [conexão com Java](https://neon.com/docs/guides/java). Medir o consumo dos jobs e das verificações de saúde.
2. **R2.** *(pendente: depende do proprietário)* Criar o bucket privado de homologação. Vincular `PRODUCT_IMAGES` ao Worker e gerar acesso S3 restrito para a API. Evitar qualquer permissão de administração da conta.
3. **Cloudflare.** *(pendente: depende do proprietário)* Em Workers & Pages → Create application → GitHub, autorizar somente `3d-project-app`. Definir o nome igual ao de `wrangler.jsonc` e confirmar o endereço `workers.dev`. Usar build `npm run build` e deploy `npx wrangler deploy`. Seguir [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/) e [configuração do build](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/).
4. **Render.** *(pendente: depende do proprietário)* Criar [Web Service](https://render.com/docs/web-services) para `3d-project-api` com [Docker](https://render.com/docs/docker), raiz do repositório e health check em `/actuator/health`. Configurar os valores abaixo, incluindo a URL do Worker. Subir a API e validar migrações e memória antes de conectar o site.
5. **Fechar a conexão.** *(pendente)* Informar ao Worker a origem HTTPS fornecida pelo Render, configurar o segredo compartilhado e publicar novamente. Usar uma branch de homologação enquanto os ajustes estiverem em revisão. Associar `main` ao destino aprovado quando os testes passarem. Isolar ambientes de preview para que nunca apontem para dados de produção.

### Inventário de configuração

Preencher os valores nos painéis de [variáveis do Render](https://render.com/docs/configure-environment-variables) e [segredos da Cloudflare](https://developers.cloudflare.com/workers/configuration/secrets/). Este arquivo lista nomes e finalidades. Nunca registrar os valores reais aqui, em commits, logs, capturas ou no bundle. [Variáveis VITE_ são públicas](https://vite.dev/guide/env-and-mode).

| Destino | Variáveis ou vínculos | Como configurar |
|---|---|---|
| Render | `SPRING_PROFILES_ACTIVE`, `PORT` | Usar `prod` com recursos isolados de homologação. Ler a porta fornecida pelo serviço. |
| Render | `DB_URL`, `DB_USER`, `DB_PASSWORD` | URL JDBC do Neon com TLS, usuário e senha separados. |
| Render | `JWT_SECRET` | Segredo exclusivo gerado por fonte criptograficamente segura, com pelo menos 32 bytes aleatórios. Manter estável entre deploys. |
| Render | `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Conta inicial exclusiva do ambiente. Ativar 2FA com o proprietário e guardar a recuperação em local privado. |
| Render | `MAPBOX_ACCESS_TOKEN` | Se usar mapas, configurar somente token público com restrições de origem e escopo. Validar o comportamento sem mapa. |
| Render | `PAYMENT_WEBHOOK_SECRET` | Manter webhook desligado na homologação inicial. Configurar somente ao integrar um provedor, de acordo com a validação dele. |
| Render • novos | `PUBLIC_ORIGIN`, `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Criar o mapeamento dessas variáveis na API. A origem é a URL do Worker. O endpoint é o endpoint S3 fornecido pelo R2. |
| Worker • novos | `API_ORIGIN`, `PRODUCT_IMAGES` | Origem do Render sem `/api` e binding do bucket de fotos. Disponíveis em tempo de execução. |
| Worker e Render • novo | `ORIGIN_SECRET` | Mesmo valor privado nos dois serviços para autenticar o proxy. Independente do JWT e das senhas. |

**Exemplos sem valores:** `.env.example` na API e `.dev.vars.example` no app (feito).

Documentar exemplos sem valores no repositório apropriado. Conferir os defaults de `application.yaml` e o vínculo de propriedades com testes. Os nomes marcados como novos são propostas de implementação.

## 5. Banco, cadastro e pagamentos

- [ ] **Banco novo.** *(bloqueado: depende do Neon)* Conferir os scripts `V1` a `V6` e posteriores em `src/main/resources/db/migration/`. Deixar o Flyway inicializar o banco vazio e conferir `flyway_schema_history`, catálogo, estoque, gráficos e administrador. Revisar os dados iniciais antes de abrir a loja. Não editar scripts já aplicados.
- [ ] **Dados locais.** *(sem ação: por padrão usar só dados de demonstração; nada foi levado do computador do proprietário)* Por padrão, usar apenas dados de demonstração isolados. As migrações criam estrutura e dados iniciais. Elas não transferem alterações feitas no computador. Se for solicitado levar catálogo ou dados existentes, definir o escopo, fazer backup protegido, ensaiar a restauração em banco separado e reconciliar IDs, sequências, contagens, estoque e referências às fotos. Evitar duplicar os dados iniciais. Não transportar tokens, sessões ou credenciais de desenvolvimento.
- [ ] **E-mail.** *(parcial: cadastro e recuperação bloqueados no servidor e na interface com `SIGNUP_ENABLED=false`, padrão em `prod`; falta integrar o provedor de e-mail e escolher a conta de teste)* `mail/MailService.java` simula o envio. Integrar um provedor com API HTTPS para confirmação de conta e recuperação de senha. O [Render Free restringe portas SMTP](https://render.com/docs/free). Usar caixa de teste controlada e links apontando para `PUBLIC_ORIGIN`. Até a integração, sinalizar a limitação e bloquear cadastro público e recuperação que prometam envio indisponível.
- [ ] **Pagamento.** *(parcial: criação de pedidos bloqueada no servidor, antes de reservar estoque, e checkout/carrinho desativados na interface com `CHECKOUT_ENABLED=false`, padrão em `prod`, testes locais preservados; falta o provedor com sandbox)* `order/SimulatedPaymentGateway.java` é o único gateway encontrado. Desligar `simulated-enabled` impede a aprovação simulada, mas não implementa cobrança real. Bloquear a criação de pedidos de clientes no servidor antes de reservar estoque e desabilitar o checkout na interface enquanto não houver provedor funcional. Preservar os testes locais. Usar sandbox do provedor antes de qualquer pagamento real.
- [ ] **Privacidade e operações.** *(pendente: revisão com o proprietário)* Antes da abertura pública, revisar com o proprietário o aviso de privacidade, o tratamento de dados de clientes, a política de retenção, frete, preços e estoque. Não registrar consentimento inexistente. Confirmar a origem das vendas de balcão se os KPIs precisarem refletir o caixa físico.

## 6. Testes para aceitar a homologação

Registrar data, resultado e evidência sem tokens ou dados pessoais. Marcar dependências externas pendentes como **bloqueadas**.

| Feito | Teste | Resultado exigido |
|---|---|---|
| [ ] | Build local e Docker | Testes do app, Worker e API passam. Imagem inicia com configuração remota de teste em porta alternativa e sem banco embutido. **21/12/2026: testes passam (app 82, API 45, Worker 16 dentro do app); o JAR não inclui o PostgreSQL embutido e o perfil `prod` sobe em teste automatizado. Falta construir e iniciar a imagem (Docker ausente nesta máquina).** |
| [ ] | Saúde e proxy | Render retorna HTTP 200 em `/actuator/health`. Pelo Worker, `/api/store/info` e `/api/catalog/products?size=1` retornam JSON. Acesso direto à API sem a credencial interna é recusado. |
| [ ] | Segurança | Requisições anônimas a `/api/admin/stats/today` são bloqueadas. Admin exige 2FA. Sem segredos em Git, bundle, erros ou logs. |
| [ ] | Sessão | Login, recarga, renovação e logout funcionam no endereço HTTPS. Cookie com `HttpOnly`, `Secure`, `SameSite=Strict` e caminho `/api/auth`. |
| [ ] | Interface | Testar desktop e celular. Conferir links diretos, loja 3D, painel, gráficos, mapas e atualização dos eventos sem recarregar a página. |
| [ ] | Persistência | Alterar um produto de teste e enviar uma imagem válida. Publicar outra versão da API e confirmar dados e foto. Recusar formato inválido e arquivo acima de 2 MB. |
| [ ] | Cadastro e pedidos | Confirmar bloqueios previstos ou validar e-mail de teste, pagamento sandbox, webhook duplicado sem cobrança dupla, expiração e devolução do estoque. |
| [ ] | Reinício | Observar a primeira chamada após suspensão, o comportamento da interface e a retomada da expiração de pedidos. Verificar limites dos planos e consumo de memória. |
| [ ] | Automação | Publicar uma alteração inofensiva autorizada em homologação e conferir que cada GitHub atualiza apenas o serviço correspondente. Verificar hashes publicados. |

## 7. Publicação definitiva e reversão

**Pode demonstrar** quando o ambiente de homologação estiver isolado, os testes essenciais passarem e as funções incompletas estiverem bloqueadas. **Pode receber clientes** somente após validar os serviços reais, o funcionamento contínuo da API, backups restauráveis, domínio e HTTPS, origem permitida, mapas, links de e-mail e webhooks de produção. Usar banco, bucket, chaves e credenciais próprios de produção.

1. Registrar os hashes e versões estáveis dos dois serviços e a versão do banco. Fazer backup antes de uma mudança de esquema. Preferir migrações compatíveis com a versão anterior da API.
2. Publicar primeiro a API compatível e depois o app. Conferir saúde, autenticação, catálogo e erros. Em falha, interromper novas operações afetadas e voltar o app e a API às versões compatíveis registradas.
3. Um rollback de código não desfaz migrações nem restaura imagens. Corrigir o banco com migração posterior ou ensaiar restauração isolada e reconciliar pedidos novos. Nunca apagar o banco de produção para tentar novamente. Se houver exposição de segredo, revogar e substituir a credencial afetada.

## Registro para a próxima sessão

| Item | Resultado a preencher pela IA executora |
|---|---|
| Data, ambiente e responsável | 21/12/2026 · preparação local concluída (etapas 1 a 3) · executado pela IA, com o proprietário na etapa 4 |
| Commits do app e da API | Base: app `dd2ed23`, API `252a80c`. Alterações em worktrees `Documents\_deploy\app` e `\api`, branch `deploy/homologacao`, **ainda sem commit nem push** (aguardando aprovação do proprietário) |
| URL pública de homologação e saúde da API | Pendente (sem serviços remotos ainda) |
| Versão do Flyway e verificação de fotos | Local: 6 migrações validadas em banco vazio nos testes (V1 a V6). Remoto e fotos no R2: pendente |
| Testes executados, falhas e bloqueios | Passam: API 45 (31 + 14 novos), app 82 (66 + 16 do Worker), typecheck e build, teste local do Worker (acima). Sem falhas preexistentes. Bloqueios: Docker não instalado localmente; contas Neon, Render e R2; login do proprietário na Cloudflare |
| Custos previstos e limitações aceitas | Todos os serviços previstos no plano gratuito. Limitações: Render Free suspende após 15 min (primeira chamada ~1 min, expiração de pedidos pausada), 512 MB de memória (medir), `/actuator/health` consulta o banco e pode manter o Neon acordado (medir consumo); cadastro público e checkout desligados; e-mail e pagamento reais não integrados |
| Última versão estável e recuperação validada | Pendente (ainda não há deploy). Para voltar ao estado anterior no repositório basta não mesclar `deploy/homologacao` |
| Próxima ação do proprietário | Ver a mensagem de entrega: aprovar commit/push das branches, criar projeto no Neon, bucket no R2 e serviço no Render, e autorizar o repositório do app na Cloudflare |
