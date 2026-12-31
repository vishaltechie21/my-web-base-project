import { describe, expect, it } from 'vitest';
import { checkTutorialLibrary } from '@shared/components/tutorials/checkTutorialLibrary';
import { formatDuration } from '@shared/components/tutorials/tutorialLibrary';
import { HOSPITAL_NAV } from '@shared/utils/hospitalNav';
import { HOSPITAL_TUTORIALS } from './hospitalTutorials';

describe('hospital tutorials', () => {
  // Only the names are read; the videos themselves are not loaded.
  const files = Object.keys(import.meta.glob('/public/tutorials/hospital/*'));
  checkTutorialLibrary(HOSPITAL_TUTORIALS, files, HOSPITAL_NAV.flatMap(({ items }) => items.map(({ to }) => to)));
});

it('writes a length as minutes and seconds', () => {
  expect([formatDuration(54), formatDuration(205), formatDuration(300)]).toEqual(['0:54', '3:25', '5:00']);
});
