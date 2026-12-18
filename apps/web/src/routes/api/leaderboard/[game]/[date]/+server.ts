import { json } from '@sveltejs/kit';
import { db } from '#lib/server/db.ts';
import { assertGame, assertPlayableDate, callerId } from '#lib/server/validate.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params, request }) => {
	const { game, date } = params;
	assertGame(game);
	assertPlayableDate(date);
	const rows = await db()`
		select p.name, coalesce(p.id = ${callerId(request)}::uuid, false) as me, r.score, r.solved,
			(r.detail->>'seconds')::int as seconds, coalesce((r.detail->>'helped')::boolean, false) as helped
		from results r join players p on p.id = r.player_id
		where r.game = ${game} and r.day = ${date}
		order by r.score desc, r.submitted_at asc
		limit 25`;
	return json(rows, { headers: { 'cache-control': 'no-store' } });
};
