/** Points for a day's 1st, 2nd and 3rd place in one puzzle; anyone else who scores gets the last one. */
export const PLACE_POINTS = [5, 3, 2, 1] as const;

export const PERIODS = ['day', 'week', 'all'] as const;
export type Period = (typeof PERIODS)[number];
