import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import Swal from 'sweetalert2';
import { API_BASE_URL } from '@core/http/api';
import { Alert, Button, DataTable, PageHeader, type DataTableColumn } from '@shared/components/ui';
import { errorMessage } from '@shared/utils/errorMessage';
import {
  ORGANIZATIONS_KEY,
  OrganizationAdminApi,
  useManagedOrganizations,
  type ManagedOrganization,
} from '../api/organizationAdminApi';

const webhookUrl = (token: string) => `${API_BASE_URL}/webhook/google-ads/${token}`;

const STEPS = [
  'Generate a token for the organization.',
  'Copy the details and send them to the organization.',
  'The organization points its website form at the address.',
  'Send one test entry and check that the lead appears in its CRM.',
];

export default function OrganizationTokens() {
  const queryClient = useQueryClient();
  const { data: organizations = [], isLoading, error, refetch } = useManagedOrganizations();
  const [generating, setGenerating] = useState<string | null>(null);

  const copy = async (text: string, message: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(message);
    } catch {
      toast.error('The browser did not allow copying. Select the text and copy it.');
    }
  };

  const generateToken = async (organization: ManagedOrganization) => {
    setGenerating(organization.id);
    try {
      const { token } = await OrganizationAdminApi.createToken(organization.id);
      await queryClient.invalidateQueries({ queryKey: ORGANIZATIONS_KEY });
      const result = await Swal.fire({
        title: 'Token created',
        text: webhookUrl(token),
        icon: 'success',
        confirmButtonText: 'Copy address',
        showCancelButton: true,
        cancelButtonText: 'Close',
      });
      if (result.isConfirmed) await copy(webhookUrl(token), 'Address copied');
    } catch (error) {
      toast.error(errorMessage(error, 'The token was not created'));
    } finally {
      setGenerating(null);
    }
  };

  const copyIntegrationDetails = (organization: ManagedOrganization) => {
    const integrationUrl = webhookUrl(organization.organization_token ?? '');

    const details = `
Organization: ${organization.name}
Token: ${organization.organization_token}
Integration URL: ${integrationUrl}

Fields the address reads (an email or a phone is required):
- formData[firstName]
- formData[lastName]
- formData[email]
- formData[phone]
- formData[company]
- formData[city]

Example form:
<form action="${integrationUrl}" method="POST">
    <input type="text" name="formData[firstName]" required>
    <input type="email" name="formData[email]" required>
    <input type="tel" name="formData[phone]" required>
    <button type="submit">Submit</button>
</form>
    `;

    void copy(details, 'Integration details copied');
  };

  const columns: DataTableColumn<ManagedOrganization>[] = [
    {
      key: 'name',
      header: 'Organization',
      render: (_, org) => (
        <div className="min-w-0">
          <div className="font-semibold text-neutral-900">{org.name}</div>
          <div className="truncate text-xs text-neutral-500">{org.email}</div>
        </div>
      ),
    },
    {
      key: 'organization_token',
      header: 'Token',
      phone: true,
      render: (_, org) =>
        org.organization_token ? <code className="text-xs">{org.organization_token}</code> : <span className="text-neutral-400">No token</span>,
    },
    {
      key: 'url',
      header: 'Address',
      render: (_, org) =>
        org.organization_token ? (
          <code className="break-all text-xs text-neutral-600">{webhookUrl(org.organization_token)}</code>
        ) : (
          <span className="text-neutral-400">-</span>
        ),
    },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl">
      <PageHeader
        title="Organization Tokens"
        subtitle="Tokens that let a website send leads to an organization."
        icon="fas fa-key"
      />

      {error && (
        <Alert
          className="mb-3"
          action={
            <Button size="xs" variant="secondary" onClick={() => void refetch()}>
              Try again
            </Button>
          }
        >
          {errorMessage(error)}
        </Alert>
      )}

      <DataTable
        data={organizations}
        columns={columns}
        loading={isLoading}
        searchKeys={['name', 'email', 'organization_token']}
        searchPlaceholder="Search organization or token"
        emptyTitle="No organizations yet"
        rowActions={(org) =>
          org.organization_token ? (
            <Button size="xs" variant="secondary" icon="fas fa-copy" onClick={() => copyIntegrationDetails(org)}>
              Copy
            </Button>
          ) : (
            <Button size="xs" icon="fas fa-plus" loading={generating === org.id} onClick={() => void generateToken(org)}>
              Generate
            </Button>
          )
        }
      />

      <section className="mt-4 rounded-xl border border-neutral-200 bg-white p-4">
        <h2 className="mb-2 text-sm font-semibold text-neutral-900">How to use a token</h2>
        <ol className="list-decimal space-y-1 pl-5 text-xs text-neutral-600">
          {STEPS.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      </section>
    </div>
  );
}
