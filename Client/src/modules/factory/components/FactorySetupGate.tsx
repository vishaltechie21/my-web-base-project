/** Loads what every factory screen needs, and asks for the type of factory the first time. */
import { useState, type ReactNode } from 'react';
import { useMutation } from '@tanstack/react-query';
import Loader from '@shared/components/Loader';
import { Alert, Button, EmptyState, OptionCard } from '@shared/components/ui';
import { factoryApi } from '@shared/api/factoryApi';
import { errorMessage } from '@shared/utils/errorMessage';
import type { FactorySetup } from '../factoryTypes';
import { useFactoryAccess, useSetupQuery, useSetupUpdate } from '../factoryQueries';
import OutboxBanner from './OutboxBanner';

const TYPE_ICONS: Record<string, string> = {
  shoes: 'fa-solid fa-shoe-prints',
  garments: 'fa-solid fa-shirt',
  furniture: 'fa-solid fa-couch',
  electronics: 'fa-solid fa-microchip',
  dye: 'fa-solid fa-flask',
  toys: 'fa-solid fa-puzzle-piece',
};

function ChooseFactoryType({ setup }: { setup: FactorySetup }) {
  const [type, setType] = useState('');
  const updateSetup = useSetupUpdate();
  const start = useMutation({
    mutationFn: () => factoryApi.saveSettings({ factory_type: type }),
    onSuccess: (saved) => updateSetup(() => saved),
  });
  return (
    <div className="mx-auto max-w-2xl space-y-4 py-10">
      <div>
        <h1 className="text-lg font-bold text-neutral-900">What do you make?</h1>
        <p className="text-sm text-neutral-600">This fills in units, categories and fields to start with. You can change all of it later.</p>
      </div>
      {start.isError && <Alert>{errorMessage(start.error)}</Alert>}
      <div role="radiogroup" aria-label="Type of factory" className="grid gap-3 sm:grid-cols-2">
        {setup.factory_types.map(({ key, label }) => (
          <OptionCard key={key} title={label} icon={TYPE_ICONS[key] ?? 'fa-solid fa-industry'} selected={type === key} onSelect={() => setType(key)} />
        ))}
      </div>
      <Button disabled={!type} loading={start.isPending} onClick={() => start.mutate()}>Start</Button>
    </div>
  );
}

export default function FactorySetupGate({ children }: { children: ReactNode }) {
  const { manage } = useFactoryAccess();
  const query = useSetupQuery();
  if (query.isPending) return <Loader label="Opening the factory..." embedded />;
  if (!query.data) {
    return <Alert className="m-4" action={<Button variant="secondary" size="xs" onClick={() => void query.refetch()}>Try again</Button>}>{errorMessage(query.error)}</Alert>;
  }
  if (query.data.settings) return <><OutboxBanner />{children}</>;
  if (manage) return <ChooseFactoryType setup={query.data} />;
  return <EmptyState icon="fa-industry" title="The factory is not set up yet" description="Ask the owner to open Factory once and choose what you make." />;
}
