import { useState } from 'react';
import { toast } from 'react-toastify';
import { Button } from '@shared/components/ui';
import { errorMessage } from '@shared/utils/errorMessage';
import { exportWorkbook } from '@shared/utils/exportWorkbook';

/** Downloads every row the current search finds, not only the page on screen. */
export default function ExcelButton({
  filename,
  rows,
  disabled,
}: {
  filename: string;
  rows: () => Promise<Array<Record<string, string | number>>>;
  disabled: boolean;
}) {
  const [isLoading, setIsLoading] = useState(false);
  const download = async () => {
    setIsLoading(true);
    try {
      await exportWorkbook(filename, [{ name: filename, rows: await rows() }]);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setIsLoading(false);
    }
  };
  return <Button variant="secondary" size="sm" icon="fa-solid fa-file-excel" loading={isLoading} disabled={disabled} onClick={() => void download()}>Excel</Button>;
}
