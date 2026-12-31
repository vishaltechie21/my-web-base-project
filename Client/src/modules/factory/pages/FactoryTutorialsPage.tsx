import { usePermissions } from '@core/auth/permissions-context';
import TutorialLessons from '@shared/components/tutorials/TutorialLessons';
import { visibleFactoryNav } from '@shared/utils/factoryNav';
import { FACTORY_TUTORIALS } from '../factoryTutorials';

export default function FactoryTutorialsPage() {
  const { hasPermission } = usePermissions();
  return (
    <TutorialLessons
      library={FACTORY_TUTORIALS}
      navigation={visibleFactoryNav(hasPermission)}
      subtitle="Learn the factory module with short videos. Start at the top and go in order, or pick the one you need."
    />
  );
}
