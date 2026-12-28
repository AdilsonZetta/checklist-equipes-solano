-- Sincroniza o checklist de HOJE de um modelo depois de editar as tarefas.
-- Regras: tarefas já marcadas (concluída / problema / N/A) ou com observação ficam intactas;
-- tarefas pendentes são atualizadas; novas tarefas do dia entram; pendentes que saíram
-- do dia (excluídas, pausadas, recorrência mudou) e sem histórico são removidas.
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
    insert into public.chk_runs(template_id, team_id, run_date, title, shift, due_time)
    values (p_template, v_tpl.team_id, v_today, v_tpl.title, v_tpl.shift, v_tpl.due_time)
    on conflict (template_id, run_date) do nothing returning id into v_run;
    if v_run is null then
      select id into v_run from public.chk_runs where template_id = p_template and run_date = v_today;
    else
      v_created := true;
    end if;
  end if;

  update public.chk_runs set title = v_tpl.title, shift = v_tpl.shift, due_time = v_tpl.due_time where id = v_run;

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
      assigned_to = case when ri.status = 'pending' then i.assigned_to else ri.assigned_to end
    from public.chk_template_items i
    where ri.run_id = v_run and ri.template_item_id = i.id and i.template_id = p_template
      and chk_private.item_is_due(v_tpl, i, v_today)
      and (ri.position, ri.title, ri.description, ri.required, ri.requires_note, ri.priority, ri.due_time, ri.instructions, ri.assigned_to)
          is distinct from (i.position, i.title, i.description, i.required, i.requires_note, i.priority, i.due_time, i.instructions, i.assigned_to)
    returning 1)
  select count(*) into v_updated from upd;

  -- Insere tarefas novas do dia.
  with ins as (
    insert into public.chk_run_items(run_id, template_item_id, position, title, description, required,
      requires_note, priority, due_time, instructions, assigned_to)
    select v_run, i.id, i.position, i.title, i.description, i.required, i.requires_note,
           i.priority, i.due_time, i.instructions, i.assigned_to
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

revoke all on function chk_private.sync_today_run(uuid) from public, anon, authenticated;
grant execute on function chk_private.sync_today_run(uuid) to authenticated;

create or replace function public.chk_sync_today_run(p_template uuid) returns jsonb
language sql security invoker set search_path = '' as $$ select chk_private.sync_today_run(p_template); $$;
revoke all on function public.chk_sync_today_run(uuid) from public, anon, authenticated;
grant execute on function public.chk_sync_today_run(uuid) to authenticated;
