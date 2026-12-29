-- REVIEW ONLY. Do not execute against Supabase until the owner approves this exact SQL.
-- Adds atomic reservation creation and an idempotent DPO payment ledger without dropping data.

create table if not exists public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id),
  user_id uuid references auth.users(id),
  amount numeric not null,
  currency text not null default 'USD',
  provider text not null,
  provider_reference text,
  status text not null default 'pending',
  idempotency_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.payment_transactions
  alter column user_id drop not null;

alter table public.payment_transactions
  add column if not exists currency text not null default 'USD',
  add column if not exists idempotency_key text,
  add column if not exists updated_at timestamptz not null default now();

create unique index if not exists payment_transactions_idempotency_key_key
  on public.payment_transactions (idempotency_key);

alter table public.payment_transactions enable row level security;
revoke all on public.payment_transactions from public, anon, authenticated;
grant select on public.payment_transactions to authenticated;
grant all on public.payment_transactions to service_role;
drop policy if exists "Users can view their own payments" on public.payment_transactions;
create policy "Users can view their own payments"
  on public.payment_transactions
  for select
  to authenticated
  using (auth.uid() = user_id);

create or replace function public.create_booking_if_available(
  p_booking_id uuid,
  p_user_id uuid,
  p_listing_id uuid,
  p_customer_name text,
  p_customer_email text,
  p_customer_phone text,
  p_start_date date,
  p_end_date date,
  p_total_price numeric,
  p_booking_details jsonb
)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $function$
begin
  if p_booking_id is null
    or p_listing_id is null
    or p_start_date is null
    or p_end_date is null
    or p_end_date < p_start_date
    or p_total_price is null
    or p_total_price <= 0
    or nullif(btrim(p_customer_name), '') is null
    or nullif(btrim(p_customer_email), '') is null
    or nullif(btrim(p_customer_phone), '') is null
  then
    raise exception using errcode = '22023', message = 'INVALID_BOOKING';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_listing_id::text, 0));

  perform 1
  from public.listings
  where id = p_listing_id
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'LISTING_NOT_FOUND';
  end if;

  if exists (
    select 1
    from public.bookings as existing
    where existing.listing_id = p_listing_id
      and existing.id <> p_booking_id
      and (
        existing.status = 'confirmed'
        or (
          existing.status = 'pending_payment'
          and existing.created_at > now() - interval '10 minutes'
        )
      )
      and p_start_date <= existing.end_date
      and p_end_date >= existing.start_date
  ) then
    raise exception using errcode = 'P0001', message = 'BOOKING_CONFLICT';
  end if;

  insert into public.bookings (
    id,
    user_id,
    listing_id,
    customer_name,
    customer_email,
    customer_phone,
    start_date,
    end_date,
    status,
    payment_status,
    total_price,
    booking_details
  ) values (
    p_booking_id,
    p_user_id,
    p_listing_id,
    btrim(p_customer_name),
    btrim(p_customer_email),
    btrim(p_customer_phone),
    p_start_date,
    p_end_date,
    'pending_payment',
    'unpaid',
    p_total_price,
    coalesce(p_booking_details, '{}'::jsonb)
  );

  return p_booking_id;
end;
$function$;

revoke all on function public.create_booking_if_available(
  uuid, uuid, uuid, text, text, text, date, date, numeric, jsonb
) from public, anon, authenticated;

grant execute on function public.create_booking_if_available(
  uuid, uuid, uuid, text, text, text, date, date, numeric, jsonb
) to service_role;
