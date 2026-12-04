-- =====================================================================
--  PetAgenda — Banco de dados (Supabase / PostgreSQL)
--  Como usar: Supabase > SQL Editor > New query > cole TUDO > Run
--  Pode rodar de novo sem problema (o script é idempotente).
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1) TABELAS
-- ---------------------------------------------------------------------

create table if not exists public.petshops (
  id                      uuid primary key default gen_random_uuid(),
  dono_id                 uuid not null unique references auth.users(id) on delete cascade,
  nome                    text not null,
  slug                    text not null unique check (slug ~ '^[a-z0-9-]{3,40}$'),
  whatsapp                text,
  endereco                text,
  cor                     text not null default '#7c3aed',
  logo_url                text,
  hora_abre               time not null default '08:00',
  hora_fecha              time not null default '18:00',
  dias_funcionamento      int[] not null default '{1,2,3,4,5,6}',  -- 0=domingo ... 6=sábado
  intervalo_min           int not null default 30 check (intervalo_min between 10 and 120),
  atendimentos_simultaneos int not null default 1 check (atendimentos_simultaneos between 1 and 20),
  fuso                    text not null default 'America/Sao_Paulo',
  ativo                   boolean not null default true,     -- você (revendedor) controla
  vence_em                date not null default (current_date + 7), -- você (revendedor) controla
  plano                   text not null default 'teste',
  criado_em               timestamptz not null default now()
);

create table if not exists public.clientes (
  id           uuid primary key default gen_random_uuid(),
  petshop_id   uuid not null references public.petshops(id) on delete cascade,
  nome         text not null,
  telefone     text,
  email        text,
  observacoes  text,
  criado_em    timestamptz not null default now()
);

create table if not exists public.pets (
  id           uuid primary key default gen_random_uuid(),
  petshop_id   uuid not null references public.petshops(id) on delete cascade,
  cliente_id   uuid not null references public.clientes(id) on delete cascade,
  nome         text not null,
  especie      text default 'Cachorro',
  raca         text,
  porte        text check (porte in ('P','M','G') or porte is null),
  nascimento   date,
  observacoes  text,
  criado_em    timestamptz not null default now()
);

create table if not exists public.servicos (
  id           uuid primary key default gen_random_uuid(),
  petshop_id   uuid not null references public.petshops(id) on delete cascade,
  nome         text not null,
  preco        numeric(10,2) not null default 0,
  duracao_min  int not null default 60 check (duracao_min between 10 and 600),
  ativo        boolean not null default true,
  criado_em    timestamptz not null default now()
);

create table if not exists public.agendamentos (
  id               uuid primary key default gen_random_uuid(),
  petshop_id       uuid not null references public.petshops(id) on delete cascade,
  cliente_id       uuid references public.clientes(id) on delete set null,
  pet_id           uuid references public.pets(id) on delete set null,
  servico_id       uuid references public.servicos(id) on delete set null,
  inicio           timestamptz not null,
  fim              timestamptz not null,
  status           text not null default 'confirmado'
                   check (status in ('pendente','confirmado','concluido','cancelado')),
  valor            numeric(10,2) not null default 0,
  pago             boolean not null default false,
  forma_pagamento  text,
  origem           text not null default 'painel' check (origem in ('painel','online')),
  nome_cliente     text,   -- usado em agendamentos online
  telefone_cliente text,
  nome_pet         text,
  observacoes      text,
  criado_em        timestamptz not null default now(),
  check (fim > inicio)
);

create table if not exists public.lancamentos (
  id              uuid primary key default gen_random_uuid(),
  petshop_id      uuid not null references public.petshops(id) on delete cascade,
  tipo            text not null check (tipo in ('entrada','saida')),
  descricao       text not null,
  valor           numeric(10,2) not null check (valor >= 0),
  data            date not null default current_date,
  agendamento_id  uuid references public.agendamentos(id) on delete set null,
  criado_em       timestamptz not null default now()
);

create index if not exists idx_ag_loja_inicio on public.agendamentos(petshop_id, inicio);
create index if not exists idx_cli_loja on public.clientes(petshop_id);
create index if not exists idx_pet_cli on public.pets(cliente_id);
create index if not exists idx_lanc_loja_data on public.lancamentos(petshop_id, data);

-- ---------------------------------------------------------------------
-- 2) FUNÇÕES AUXILIARES
-- ---------------------------------------------------------------------

-- Retorna o pet shop do usuário logado SOMENTE se a assinatura estiver em dia.
create or replace function public.meu_petshop_ativo()
returns uuid language sql stable security definer set search_path = public as $$
  select id from public.petshops
  where dono_id = auth.uid() and ativo = true and vence_em >= current_date
  limit 1
$$;

-- Ao criar um pet shop: força período de teste e cria serviços de exemplo.
create or replace function public.tg_petshop_novo()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.ativo := true;
    new.vence_em := current_date + 7;   -- dias de teste grátis (altere aqui)
    new.plano := 'teste';
  end if;
  return new;
end $$;

drop trigger if exists petshop_novo on public.petshops;
create trigger petshop_novo before insert on public.petshops
for each row execute function public.tg_petshop_novo();

create or replace function public.tg_petshop_servicos_padrao()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.servicos (petshop_id, nome, preco, duracao_min) values
    (new.id, 'Banho - porte P', 45, 60),
    (new.id, 'Banho - porte M', 60, 60),
    (new.id, 'Banho - porte G', 80, 90),
    (new.id, 'Banho e tosa', 100, 120),
    (new.id, 'Tosa higiênica', 40, 30);
  return new;
end $$;

drop trigger if exists petshop_servicos_padrao on public.petshops;
create trigger petshop_servicos_padrao after insert on public.petshops
for each row execute function public.tg_petshop_servicos_padrao();

-- ---------------------------------------------------------------------
-- 2.5) PERMISSÕES DA API (obrigatório em projetos Supabase criados a partir de 30/05/2026)
--      Libera as tabelas para o site. A segurança continua garantida pelo RLS abaixo.
-- ---------------------------------------------------------------------
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.clientes, public.pets, public.servicos, public.agendamentos, public.lancamentos to authenticated;
grant select, insert on public.petshops to authenticated;

-- ---------------------------------------------------------------------
-- 3) SEGURANÇA (RLS): cada pet shop só enxerga os próprios dados
-- ---------------------------------------------------------------------

alter table public.petshops     enable row level security;
alter table public.clientes     enable row level security;
alter table public.pets         enable row level security;
alter table public.servicos     enable row level security;
alter table public.agendamentos enable row level security;
alter table public.lancamentos  enable row level security;

drop policy if exists "dono ve sua loja" on public.petshops;
create policy "dono ve sua loja" on public.petshops
  for select using (dono_id = auth.uid());

drop policy if exists "dono cria sua loja" on public.petshops;
create policy "dono cria sua loja" on public.petshops
  for insert with check (dono_id = auth.uid());

drop policy if exists "dono edita sua loja" on public.petshops;
create policy "dono edita sua loja" on public.petshops
  for update using (dono_id = auth.uid()) with check (dono_id = auth.uid());

-- O dono NÃO pode alterar ativo, vence_em, plano nem dono_id (só você, pelo painel do Supabase)
revoke update on public.petshops from authenticated, anon;
grant update (nome, slug, whatsapp, endereco, cor, logo_url, hora_abre, hora_fecha,
              dias_funcionamento, intervalo_min, atendimentos_simultaneos)
  on public.petshops to authenticated;

do $$
declare t text;
begin
  foreach t in array array['clientes','pets','servicos','agendamentos','lancamentos'] loop
    execute format('drop policy if exists "loja ativa acessa" on public.%I', t);
    execute format(
      'create policy "loja ativa acessa" on public.%I for all
         using (petshop_id = public.meu_petshop_ativo())
         with check (petshop_id = public.meu_petshop_ativo())', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 4) AGENDAMENTO ONLINE (página pública, sem login)
--    Só expõe o necessário: dados da loja, serviços e horários ocupados.
-- ---------------------------------------------------------------------

create or replace function public.loja_publica(p_slug text)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'nome', p.nome, 'whatsapp', p.whatsapp, 'endereco', p.endereco,
    'cor', p.cor, 'logo_url', p.logo_url,
    'hora_abre', to_char(p.hora_abre, 'HH24:MI'), 'hora_fecha', to_char(p.hora_fecha, 'HH24:MI'),
    'dias', p.dias_funcionamento, 'intervalo', p.intervalo_min,
    'simultaneos', p.atendimentos_simultaneos,
    'servicos', coalesce((
      select json_agg(json_build_object('id', s.id, 'nome', s.nome, 'preco', s.preco,
                                        'duracao', s.duracao_min) order by s.nome)
      from public.servicos s where s.petshop_id = p.id and s.ativo), '[]'::json)
  )
  from public.petshops p
  where p.slug = lower(p_slug) and p.ativo and p.vence_em >= current_date
$$;

create or replace function public.horarios_ocupados(p_slug text, p_dia date)
returns table(inicio timestamptz, fim timestamptz)
language sql stable security definer set search_path = public as $$
  select a.inicio, a.fim
  from public.agendamentos a
  join public.petshops p on p.id = a.petshop_id
  where p.slug = lower(p_slug)
    and a.status <> 'cancelado'
    and a.inicio < ((p_dia + 1)::timestamp at time zone p.fuso)
    and a.fim    > (p_dia::timestamp at time zone p.fuso)
$$;

create or replace function public.agendar_publico(
  p_slug text, p_servico_id uuid, p_inicio timestamptz,
  p_nome text, p_telefone text, p_nome_pet text, p_obs text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_loja public.petshops;
  v_serv public.servicos;
  v_fim timestamptz;
  v_local timestamp;
  v_ocupados int;
  v_id uuid;
begin
  select * into v_loja from public.petshops
   where slug = lower(p_slug) and ativo and vence_em >= current_date;
  if not found then raise exception 'Pet shop indisponível'; end if;

  select * into v_serv from public.servicos
   where id = p_servico_id and petshop_id = v_loja.id and ativo;
  if not found then raise exception 'Serviço inválido'; end if;

  if coalesce(trim(p_nome),'') = '' or coalesce(trim(p_telefone),'') = '' or coalesce(trim(p_nome_pet),'') = '' then
    raise exception 'Preencha nome, telefone e nome do pet';
  end if;

  if p_inicio < now() then raise exception 'Escolha um horário futuro'; end if;
  if p_inicio > now() + interval '90 days' then raise exception 'Agende com até 90 dias de antecedência'; end if;

  v_fim := p_inicio + make_interval(mins => v_serv.duracao_min);
  v_local := p_inicio at time zone v_loja.fuso;

  if not (extract(dow from v_local)::int = any(v_loja.dias_funcionamento)) then
    raise exception 'O pet shop não abre neste dia';
  end if;
  if v_local::time < v_loja.hora_abre or (v_fim at time zone v_loja.fuso)::time > v_loja.hora_fecha then
    raise exception 'Fora do horário de funcionamento';
  end if;

  select count(*) into v_ocupados from public.agendamentos
   where petshop_id = v_loja.id and status <> 'cancelado'
     and inicio < v_fim and fim > p_inicio;
  if v_ocupados >= v_loja.atendimentos_simultaneos then
    raise exception 'Horário indisponível, escolha outro';
  end if;

  insert into public.agendamentos
    (petshop_id, servico_id, inicio, fim, status, valor, origem,
     nome_cliente, telefone_cliente, nome_pet, observacoes)
  values
    (v_loja.id, v_serv.id, p_inicio, v_fim, 'pendente', v_serv.preco, 'online',
     left(trim(p_nome),80), left(trim(p_telefone),30), left(trim(p_nome_pet),60), left(p_obs,500))
  returning id into v_id;

  return v_id;
end $$;

revoke all on function public.loja_publica(text) from public;
revoke all on function public.horarios_ocupados(text, date) from public;
revoke all on function public.agendar_publico(text, uuid, timestamptz, text, text, text, text) from public;
grant execute on function public.loja_publica(text) to anon, authenticated;
grant execute on function public.horarios_ocupados(text, date) to anon, authenticated;
grant execute on function public.agendar_publico(text, uuid, timestamptz, text, text, text, text) to anon, authenticated;
grant execute on function public.meu_petshop_ativo() to anon, authenticated;

-- Pronto! Volte ao LEIAME e siga para o passo do GitHub.

-- =====================================================================
-- 5) PAINEL DO ADMINISTRADOR (admin.html)
--    Só quem estiver na tabela "admins" consegue usar estas funções.
--    Para se tornar admin, rode (trocando o e-mail):
--    insert into public.admins (user_id)
--      select id from auth.users where email = 'seu@email.com'
--      on conflict do nothing;
-- =====================================================================

create table if not exists public.admins (
  user_id   uuid primary key references auth.users(id) on delete cascade,
  criado_em timestamptz not null default now()
);
alter table public.admins enable row level security;   -- sem políticas: ninguém lê pela API
revoke all on public.admins from anon, authenticated;

alter table public.petshops add column if not exists valor_mensal numeric(10,2) not null default 0;
alter table public.petshops add column if not exists obs_admin text;

create or replace function public.eh_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid())
$$;

create or replace function public.admin_listar()
returns table(id uuid, nome text, slug text, whatsapp text, email text, plano text, ativo boolean,
              vence_em date, valor_mensal numeric, obs_admin text, criado_em timestamptz,
              clientes bigint, agendamentos_30d bigint)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.eh_admin() then raise exception 'Acesso restrito ao administrador'; end if;
  return query
    select p.id, p.nome, p.slug, p.whatsapp, u.email::text, p.plano, p.ativo, p.vence_em,
           p.valor_mensal, p.obs_admin, p.criado_em,
           (select count(*) from public.clientes c where c.petshop_id = p.id),
           (select count(*) from public.agendamentos a where a.petshop_id = p.id and a.criado_em > now() - interval '30 days')
    from public.petshops p
    left join auth.users u on u.id = p.dono_id
    order by p.vence_em asc;
end $$;

create or replace function public.admin_atualizar(p_id uuid, p_plano text, p_vence date, p_ativo boolean, p_valor numeric, p_obs text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.eh_admin() then raise exception 'Acesso restrito ao administrador'; end if;
  update public.petshops set plano = coalesce(nullif(trim(p_plano),''), plano), vence_em = p_vence,
         ativo = p_ativo, valor_mensal = coalesce(p_valor,0), obs_admin = p_obs
   where id = p_id;
  if not found then raise exception 'Loja não encontrada'; end if;
end $$;

create or replace function public.admin_renovar(p_id uuid, p_dias int)
returns date language plpgsql security definer set search_path = public as $$
declare v date;
begin
  if not public.eh_admin() then raise exception 'Acesso restrito ao administrador'; end if;
  if p_dias < 1 or p_dias > 800 then raise exception 'Quantidade de dias inválida'; end if;
  update public.petshops
     set vence_em = greatest(vence_em, current_date) + p_dias,
         ativo = true,
         plano = case when plano = 'teste' then 'essencial' else plano end
   where id = p_id
  returning vence_em into v;
  if v is null then raise exception 'Loja não encontrada'; end if;
  return v;
end $$;

revoke all on function public.eh_admin() from public;
revoke all on function public.admin_listar() from public;
revoke all on function public.admin_atualizar(uuid, text, date, boolean, numeric, text) from public;
revoke all on function public.admin_renovar(uuid, int) from public;
grant execute on function public.eh_admin() to authenticated;
grant execute on function public.admin_listar() to authenticated;
grant execute on function public.admin_atualizar(uuid, text, date, boolean, numeric, text) to authenticated;
grant execute on function public.admin_renovar(uuid, int) to authenticated;
