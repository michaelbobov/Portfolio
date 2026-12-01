import Surface from '@/app/components/Surface';
import { SIDE, WORK } from '@/app/data/projects';
import { getWeather, NOW } from '@/app/data/now';
import { placeOf } from '@/app/data/places';
import './surface.css';
import './timeos.css';
import './future.css';

// The homepage, 2026 on the time machine: who he is, three projects, where he is; nothing to learn. From its
// date, on the same page: the desktops of earlier years (TimeOS) and 2035, shaped by what you ask (Future). The weather there
// comes from Open-Meteo through the server, at most every 30 minutes.
export default async function Home() {
  const place = placeOf(NOW.place);
  const live = await getWeather();
  const work = WORK.map(({ id, name, headline, link, motion, status, year, platform }) => ({ id, name, headline, link, poster: motion.poster, video: motion.src, status, year, platform }));
  const projects = WORK.map(({ id, name, headline, summary, meta, platform, year, status, link, motion, live: url, outcome }) => ({
    id, name, headline, summary, meta, platform, year, status, link, poster: motion.poster, live: url, video: motion.src, label: motion.label, outcome,
  }));
  const side = SIDE.map(({ id, name, status, tag, line, href, external, cta, fact, shots }) => ({ id, name, status, tag, line, href, external, cta, fact, shot: shots[0] }));
  const sky = {
    place: place.caption, timeZone: NOW.timeZone, lat: NOW.lat, lon: NOW.lon,
    scenes: place.scenes ?? placeOf(null).scenes ?? { dusk: '' },
    weather: live ? { temp: live.temp, words: live.words } : null,
  };
  return <Surface work={work} projects={projects} side={side} sky={sky} />;
}
