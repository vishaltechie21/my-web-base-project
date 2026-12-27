import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import {
  Alert,
  Button,
  Form,
  FormField,
  FormFieldSpan,
  FormGrid,
  Input,
  Modal,
  ModalActions,
} from '@shared/components/ui';
import Loader from '@shared/components/Loader';
import { errorMessage } from '@shared/utils/formatters';
import type { Form16Employer } from '../api/form16Api';
import { form16EmployerQuery, useForm16Mutations } from '../hooks/useForm16';

interface Form16EmployerModalProps {
  organizationId: string;
  year: number;
  onClose: () => void;
}

export default function Form16EmployerModal({ organizationId, year, onClose }: Form16EmployerModalProps) {
  const { data: saved, error } = useQuery(form16EmployerQuery(organizationId));
  const [changes, setChanges] = useState<Partial<Form16Employer>>({});
  const { saveEmployer } = useForm16Mutations(organizationId, year);
  const employer = saved && { ...saved, ...changes };

  const field = (key: keyof Form16Employer, label: string, placeholder?: string) => (
    <FormField label={label}>
      <Input
        value={employer?.[key] ?? ''}
        placeholder={placeholder}
        onChange={(event) => setChanges({ ...changes, [key]: event.target.value })}
      />
    </FormField>
  );

  const save = () => {
    if (!employer) return;
    saveEmployer.mutate(employer, {
      onSuccess: () => {
        toast.success('Employer details saved');
        onClose();
      },
      onError: (err) => toast.error(errorMessage(err)),
    });
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="Employer details"
      subtitle="Printed on every new certificate. Saved ones keep the details they were made with."
      icon="fa-solid fa-building"
      size="lg"
      footer={
        <ModalActions>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} loading={saveEmployer.isPending} disabled={!employer}>Save</Button>
        </ModalActions>
      }
    >
      {error ? (
        <Alert>{errorMessage(error)}</Alert>
      ) : !employer ? (
        <Loader label="Loading employer details..." />
      ) : (
        <Form onSubmit={save}>
          <FormGrid>
            {field('name', 'Employer name')}
            {field('place', 'Place')}
            <FormFieldSpan>{field('address', 'Address')}</FormFieldSpan>
            {field('pan', 'PAN', 'ABCDE1234F')}
            {field('tan', 'TAN', 'ABCD12345E')}
            {field('signatory', 'Signed by')}
            {field('designation', 'Designation')}
          </FormGrid>
          <button type="submit" hidden />
        </Form>
      )}
    </Modal>
  );
}
