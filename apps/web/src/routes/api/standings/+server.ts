import { error, json } from '@sveltejs/kit';
import { weekStart } from '@puzzlebox/engine';
import { db } from '#lib/server/db.ts';
import { SERVER_GAMES } from '#lib/server/games.ts';
import { assertPlayableDate, callerId } from '#lib/server/validate.ts';
import { PERIODS, PLACE_POINTS, type Period } from '#lib/standings.ts';
import type { RequestHandler } from './$types';

/**
 * Who's ahead over a day, a week (from Monday) or all time, across every game or just one.
 * Games score in different ways, so this adds up daily places rather than raw scores.
 * `game` can be a card's id: "sudoku" covers its three levels.
 */
export const GET: RequestHandler = async ({ url, request }) => {
	const period = url.searchParams.get('period') as Period;
	const date = url.searchParams.get('date') ?? '';
	const game = url.searchParams.get('game');
	if (!PERIODS.includes(period)) error(400, 'period must be day, week or all');
	assertPlayableDate(date);
	const games = Object.keys(SERVER_GAMES).filter((id) => !game || id === game || id.startsWith(`${game}-`));
	if (!games.length) error(404, 'Unknown game');

	const sql = db();
	const from = period === 'day' ? date : period === 'week' ? weekStart(date) : '';
	const [first, second, third, rest] = PLACE_POINTS;
	// A score of 0 is a miss. ("solved" won't do: in Wordwheel it means every word was found.)
	const rows = await sql`
		with places as (
			select player_id, rank() over (partition by game, day order by score desc) as place
			from results
			where score > 0 and day >= ${from} and day <= ${date} and game in ${sql(games)}
		)
		select p.name, coalesce(p.id = ${callerId(request)}::uuid, false) as me,
			sum(case place when 1 then ${first}::int when 2 then ${second}::int when 3 then ${third}::int else ${rest}::int end)::int as points,
			count(*) filter (where place = 1)::int as wins,
			count(*)::int as played
		from places join players p on p.id = places.player_id
		group by p.id
		order by points desc, wins desc, played asc, p.created_at
		limit 50`;
	return json(rows, { headers: { 'cache-control': 'no-store' } });
};
