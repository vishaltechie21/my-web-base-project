import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import {
  Alert,
  Button,
  Checkbox,
  Form,
  FormField,
  FormGrid,
  FormSection,
  Input,
  Modal,
  ModalActions,
  Select,
} from '@shared/components/ui';
import Loader from '@shared/components/Loader';
import { cn } from '@shared/utils/cn';
import { errorMessage, formatMoney } from '@shared/utils/formatters';
import {
  draftFromPayroll,
  finalForm16,
  type Form16Data,
  type Form16Detail,
} from '../api/form16Api';
import {
  applyRegime,
  certificateName,
  EXEMPTION_LINES,
  financialYearLabel,
  form16Totals,
  GROSS_LINES,
  hasTaxRates,
  incomeTax,
  INVESTMENT_LINES,
  isAllowed,
  lineLabel,
  OTHER_INCOME_LINES,
  SALARY_DEDUCTION_LINES,
  standardDeduction,
  type Form16AmountKey,
  type IncomeTax,
  type TaxRegime,
} from '../engine/form16';
import { form16DetailQuery, useForm16Mutations } from '../hooks/useForm16';

interface Form16FormModalProps {
  organizationId: string;
  employeeId: string;
  employeeName: string;
  year: number;
  onClose: () => void;
}

export default function Form16FormModal(props: Form16FormModalProps) {
  const { organizationId, employeeId, employeeName, year, onClose } = props;
  const { data: detail, error, isFetching } = useQuery(form16DetailQuery(organizationId, employeeId, year));

  if (detail && !isFetching) return <Form16Editor {...props} detail={detail} />;
  return (
    <Modal isOpen onClose={onClose} title={certificateName(year)} subtitle={employeeName} size="xl">
      {error ? <Alert>{errorMessage(error)}</Alert> : <Loader label="Adding up payroll..." />}
    </Modal>
  );
}

const TAX_LINES: Array<{ key: keyof IncomeTax; label: string }> = [
  { key: 'tax', label: 'Tax on income' },
  { key: 'rebate', label: 'Rebate' },
  { key: 'surcharge', label: 'Surcharge' },
  { key: 'cess', label: 'Cess' },
];

/** Age on the last day of the financial year; the old regime depends on it. */
function ageInYear(dateOfBirth: string | null, year: number): number {
  if (!dateOfBirth) return 0;
  const [born, month] = dateOfBirth.split('-').map(Number);
  return year + 1 - born - (month > 3 ? 1 : 0);
}

const sameTax = (a: IncomeTax, b: IncomeTax | null) => TAX_LINES.every(({ key }) => a[key] === b?.[key]);

interface AmountFieldProps {
  label: string;
  hint?: string;
  value: number;
  /** Left out for an amount the app works out. */
  onChange?: (value: number) => void;
}

function AmountField({ label, hint, value, onChange }: AmountFieldProps) {
  // Keeps what is being typed, such as "-" or "10.", until it is a number.
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <FormField label={label} hint={hint}>
      <Input
        inputMode="decimal"
        className={cn('text-right tabular-nums', !onChange && 'bg-neutral-50')}
        readOnly={!onChange}
        value={draft ?? (value === 0 ? '' : String(value))}
        placeholder="0"
        onChange={(event) => {
          const typed = event.target.value.replace(/,/g, '');
          if (!/^-?\d*\.?\d{0,2}$/.test(typed)) return;
          setDraft(typed);
          onChange?.(Number(typed) || 0);
        }}
        onBlur={() => setDraft(null)}
      />
    </FormField>
  );
}

function Form16Editor({
  organizationId,
  employeeId,
  employeeName,
  year,
  onClose,
  detail,
}: Form16FormModalProps & { detail: Form16Detail }) {
  const { save } = useForm16Mutations(organizationId, year);
  const [data, setData] = useState<Form16Data>(() => detail.certificate?.data ?? draftFromPayroll(detail, year));
  const age = ageInYear(detail.employee.date_of_birth, year);

  const taxFor = ({ regime, amounts }: Form16Data) =>
    incomeTax(year, regime, form16Totals(applyRegime(amounts, regime)).taxableIncome, age);
  const [automatic, setAutomatic] = useState(
    () => hasTaxRates(year) && (!detail.certificate || sameTax(data.amounts, taxFor(data)))
  );

  const final = finalForm16(
    automatic ? { ...data, amounts: { ...data.amounts, ...taxFor(data) } } : data
  );
  const totals = form16Totals(final.amounts);
  const deducted = data.quarters.reduce((sum, quarter) => sum + quarter.deducted, 0);
  const deposited = data.quarters.reduce((sum, quarter) => sum + quarter.deposited, 0);

  const setAmount = (key: Form16AmountKey, value: number) =>
    setData((current) => ({ ...current, amounts: { ...current.amounts, [key]: value } }));
  const setQuarter = (index: number, change: Partial<Form16Data['quarters'][number]>) =>
    setData((current) => ({
      ...current,
      quarters: current.quarters.map((quarter, i) => (i === index ? { ...quarter, ...change } : quarter)),
    }));
  const setText = (group: 'employer' | 'employee', key: string, value: string) =>
    setData((current) => ({ ...current, [group]: { ...current[group], [key]: value } }));
  const setRegime = (regime: TaxRegime) =>
    setData((current) => ({
      ...current,
      regime,
      amounts: {
        ...current.amounts,
        standardDeduction: standardDeduction(year, regime),
        // A saved new-regime draft no longer has these; payroll does.
        professionalTax: current.amounts.professionalTax || detail.payroll.professionalTax,
        d80C: current.amounts.d80C || detail.payroll.providentFund,
      },
    }));

  const submit = (issue: boolean) =>
    save.mutate(
      { employeeId, data: final, issue },
      {
        onSuccess: () => {
          toast.success(issue ? `Issued. ${employeeName} can now download it.` : 'Draft saved');
          onClose();
        },
      }
    );

  const amountFields = (
    lines: ReadonlyArray<{ key: Form16AmountKey; label: string; section?: string; oldOnly?: boolean; cap?: number }>
  ) =>
    lines
      .filter((line) => isAllowed(line, data.regime))
      .map((line) => (
        <AmountField
          key={line.key}
          label={lineLabel(line, year)}
          hint={line.cap && data.amounts[line.key] > line.cap ? `Counted up to ${formatMoney(line.cap)}` : undefined}
          value={data.amounts[line.key]}
          onChange={(value) => setAmount(line.key, value)}
        />
      ));
  const textField = (group: 'employer' | 'employee', key: string, label: string, type = 'text') => (
    <FormField label={label}>
      <Input
        type={type}
        value={(data[group] as Record<string, string>)[key]}
        onChange={(event) => setText(group, key, event.target.value)}
      />
    </FormField>
  );
  const section = (title: string, total: number, children: ReactNode) => (
    <FormSection
      title={title}
      actions={<span className="text-xs font-bold tabular-nums text-neutral-800">{formatMoney(total)}</span>}
    >
      <FormGrid columns={4}>{children}</FormGrid>
    </FormSection>
  );

  return (
    <Modal
      isOpen
      onClose={onClose}
      closeOnBackdrop={false}
      disableDismiss={save.isPending}
      icon="fa-solid fa-file-invoice"
      title={`${certificateName(year)} for ${employeeName}`}
      subtitle={`April ${year} to March ${year + 1}, from ${detail.payroll.months} finalized payroll ${detail.payroll.months === 1 ? 'month' : 'months'}`}
      size="xl"
      footer={
        <ModalActions>
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>Cancel</Button>
          <Button variant="secondary" onClick={() => submit(false)} disabled={save.isPending}>Save draft</Button>
          <Button icon="fa-solid fa-paper-plane" onClick={() => submit(true)} loading={save.isPending}>
            Issue to employee
          </Button>
        </ModalActions>
      }
    >
      <Form onSubmit={() => submit(false)}>
        {detail.payroll.months > 0 && detail.payroll.months < 12 && (
          <Alert tone="warning">
            Payroll has {detail.payroll.months} of 12 months for {financialYearLabel(year)}. Add salary and tax for any
            month paid outside this app.
          </Alert>
        )}

        <FormSection title="Employee and employer">
          <FormGrid columns={4}>
            {textField('employee', 'name', 'Employee name')}
            {textField('employee', 'pan', 'Employee PAN')}
            {textField('employee', 'from', 'Employed from', 'date')}
            {textField('employee', 'to', 'Employed to', 'date')}
            {textField('employer', 'name', 'Employer name')}
            {textField('employer', 'pan', 'Employer PAN')}
            {textField('employer', 'tan', 'Employer TAN')}
            {textField('employer', 'signatory', 'Signed by')}
            {textField('employer', 'address', 'Employer address')}
            {textField('employer', 'designation', 'Signatory designation')}
            <FormField label="Tax regime">
              <Select value={data.regime} onChange={(event) => setRegime(event.target.value as TaxRegime)}>
                <option value="new">New regime</option>
                <option value="old">Old regime</option>
              </Select>
            </FormField>
            <FormField label="TRACES certificate no.">
              <Input
                value={data.certificateNo}
                onChange={(event) => setData({ ...data, certificateNo: event.target.value })}
              />
            </FormField>
          </FormGrid>
        </FormSection>

        <FormSection title="Tax deducted each quarter">
          {data.quarters.map((quarter, index) => (
            <FormGrid key={index} columns={4}>
              <AmountField
                label={`Q${index + 1} salary paid`}
                value={quarter.paid}
                onChange={(paid) => setQuarter(index, { paid })}
              />
              <AmountField
                label={`Q${index + 1} tax deducted`}
                value={quarter.deducted}
                onChange={(deducted) => setQuarter(index, { deducted })}
              />
              <AmountField
                label={`Q${index + 1} tax deposited`}
                value={quarter.deposited}
                onChange={(deposited) => setQuarter(index, { deposited })}
              />
              <FormField label={`Q${index + 1} TDS return receipt no.`}>
                <Input
                  value={quarter.receiptNo}
                  onChange={(event) => setQuarter(index, { receiptNo: event.target.value })}
                />
              </FormField>
            </FormGrid>
          ))}
          {deposited !== deducted && (
            <Alert
              tone="warning"
              action={
                <Button
                  size="xs"
                  variant="secondary"
                  onClick={() => data.quarters.forEach(({ deducted: all }, index) => setQuarter(index, { deposited: all }))}
                >
                  All of it was deposited
                </Button>
              }
            >
              Tax deposited is {formatMoney(deposited)} and tax deducted is {formatMoney(deducted)}. They should match
              before you issue this.
            </Alert>
          )}
        </FormSection>

        {section('Gross salary', totals.grossSalary, amountFields(GROSS_LINES))}
        {section('Exempt allowances', totals.exemptions, amountFields(EXEMPTION_LINES))}
        {section(
          'Salary income after deductions',
          totals.salaryIncome,
          <>
            {amountFields(SALARY_DEDUCTION_LINES)}
            {amountFields([{ key: 'previousEmployer', label: 'Salary from other employers' }])}
          </>
        )}
        {section('Other income', totals.otherIncome, amountFields(OTHER_INCOME_LINES))}
        {section('Investments and other deductions', totals.investments, amountFields(INVESTMENT_LINES))}

        <FormSection
          title="Tax"
          actions={
            <span className="text-xs font-bold tabular-nums text-neutral-800">
              On {formatMoney(totals.taxableIncome)}
            </span>
          }
        >
          {hasTaxRates(year) ? (
            <Checkbox
              label="Work out the tax for me"
              checked={automatic}
              onChange={(event) => {
                // Turning it off starts from the figures worked out so far.
                setData((current) => ({ ...current, amounts: { ...current.amounts, ...taxFor(current) } }));
                setAutomatic(event.target.checked);
              }}
            />
          ) : (
            <Alert tone="info">Tax rates for this year are not in the app. Enter the tax yourself.</Alert>
          )}
          <FormGrid columns={4}>
            {automatic
              ? TAX_LINES.map(({ key, label }) => (
                  <AmountField key={key} label={label} value={final.amounts[key]} />
                ))
              : amountFields(TAX_LINES)}
            {amountFields([{ key: 'relief', label: 'Relief for arrears', section: '89' }])}
          </FormGrid>
          <div className="flex flex-wrap justify-between gap-2 rounded-lg bg-primary-50 px-3 py-2 text-xs font-semibold text-neutral-800">
            <span>Net tax for the year: {formatMoney(totals.netTaxPayable)}</span>
            <span>Tax deducted: {formatMoney(deducted)}</span>
            <span>
              {deducted >= totals.netTaxPayable ? 'Extra deducted' : 'Still to pay'}:{' '}
              {formatMoney(Math.abs(totals.netTaxPayable - deducted))}
            </span>
          </div>
        </FormSection>

        {save.error && <Alert>{errorMessage(save.error)}</Alert>}
      </Form>
    </Modal>
  );
}
