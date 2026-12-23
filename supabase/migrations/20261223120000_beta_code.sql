-- Closed beta, one shared sign-up code (docs/server/BETA_CODE.md, owner 2026-12-23). The code itself is a server secret and is
-- never written here: beta_code is a keyed fingerprint of it (HMAC with the realm's session key), so rows can be counted per code
-- and a copy of the database does not reveal it.
--   · game.accounts.beta_code / beta_accepted_at — the code an account was made with and when its player accepted "16 or older,
--     characters are wiped". Null for every account made before the beta or with no code set.
--   · game.beta_passes — a sign-up that gave the right code but has not confirmed its e-mail yet, by its Supabase user id, so the
--     link can be opened on another device without typing the code twice. The row goes when the account is made, or after 7 days.
-- Additive: two nullable columns and a new table; no existing row is changed.
alter table game.accounts add column if not exists beta_code text;
alter table game.accounts add column if not exists beta_accepted_at timestamptz;
create index if not exists accounts_beta_code_idx on game.accounts (beta_code) where beta_code is not null;

create table game.beta_passes (
  auth_subject text primary key,
  beta_code text not null,
  accepted_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index beta_passes_created_idx on game.beta_passes (created_at);

alter table game.beta_passes enable row level security;
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = r) then
      execute format('revoke all on game.beta_passes from %I', r);
    end if;
  end loop;
end $$;
