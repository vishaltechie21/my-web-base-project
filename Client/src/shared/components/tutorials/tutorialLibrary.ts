/** The help videos of one module. */
export interface TutorialVideo {
  /** Name on the button that picks this version. */
  label: string;
  /** File name without its ending. */
  file: string;
  seconds: number;
  /** Filmed upright, for a phone. */
  portrait?: boolean;
}

export interface Tutorial {
  id: string;
  title: string;
  icon: string;
  summary: string;
  steps: string[];
  /** The first one is shown when the lesson opens. */
  videos: [TutorialVideo, ...TutorialVideo[]];
  /** Screens of the module the lesson uses, as listed in its navigation. */
  screens: string[];
}

export interface TutorialLibrary {
  /** Where the files are, inside `Client/public`. */
  folder: string;
  /** In the order to watch them. The first is the introduction and has no number. */
  lessons: [Tutorial, ...Tutorial[]];
}

export const videoUrl = (library: TutorialLibrary, video: TutorialVideo) => `${library.folder}/${video.file}.mp4`;
export const posterUrl = (library: TutorialLibrary, video: TutorialVideo) => `${library.folder}/${video.file}.jpg`;

/** 205 becomes "3:25". */
export function formatDuration(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
