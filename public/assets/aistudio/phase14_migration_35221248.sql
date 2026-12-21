-- ============================================================
-- PUSHUP LEGENDS - Phase 14 migration (idempotent)
-- (j) Daily login bonus + referral system
-- Run AFTER all previous migrations.
-- ============================================================

-- ---------- 1. profiles: new columns ----------
alter table public.profiles
  add column if not exists referral_code text unique check (char_length(referral_code) = 6),
  add column if not exists referred_by uuid references public.profiles(id) on delete set null,
  add column if not exists last_bonus_date date,
  add column if not exists bonus_streak integer not null default 0 check (bonus_streak >= 0);

-- index for referral lookup
create index if not exists profiles_referral_code_idx on public.profiles(referral_code);

-- ---------- 2. generate referral codes for existing users ----------
do $$
declare r record; v_code text;
begin
  for r in select id from public.profiles where referral_code is null loop
    loop
      v_code := upper(substr(md5(random()::text || r.id::text || clock_timestamp()::text), 1, 6));
      exit when not exists (select 1 from public.profiles where referral_code = v_code);
    end loop;
    update public.profiles set referral_code = v_code where id = r.id;
  end loop;
end $$;

-- ---------- 3. update handle_new_user: generate referral_code ----------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_full text;
  v_email text;
  v_base text;
  v_username text;
  v_ref text;
  v_ref_by uuid;
begin
  v_full := coalesce(
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'name',
    new.raw_user_meta_data->>'user_fullname',
    split_part(coalesce(new.email, 'jangchi'), '@', 1),
    'Jangchi'
  );
  v_full := left(trim(v_full), 60);
  if char_length(v_full) < 2 then v_full := 'Jangchi'; end if;

  v_email := new.email;
  v_base := lower(regexp_replace(split_part(coalesce(v_email, v_full, 'jangchi'), '@', 1), '[^a-z0-9_]', '', 'g'));
  if char_length(v_base) < 3 then v_base := 'jangchi'; end if;
  v_base := left(v_base, 12);

  v_username := v_base || lpad(floor(random()*10000)::text, 4, '0');
  while exists (select 1 from public.profiles where username = v_username) loop
    v_username := v_base || lpad(floor(random()*10000)::text, 4, '0');
  end loop;

  -- unique referral code
  loop
    v_ref := upper(substr(md5(random()::text || new.id::text || clock_timestamp()::text), 1, 6));
    exit when not exists (select 1 from public.profiles where referral_code = v_ref);
  end loop;

  insert into public.profiles (id, full_name, username, referral_code)
  values (new.id, v_full, v_username, v_ref)
  on conflict (id) do nothing;

  insert into public.wallets (user_id) values (new.id) on conflict (user_id) do nothing;

  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon;

-- ---------- 4. claim_daily_bonus ----------
-- Schedule: 5,5,10,10,15,15,25 then reset to day 1.
create or replace function public.claim_daily_bonus()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_today date := current_date;
  v_streak integer;
  v_reward integer;
  v_awarded boolean;
begin
  if v_id is null then raise exception 'no_auth'; end if;
  select * into v_profile from public.profiles where id = v_id for update;
  if not found then raise exception 'no_profile'; end if;

  -- already claimed today?
  if v_profile.last_bonus_date = v_today then
    raise exception 'already_claimed';
  end if;

  -- streak logic
  if v_profile.last_bonus_date is null or v_profile.last_bonus_date < v_today - 1 then
    v_streak := 1;
  elsif v_profile.last_bonus_date = v_today - 1 then
    if v_profile.bonus_streak >= 7 then
      v_streak := 1;
    else
      v_streak := v_profile.bonus_streak + 1;
    end if;
  else
    v_streak := 1;
  end if;

  -- reward schedule
  v_reward := case v_streak
    when 1 then 5 when 2 then 5 when 3 then 10 when 4 then 10
    when 5 then 15 when 6 then 15 when 7 then 25
    else 5
  end;

  -- award (idempotent via ref_id = today's date; daily cap does NOT apply)
  v_awarded := public.award_currency(v_id, v_reward, 'daily', v_today::text);
  if not v_awarded then raise exception 'already_claimed'; end if;

  update public.profiles
    set last_bonus_date = v_today, bonus_streak = v_streak
    where id = v_id;

  return jsonb_build_object(
    'ok', true,
    'reward', v_reward,
    'streak', v_streak,
    'tomorrow_reward', case
      when v_streak >= 7 then 5
      else case v_streak + 1
        when 1 then 5 when 2 then 5 when 3 then 10 when 4 then 10
        when 5 then 15 when 6 then 15 when 7 then 25
        else 5
      end
    end
  );
end;
$$;
grant execute on function public.claim_daily_bonus() to authenticated;

-- ---------- 5. apply_referral ----------
-- Caller applies a referral code (from ?ref=CODE). Both get 20 YADRO once.
create or replace function public.apply_referral(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_profile public.profiles%rowtype;
  v_referrer public.profiles%rowtype;
begin
  if v_id is null then raise exception 'no_auth'; end if;
  select * into v_profile from public.profiles where id = v_id for update;
  if not found then raise exception 'no_profile'; end if;
  if v_profile.referred_by is not null then raise exception 'already_referred'; end if;

  select * into v_referrer from public.profiles where referral_code = upper(trim(p_code));
  if not found then raise exception 'no_code'; end if;
  if v_referrer.id = v_id then raise exception 'self_referral'; end if;

  -- mark referred
  update public.profiles set referred_by = v_referrer.id where id = v_id;

  -- award both (idempotent via ref_id)
  -- referrer gets 20, ref_id = caller id
  perform public.award_currency(v_referrer.id, 20, 'referral', v_id::text);
  -- caller gets 20, ref_id = referrer id
  perform public.award_currency(v_id, 20, 'referral', v_referrer.id::text);

  return jsonb_build_object('ok', true, 'referrer', v_referrer.username);
end;
$$;
grant execute on function public.apply_referral(text) to authenticated;

-- ---------- 6. get_referral_info (own code + stats) ----------
create or replace function public.get_referral_info()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := auth.uid();
  v_code text;
  v_count integer;
begin
  if v_id is null then raise exception 'no_auth'; end if;
  select referral_code into v_code from public.profiles where id = v_id;
  select count(*) into v_count from public.profiles where referred_by = v_id;
  return jsonb_build_object(
    'code', v_code,
    'count', v_count,
    'can_apply', not exists (select 1 from public.profiles where id = v_id and referred_by is not null)
  );
end;
$$;
grant execute on function public.get_referral_info() to authenticated;

-- ---------- 7. grant service_role on new objects ----------
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
