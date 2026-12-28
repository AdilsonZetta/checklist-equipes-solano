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
