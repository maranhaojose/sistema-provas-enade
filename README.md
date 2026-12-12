# SimulaENADE — Plataforma de Provas e Simulados do ENADE

> **Acesso em Produção:**
> - **Plataforma (Frontend):** https://sistema-provas-enade-ydfg.vercel.app
> - **API (Backend):** https://sistema-provas-enade-api.vercel.app ([Health Check](https://sistema-provas-enade-api.vercel.app/health))

Plataforma completa de simulados e resolução de questões para o **ENADE** (Exame Nacional de Desempenho dos Estudantes). O ecossistema é composto por:

1. **Frontend SPA:** Interface moderna e acessível em **React 18 + Vite + TypeScript + Tailwind CSS**.
2. **Backend API:** Serviço REST em **Node.js + Fastify + Prisma ORM + PostgreSQL**.
3. **Módulo Extrator (Parser):** Pipeline em **Python 3.12** utilizando **PyMuPDF** e **pdfplumber** para extração de questões e metadados diretamente dos PDFs oficiais das provas do ENADE.

---

## Arquitetura do Repositório

```
.
├── backend/                       # Backend REST (Node.js + TypeScript + Fastify + Prisma)
│   ├── prisma/
│   │   ├── schema.prisma          # Modelos (User, perfis, Exam, Question, histórico)
│   │   ├── migrations/            # Migration inicial e migration corretiva de histórico
│   │   └── seed.ts                # Contas fixture (guarda de ambiente obrigatória)
│   ├── src/
│   │   ├── controllers/           # Controllers de health check e questões
│   │   ├── routes/                # Definição e registro de rotas (/health, /api/questions)
│   │   ├── lib/                   # Singleton do Prisma Client
│   │   ├── app.ts                 # Configuração do Fastify, CORS e middlewares
│   │   └── server.ts              # Ponto de entrada com graceful shutdown
│   ├── package.json
│   └── tsconfig.json
│
├── pdf-parser/                    # Módulo Python para extração de provas em PDF
│   ├── requirements.txt           # Dependências (pymupdf, pdfplumber)
│   ├── test_pdf_reader.py         # Script de extração e validação de arquivos PDF
│   └── .venv/                     # Ambiente virtual Python isolado (ignorado pelo Git)
│
├── src/                           # Frontend React SPA
│   ├── components/                # Componentes visuais do simulado (Header, QuestionCard, etc.)
│   ├── hooks/                     # useSimulado (regras de negócio do simulado)
│   ├── types/                     # Tipos e contratos de domínio
│   └── data/                      # Dados mockados do simulador
│
├── index.html
├── package.json                   # Dependências do Frontend
├── tailwind.config.js
└── README.md
```

---

## Como Rodar

### 1. Frontend (React + Vite)

```bash
# Na raiz do projeto:
npm install
npm run dev
```

Acesse `http://localhost:5173`.

Outros comandos:

```bash
npm run build      # Type-check + build de produção
npm run preview    # Serve o build de produção localmente
npm run typecheck  # Apenas checagem estática de tipos
```

---

### 2. Backend (Fastify + Prisma + PostgreSQL)

```bash
# Na raiz do projeto, suba o PostgreSQL do docker-compose:
cp .env.example .env      # ajuste as credenciais locais
docker compose up -d db

cd backend
npm install
cp .env.example .env      # DATABASE_URL localhost, NODE_ENV=development
npx prisma migrate deploy # Cria o schema e aplica a migration de retenção de histórico
npm run prisma:generate   # Gera o Prisma Client
npm run dev               # Inicia o servidor com hot-reload (tsx) na porta 3333
```

Acesse:

- **Health Check:** `http://localhost:3333/health`
- **Listar Questões:** `http://localhost:3333/api/questions`

Outros comandos do backend:

```bash
npm run build             # Compila TypeScript para dist/ com tsup
npm start                 # Roda a versão de produção (dist/server.mjs)
npm run typecheck         # Validação estática de tipos do servidor
npm run typecheck:scripts # Validação de seeds e testes
npm test                  # Testes (requer TEST_DATABASE_URL, ver runbook)
```

#### Seeds de contas (somente ambiente local autorizado)

```bash
NODE_ENV=development ALLOW_DEV_SEED=true npm run prisma:seed
NODE_ENV=development ALLOW_DEV_SEED=true npm run prisma:seed:test
```

As guardas exigem `NODE_ENV=development|test`, `ALLOW_DEV_SEED=true` e host de
banco local. As três contas fixture são criadas de forma atômica; se existirem,
credenciais não são rotacionadas. Senhas geradas ficam apenas em
`backend/prisma/.dev-seed-credentials.json` (`0600`, ignorado pelo Git).
Nunca execute seeds em banco compartilhado. Detalhes em
[`docs/runbook-cutover-postgresql.md`](docs/runbook-cutover-postgresql.md).

#### Histórico e remoção de catálogo

`Exam` e `Question` usam remoção lógica (`deletedAt`) e não aparecem nas
consultas após arquivamento. Respostas de tentativas são histórico: foreign keys
de `StudentAnswer`, `Attempt` e perfis usam `RESTRICT`, impedindo hard delete que
apague esse histórico. A política e os testes estão descritos no runbook acima.

#### Endpoints da API

| Método | Rota                  | Descrição                                                                                   |
| ------ | --------------------- | ------------------------------------------------------------------------------------------- |
| `GET`  | `/health`             | Status da API e probe de conectividade com o banco                                          |
| `GET`  | `/api/questions`      | Lista questões com suporte a paginação (`limit`, `offset`) e filtros (`area`, `difficulty`) |
| `GET`  | `/api/questions/:id`  | Retorna uma questão específica com suas alternativas e prova                                |
| `POST` | `/api/questions/seed` | Popula o banco com questões iniciais de exemplo (caso esteja vazio)                         |

---

## Deploy na Vercel

O repositório é publicado como **dois projetos independentes** na Vercel: o
frontend na raiz e a API no diretório `backend`.

### Frontend (Root Directory: `.`)

- Framework: **Vite** (já configurado em `vercel.json`)
- Build Command: `npm run build`
- Output Directory: `dist`
- Variável de ambiente obrigatória:
  - `VITE_API_URL=https://<projeto-backend>.vercel.app/api`

Se `VITE_API_URL` não for definida, o build usa o fallback
`https://sistema-provas-enade-api.vercel.app/api`. Defina a variável caso o projeto da API
tenha outro domínio.

### Backend (Root Directory: `backend`)

- Node.js: **24.x**
- Build Command (definido em `backend/vercel.json`):
  `npx prisma generate && npm run build`
- Function: `api/index.mjs` (Fastify), com `dist/**` incluído no bundle
- Variáveis de ambiente obrigatórias:
  - `DATABASE_URL` — PostgreSQL acessível pela Vercel. Para Neon/Supabase, use a
    URL **pooler** e acrescente `?pgbouncer=true&connect_timeout=15` (o pooler
    evita esgotar conexões em ambiente serverless)
  - `JWT_SECRET` — chave forte, diferente da usada em desenvolvimento
  - `JWT_EXPIRES_IN` — opcional (padrão `7d`)
  - `CORS_ORIGIN` — ex.: `https://sistema-provas-enade-ydfg.vercel.app`

> Antes do primeiro deploy (ou sempre que houver uma migration nova), aplique as
> migrations no banco de produção com
> `DATABASE_URL="<url-de-producao>" npm run prisma:migrate:deploy` a partir de
> `backend/`. Use uma conexão direta do banco (não o pooler) para esse comando.

---

### 3. Extrator de PDF (Python)

O módulo utiliza **PyMuPDF** como motor primário de alta performance e **pdfplumber** como motor secundário para análise de tabelas.

```bash
cd pdf-parser

# Criar e ativar o ambiente virtual (se ainda não existir):
python3 -m venv .venv
source .venv/bin/activate

# Instalar dependências:
pip install -r requirements.txt

# Executar teste automatizado de leitura:
python test_pdf_reader.py

# Ou testar com um arquivo PDF específico:
python test_pdf_reader.py /caminho/para/prova_enade.pdf
```

---

## Regras de Negócio do Simulado (Frontend)

| Regra                                                                              | Onde vive                                                               |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| Selecionar alternativa A–E (sem confirmar)                                         | `useSimulado.selectAlternative`                                         |
| “Responder Questão” desabilitado sem seleção                                       | `QuestionCard` (`disabled={selection === null}`)                        |
| Bloqueio das alternativas após confirmar                                           | `selectAlternative` ignora questões confirmadas + `disabled` nos botões |
| Acerto: destaque verde + banner de sucesso                                         | `FeedbackBanner` (`isCorrect`)                                          |
| Erro: alternativa marcada em vermelho, correta revelada em verde, banner de alerta | `QuestionCard.resolveState` + `FeedbackBanner`                          |
| Resolução comentada sempre após confirmar                                          | `FeedbackBanner`                                                        |
| Navegação anterior/próxima e por salto na grade                                    | `goToPrevious`, `goToNext`, `goToQuestion`                              |
| Status da questão na grade (atual/acertou/errou/não respondida)                    | `getStatus`                                                             |
| Progresso e acertos em tempo real no header                                        | `stats` derivado de `answers`                                           |
| “Ver desempenho final” liberado só ao responder tudo                               | `stats.isFinished`                                                      |
| Reiniciar simulado                                                                 | `restart()`                                                             |

---

## Design e Acessibilidade

- **Paleta:** Base `slate` (neutros), primária `brand` (índigo `#4f46e5`), semânticas `emerald` (acerto) e `rose` (erro); dificuldade em `emerald`/`amber`/`rose`.
- **Tipografia:** Inter para interface, JetBrains Mono para blocos de código.
- **Layout:** Grid `300px | 1fr` em telas `lg+`, responsivo e recolhível no mobile.
- **Acessibilidade:** Navegação por teclado com `focus-visible`, `aria-pressed`, `aria-current="step"`, `role="progressbar"`, `role="dialog"` e suporte a `prefers-reduced-motion`.
