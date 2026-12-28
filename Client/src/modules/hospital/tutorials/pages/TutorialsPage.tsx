/** Help videos for the hospital module, in the order to watch them. */
import { useRef, useState } from 'react';
import { usePermissions } from '@core/auth/permissions-context';
import { Button, EmptyState, PageHeader, ScrollableTabs } from '@shared/components/ui';
import { visibleHospitalNav } from '@shared/utils/hospitalNav';
import { HOSPITAL_TUTORIALS, formatDuration, posterUrl, videoUrl, type TutorialVideo } from '../hospitalTutorials';

function VideoPlayer({ video, title }: { video: TutorialVideo; title: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <EmptyState
        icon="fa-circle-exclamation"
        title="This video could not be played"
        description="Check your internet connection and try again. The steps below cover the same things."
        actionLabel="Try again"
        onAction={() => setFailed(false)}
      />
    );
  }

  return (
    <div className="flex justify-center bg-neutral-900">
      <video
        src={videoUrl(video)}
        poster={posterUrl(video)}
        aria-label={`${title}: ${video.label}`}
        controls
        playsInline
        preload="none"
        onError={() => setFailed(true)}
        className={video.portrait ? 'aspect-[9/16] h-[70vh] max-w-full object-contain' : 'aspect-video w-full'}
      />
    </div>
  );
}

// The introduction has no number, so lesson 1 here is "Tutorial 1" in the videos.
export default function TutorialsPage() {
  const { hasPermission } = usePermissions();
  const [index, setIndex] = useState(0);
  const [file, setFile] = useState(HOSPITAL_TUTORIALS[0].videos[0].file);
  const lessonRef = useRef<HTMLElement>(null);

  const tutorial = HOSPITAL_TUTORIALS[index] ?? HOSPITAL_TUTORIALS[0];
  const video = tutorial.videos.find((item) => item.file === file) ?? tutorial.videos[0];
  const previous = HOSPITAL_TUTORIALS[index - 1];
  const next = HOSPITAL_TUTORIALS[index + 1];
  const screens = visibleHospitalNav(hasPermission)
    .flatMap(({ items }) => items)
    .filter(({ to }) => tutorial.screens.includes(to));

  const openLesson = (position: number) => {
    setIndex(position);
    lessonRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-3">
      <PageHeader
        icon="fa-solid fa-circle-play"
        title="Tutorials"
        subtitle="Learn the hospital module with short videos. Start at the top and go in order, or pick the one you need."
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <article ref={lessonRef} className="min-w-0 scroll-mt-4 overflow-hidden rounded-xl border border-neutral-200 bg-white">
          <VideoPlayer key={video.file} video={video} title={tutorial.title} />

          <div className="space-y-4 p-4 sm:p-5">
            {tutorial.videos.length > 1 && (
              <ScrollableTabs
                sticky={false}
                tabs={tutorial.videos.map((item) => ({ key: item.file, label: `${item.label} (${formatDuration(item.seconds)})` }))}
                activeTab={video.file}
                onChange={setFile}
              />
            )}

            <div aria-live="polite">
              <p className="text-xs font-semibold text-primary-700">
                {index === 0 ? 'Introduction' : `Lesson ${index} of ${HOSPITAL_TUTORIALS.length - 1}`}
              </p>
              <h2 className="mt-0.5 text-lg font-bold text-neutral-900">{tutorial.title}</h2>
              <p className="mt-1 max-w-3xl text-sm text-neutral-600">{tutorial.summary}</p>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-neutral-800">What this lesson covers</h3>
              <ol className="mt-2 max-w-3xl list-decimal space-y-1.5 pl-5 text-sm text-neutral-700 marker:font-semibold marker:text-primary-700">
                {tutorial.steps.map((step) => (
                  <li key={step} className="pl-1">{step}</li>
                ))}
              </ol>
            </div>

            {screens.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-neutral-800">Try it yourself</h3>
                <div className="mt-2 flex flex-wrap gap-2">
                  {screens.map(({ to, label, icon }) => (
                    <Button key={to} to={to} variant="soft" size="sm" icon={icon}>
                      {label}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-between gap-2 border-t border-neutral-100 pt-4">
              <Button variant="secondary" size="sm" icon="fa-solid fa-arrow-left" disabled={!previous} onClick={() => openLesson(index - 1)}>
                Previous
              </Button>
              <Button size="sm" trailingIcon="fa-solid fa-arrow-right" disabled={!next} onClick={() => openLesson(index + 1)}>
                Next lesson
              </Button>
            </div>
          </div>
        </article>

        <nav aria-label="All lessons" className="rounded-xl border border-neutral-200 bg-white p-2 lg:sticky lg:top-4">
          <h2 className="px-2 py-1.5 text-sm font-semibold text-neutral-800">All lessons</h2>
          <ol className="space-y-0.5">
            {HOSPITAL_TUTORIALS.map((item, position) => {
              const isCurrent = position === index;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-current={isCurrent ? 'step' : undefined}
                    onClick={() => openLesson(position)}
                    className={`flex w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                      isCurrent ? 'bg-primary-50' : 'hover:bg-neutral-50'
                    }`}
                  >
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs ${
                        isCurrent ? 'bg-primary text-white' : 'bg-neutral-100 text-neutral-600'
                      }`}
                    >
                      <i className={item.icon} aria-hidden />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-[13px] font-semibold leading-snug ${isCurrent ? 'text-primary-700' : 'text-neutral-800'}`}>
                        {position > 0 && `${position}. `}{item.title}
                      </span>
                      <span className="text-xs tabular-nums text-neutral-500">{formatDuration(item.videos[0].seconds)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      </div>
    </div>
  );
}
