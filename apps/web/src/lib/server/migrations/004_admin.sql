-- The admin page (ADMIN_PASSWORD). Sessions are stored as hashes, so a copy of the database can't sign anyone in.
create table admin_sessions (
  token_hash text        primary key,
  expires_at timestamptz not null
);

create table admin_log (
  id     bigint      generated always as identity primary key,
  at     timestamptz not null default now(),
  action text        not null,
  detail jsonb       not null default '{}'
);

-- `swaps` counts how often an admin swapped the puzzle for a new one, which picks the next one made.
-- `replaced` holds the solutions of puzzles that were already out when they were swapped: phones may
-- still have them saved, so their results have to keep counting.
alter table puzzles
  add column swaps    integer not null default 0,
  add column replaced jsonb   not null default '[]';
