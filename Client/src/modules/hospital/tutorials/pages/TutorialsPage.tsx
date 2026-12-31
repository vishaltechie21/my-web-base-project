import { usePermissions } from '@core/auth/permissions-context';
import TutorialLessons from '@shared/components/tutorials/TutorialLessons';
import { visibleHospitalNav } from '@shared/utils/hospitalNav';
import { HOSPITAL_TUTORIALS } from '../hospitalTutorials';

export default function TutorialsPage() {
  const { hasPermission } = usePermissions();
  return (
    <TutorialLessons
      library={HOSPITAL_TUTORIALS}
      navigation={visibleHospitalNav(hasPermission)}
      subtitle="Learn the hospital module with short videos. Start at the top and go in order, or pick the one you need."
    />
  );
}
