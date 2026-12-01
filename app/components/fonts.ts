import { Newsreader, Silkscreen } from 'next/font/google';

// The homepage's two faces beyond Geist: Newsreader, an editorial serif, for his name and the project names (and
// 2035's question); Silkscreen, a pixel face, for the date, the time machine's one signifier.
export const newsreader = Newsreader({ subsets: ['latin'], variable: '--font-news', axes: ['opsz'], display: 'swap' });
export const silkscreen = Silkscreen({ subsets: ['latin'], weight: '400', variable: '--font-pixel-date', display: 'swap' });
