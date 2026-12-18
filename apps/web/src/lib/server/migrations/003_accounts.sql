-- Optional accounts (ACCOUNTS_ENABLED). An account is a username and password that lead to a player, plus
-- the progress it carries between devices. The table is always made, so accounts can be turned on later.
create table accounts (
  username   text        primary key check (username = lower(username)),
  password   text        not null,
  player_id  uuid        not null unique references players (id) on delete cascade,
  progress   jsonb       not null default '{}',
  created_at timestamptz not null default now()
);
