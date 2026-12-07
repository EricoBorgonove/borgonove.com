# Borgonove.Tech — Laboratório de Tecnologia, Ensino e Prática

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white)
![Status](https://img.shields.io/badge/Status-Em%20evolu%C3%A7%C3%A3o-06B6D4)
![Licença](https://img.shields.io/badge/Licen%C3%A7a-Uso%20Educacional-0EA5E9)

> Este projeto foi criado para apoiar aulas, prática guiada e construção de portfólio real.
> A proposta é simples: **aprender fazendo**, com conteúdo técnico aplicado ao mercado.

---

## O que você encontra aqui

- Página institucional da Borgonove.Tech
- Seção de **Disciplinas** com trilhas de estudo
- Disciplina de **Algoritmos** com listas extensas de exercícios
- Disciplina de **Git e GitHub** (do zero ao push/pull)
- Área de **Utilidades** com ferramentas práticas
- Modo claro/escuro
- Layout responsivo (desktop + mobile)

---

## Para alunos: como usar este repositório

1. Clone o projeto
2. Rode localmente
3. Navegue pelas disciplinas e utilidades
4. Escolha um tema para praticar
5. Faça suas melhorias e publique seu próprio repositório

Esse fluxo é ideal para treinar:
- versionamento com Git
- organização de projeto front-end
- publicação contínua
- evolução incremental de produto

---

## Stack do projeto

- **React**
- **Vite**
- **React Router**
- **Tailwind CSS**
- JavaScript (ESM)
- **Node + Fastify** (`server/`): serve o site e o `POST /api/contact`, que envia e-mail por SMTP (nodemailer)

---

## Como executar localmente

```bash
npm install
npm run dev
```

Formulário de contato: em outro terminal, suba o servidor Node (porta 3000).
O Vite encaminha `/api/contact` para ele. Sem `TURNSTILE_SECRET` e fora de
produção, a verificação anti-bot é pulada; sem `SMTP_*`, o envio responde `ERRO_ENVIO`.
As variáveis estão documentadas em `.env.example`.

```bash
npm run dev:server
```

Blog e administração ainda são PHP. Para usá-los localmente, em outro terminal:

```bash
npm run dev:api
```

O Vite encaminha o restante de `/api` para `127.0.0.1:8080`. Para blog e administração, copie `public/api/db-config.php.example` para `public/api/db-config.php` e preencha os dados do seu MySQL. O arquivo final com credenciais é ignorado pelo Git. Sem esses dados, a conexão com o banco não funciona; não use credenciais fictícias em produção.

Verificação dos componentes e regressões de interface:

```bash
npm test
npx playwright install chromium
npm run test:browser
```

Os testes de navegador cobrem os cortes mobile da revisão, os temas claro/escuro, validação da calculadora, teclado, foco e fechamento do modal. Não gravam dados no backend.

Build de produção:

```bash
npm run build
npm run preview
```

---

## Rotas principais

Laboratório visual dos componentes compartilhados: `/laboratorio-ui` (catálogo, conteúdo e formulário).

Os padrões de apresentação ficam em `src/components/ui/Patterns.jsx` e `patterns.css`. Execute `npm test` para verificar os contratos dos componentes.

O seletor PT/EN também cobre aulas, exercícios e materiais estáticos. O catálogo inglês fica em `src/locales/en/content.json` e é carregado sob demanda. Para conteúdo novo, use `useContentTranslation` e mantenha comandos, datasets e nomes de arquivos intactos. As orientações completas estão em `docs/idiomas-pt-en.md`.

- `/` — Home
- `/disciplinas` — Lista de disciplinas
- `/disciplinas/algoritmos` — Listas de exercícios de algoritmos
- `/disciplinas/git-github` — Trilha prática de Git e GitHub
- `/utilidades` — Ferramentas de apoio
- `/contato` — Página de contato

---

## Verificação e deploy

Node 22 em todo lugar (`.nvmrc`, CI e `Dockerfile`).

Antes de enviar:

```bash
npm run lint && npm test && npm run build && npm run test:browser
```

### VPS (Dokploy) — deploy principal

O Dokploy constrói o `Dockerfile` a cada push na `main`. O build da imagem roda
`npm run lint` e `npm test` antes do `vite build`: se algo falhar, a imagem não é
gerada e o container atual continua no ar.

A imagem final roda `node server/index.js` na porta **3000**, como usuário não-root,
com `HEALTHCHECK` em `GET /healthz`. O servidor:

- serve `dist/` (cache longo em `/assets`, `no-cache` no HTML) e os HTML por rota
  gerados por `scripts/generate-seo.mjs`, com fallback de SPA para `index.html`;
- expõe `POST /api/contact`: valida os campos (regras em `shared/contact.js`, as
  mesmas do formulário), confere Origin/Referer, limita por IP 30 requisições e
  5 envios válidos a cada 15 minutos, valida o Cloudflare Turnstile e envia por SMTP autenticado com
  verificação TLS. Remetente `MAIL_FROM`; o e-mail do visitante vai só no Reply-To.
  Nenhum dado do formulário é gravado em log;
- envia cabeçalhos de segurança (CSP liberando `challenges.cloudflare.com` para o Turnstile).

Configuração no Dokploy:

- **Environment**: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`,
  `MAIL_FROM`, `MAIL_TO`, `TURNSTILE_SECRET` (veja `.env.example`).
- **Site key do Turnstile**: vem de `.env.production` (pública, versionada). O build
  falha se ela não chegar ao `dist/`. O build arg `VITE_TURNSTILE_SITE_KEY` é opcional
  e, se não estiver vazio, sobrescreve o arquivo.
- **Domains**: a porta do container é `3000`.
- **Advanced → Volumes**: bind mount do host (ex.: `/srv/borgonove/datasets`) para
  `/app/datasets`, somente leitura. Os datasets de Pandas (~155 MB) não entram na
  imagem; copie-os para a VPS quando mudarem:

  ```bash
  rsync -av --delete public/datasets/ usuario@vps:/srv/borgonove/datasets/
  ```

  Sem o volume, `/datasets` responde 404 e o resto do site funciona normalmente.

Blog e administração (`public/api/blog`, `public/api/admin`) continuam em PHP e
**não rodam nesta imagem**: `/api/*`, exceto o contato, responde 404. Por isso os
links de Blog e Área administrativa ficam escondidos (menu, busca e sitemap) e
`/blog` recebe `noindex`. Para reativar depois da migração, ligue os flags em
`src/config/features.js`.

### GitHub Actions

`.github/workflows/ci.yml` roda lint, testes unitários, build e testes Playwright em
push e pull request. Ele só verifica: não publica nada. O deploy é feito pelo Dokploy.
O antigo deploy para o cPanel HostGator foi desativado, porque os domínios apontam para a VPS.

---

## Estrutura resumida

```text
src/
  components/
  data/
  layout/
  pages/
public/
  .htaccess
.github/workflows/
docs/
```

---

## Boas práticas para contribuição (alunos e colaboradores)

- Commits curtos e objetivos (`feat`, `fix`, `refactor`)
- Evite misturar muitas mudanças no mesmo commit
- Sempre testar localmente antes do push
- Priorize clareza de código e nomes sem ambiguidade

Exemplo de ciclo recomendado:

```bash
git checkout -b feature/minha-melhoria
git add .
git commit -m "feat: adiciona melhoria X"
git push -u origin feature/minha-melhoria
```

---

## Próximos passos sugeridos para estudo

1. Completar a trilha de Git e GitHub
2. Resolver listas de Algoritmos em ordem crescente
3. Criar uma nova utilidade e integrar ao menu
4. Publicar versão própria com deploy automático

---

## Autor

**Erico Borgonove**

- LinkedIn: https://www.linkedin.com/in/ericoborgonove/
- GitHub: https://github.com/EricoBorgonove
- Lattes: http://lattes.cnpq.br/5737380193383374
- YouTube: https://www.youtube.com/@erico.borgonove

---

Se você é aluno: escolha uma melhoria pequena, implemente bem e publique.
Constância + prática real = evolução técnica de verdade.
