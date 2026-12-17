-- One row per game per day. `public` is what clients receive; `solution` never leaves the server.
-- Puzzles are generated deterministically, but are stored so that past puzzles stay fixed even if
-- word lists or generators change later, and so an admin UI can hand-edit future ones.
create table puzzles (
  game       text        not null,
  day        text        not null check (day ~ '^\d{4}-\d{2}-\d{2}$'),
  number     integer     not null,
  public     jsonb       not null,
  solution   jsonb       not null,
  created_at timestamptz not null default now(),
  primary key (game, day)
);

create table players (
  id         uuid        primary key,
  name       text        not null,
  created_at timestamptz not null default now()
);

create table results (
  player_id    uuid        not null references players (id) on delete cascade,
  game         text        not null,
  day          text        not null,
  score        integer     not null,
  solved       boolean     not null,
  detail       jsonb       not null,
  submitted_at timestamptz not null default now(),
  primary key (player_id, game, day)
);

create index results_board on results (game, day, score desc);
