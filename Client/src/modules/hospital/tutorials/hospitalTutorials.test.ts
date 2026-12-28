import { describe, expect, it } from 'vitest';
import { HOSPITAL_NAV } from '@shared/utils/hospitalNav';
import { HOSPITAL_TUTORIALS, formatDuration, posterUrl, videoUrl } from './hospitalTutorials';

// Only the names are read; the videos themselves are not loaded.
const files = Object.keys(import.meta.glob('/public/tutorials/hospital/*')).map((path) => path.replace('/public', ''));
const videos = HOSPITAL_TUTORIALS.flatMap((tutorial) => tutorial.videos);

describe('hospital tutorials', () => {
  it('has a file and a preview picture for every video', () => {
    const missing = videos.flatMap((video) => [videoUrl(video), posterUrl(video)]).filter((url) => !files.includes(url));
    expect(missing).toEqual([]);
  });

  it('shows every video in the folder once', () => {
    expect(videos.map(videoUrl).sort()).toEqual(files.filter((path) => path.endsWith('.mp4')).sort());
  });

  it('links only to screens that exist', () => {
    const known = HOSPITAL_NAV.flatMap(({ items }) => items.map(({ to }) => to));
    expect(HOSPITAL_TUTORIALS.flatMap(({ screens }) => screens).filter((to) => !known.includes(to))).toEqual([]);
  });

  it('writes a length as minutes and seconds', () => {
    expect([formatDuration(54), formatDuration(205), formatDuration(300)]).toEqual(['0:54', '3:25', '5:00']);
  });
});
