import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { Alert, Button, DataTable } from '@shared/components/ui';
import { errorMessage, formatDate, formatMoney } from '@shared/utils/formatters';
import type { Form16Certificate } from '../api/form16Api';
import { certificateName, financialYearLabel, form16Totals } from '../engine/form16';
import { myForm16Query } from '../hooks/useForm16';

/** Self-service: the signed-in employee's own issued certificates. */
export default function MyForm16() {
  const { data = [], isLoading, error } = useQuery(myForm16Query);
  const [downloading, setDownloading] = useState<string | null>(null);

  const download = async (certificate: Form16Certificate) => {
    setDownloading(certificate.id);
    try {
      const { downloadForm16 } = await import('../utils/form16Pdf');
      await downloadForm16(certificate);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDownloading(null);
    }
  };

  if (error) return <Alert>{errorMessage(error)}</Alert>;
  return (
    <DataTable
      title="Form 16"
      data={data}
      loading={isLoading}
      showSearch={false}
      emptyTitle="No Form 16 yet"
      emptyDescription="It shows here once HR issues it, usually by 15 June after the financial year ends."
      emptyIcon="fa-file-invoice"
      columns={[
        {
          key: 'financial_year',
          header: 'Year',
          render: (_, row) => `${certificateName(row.financial_year)}, ${financialYearLabel(row.financial_year)}`,
        },
        {
          key: 'gross',
          header: 'Gross salary',
          align: 'right',
          phone: true,
          render: (_, row) => formatMoney(form16Totals(row.data.amounts).grossSalary),
        },
        {
          key: 'tds',
          header: 'Tax deducted',
          align: 'right',
          phone: true,
          render: (_, row) => formatMoney(row.data.quarters.reduce((sum, quarter) => sum + quarter.deducted, 0)),
        },
        { key: 'issued_at', header: 'Issued on', phone: true, render: (_, row) => formatDate(row.issued_at) },
      ]}
      rowActionsHeader="Download"
      rowActions={(row) => (
        <Button
          size="xs"
          variant="secondary"
          icon="fa-solid fa-download"
          loading={downloading === row.id}
          onClick={() => download(row)}
        >
          Download PDF
        </Button>
      )}
    />
  );
}
