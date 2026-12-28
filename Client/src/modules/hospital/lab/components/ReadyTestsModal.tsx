/** Common tests to copy into the hospital's own list, so nobody types them all. */
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { Button } from '@shared/components/ui/Button';
import { Checkbox } from '@shared/components/ui/Input';
import { Modal, ModalActions } from '@shared/components/ui/Modal';
import { hospitalLabApi, type ReadyLabTest } from '@shared/api/hospitalApi';
import { useLabTests } from '../useLabTests';
import { errorMessage } from './labFormat';

export default function ReadyTestsModal({ onClose }: { onClose: () => void }) {
  const { tests, refresh } = useLabTests();
  // A large file, so it is fetched only when this opens.
  const { data } = useQuery({
    queryKey: ['hms-lab-ready-tests'],
    queryFn: async () => (await import('../data/readyTests.json')).default as ReadyLabTest[],
    staleTime: Infinity,
  });
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set());
  const [saving, setSaving] = useState(false);

  const groups = useMemo(() => {
    const have = new Set(tests.map((test) => test.name.toLowerCase()));
    const byCategory = new Map<string, ReadyLabTest[]>();
    for (const test of data ?? []) {
      if (have.has(test.name.toLowerCase())) continue;
      const category = test.category ?? 'Other';
      byCategory.set(category, [...(byCategory.get(category) ?? []), test]);
    }
    return [...byCategory];
  }, [data, tests]);
  const offered = groups.flatMap(([, entries]) => entries);
  const chosen = offered.filter((test) => !skipped.has(test.name));

  const skip = (names: string[], on: boolean) =>
    setSkipped((current) => {
      const next = new Set(current);
      for (const name of names) if (on) next.add(name); else next.delete(name);
      return next;
    });

  const add = async () => {
    // A package needs its tests, even ones that were unticked.
    const names = new Set(chosen.flatMap((test) => [test.name, ...(test.tests ?? [])]));
    setSaving(true);
    try {
      const { added } = await hospitalLabApi.addReadyTests(offered.filter((test) => names.has(test.name)));
      toast.success(`${added} tests added. Set their prices and check the ranges.`);
      void refresh();
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
      setSaving(false);
    }
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Common tests"
      subtitle="Added with their values, units and normal ranges. Each one waits until you set its price and the pathologist checks its ranges."
      icon="fa-solid fa-list-check"
      size="lg"
      disableDismiss={saving}
      footer={
        <ModalActions>
          <Button variant="secondary" size="sm" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button size="sm" icon="fa-solid fa-plus" loading={saving} disabled={chosen.length === 0} onClick={() => void add()}>
            Add {chosen.length} tests
          </Button>
        </ModalActions>
      }
    >
      {data && offered.length === 0 && (
        <p className="py-8 text-center text-xs text-neutral-500">Every common test is already in your list.</p>
      )}
      <div className="space-y-4">
        {groups.map(([category, entries]) => {
          const names = entries.map((test) => test.name);
          const all = names.every((name) => !skipped.has(name));
          return (
            <section key={category}>
              <Checkbox
                checked={all}
                onChange={() => skip(names, all)}
                label={<span className="font-bold text-neutral-900">{category}</span>}
                className="mb-1.5 border-b border-neutral-200 pb-1.5"
              />
              <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
                {entries.map((test) => (
                  <Checkbox
                    key={test.name}
                    checked={!skipped.has(test.name)}
                    onChange={() => skip([test.name], !skipped.has(test.name))}
                    label={test.name}
                    description={test.tests ? `Package of ${test.tests.length} tests` : undefined}
                  />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </Modal>
  );
}
