# Checklist Operacional — Equipes

Sistema de checklist diário para equipes (PT-BR, mobile-first): equipes, usuários, modelos de checklist com recorrência, execução com um toque, agenda, painel de conformidade e histórico com trilha de auditoria.

**App:** https://adilsonzetta.github.io/checklist-equipes-solano/

## Primeiro acesso
1. Abra o app. Enquanto não houver nenhum usuário, aparece a tela **"Primeiro acesso"** — a conta criada ali vira **administrador**.
2. Em **Gestão → Equipes** crie as equipes; em **Gestão → Usuários** cadastre os colaboradores (e-mail + senha inicial, papel e equipe); em **Gestão → Modelos** crie os checklists (há sugestões prontas).

> Os usuários são criados pelo administrador (sem depender de e-mail de confirmação). Senha esquecida: o admin redefine em Gestão → Usuários.

## Funcionalidades
- **Hoje**: checklists do dia agrupados por turno, um toque para ticar, carimbo automático de quem/quando, observação por item (pode ser obrigatória), barra de progresso `X/Y — %` e status (Pendente, Em andamento, Concluído, Atrasado).
- **Agenda**: próximos 7/14/31 dias por equipe.
- **Painel (gestor)**: conformidade geral e por equipe, tendência diária, atrasados e itens mais deixados para trás.
- **Histórico**: filtros por data, equipe e status, exportação CSV e trilha de auditoria por checklist.
- **Gestão**: equipes (cor, membros, líderes), usuários (papel admin/colaborador, ativar/desativar, redefinir senha) e modelos (itens ordenados, obrigatório, exige observação, turno, prazo, recorrência Diária / Dias úteis / Dias específicos / Semanal / Mensal, data de início, pausar, duplicar).

## Papéis
- **Admin / Gestor**: tudo.
- **Líder de equipe**: cria/edita modelos da sua equipe e vê o painel dela.
- **Colaborador**: vê e executa os checklists das suas equipes.

## Tecnologia
React + Vite + TypeScript + Tailwind, Supabase (Auth + Postgres com RLS em todas as tabelas `chk_*`), deploy automático no GitHub Pages via GitHub Actions.
O schema está em `supabase/migrations/`. O app usa somente a URL do projeto e a chave **publicável** do Supabase — nenhuma chave secreta fica no repositório.

## Desenvolvimento
```bash
npm ci
npm run dev
npm run build
```

## Configurações por tarefa (v1.1)

- **Recorrência** no checklist e, opcionalmente, em cada tarefa (`Igual ao checklist` por padrão): diária, dias úteis, dias específicos, semanal, quinzenal, mensal (dia do mês), anual (dia + mês) e única (data específica). O checklist do dia só traz as tarefas programadas para aquela data — e não é criado se nenhuma cair no dia.
- **Responsável**: equipe toda (padrão) ou pessoas específicas. Colaboradores veem só as tarefas da equipe sem responsável ou atribuídas a eles; gestores veem tudo com filtro por responsável.
- **Prioridade** (baixa, média, alta, crítica), **horário limite próprio**, **instruções** ("Como fazer"), **ativa/pausada**.
- **Status de execução**: Concluída, Com problema (exige observação), N/A, Pendente. Painel com contador e lista de **não conformidades**; Histórico com filtro "Com problema" e CSV por tarefa.
- Motor de recorrência em `src/lib/schedule.ts` (testes: `npm test`) espelha `chk_private.task_is_due` / `item_is_due` (migração `20261228170000_chk_task_settings.sql`).
