-- Spots now has easy, medium and hard puzzles. The single daily board it had before is
-- exactly today's medium board, so its puzzles and results move to "spots-medium".
update puzzles set game = 'spots-medium'
  where game = 'spots'
    and not exists (select 1 from puzzles p where p.game = 'spots-medium' and p.day = puzzles.day);

update results set game = 'spots-medium'
  where game = 'spots'
    and not exists (select 1 from results r where r.game = 'spots-medium' and r.day = results.day and r.player_id = results.player_id);
