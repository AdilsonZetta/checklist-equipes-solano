-- Horário de liberação ("Disponível a partir das"): a tarefa só pode ser marcada
-- a partir desse horário (hora de Brasília) no dia do checklist. Dias anteriores continuam liberados.
alter table public.chk_templates add column if not exists available_from time;
alter table public.chk_template_items add column if not exists available_from time;
alter table public.chk_runs add column if not exists available_from time;
alter table public.chk_run_items add column if not exists available_from time;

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
    if new.status <> 'pending' then
      if v_date > (timezone('America/Sao_Paulo', now()))::date then
        raise exception 'Não é possível concluir itens de um checklist futuro.';
      end if;
      if v_date = (timezone('America/Sao_Paulo', now()))::date and old.available_from is not null
         and (timezone('America/Sao_Paulo', now()))::time < old.available_from then
        raise exception '%', 'Esta tarefa só fica disponível para marcação a partir das ' || to_char(old.available_from, 'HH24:MI') || '.';
      end if;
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
      select tp.id, tp.team_id, tp.title, tp.shift, tp.due_time, tp.available_from from public.chk_templates tp
      join public.chk_teams tm on tm.id = tp.team_id
      where tp.active and tm.active and tp.start_date <= v_day
        and (tp.end_date is null or v_day <= tp.end_date)
        and (v_admin or exists (select 1 from public.chk_team_members m
                                where m.team_id = tp.team_id and m.user_id = v_uid))
        and exists (select 1 from public.chk_template_items i
                    where i.template_id = tp.id and chk_private.item_is_due(tp, i, v_day))
    loop
      v_run := null;
      insert into public.chk_runs(template_id, team_id, run_date, title, shift, due_time, available_from)
      values (t.id, t.team_id, v_day, t.title, t.shift, t.due_time, t.available_from)
      on conflict (template_id, run_date) do nothing
      returning id into v_run;
      if v_run is not null then
        insert into public.chk_run_items(run_id, template_item_id, position, title, description, required,
          requires_note, priority, due_time, instructions, assigned_to, available_from)
        select v_run, i.id, i.position, i.title, i.description, i.required, i.requires_note,
               i.priority, i.due_time, i.instructions, i.assigned_to, coalesce(i.available_from, tp.available_from)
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


create or replace function chk_private.sync_today_run(p_template uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_today date := chk_private.today_br();
  v_tpl public.chk_templates;
  v_run uuid; v_added int := 0; v_updated int := 0; v_removed int := 0; v_created boolean := false; v_left int;
begin
  select * into v_tpl from public.chk_templates where id = p_template;
  if v_tpl.id is null then raise exception 'Modelo não encontrado.'; end if;
  if not chk_private.can_manage_team(v_tpl.team_id) then
    raise exception 'Apenas administradores ou líderes da equipe podem atualizar o checklist.';
  end if;

  select id into v_run from public.chk_runs where template_id = p_template and run_date = v_today;

  if v_run is null then
    if not v_tpl.active or not exists (select 1 from public.chk_teams t where t.id = v_tpl.team_id and t.active)
       or not exists (select 1 from public.chk_template_items i where i.template_id = p_template
                      and chk_private.item_is_due(v_tpl, i, v_today)) then
      return jsonb_build_object('run_id', null, 'created', false, 'added', 0, 'updated', 0, 'removed', 0);
    end if;
    insert into public.chk_runs(template_id, team_id, run_date, title, shift, due_time, available_from)
    values (p_template, v_tpl.team_id, v_today, v_tpl.title, v_tpl.shift, v_tpl.due_time, v_tpl.available_from)
    on conflict (template_id, run_date) do nothing returning id into v_run;
    if v_run is null then
      select id into v_run from public.chk_runs where template_id = p_template and run_date = v_today;
    else
      v_created := true;
    end if;
  end if;

  update public.chk_runs set title = v_tpl.title, shift = v_tpl.shift, due_time = v_tpl.due_time, available_from = v_tpl.available_from where id = v_run;

  -- Remove pendentes que não fazem mais parte do dia (sem observação e sem trilha de auditoria).
  with gone as (
    delete from public.chk_run_items ri
    where ri.run_id = v_run and ri.status = 'pending' and ri.note is null
      and not exists (select 1 from public.chk_run_item_log l where l.run_item_id = ri.id)
      and not exists (select 1 from public.chk_template_items i
                      where i.id = ri.template_item_id and i.template_id = p_template
                        and chk_private.item_is_due(v_tpl, i, v_today))
    returning 1)
  select count(*) into v_removed from gone;

  -- Atualiza pendentes (as já marcadas só mudam de posição).
  with upd as (
    update public.chk_run_items ri set
      position = i.position,
      title = case when ri.status = 'pending' then i.title else ri.title end,
      description = case when ri.status = 'pending' then i.description else ri.description end,
      required = case when ri.status = 'pending' then i.required else ri.required end,
      requires_note = case when ri.status = 'pending' then i.requires_note else ri.requires_note end,
      priority = case when ri.status = 'pending' then i.priority else ri.priority end,
      due_time = case when ri.status = 'pending' then i.due_time else ri.due_time end,
      instructions = case when ri.status = 'pending' then i.instructions else ri.instructions end,
      assigned_to = case when ri.status = 'pending' then i.assigned_to else ri.assigned_to end,
      available_from = case when ri.status = 'pending' then coalesce(i.available_from, v_tpl.available_from) else ri.available_from end
    from public.chk_template_items i
    where ri.run_id = v_run and ri.template_item_id = i.id and i.template_id = p_template
      and chk_private.item_is_due(v_tpl, i, v_today)
      and (ri.position, ri.title, ri.description, ri.required, ri.requires_note, ri.priority, ri.due_time, ri.instructions, ri.assigned_to, ri.available_from)
          is distinct from (i.position, i.title, i.description, i.required, i.requires_note, i.priority, i.due_time, i.instructions, i.assigned_to, coalesce(i.available_from, v_tpl.available_from))
    returning 1)
  select count(*) into v_updated from upd;

  -- Insere tarefas novas do dia.
  with ins as (
    insert into public.chk_run_items(run_id, template_item_id, position, title, description, required,
      requires_note, priority, due_time, instructions, assigned_to, available_from)
    select v_run, i.id, i.position, i.title, i.description, i.required, i.requires_note,
           i.priority, i.due_time, i.instructions, i.assigned_to, coalesce(i.available_from, v_tpl.available_from)
    from public.chk_template_items i
    where i.template_id = p_template and chk_private.item_is_due(v_tpl, i, v_today)
      and not exists (select 1 from public.chk_run_items ri where ri.run_id = v_run and ri.template_item_id = i.id)
    on conflict (run_id, template_item_id) do nothing
    returning 1)
  select count(*) into v_added from ins;

  select count(*) into v_left from public.chk_run_items where run_id = v_run;
  if v_left = 0 then
    delete from public.chk_runs where id = v_run;
    return jsonb_build_object('run_id', null, 'created', false, 'added', 0, 'updated', 0, 'removed', v_removed);
  end if;
  perform chk_private.refresh_run(v_run);
  return jsonb_build_object('run_id', v_run, 'created', v_created, 'added', v_added, 'updated', v_updated, 'removed', v_removed);
end $$;

