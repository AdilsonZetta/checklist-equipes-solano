-- Checklist: configurações por tarefa (recorrência própria, responsável, prioridade,
-- horário, instruções, pausa) + status de execução (concluída / com problema / N/A).
-- Mudança aditiva: só objetos chk_* / chk_private.

-- =========================== MODELOS ===========================
alter table public.chk_templates drop constraint if exists chk_templates_recurrence_check;
alter table public.chk_templates
  add column if not exists year_month smallint,
  add column if not exists once_date date,
  add column if not exists end_date date;
alter table public.chk_templates
  add constraint chk_templates_recurrence_check
    check (recurrence in ('daily','weekdays','weekly_days','weekly','biweekly','monthly','yearly','once')),
  add constraint chk_templates_year_month_check check (year_month between 1 and 12),
  add constraint chk_templates_weekdays_check check (weekdays <@ '{0,1,2,3,4,5,6}'::smallint[]),
  add constraint chk_templates_rule_check check (
    (recurrence not in ('weekly_days','weekly','biweekly') or cardinality(weekdays) > 0)
    and (recurrence not in ('monthly','yearly') or month_day is not null)
    and (recurrence <> 'yearly' or year_month is not null)
    and (recurrence <> 'once' or once_date is not null)),
  add constraint chk_templates_end_check check (end_date is null or end_date >= start_date);

-- =========================== TAREFAS DO MODELO ===========================
alter table public.chk_template_items
  add column if not exists recurrence text not null default 'inherit',
  add column if not exists weekdays smallint[] not null default '{}',
  add column if not exists month_day smallint,
  add column if not exists year_month smallint,
  add column if not exists once_date date,
  add column if not exists start_date date,
  add column if not exists assigned_to uuid[] not null default '{}',
  add column if not exists priority text not null default 'media',
  add column if not exists due_time time,
  add column if not exists instructions text,
  add column if not exists active boolean not null default true,
  add column if not exists updated_at timestamptz not null default now();
alter table public.chk_template_items
  add constraint chk_template_items_recurrence_check
    check (recurrence in ('inherit','daily','weekdays','weekly_days','weekly','biweekly','monthly','yearly','once')),
  add constraint chk_template_items_priority_check check (priority in ('baixa','media','alta','critica')),
  add constraint chk_template_items_month_day_check check (month_day between 1 and 31),
  add constraint chk_template_items_year_month_check check (year_month between 1 and 12),
  add constraint chk_template_items_weekdays_check check (weekdays <@ '{0,1,2,3,4,5,6}'::smallint[]),
  add constraint chk_template_items_instructions_check check (instructions is null or length(instructions) <= 4000),
  add constraint chk_template_items_rule_check check (
    (recurrence not in ('weekly_days','weekly','biweekly') or cardinality(weekdays) > 0)
    and (recurrence not in ('monthly','yearly') or month_day is not null)
    and (recurrence <> 'yearly' or year_month is not null)
    and (recurrence <> 'once' or once_date is not null));
create trigger chk_template_items_touch before update on public.chk_template_items
  for each row execute function chk_private.touch_updated_at();

-- =========================== EXECUÇÕES ===========================
alter table public.chk_runs
  add column if not exists issue_items integer not null default 0,
  add column if not exists na_items integer not null default 0;

alter table public.chk_run_items
  add column if not exists status text not null default 'pending',
  add column if not exists priority text not null default 'media',
  add column if not exists due_time time,
  add column if not exists instructions text,
  add column if not exists assigned_to uuid[] not null default '{}';
update public.chk_run_items set status = 'done' where checked and status = 'pending';
alter table public.chk_run_items
  add constraint chk_run_items_status_check check (status in ('pending','done','issue','na')),
  add constraint chk_run_items_priority_check check (priority in ('baixa','media','alta','critica')),
  add constraint chk_run_items_checked_sync_check check (checked = (status <> 'pending'));
create index if not exists chk_run_items_issue_idx on public.chk_run_items(run_id) where status = 'issue';

alter table public.chk_run_item_log drop constraint if exists chk_run_item_log_action_check;
alter table public.chk_run_item_log add constraint chk_run_item_log_action_check
  check (action in ('concluido','desmarcado','observacao','problema','nao_aplica'));

grant update (checked, note, status) on public.chk_run_items to authenticated;

-- =========================== AGENDAMENTO ===========================
-- Mesma regra do front (src/lib/schedule.ts). Semana começa na segunda para o quinzenal.
create or replace function chk_private.task_is_due(p_rec text, p_weekdays smallint[], p_month_day smallint,
  p_year_month smallint, p_once date, p_anchor date, p_date date)
returns boolean language sql immutable set search_path = '' as $$
  select (p_rec = 'once' or p_date >= coalesce(p_anchor, p_date)) and case p_rec
    when 'daily' then true
    when 'weekdays' then extract(isodow from p_date) between 1 and 5
    when 'weekly_days' then extract(dow from p_date)::smallint = any(p_weekdays)
    when 'weekly' then extract(dow from p_date)::smallint = any(p_weekdays)
    when 'biweekly' then extract(dow from p_date)::smallint = any(p_weekdays)
      and (((p_date - (extract(isodow from p_date)::int - 1))
           - (coalesce(p_anchor, p_date) - (extract(isodow from coalesce(p_anchor, p_date))::int - 1))) / 7) % 2 = 0
    when 'monthly' then extract(day from p_date)::int = least(coalesce(p_month_day, 1)::int,
      extract(day from (date_trunc('month', p_date) + interval '1 month - 1 day'))::int)
    when 'yearly' then extract(month from p_date)::int = coalesce(p_year_month, 1)::int
      and extract(day from p_date)::int = least(coalesce(p_month_day, 1)::int,
      extract(day from (date_trunc('month', p_date) + interval '1 month - 1 day'))::int)
    when 'once' then p_date = p_once
    else false end;
$$;

create or replace function chk_private.item_is_due(p_t public.chk_templates, p_i public.chk_template_items, p_date date)
returns boolean language sql stable set search_path = '' as $$
  select p_i.active and p_t.start_date <= p_date and (p_t.end_date is null or p_date <= p_t.end_date)
    and case when p_i.recurrence = 'inherit'
      then chk_private.task_is_due(p_t.recurrence, p_t.weekdays, p_t.month_day, p_t.year_month, p_t.once_date, p_t.start_date, p_date)
      else chk_private.task_is_due(p_i.recurrence, p_i.weekdays, p_i.month_day, p_i.year_month, p_i.once_date,
             coalesce(p_i.start_date, p_t.start_date), p_date) end;
$$;

-- =========================== PROGRESSO ===========================
create or replace function chk_private.refresh_run(p_run uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t int; d int; rt int; rd int; iss int; na int; v_done boolean;
begin
  select count(*), count(*) filter (where status <> 'pending'),
         count(*) filter (where required), count(*) filter (where required and status <> 'pending'),
         count(*) filter (where status = 'issue'), count(*) filter (where status = 'na')
    into t, d, rt, rd, iss, na
    from public.chk_run_items where run_id = p_run;
  v_done := t > 0 and ((rt > 0 and rd = rt) or (rt = 0 and d = t));
  update public.chk_runs r set
    total_items = t, done_items = d, required_items = rt, required_done = rd,
    issue_items = iss, na_items = na,
    started_at = case when d > 0 then coalesce(r.started_at, now()) else r.started_at end,
    status = case when v_done then 'concluido' when d > 0 then 'em_andamento' else 'pendente' end,
    completed_at = case when v_done then coalesce(r.completed_at, now()) else null end,
    completed_by = case when v_done then coalesce(r.completed_by, (select auth.uid())) else null end
  where r.id = p_run;
end $$;

-- status é a fonte da verdade; "checked" continua funcionando (compatibilidade).
create or replace function chk_private.run_item_before_update() returns trigger
language plpgsql set search_path = '' as $$
declare v_date date; v_team uuid; v_uid uuid := (select auth.uid());
begin
  if new.status is not distinct from old.status and new.checked is distinct from old.checked then
    new.status := case when new.checked then 'done' else 'pending' end;
  end if;
  new.checked := new.status <> 'pending';
  if new.status is distinct from old.status then
    select r.run_date, r.team_id into v_date, v_team from public.chk_runs r where r.id = new.run_id;
    if new.status <> 'pending' and v_date > chk_private.today_br() then
      raise exception 'Não é possível concluir itens de um checklist futuro.';
    end if;
    if cardinality(old.assigned_to) > 0 and not (v_uid = any(old.assigned_to))
       and not chk_private.can_manage_team(v_team) then
      raise exception 'Esta tarefa está atribuída a outra pessoa.';
    end if;
    if new.status <> 'pending' then
      new.checked_at := now();
      new.checked_by := v_uid;
    else
      new.checked_at := null;
      new.checked_by := null;
    end if;
  else
    new.checked_at := old.checked_at;
    new.checked_by := old.checked_by;
  end if;
  if new.status = 'done' and new.requires_note and coalesce(trim(new.note), '') = '' then
    raise exception 'Este item exige uma observação antes de ser concluído.';
  end if;
  if new.status = 'issue' and coalesce(trim(new.note), '') = '' then
    raise exception 'Descreva o problema encontrado (observação obrigatória).';
  end if;
  new.updated_at := now();
  return new;
end $$;

create or replace function chk_private.run_item_after_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    insert into public.chk_run_item_log(run_item_id, run_id, user_id, action, note)
    values (new.id, new.run_id, (select auth.uid()),
            case new.status when 'done' then 'concluido' when 'issue' then 'problema'
                            when 'na' then 'nao_aplica' else 'desmarcado' end, new.note);
    perform chk_private.refresh_run(new.run_id);
  elsif new.note is distinct from old.note then
    insert into public.chk_run_item_log(run_item_id, run_id, user_id, action, note)
    values (new.id, new.run_id, (select auth.uid()), 'observacao', new.note);
  end if;
  return null;
end $$;

-- =========================== GERAÇÃO ===========================
-- Só cria o checklist do dia se houver pelo menos uma tarefa ativa programada para a data,
-- e copia apenas as tarefas daquele dia.
create or replace function chk_private.generate_runs(p_from date, p_to date) returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_admin boolean;
  v_today date := chk_private.today_br();
  v_day date; v_run uuid; n int := 0; t record;
begin
  if v_uid is null or not chk_private.is_active() then return 0; end if;
  v_admin := chk_private.is_admin();
  p_to := least(p_to, v_today);
  p_from := greatest(p_from, v_today - 31);
  if p_from > p_to then return 0; end if;
  for v_day in select generate_series(p_from, p_to, interval '1 day')::date loop
    for t in
      select tp.id, tp.team_id, tp.title, tp.shift, tp.due_time from public.chk_templates tp
      join public.chk_teams tm on tm.id = tp.team_id
      where tp.active and tm.active and tp.start_date <= v_day
        and (tp.end_date is null or v_day <= tp.end_date)
        and (v_admin or exists (select 1 from public.chk_team_members m
                                where m.team_id = tp.team_id and m.user_id = v_uid))
        and exists (select 1 from public.chk_template_items i
                    where i.template_id = tp.id and chk_private.item_is_due(tp, i, v_day))
    loop
      v_run := null;
      insert into public.chk_runs(template_id, team_id, run_date, title, shift, due_time)
      values (t.id, t.team_id, v_day, t.title, t.shift, t.due_time)
      on conflict (template_id, run_date) do nothing
      returning id into v_run;
      if v_run is not null then
        insert into public.chk_run_items(run_id, template_item_id, position, title, description, required,
          requires_note, priority, due_time, instructions, assigned_to)
        select v_run, i.id, i.position, i.title, i.description, i.required, i.requires_note,
               i.priority, i.due_time, i.instructions, i.assigned_to
        from public.chk_template_items i join public.chk_templates tp on tp.id = i.template_id
        where i.template_id = t.id and chk_private.item_is_due(tp, i, v_day)
        order by i.position;
        perform chk_private.refresh_run(v_run);
        n := n + 1;
      end if;
    end loop;
  end loop;
  return n;
end $$;

revoke all on function chk_private.task_is_due(text, smallint[], smallint, smallint, date, date, date),
  chk_private.item_is_due(public.chk_templates, public.chk_template_items, date) from public, anon, authenticated;
