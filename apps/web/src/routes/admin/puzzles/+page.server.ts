import { calendar } from '#lib/server/admin-data.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => calendar(url.searchParams.get('from'));
