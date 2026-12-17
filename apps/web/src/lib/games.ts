/** What the home screen lists. `ready: false` entries are on the roadmap. */
export interface GameInfo {
	id: string;
	name: string;
	blurb: string;
	/** Shorter line for the small "coming soon" cards. */
	short: string;
	ready: boolean;
}

export const GAMES: GameInfo[] = [
	{ id: 'fiver', name: 'Fiver', blurb: 'Find the hidden five-letter word in six guesses.', short: 'Five letters, six guesses', ready: true },
	{ id: 'wordwheel', name: 'Wordwheel', blurb: 'Make words from seven letters. Always use the centre.', short: 'Seven letters, one centre', ready: true },
	{ id: 'clusters', name: 'Clusters', blurb: 'Sort sixteen words into four hidden groups.', short: 'Sort 16 words into 4 groups', ready: false },
	{ id: 'foursides', name: 'Four Sides', blurb: 'Chain words around a square of letters.', short: 'Chain words round a square', ready: true },
	{ id: 'weave', name: 'Weave', blurb: 'Trace themed words through a letter grid.', short: 'Trace themed words in a grid', ready: false },
	{ id: 'spots', name: 'Spots', blurb: 'Place dominoes so every region’s rule holds: easy, medium and hard every day.', short: 'Domino logic, three levels', ready: true },
	{ id: 'pocket', name: 'Pocket Crossword', blurb: 'A five-by-five crossword for the bus.', short: 'A 5×5 for the bus', ready: true },
	{ id: 'sudoku', name: 'Sudoku', blurb: 'Classic nine-by-nine: easy, medium and hard every day.', short: 'Classic 9×9, three levels', ready: true }];

/** Sudoku and Spots have a puzzle, history and leaderboard per level, stored under these ids. */
export const SUDOKU_IDS = ['sudoku-easy', 'sudoku-medium', 'sudoku-hard'] as const;
export const SPOTS_IDS = ['spots-easy', 'spots-medium', 'spots-hard'] as const;

/** Games played at three levels, by the id their card uses. */
export const LEVELLED: Record<string, readonly string[]> = { sudoku: SUDOKU_IDS, spots: SPOTS_IDS };

export const gameById = (id: string) => GAMES.find((g) => g.id === id);
