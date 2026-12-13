<div align="center">

# 🎓 SimulaENADE

### Plataforma de Provas, Simulados e Gestão de Questões para o ENADE

[![Acessar Plataforma](https://img.shields.io/badge/Acessar_Sistema-sistema--enade.vercel.app-4f46e5?style=for-the-badge&logo=vercel&logoColor=white)](https://sistema-enade.vercel.app)
[![Status da API](https://img.shields.io/badge/API_Health_Check-Online-10b981?style=for-the-badge&logo=fastapi&logoColor=white)](https://sistema-enade.vercel.app/health)

![React](https://img.shields.io/badge/React_18-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Fastify](https://img.shields.io/badge/Fastify-000000?style=flat-square&logo=fastify&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma_ORM-2D3748?style=flat-square&logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Python](https://img.shields.io/badge/Python_3.12-3776AB?style=flat-square&logo=python&logoColor=white)

<br />

**[🌐 Acessar o Sistema em Produção](https://sistema-enade.vercel.app)** · **[🔑 Credenciais de Teste](#credenciais-de-teste-para-avaliação)** · **[📥 CSV para Teste](#importação-de-questões-via-csv)** · **[🖼️ Telas do Sistema](#telas-do-sistema)** · **[👥 Equipe](#equipe-de-desenvolvimento)** · **[⚙️ Como Rodar Localmente](#como-rodar-o-sistema-localmente)**

</div>

---

## Acesso em Produção

> [!TIP]
> O sistema já está publicado e pronto para uso e avaliação diretamente pelo navegador — não é necessário instalar nada localmente.
>
> - **Plataforma Web (Frontend + API):** [https://sistema-enade.vercel.app](https://sistema-enade.vercel.app)
> - **Verificação de Saúde da API:** [https://sistema-enade.vercel.app/health](https://sistema-enade.vercel.app/health)

---

## Sobre o Sistema

O **SimulaENADE** é uma plataforma web completa voltada à preparação de estudantes e à gestão acadêmica de simulados do **ENADE** (*Exame Nacional de Desempenho dos Estudantes*).

O projeto foi concebido para centralizar todo o ciclo de vida das provas e questões do exame — desde a **extração de provas oficiais em PDF** e **criação/importação de questões por docentes**, passando pela **revisão editorial e moderação administrativa**, até a **resolução interativa de simulados com métricas de desempenho** pelos estudantes.

### Perfis de Acesso e Funcionalidades

| Perfil | O que pode fazer na plataforma |
| :--- | :--- |
| **👨‍🎓 Estudante** | Explorar questões por área de conhecimento ou ano, realizar simulados interativos com navegação livre pela grade de questões, receber correção imediata com resolução comentada, acompanhar histórico de tentativas, visualizar métricas de desempenho e configurar metas semanais de estudo. |
| **👨‍🏫 Professor** | Criar novas questões autorais, editar e acompanhar o status editorial das próprias questões (*Rascunho*, *Em Revisão*, *Aprovada*, *Rejeitada*) e importar questões em lote via arquivo **CSV**. |
| **🛡️ Administrador / Coordenação** | Moderar e aprovar questões submetidas pelos docentes, importar e gerenciar provas oficiais do ENADE a partir de arquivos **PDF** com extração automática, administrar usuários e permissões (RBAC), gerenciar cursos/áreas acadêmicas e auditar ações do sistema. |

---

## Credenciais de Teste para Avaliação

Para testar os diferentes fluxos e permissões da plataforma em **[sistema-enade.vercel.app](https://sistema-enade.vercel.app)**, utilize as contas de demonstração abaixo:

| Perfil | Nome | E-mail de Acesso | Senha | Observação |
| :--- | :--- | :--- | :--- | :--- |
| **Administrador** | Mariana Almeida | `admin.teste@enade.edu.br` | `Teste@2026` | `SUPER_ADMIN` — pode aprovar professores, criar admins, revisar questões e gerenciar provas. |
| **Professor** | Ricardo Nogueira | `prof.teste@enade.edu.br` | `Teste@2026` | Já aceito/verificado — pronto para cadastrar questões e importar os arquivos CSV. |
| **Aluno** | Lucas Ferreira | `aluno.teste@enade.edu.br` | `Teste@2026` | Conta zerada (0 questões respondidas) para testar simulados, feedback e métricas desde o início. |

### Roteiro Rápido de Teste Sugerido

1. Acesse **[https://sistema-enade.vercel.app](https://sistema-enade.vercel.app)** e selecione o portal correspondente ao perfil desejado.
2. No perfil **Estudante**, escolha uma área ou prova no dashboard, responda algumas questões para ver o feedback instantâneo com explicação comentada e confira o painel de **Métricas**.
3. No perfil **Professor**, cadastre uma nova questão (ou importe em lote usando o arquivo CSV da seção abaixo) e acompanhe seu status editorial em **Minhas Questões**.
4. No perfil **Administrador**, acesse a fila de **Revisão de Questões** para aprovar/rejeitar submissões e explore o módulo de **Gerenciar Provas** (incluindo upload e revisão de provas oficiais em PDF).

---

## Importação de Questões via CSV

Para facilitar o teste da importação em lote no perfil **Professor**, disponibilizamos **5 arquivos CSV prontos** (total de **105 questões** de TADS no padrão da plataforma) organizados na pasta **[`docs/csv/`](./docs/csv/)**:

[![Explorar Pasta de CSVs](https://img.shields.io/badge/Pasta_de_CSVs-105_quest%C3%B5es_em_5_arquivos-4f46e5?style=for-the-badge&logo=github&logoColor=white)](./docs/csv/)

> [!NOTE]
> O arquivo de **2021** (`enade_2021_tads_especificas.csv`) **já foi importado no sistema em produção**. Para testar o envio de novas questões via CSV, recomendamos utilizar qualquer um dos demais arquivos (**2026**, **2017**, **2011** ou **2008**).

| Arquivo | Edição / Curso | Questões | Status no Sistema | Ações |
| :--- | :--- | :---: | :--- | :--- |
| [`enade_2026_tads_especificas.csv`](./docs/csv/enade_2026_tads_especificas.csv) | ENADE 2026 — TADS (Componente Específico) | 19 | Disponível para teste | [Visualizar](./docs/csv/enade_2026_tads_especificas.csv) · [Baixar (Raw)](https://raw.githubusercontent.com/maranhaojose/sistema-provas-enade/main/docs/csv/enade_2026_tads_especificas.csv) |
| [`enade_2021_tads_especificas.csv`](./docs/csv/enade_2021_tads_especificas.csv) | ENADE 2021 — TADS (Componente Específico) | 20 | ✅ Já adicionado no sistema | [Visualizar](./docs/csv/enade_2021_tads_especificas.csv) · [Baixar (Raw)](https://raw.githubusercontent.com/maranhaojose/sistema-provas-enade/main/docs/csv/enade_2021_tads_especificas.csv) |
| [`enade_2017_tads_especificas.csv`](./docs/csv/enade_2017_tads_especificas.csv) | ENADE 2017 — TADS (Componente Específico) | 19 | Disponível para teste | [Visualizar](./docs/csv/enade_2017_tads_especificas.csv) · [Baixar (Raw)](https://raw.githubusercontent.com/maranhaojose/sistema-provas-enade/main/docs/csv/enade_2017_tads_especificas.csv) |
| [`enade_2011_tads_especificas.csv`](./docs/csv/enade_2011_tads_especificas.csv) | ENADE 2011 — TADS (Componente Específico) | 24 | Disponível para teste | [Visualizar](./docs/csv/enade_2011_tads_especificas.csv) · [Baixar (Raw)](https://raw.githubusercontent.com/maranhaojose/sistema-provas-enade/main/docs/csv/enade_2011_tads_especificas.csv) |
| [`enade_2008_tads_especificas.csv`](./docs/csv/enade_2008_tads_especificas.csv) | ENADE 2008 — TADS (Componente Específico) | 23 | Disponível para teste | [Visualizar](./docs/csv/enade_2008_tads_especificas.csv) · [Baixar (Raw)](https://raw.githubusercontent.com/maranhaojose/sistema-provas-enade/main/docs/csv/enade_2008_tads_especificas.csv) |

> *(Caso o link **Baixar (Raw)** abra o conteúdo no navegador, pressione `Ctrl+S` para salvar como `.csv`.)*

### Como importar o CSV no sistema

1. Baixe qualquer arquivo `.csv` da pasta [`docs/csv/`](./docs/csv/) acima *(ou clique em **Baixar modelo** dentro da própria tela de importação do sistema)*.
2. Faça login em **[sistema-enade.vercel.app](https://sistema-enade.vercel.app)** usando a conta de **Professor** (com cadastro aprovado pela Administração).
3. No menu lateral, acesse **Minhas Questões** e clique no botão **Importar CSV**.
4. Selecione o arquivo `.csv` baixado e confirme a importação. O sistema valida os campos automaticamente, ignora questões duplicadas e exibe o resumo das questões adicionadas.

<details>
<summary><strong>📄 Estrutura de colunas aceita no CSV</strong></summary>

O importador aceita arquivos UTF-8 separados por vírgula (`,`) ou ponto e vírgula (`;`) com o seguinte cabeçalho:

```csv
exam_title,year,course,number,area,area_slug,difficulty,context_text,support_text,prompt,alt_a,alt_b,alt_c,alt_d,alt_e,correct_letter,explanation
```

- **Colunas obrigatórias:** `exam_title`, `year`, `course`, `number`, `area`, `context_text`, `prompt`, `alt_a`, `alt_b`, `alt_c`, `alt_d`, `alt_e`.
- **Colunas opcionais:** `area_slug` (gerado automaticamente se omitido), `difficulty` (`easy`, `medium` ou `hard`), `support_text`, `correct_letter` (`A`–`E`) e `explanation`.

</details>

---

## Telas do Sistema

### 1. Portal de Acesso e Dashboard do Estudante
| Portal de Login / Seleção de Perfil | Dashboard de Áreas e Simulados |
| :---: | :---: |
| ![Portal de Acesso](https://i.imgur.com/QGBIi8C.png) | ![Dashboard do Estudante](https://i.imgur.com/ngMWAbH.png) |

### 2. Resolução de Simulado e Desempenho
| Tela de Simulado com Feedback Comentado | Modal de Resultados e Métricas |
| :---: | :---: |
| ![Simulado Interativo](https://i.imgur.com/Gdw4xAw.png) | ![Resultados e Métricas](https://i.imgur.com/AMSa4OY.png) |

### 3. Painel Docente e Gestão Administrativa
| Área do Professor (Criação e Importação de Questões) | Área Administrativa (Revisão Editorial e Provas em PDF) |
| :---: | :---: |
| ![Área do Professor](https://i.imgur.com/lGzq67I.png) | ![Painel Administrativo](https://i.imgur.com/i98qzBY.png) |

---

## Equipe de Desenvolvimento

Este sistema foi desenvolvido por:

| Integrante |
| :--- |
| **Francisco Neto** |
| **José Maranhão** |
| **Ruan Anjos** |
| **Willamy Josué** |

---

## Stack Tecnológica

| Camada | Tecnologias |
| :--- | :--- |
| **Frontend (SPA)** | React 18, TypeScript, Vite, Tailwind CSS, React Hook Form, Zod, Lucide React |
| **Backend (API REST)** | Node.js 24, Fastify 5, TypeScript, Prisma ORM, JWT (`@fastify/jwt`), bcryptjs, `unpdf` |
| **Banco de Dados** | PostgreSQL (Docker local / Neon em produção) |
| **Extrator de PDF (Auxiliar)** | Python 3.12, PyMuPDF (`fitz`) e `pdfplumber` |
| **Infraestrutura & Deploy** | Vercel (Frontend + Serverless API no mesmo domínio) e Docker Compose |

---

## Como Rodar o Sistema Localmente

Caso deseje executar o projeto em ambiente de desenvolvimento local, siga os passos abaixo.

### Pré-requisitos

- **Node.js** 20+ (recomendado **24.x**) e **npm**
- **Docker** e **Docker Compose** (para o banco PostgreSQL local)
- **Python 3.12+** *(opcional — apenas para o módulo extrator auxiliar em `pdf-parser/`)*

### 1. Clonar o repositório

```bash
git clone https://github.com/maranhaojose/sistema-provas-enade.git
cd sistema-provas-enade
```

### 2. Subir o Banco de Dados e o Backend (Fastify + Prisma + PostgreSQL)

```bash
# Na raiz do projeto, configure o .env e suba o PostgreSQL via Docker:
cp .env.example .env
docker compose up -d db

# Instale as dependências e configure o backend:
cd backend
npm install
cp .env.example .env       # Ajuste DATABASE_URL apontando para o Postgres local e NODE_ENV=development
npx prisma migrate deploy  # Aplica as migrations do banco
npm run prisma:generate    # Gera o Prisma Client
npm run dev                # Inicia a API com hot-reload na porta 3333
```

Endpoints locais disponíveis:
- **Health Check:** `http://localhost:3333/health`
- **API Base:** `http://localhost:3333/api`

<details>
<summary><strong>Comandos extras do Backend e Seeds locais</strong></summary>

```bash
npm run build              # Compila TypeScript para dist/ com tsup
npm start                  # Executa a versão de produção (dist/server.mjs)
npm run typecheck          # Validação estática de tipos do servidor
npm run typecheck:scripts  # Validação de seeds e testes
npm test                   # Testes automatizados (requer TEST_DATABASE_URL)
```

#### Seeds de contas (somente ambiente local autorizado)

```bash
NODE_ENV=development ALLOW_DEV_SEED=true npm run prisma:seed
NODE_ENV=development ALLOW_DEV_SEED=true npm run prisma:seed:test
```

As guardas de segurança exigem `NODE_ENV=development|test`, `ALLOW_DEV_SEED=true` e host de banco local. As credenciais geradas ficam salvas localmente em `backend/prisma/.dev-seed-credentials.json` (ignorado pelo Git). Mais detalhes em [`docs/runbook-cutover-postgresql.md`](docs/runbook-cutover-postgresql.md).

</details>

### 3. Rodar o Frontend (React + Vite)

Em outro terminal, a partir da **raiz do projeto**:

```bash
npm install
npm run dev
```

Acesse `http://localhost:5173`.

```bash
npm run build      # Build de produção
npm run preview    # Pré-visualização local do build
npm run typecheck  # Checagem estática de tipos TypeScript
```

### 4. Módulo Extrator de PDF em Python *(Opcional)*

```bash
cd pdf-parser

# Criar e ativar o ambiente virtual:
python3 -m venv .venv
source .venv/bin/activate       # No Windows: .venv\Scripts\activate

# Instalar dependências e testar leitura:
pip install -r requirements.txt
python test_pdf_reader.py
```

---

## Detalhes Técnicos e Arquitetura

<details>
<summary><strong>📁 Estrutura do Repositório</strong></summary>

```text
.
├── api/                           # Entrypoint Serverless na Vercel (roteia /api/* e /health)
├── backend/                       # Backend REST (Node.js + TypeScript + Fastify + Prisma)
│   ├── prisma/
│   │   ├── schema.prisma          # Modelos (User, perfis, Exam, Question, Attempt, AuditLog)
│   │   ├── migrations/            # Migrations do PostgreSQL e retenção de histórico
│   │   └── seed.ts                # Seeds fixture com guardas de ambiente
│   └── src/
│       ├── controllers/           # Controllers (auth, profile, academic, admin, exam, question, attempt, moderation)
│       ├── middlewares/           # Autenticação JWT e controle de acesso RBAC
│       ├── routes/                # Registro das rotas da API
│       ├── schemas/               # Validação de entrada com Zod
│       ├── services/              # Extração de PDF, importação CSV, validação de provas e auditoria
│       ├── app.ts                 # Configuração do Fastify, CORS e plugins
│       └── server.ts              # Inicialização do servidor com graceful shutdown
├── docs/                          # Documentação técnica, POP, runbooks e arquivos de apoio
│   └── csv/                       # Arquivos CSV prontos para importação de questões em lote
├── pdf-parser/                    # Módulo Python auxiliar (PyMuPDF + pdfplumber)
├── src/                           # Frontend React SPA
│   ├── components/                # Telas e componentes (Dashboard, Simulado, Professor e Admin)
│   ├── contexts/                  # AuthContext (sessão e controle de perfil)
│   ├── hooks/                     # useSimulado (regras de negócio do simulado)
│   ├── services/                  # Clientes HTTP para comunicação com a API
│   └── types/                     # Contratos e tipos TypeScript de domínio
├── docker-compose.yml             # Banco PostgreSQL local
├── vercel.json                    # Configuração de build e rewrites do projeto único na Vercel
└── README.md
```

</details>

<details>
<summary><strong>🔌 Principais Grupos de Rotas da API</strong></summary>

| Grupo | Prefixo / Rotas Principais | Responsabilidade |
| :--- | :--- | :--- |
| **Saúde** | `GET /health` | Status da API e conectividade com o PostgreSQL |
| **Autenticação** | `/api/auth/*` | Login, cadastro de estudante/professor e sessão atual (`/auth/me`) |
| **Perfil** | `/api/profile/*` | Atualização de dados pessoais, metas semanais e preferências do usuário |
| **Catálogo Acadêmico** | `/api/academic/*` | Consulta e gestão de cursos e áreas de conhecimento |
| **Questões** | `/api/questions/*` | Listagem paginada/filtrada, criação autoral, edição e importação CSV |
| **Tentativas e Métricas** | `/api/attempts/*` | Registro de simulados, histórico de respostas e resumo de desempenho |
| **Provas Oficiais** | `/api/exams/*` | Upload de PDFs oficiais, extração, revisão, validação e publicação de provas |
| **Moderação Editorial** | `/api/moderation/*` | Fila de aprovação/rejeição de questões e gestão de denúncias |
| **Administração** | `/api/admin/*` | Gestão de usuários, verificação de docentes, permissões e logs de auditoria |

> **Integridade de histórico:** `Exam` e `Question` utilizam remoção lógica (`deletedAt`), enquanto chaves estrangeiras de tentativas e respostas utilizam `RESTRICT`, preservando o histórico dos estudantes.

</details>

<details>
<summary><strong>🚀 Deploy na Vercel (Projeto Único)</strong></summary>

O repositório é publicado em **um único projeto na Vercel** (`https://sistema-enade.vercel.app`), servindo Frontend + API no mesmo domínio com PostgreSQL hospedado na **Neon**:

- **Root Directory:** `.` | **Framework:** Vite (`vercel.json`) | **Node.js:** `24.x`
- **Install Command:** `npm install --include=dev && npm --prefix backend install --include=dev`
- **Build Command:** `npm --prefix backend run prisma:generate && npm --prefix backend run build && npm run build`
- **Output Directory:** `dist`
- **Serverless Function:** `api/index.mjs` (roteia `/api/*` e `/health` para `backend/dist/app.mjs`)
- **Variáveis de ambiente obrigatórias:**
  - `DATABASE_URL` — URL **pooler** da Neon com `?sslmode=require&pgbouncer=true&connect_timeout=15`
  - `JWT_SECRET` — chave secreta forte exclusiva de produção
  - `JWT_EXPIRES_IN` — opcional (padrão `7d`)

> Sempre que houver novas migrations, aplique-as no banco de produção usando a conexão **direta** (sem `-pooler`):
> `DATABASE_URL="<url-direta-neon>" npm run prisma:migrate:deploy` a partir de `backend/`.

</details>

<details>
<summary><strong>📐 Regras de Negócio do Simulado, Design e Acessibilidade</strong></summary>

- **Simulado Interativo:** seleção de alternativas A–E com confirmação explícita, bloqueio após confirmação, destaque visual de acerto (verde) e erro (vermelho + gabarito revelado), resolução comentada imediata, navegação livre pela grade lateral, cálculo de progresso em tempo real e resumo final ao concluir todas as questões.
- **Identidade Visual:** base neutra `slate`, primária `indigo` (`#4f46e5`), semânticas `emerald` (acerto) e `rose` (erro), com tipografia **Inter** e **JetBrains Mono**.
- **Acessibilidade:** suporte a navegação por teclado (`focus-visible`), atributos semânticos (`aria-pressed`, `aria-current="step"`, `role="progressbar"`, `role="dialog"`), layout responsivo e respeito a `prefers-reduced-motion`.

</details>
