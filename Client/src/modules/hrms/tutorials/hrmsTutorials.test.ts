import { describe, expect, it } from 'vitest';
import { checkTutorialLibrary } from '@shared/components/tutorials/checkTutorialLibrary';
import { HRMS_SCREENS, HRMS_TUTORIALS, hrmsScreensFor, hrmsTutorialsFor } from './hrmsTutorials';

describe('HRMS tutorials', () => {
  const files = Object.keys(import.meta.glob('/public/tutorials/hrms/*'));
  checkTutorialLibrary(HRMS_TUTORIALS, files, HRMS_SCREENS.map(({ to }) => to));

  it('gives the office every lesson, and an employee only their own', () => {
    expect(hrmsTutorialsFor('hr')).toBe(HRMS_TUTORIALS);
    expect(hrmsTutorialsFor('other').lessons.map(({ id }) => id)).toEqual(['employee-portal']);
  });

  it('does not link an employee to office screens', () => {
    expect(hrmsScreensFor('other').map(({ to }) => to)).toEqual(['/hrms', '/hrms/me', '/hrms/me/leaves', '/hrms/me/attendance']);
  });
});
