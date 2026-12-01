// The time machine's years: how interaction has changed, and might. The desktops (TimeOS) are windows, files and
// folders, each dressed the way computers looked then (timeos.css, by `id`); 2026 is the plain homepage itself,
// conventional web navigation; 2035 is an adaptive interface that composes itself around what you ask
// (Future). Drawn after each period, not copied from any one system: no real logos, names or artwork.
export type Era = {
  year: number;
  id: 'mono' | 'bevel' | 'gel' | 'flat' | 'web' | 'future';
  /** desktop: MichaelOS's windows; web: the homepage; adaptive: 2035 */
  kind: 'desktop' | 'web' | 'adaptive';
  /** what you'll find there, in a few words */
  look: string;
};

export const ERAS: readonly Era[] = [
  { year: 1984, id: 'mono', kind: 'desktop', look: 'The first desktops, black on white' },
  { year: 1995, id: 'bevel', kind: 'desktop', look: 'Windows, files and folders' },
  { year: 2001, id: 'gel', kind: 'desktop', look: 'Gel buttons and pinstripes' },
  { year: 2013, id: 'flat', kind: 'desktop', look: 'Flat colour' },
  { year: 2026, id: 'web', kind: 'web', look: 'This portfolio: plain web pages' },
  { year: 2035, id: 'future', kind: 'adaptive', look: 'Shaped by what you ask' },
];
/** Now: the plain homepage */
export const NOW_ERA = ERAS.findIndex((e) => e.year === 2026);
export const FUTURE_ERA = ERAS.findIndex((e) => e.kind === 'adaptive');
export const eraOfYear = (y: number) => {
  const i = ERAS.findIndex((e) => e.year === y);
  return i < 0 ? NOW_ERA : i;
};
