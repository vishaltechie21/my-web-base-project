import { describe } from 'vitest';
import { checkTutorialLibrary } from '@shared/components/tutorials/checkTutorialLibrary';
import { FACTORY_NAV } from '@shared/utils/factoryNav';
import { FACTORY_TUTORIALS } from './factoryTutorials';

describe('factory tutorials', () => {
  const files = Object.keys(import.meta.glob('/public/tutorials/factory/*'));
  checkTutorialLibrary(FACTORY_TUTORIALS, files, FACTORY_NAV.flatMap(({ items }) => items.map(({ to }) => to)));
});
