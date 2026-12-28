-- Sistema de Checklist Operacional — schema isolado com prefixo chk_
-- Projeto Supabase compartilhado: NÃO altera nenhuma tabela existente.

create schema if not exists chk_private;
revoke all on schema chk_private from public;
grant usage on schema chk_private to anon, authenticated;

-- =========================== TABELAS ===========================
create table public.chk_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  email text not null,
  role text not null default 'colaborador' check (role in ('admin','colaborador')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.chk_teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  description text,
  color text not null default '#2563eb',
  active boolean not null default true,
  created_by uuid references public.chk_profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index chk_teams_created_by_idx on public.chk_teams(created_by);

create table public.chk_team_members (
  team_id uuid not null references public.chk_teams(id) on delete cascade,
  user_id uuid not null references public.chk_profiles(id) on delete cascade,
  is_leader boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (team_id, user_id)
);
create index chk_team_members_user_idx on public.chk_team_members(user_id);

create table public.chk_templates (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.chk_teams(id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  description text,
  shift text not null default 'Geral',
  due_time time,
  recurrence text not null default 'daily'
    check (recurrence in ('daily','weekdays','weekly_days','weekly','monthly')),
  weekdays smallint[] not null default '{}',
  month_day smallint check (month_day between 1 and 31),
  start_date date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  active boolean not null default true,
  created_by uuid references public.chk_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index chk_templates_team_idx on public.chk_templates(team_id);
create index chk_templates_created_by_idx on public.chk_templates(created_by);

create table public.chk_template_items (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.chk_templates(id) on delete cascade,
  position integer not null default 0,
  title text not null check (length(trim(title)) > 0),
  description text,
  required boolean not null default true,
  requires_note boolean not null default false,
  created_at timestamptz not null default now()
);
create index chk_template_items_template_idx on public.chk_template_items(template_id, position);

create table public.chk_runs (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.chk_templates(id) on delete cascade,
  team_id uuid not null references public.chk_teams(id) on delete cascade,
  run_date date not null,
  title text not null,
  shift text not null default 'Geral',
  due_time time,
  status text not null default 'pendente' check (status in ('pendente','em_andamento','concluido')),
  total_items integer not null default 0,
  done_items integer not null default 0,
  required_items integer not null default 0,
  required_done integer not null default 0,
  started_at timestamptz,
  completed_at timestamptz,
  completed_by uuid references public.chk_profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (template_id, run_date)
);
create index chk_runs_team_date_idx on public.chk_runs(team_id, run_date);
create index chk_runs_date_idx on public.chk_runs(run_date);
create index chk_runs_completed_by_idx on public.chk_runs(completed_by);

create table public.chk_run_items (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null references public.chk_runs(id) on delete cascade,
  template_item_id uuid references public.chk_template_items(id) on delete set null,
  position integer not null default 0,
  title text not null,
  description text,
  required boolean not null default true,
  requires_note boolean not null default false,
  checked boolean not null default false,
  checked_at timestamptz,
  checked_by uuid references public.chk_profiles(id) on delete set null,
  note text,
  updated_at timestamptz not null default now(),
  unique (run_id, template_item_id)
);
create index chk_run_items_template_item_idx on public.chk_run_items(template_item_id);
create index chk_run_items_checked_by_idx on public.chk_run_items(checked_by);

create table public.chk_run_item_log (
  id bigint generated always as identity primary key,
  run_item_id uuid not null references public.chk_run_items(id) on delete cascade,
  run_id uuid not null references public.chk_runs(id) on delete cascade,
  user_id uuid references public.chk_profiles(id) on delete set null,
  action text not null check (action in ('concluido','desmarcado','observacao')),
  note text,
  created_at timestamptz not null default now()
);
create index chk_run_item_log_item_idx on public.chk_run_item_log(run_item_id);
create index chk_run_item_log_run_idx on public.chk_run_item_log(run_id, created_at);
create index chk_run_item_log_user_idx on public.chk_run_item_log(user_id);

-- =========================== HELPERS (RLS) ===========================
create function chk_private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.chk_profiles p
                 where p.id = (select auth.uid()) and p.role = 'admin' and p.active);
$$;

create function chk_private.is_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.chk_profiles p where p.id = (select auth.uid()) and p.active);
$$;

create function chk_private.is_member(p_team uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.chk_team_members m
                 join public.chk_profiles p on p.id = m.user_id
                 where m.team_id = p_team and m.user_id = (select auth.uid()) and p.active);
$$;

create function chk_private.can_manage_team(p_team uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select chk_private.is_admin() or exists (
    select 1 from public.chk_team_members m join public.chk_profiles p on p.id = m.user_id
    where m.team_id = p_team and m.user_id = (select auth.uid()) and m.is_leader and p.active);
$$;

create function chk_private.shares_team(p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.chk_team_members a
                 join public.chk_team_members b on b.team_id = a.team_id
                 where a.user_id = (select auth.uid()) and b.user_id = p_user);
$$;

create function chk_private.template_team(p_template uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select t.team_id from public.chk_templates t where t.id = p_template;
$$;

create function chk_private.run_team(p_run uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select r.team_id from public.chk_runs r where r.id = p_run;
$$;

create function chk_private.today_br() returns date
language sql stable set search_path = '' as $$
  select (now() at time zone 'America/Sao_Paulo')::date;
$$;

create function chk_private.is_due(p_rec text, p_weekdays smallint[], p_month_day smallint, p_date date)
returns boolean language sql immutable set search_path = '' as $$
  select case p_rec
    when 'daily' then true
    when 'weekdays' then extract(isodow from p_date) between 1 and 5
    when 'weekly_days' then extract(dow from p_date)::smallint = any(p_weekdays)
    when 'weekly' then extract(dow from p_date)::smallint = any(p_weekdays)
    when 'monthly' then extract(day from p_date)::int = least(coalesce(p_month_day,1)::int,
         extract(day from (date_trunc('month', p_date) + interval '1 month - 1 day'))::int)
    else false end;
$$;

-- =========================== TRIGGERS ===========================
create function chk_private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

create trigger chk_profiles_touch before update on public.chk_profiles
  for each row execute function chk_private.touch_updated_at();
create trigger chk_templates_touch before update on public.chk_templates
  for each row execute function chk_private.touch_updated_at();

-- Protege papel/ativo: só admin altera; nunca deixa o sistema sem admin ativo.
create function chk_private.guard_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.email := old.email;
  if not chk_private.is_admin() then
    new.role := old.role;
    new.active := old.active;
  end if;
  if old.role = 'admin' and old.active and (new.role <> 'admin' or not new.active)
     and not exists (select 1 from public.chk_profiles p
                     where p.id <> old.id and p.role = 'admin' and p.active) then
    raise exception 'É preciso manter pelo menos um administrador ativo.';
  end if;
  return new;
end $$;
create trigger chk_profiles_guard before update on public.chk_profiles
  for each row execute function chk_private.guard_profile();

-- Carimbo automático de quem/quando ticou (nunca confia no cliente).
create function chk_private.run_item_before_update() returns trigger
language plpgsql set search_path = '' as $$
declare v_date date;
begin
  if new.checked is distinct from old.checked then
    select r.run_date into v_date from public.chk_runs r where r.id = new.run_id;
    if new.checked and v_date > chk_private.today_br() then
      raise exception 'Não é possível concluir itens de um checklist futuro.';
    end if;
    if new.checked then
      new.checked_at := now();
      new.checked_by := (select auth.uid());
    else
      new.checked_at := null;
      new.checked_by := null;
    end if;
  else
    new.checked_at := old.checked_at;
    new.checked_by := old.checked_by;
  end if;
  if new.checked and new.requires_note and coalesce(trim(new.note), '') = '' then
    raise exception 'Este item exige uma observação antes de ser concluído.';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger chk_run_items_before_update before update on public.chk_run_items
  for each row execute function chk_private.run_item_before_update();

create function chk_private.refresh_run(p_run uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t int; d int; rt int; rd int; v_done boolean;
begin
  select count(*), count(*) filter (where checked),
         count(*) filter (where required), count(*) filter (where required and checked)
    into t, d, rt, rd
    from public.chk_run_items where run_id = p_run;
  v_done := t > 0 and ((rt > 0 and rd = rt) or (rt = 0 and d = t));
  update public.chk_runs r set
    total_items = t, done_items = d, required_items = rt, required_done = rd,
    started_at = case when d > 0 then coalesce(r.started_at, now()) else r.started_at end,
    status = case when v_done then 'concluido' when d > 0 then 'em_andamento' else 'pendente' end,
    completed_at = case when v_done then coalesce(r.completed_at, now()) else null end,
    completed_by = case when v_done then coalesce(r.completed_by, (select auth.uid())) else null end
  where r.id = p_run;
end $$;

-- Trilha de auditoria + recálculo do progresso.
create function chk_private.run_item_after_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.checked is distinct from old.checked then
    insert into public.chk_run_item_log(run_item_id, run_id, user_id, action, note)
    values (new.id, new.run_id, (select auth.uid()),
            case when new.checked then 'concluido' else 'desmarcado' end, new.note);
    perform chk_private.refresh_run(new.run_id);
  elsif new.note is distinct from old.note then
    insert into public.chk_run_item_log(run_item_id, run_id, user_id, action, note)
    values (new.id, new.run_id, (select auth.uid()), 'observacao', new.note);
  end if;
  return null;
end $$;
create trigger chk_run_items_after_update after update on public.chk_run_items
  for each row execute function chk_private.run_item_after_update();

-- =========================== GERAÇÃO DOS CHECKLISTS ===========================
create function chk_private.generate_runs(p_from date, p_to date) returns integer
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
      select tp.* from public.chk_templates tp
      join public.chk_teams tm on tm.id = tp.team_id
      where tp.active and tm.active and tp.start_date <= v_day
        and chk_private.is_due(tp.recurrence, tp.weekdays, tp.month_day, v_day)
        and exists (select 1 from public.chk_template_items i where i.template_id = tp.id)
        and (v_admin or exists (select 1 from public.chk_team_members m
                                where m.team_id = tp.team_id and m.user_id = v_uid))
    loop
      v_run := null;
      insert into public.chk_runs(template_id, team_id, run_date, title, shift, due_time)
      values (t.id, t.team_id, v_day, t.title, t.shift, t.due_time)
      on conflict (template_id, run_date) do nothing
      returning id into v_run;
      if v_run is not null then
        insert into public.chk_run_items(run_id, template_item_id, position, title, description, required, requires_note)
        select v_run, i.id, i.position, i.title, i.description, i.required, i.requires_note
        from public.chk_template_items i where i.template_id = t.id order by i.position;
        perform chk_private.refresh_run(v_run);
        n := n + 1;
      end if;
    end loop;
  end loop;
  return n;
end $$;

-- =========================== CONTAS (sem depender de e-mail) ===========================
create function chk_private.create_auth_user(p_email text, p_password text, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := gen_random_uuid(); v_email text := lower(trim(p_email));
begin
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'E-mail inválido.'; end if;
  if length(coalesce(p_password, '')) < 8 then raise exception 'A senha precisa ter pelo menos 8 caracteres.'; end if;
  if exists (select 1 from auth.users u where lower(u.email) = v_email) then
    raise exception 'Este e-mail já está cadastrado.';
  end if;
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, phone_change, phone_change_token, reauthentication_token)
  values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
    extensions.crypt(p_password, extensions.gen_salt('bf')), now(),
    jsonb_build_object('provider','email','providers',jsonb_build_array('email')),
    jsonb_build_object('full_name', coalesce(p_name,''), 'app', 'checklist'),
    now(), now(), '', '', '', '', '', '', '', '');
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (v_id::text, v_id,
    jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true, 'phone_verified', false),
    'email', now(), now(), now());
  return v_id;
end $$;

create function chk_private.needs_bootstrap() returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.chk_profiles);
$$;

-- Primeiro acesso: só funciona enquanto não existe nenhum perfil. O primeiro vira admin.
create function chk_private.bootstrap_admin(p_email text, p_password text, p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('chk_bootstrap'));
  if exists (select 1 from public.chk_profiles) then
    raise exception 'O sistema já foi configurado. Peça acesso a um administrador.';
  end if;
  v_id := chk_private.create_auth_user(p_email, p_password, p_name);
  insert into public.chk_profiles(id, full_name, email, role)
  values (v_id, coalesce(nullif(trim(p_name),''), split_part(lower(trim(p_email)),'@',1)), lower(trim(p_email)), 'admin');
  return v_id;
end $$;

create function chk_private.admin_create_user(p_email text, p_password text, p_name text,
  p_role text default 'colaborador', p_team uuid default null, p_leader boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not chk_private.is_admin() then raise exception 'Apenas administradores podem criar usuários.'; end if;
  if p_role not in ('admin','colaborador') then raise exception 'Papel inválido.'; end if;
  v_id := chk_private.create_auth_user(p_email, p_password, p_name);
  insert into public.chk_profiles(id, full_name, email, role)
  values (v_id, coalesce(nullif(trim(p_name),''), split_part(lower(trim(p_email)),'@',1)), lower(trim(p_email)), p_role);
  if p_team is not null then
    insert into public.chk_team_members(team_id, user_id, is_leader) values (p_team, v_id, coalesce(p_leader,false));
  end if;
  return v_id;
end $$;

create function chk_private.admin_set_password(p_user uuid, p_password text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not chk_private.is_admin() then raise exception 'Apenas administradores podem redefinir senhas.'; end if;
  if not exists (select 1 from public.chk_profiles where id = p_user) then raise exception 'Usuário não encontrado.'; end if;
  if length(coalesce(p_password,'')) < 8 then raise exception 'A senha precisa ter pelo menos 8 caracteres.'; end if;
  update auth.users set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')), updated_at = now()
  where id = p_user;
end $$;

-- Permissões das funções privadas
revoke all on all functions in schema chk_private from public, anon, authenticated;
grant execute on function chk_private.is_admin(), chk_private.is_active(), chk_private.is_member(uuid),
  chk_private.can_manage_team(uuid), chk_private.shares_team(uuid), chk_private.template_team(uuid),
  chk_private.run_team(uuid), chk_private.today_br(), chk_private.generate_runs(date, date),
  chk_private.admin_create_user(text, text, text, text, uuid, boolean),
  chk_private.admin_set_password(uuid, text) to authenticated;
grant execute on function chk_private.needs_bootstrap(), chk_private.bootstrap_admin(text, text, text) to anon, authenticated;

-- =========================== RPC PÚBLICAS (security invoker) ===========================
create function public.chk_needs_bootstrap() returns boolean
language sql stable security invoker set search_path = '' as $$ select chk_private.needs_bootstrap(); $$;
create function public.chk_bootstrap_admin(p_email text, p_password text, p_name text) returns uuid
language sql security invoker set search_path = '' as $$ select chk_private.bootstrap_admin(p_email, p_password, p_name); $$;
create function public.chk_generate_runs(p_from date, p_to date) returns integer
language sql security invoker set search_path = '' as $$ select chk_private.generate_runs(p_from, p_to); $$;
create function public.chk_admin_create_user(p_email text, p_password text, p_name text,
  p_role text default 'colaborador', p_team uuid default null, p_leader boolean default false) returns uuid
language sql security invoker set search_path = '' as $$
  select chk_private.admin_create_user(p_email, p_password, p_name, p_role, p_team, p_leader); $$;
create function public.chk_admin_set_password(p_user uuid, p_password text) returns void
language sql security invoker set search_path = '' as $$ select chk_private.admin_set_password(p_user, p_password); $$;

revoke all on function public.chk_needs_bootstrap(), public.chk_bootstrap_admin(text,text,text),
  public.chk_generate_runs(date,date), public.chk_admin_create_user(text,text,text,text,uuid,boolean),
  public.chk_admin_set_password(uuid,text) from public, anon, authenticated;
grant execute on function public.chk_needs_bootstrap(), public.chk_bootstrap_admin(text,text,text) to anon, authenticated;
grant execute on function public.chk_generate_runs(date,date), public.chk_admin_create_user(text,text,text,text,uuid,boolean),
  public.chk_admin_set_password(uuid,text) to authenticated;

-- =========================== RLS ===========================
alter table public.chk_profiles enable row level security;
alter table public.chk_teams enable row level security;
alter table public.chk_team_members enable row level security;
alter table public.chk_templates enable row level security;
alter table public.chk_template_items enable row level security;
alter table public.chk_runs enable row level security;
alter table public.chk_run_items enable row level security;
alter table public.chk_run_item_log enable row level security;

revoke all on public.chk_profiles, public.chk_teams, public.chk_team_members, public.chk_templates,
  public.chk_template_items, public.chk_runs, public.chk_run_items, public.chk_run_item_log from anon, authenticated;

grant select on public.chk_profiles to authenticated;
grant update (full_name, role, active) on public.chk_profiles to authenticated;
grant select, insert, update, delete on public.chk_teams, public.chk_team_members,
  public.chk_templates, public.chk_template_items to authenticated;
grant select, delete on public.chk_runs to authenticated;
grant select on public.chk_run_items to authenticated;
grant update (checked, note) on public.chk_run_items to authenticated;
grant select on public.chk_run_item_log to authenticated;

-- chk_profiles
create policy chk_profiles_select on public.chk_profiles for select to authenticated
  using (id = (select auth.uid()) or (select chk_private.is_admin()) or chk_private.shares_team(id));
create policy chk_profiles_update on public.chk_profiles for update to authenticated
  using (id = (select auth.uid()) or (select chk_private.is_admin()))
  with check (id = (select auth.uid()) or (select chk_private.is_admin()));

-- chk_teams
create policy chk_teams_select on public.chk_teams for select to authenticated
  using ((select chk_private.is_admin()) or chk_private.is_member(id));
create policy chk_teams_insert on public.chk_teams for insert to authenticated
  with check ((select chk_private.is_admin()));
create policy chk_teams_update on public.chk_teams for update to authenticated
  using ((select chk_private.is_admin())) with check ((select chk_private.is_admin()));
create policy chk_teams_delete on public.chk_teams for delete to authenticated
  using ((select chk_private.is_admin()));

-- chk_team_members
create policy chk_team_members_select on public.chk_team_members for select to authenticated
  using ((select chk_private.is_admin()) or user_id = (select auth.uid()) or chk_private.is_member(team_id));
create policy chk_team_members_insert on public.chk_team_members for insert to authenticated
  with check ((select chk_private.is_admin()));
create policy chk_team_members_update on public.chk_team_members for update to authenticated
  using ((select chk_private.is_admin())) with check ((select chk_private.is_admin()));
create policy chk_team_members_delete on public.chk_team_members for delete to authenticated
  using ((select chk_private.is_admin()));

-- chk_templates (admin ou líder da equipe gerenciam)
create policy chk_templates_select on public.chk_templates for select to authenticated
  using ((select chk_private.is_admin()) or chk_private.is_member(team_id));
create policy chk_templates_insert on public.chk_templates for insert to authenticated
  with check (chk_private.can_manage_team(team_id));
create policy chk_templates_update on public.chk_templates for update to authenticated
  using (chk_private.can_manage_team(team_id)) with check (chk_private.can_manage_team(team_id));
create policy chk_templates_delete on public.chk_templates for delete to authenticated
  using (chk_private.can_manage_team(team_id));

-- chk_template_items
create policy chk_template_items_select on public.chk_template_items for select to authenticated
  using ((select chk_private.is_admin()) or chk_private.is_member(chk_private.template_team(template_id)));
create policy chk_template_items_insert on public.chk_template_items for insert to authenticated
  with check (chk_private.can_manage_team(chk_private.template_team(template_id)));
create policy chk_template_items_update on public.chk_template_items for update to authenticated
  using (chk_private.can_manage_team(chk_private.template_team(template_id)))
  with check (chk_private.can_manage_team(chk_private.template_team(template_id)));
create policy chk_template_items_delete on public.chk_template_items for delete to authenticated
  using (chk_private.can_manage_team(chk_private.template_team(template_id)));

-- chk_runs (geradas só pela função; leitura por membros; exclusão por admin)
create policy chk_runs_select on public.chk_runs for select to authenticated
  using ((select chk_private.is_admin()) or chk_private.is_member(team_id));
create policy chk_runs_delete on public.chk_runs for delete to authenticated
  using ((select chk_private.is_admin()));

-- chk_run_items (membros da equipe ticam; só colunas checked/note)
create policy chk_run_items_select on public.chk_run_items for select to authenticated
  using ((select chk_private.is_admin()) or chk_private.is_member(chk_private.run_team(run_id)));
create policy chk_run_items_update on public.chk_run_items for update to authenticated
  using ((select chk_private.is_admin()) or chk_private.is_member(chk_private.run_team(run_id)))
  with check ((select chk_private.is_admin()) or chk_private.is_member(chk_private.run_team(run_id)));

-- chk_run_item_log (somente leitura; escrito por trigger)
create policy chk_run_item_log_select on public.chk_run_item_log for select to authenticated
  using ((select chk_private.is_admin()) or chk_private.is_member(chk_private.run_team(run_id)));
