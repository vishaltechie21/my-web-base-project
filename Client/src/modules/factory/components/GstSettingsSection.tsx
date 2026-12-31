/** Whether the factory charges GST, and at which rate from which day. */
import { Button, FormField, FormGrid, FormSection, Input, Select } from '@shared/components/ui';
import { useFactorySetup } from '../factoryQueries';

const SCHEMES = [
  { value: '', label: 'Choose' },
  { value: 'regular', label: 'Yes, GST bills' },
  { value: 'composition', label: 'No, composition scheme' },
  { value: 'none', label: 'No, not registered' },
];

/** As typed. The server checks it. */
export interface DraftGst {
  scheme: string;
  gstin: string;
  eway_limit: string;
  rules: Array<{ from: string; rate: string; upto: string; rate_above: string }>;
}
type Rule = DraftGst['rules'][number];
const BOXES: Array<{ key: Exclude<keyof Rule, 'from'>; label: string; hint?: string }> = [
  { key: 'rate', label: 'GST %' },
  { key: 'upto', label: 'Up to this price for one' },
  { key: 'rate_above', label: 'GST % above it' },
];

export default function GstSettingsSection({ value, onChange }: { value: DraftGst; onChange: (value: DraftGst) => void }) {
  const { states } = useFactorySetup();
  const { scheme, gstin, rules } = value;
  const patch = (index: number, change: Partial<Rule>) => onChange({ ...value, rules: rules.map((rule, position) => (position === index ? { ...rule, ...change } : rule)) });
  return (
    <FormSection title="GST bills" description="Check these with your CA. A new rate gets a new line with its first day, so old bills stay right.">
      <FormGrid columns={2}>
        <FormField label="Does the factory charge GST?">
          <Select value={scheme} options={SCHEMES} onChange={(event) => onChange({ ...value, scheme: event.target.value })} />
        </FormField>
        {scheme !== '' && scheme !== 'none' && (
          <FormField label="GSTIN of the factory" required hint={states.find(({ code }) => code === gstin.slice(0, 2))?.name}>
            <Input maxLength={15} className="uppercase" value={gstin} onChange={(event) => onChange({ ...value, gstin: event.target.value })} />
          </FormField>
        )}
        {scheme !== '' && scheme !== 'none' && (
          <FormField label="Remind about an e-way bill above" hint="₹50,000 with GST. Some states have another limit inside the state.">
            <Input type="number" min={0} step={1} inputMode="numeric" value={value.eway_limit} onChange={(event) => onChange({ ...value, eway_limit: event.target.value })} />
          </FormField>
        )}
      </FormGrid>
      {scheme === 'regular' && (
        <>
          <ul className="mt-3 space-y-2">
            {rules.map((rule, index) => (
              <li key={index} className="grid grid-cols-2 items-end gap-2 rounded-lg border border-neutral-200 p-2 sm:grid-cols-[9rem_1fr_1fr_1fr_auto]">
                <FormField label="From"><Input type="date" required aria-label={`First day of rate ${index + 1}`} value={rule.from} onChange={(event) => patch(index, { from: event.target.value })} /></FormField>
                {BOXES.map(({ key, label }) => (
                  <FormField key={key} label={label}>
                    <Input
                      type="number"
                      min={0}
                      step="any"
                      inputMode="decimal"
                      required={key === 'rate' || (key === 'rate_above' && rule.upto !== '')}
                      disabled={key === 'rate_above' && rule.upto === ''}
                      placeholder={key === 'upto' ? 'Any price' : ''}
                      aria-label={`${label}, rate ${index + 1}`}
                      value={rule[key]}
                      onChange={(event) => patch(index, { [key]: event.target.value })}
                    />
                  </FormField>
                ))}
                <Button variant="ghost" size="xs" icon="fa-solid fa-trash" aria-label={`Remove rate ${index + 1}`} onClick={() => onChange({ ...value, rules: rules.filter((_, position) => position !== index) })} />
              </li>
            ))}
          </ul>
          <Button className="mt-2 w-fit" variant="secondary" size="sm" icon="fa-solid fa-plus" onClick={() => onChange({ ...value, rules: [{ from: '', rate: '', upto: '', rate_above: '' }, ...rules] })}>Add rate</Button>
          <p className="mt-2 text-[11px] text-neutral-500">A product with its own GST % uses that. The price is after discount and before GST.</p>
        </>
      )}
    </FormSection>
  );
}
