import TutorialLessons from '@shared/components/tutorials/TutorialLessons';
import { useProfile } from '@shared/hooks/useProfile';
import { hrmsScreensFor, hrmsTutorialsFor } from '../hrmsTutorials';

export default function HrmsTutorialsPage() {
  const { data: profile } = useProfile();
  return (
    <TutorialLessons
      library={hrmsTutorialsFor(profile?.role)}
      navigation={[{ items: hrmsScreensFor(profile?.role) }]}
      subtitle="Learn the HRMS module with short videos. Start at the top and go in order, or pick the one you need."
    />
  );
}
