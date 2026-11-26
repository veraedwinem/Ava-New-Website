import fallback from '../data/youtubeFallback.json' with { type: 'json' };
export const CHANNEL_ID = 'UCAondjOaylh84ktFbKsGw2g';
export const PLAYLISTS = {
  masterclass: 'PLxnZIeiBlkVhnf2ze4iObbHMWFZmQVLv2',
  pastoral: 'PLxnZIeiBlkVjtoFFJNCeAJLj3h1dkdjTi',
};
export type Video = { id: string; published: number; title: string };
const cache = new Map<string, { videos: Video[]; expires: number; pending?: Promise<Video[]> }>();

export function parseVideos(xml: string, channelId: string | null = CHANNEL_ID): Video[] {
  return [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].flatMap(([, entry]) => {
    const id = entry.match(/<yt:videoId>([\w-]{11})<\/yt:videoId>/)?.[1];
    const channel = entry.match(/<yt:channelId>([^<]+)<\/yt:channelId>/)?.[1];
    const published = Date.parse(entry.match(/<published>([^<]+)<\/published>/)?.[1] ?? '');
    const title = decodeXml(entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? '');
    return id && (!channelId || channel === channelId) && Number.isFinite(published) ? [{ id, published, title }] : [];
  }).sort((a, b) => b.published - a.published);
}

async function feed(query: string): Promise<Video[]> {
  const previous = cache.get(query);
  if (previous?.pending) return previous.pending;
  if (previous && previous.expires > Date.now()) return previous.videos;
  const state = { videos: previous?.videos ?? [], expires: 0, pending: undefined as Promise<Video[]> | undefined };
  state.pending = (async () => {
    try {
      const response = await fetch(`https://www.youtube.com/feeds/videos.xml?${query}`, { signal: AbortSignal.timeout(3500) });
      if (!response.ok) throw new Error('YouTube unavailable');
      const videos = parseVideos(await response.text(), null);
      if (videos.length) state.videos = videos;
      state.expires = Date.now() + 15 * 60 * 1000;
    } catch { state.expires = Date.now() + 60 * 1000; }
    finally { state.pending = undefined; }
    return state.videos;
  })();
  cache.set(query, state);
  return state.pending;
}

/** Sort by publication, deduplicate and limit each playlist independently. */
export function recentFive(videos: Video[]): Video[] {
  const seen = new Set<string>();
  return [...videos].sort((a,b) => b.published-a.published).filter(v => { if(seen.has(v.id)) return false; seen.add(v.id); return true; }).slice(0,5);
}

export async function latestVideos() {
  const [masterclass, pastoral] = await Promise.all([
    feed(`playlist_id=${PLAYLISTS.masterclass}`),
    feed(`playlist_id=${PLAYLISTS.pastoral}`),
  ]);
  const select = (videos: Video[], key: keyof typeof fallback) => recentFive(videos.length ? videos : fallback[key].map(v => ({...v,published:Date.parse(v.published)})));
  return { masterclass: select(masterclass,'masterclass'), pastoral: select(pastoral,'pastoral') };
}

function decodeXml(value: string) {
  const named: Record<string,string> = { amp:'&', quot:'"', apos:"'", lt:'<', gt:'>' };
  return value.replace(/&(amp|quot|apos|lt|gt|#\d+|#x[0-9a-f]+);/gi, (entity, key: string) => {
    if (key[0] !== '#') return named[key.toLowerCase()] ?? entity;
    const n = key[1].toLowerCase() === 'x' ? parseInt(key.slice(2),16) : Number(key.slice(1));
    return Number.isFinite(n) && n >= 0 && n <= 0x10ffff ? String.fromCodePoint(n) : entity;
  });
}

export function embedUrl(id: string | undefined, playlist: string) {
  return id ? `https://www.youtube.com/embed/${id}` : `https://www.youtube.com/embed/videoseries?list=${playlist}`;
}
