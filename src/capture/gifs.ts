// meme gifs you can use instead of your camera. you still make the sound, the gif is the picture.
// streamed from giphy's mp4 versions (they send cors headers, so the frames can go to webgl).
// nothing's downloaded into the repo, just the ids
export const GIFS = [
  'ujTVMASREzuRbH6zy5',
  'jfKiMjWolBzuWkdbw0',
  'gX8F8kMRTx44M',
  'uMo2qtslcUgEJwCo44',
  'oyVGsLT6Kr38sUaeF9',
  'G9qBIZAw4ttwi3pT4g',
  'Uowdj8xg3XZ7bKlA1N',
  'PIyFJr1sB5fh0VMTfy',
];

// search needs a key from developers.giphy.com in .env.local as VITE_GIPHY_KEY. without one
// it's just the picks above
const KEY: string | undefined = import.meta.env.VITE_GIPHY_KEY;
export const canSearch = !!KEY;

export async function searchGifs(q: string): Promise<string[]> {
  const params = new URLSearchParams({ api_key: KEY!, q, limit: '24', rating: 'pg' });
  const res = await fetch(`https://api.giphy.com/v1/gifs/search?${params}`);
  if (!res.ok) throw new Error(`giphy said ${res.status}`);
  const { data } = (await res.json()) as { data: { id: string }[] };
  return data.map((g) => g.id);
}

// uploaded clips live as blob urls under their own ids, everything else is a giphy id
const uploads = new Map<string, string>();

export function addUpload(file: File): string {
  const id = `upload-${uploads.size + 1}`;
  uploads.set(id, URL.createObjectURL(file));
  return id;
}

export const gifUrl = (id: string) => uploads.get(id) ?? `https://media.giphy.com/media/${id}/giphy.mp4`;
export const gifPage = (id?: string) => (id && !uploads.has(id) ? `https://giphy.com/gifs/${id}` : 'https://giphy.com');

const playing = new Map<string, HTMLVideoElement>();

// one looping muted video per gif, made once and kept around
export function gifVideo(id: string): HTMLVideoElement {
  let video = playing.get(id);
  if (!video) {
    video = document.createElement('video');
    // has to be set before src or the frames are off limits to the canvas
    video.crossOrigin = 'anonymous';
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.src = gifUrl(id);
    playing.set(id, video);
  }
  void video.play().catch(() => {});
  return video;
}
