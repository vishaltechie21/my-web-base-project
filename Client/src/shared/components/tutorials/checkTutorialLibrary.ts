import { expect, it } from 'vitest';
import { posterUrl, videoUrl, type TutorialLibrary } from './tutorialLibrary';

/** What every module's videos have to keep, given the files that are really there. */
export function checkTutorialLibrary(library: TutorialLibrary, publicPaths: string[], knownScreens: string[]) {
  const files = publicPaths.map((path) => path.replace('/public', ''));
  const videos = library.lessons.flatMap((lesson) => lesson.videos);

  it('has a file and a preview picture for every video', () => {
    const wanted = videos.flatMap((video) => [videoUrl(library, video), posterUrl(library, video)]);
    expect(wanted.filter((url) => !files.includes(url))).toEqual([]);
  });

  it('shows every video in the folder once', () => {
    expect(videos.map((video) => videoUrl(library, video)).sort()).toEqual(files.filter((path) => path.endsWith('.mp4')).sort());
  });

  it('links only to screens that exist', () => {
    expect(library.lessons.flatMap(({ screens }) => screens).filter((to) => !knownScreens.includes(to))).toEqual([]);
  });
}
