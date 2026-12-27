import { useState, useEffect } from 'react';
import { supabase } from '@core/supabase/client';
import { useProfile } from '@shared/hooks/useProfile';
import Swal from 'sweetalert2';
import { API_BASE_URL } from '@core/http/api';
import { Button, DataTable, PageHeader, type DataTableColumn } from '@shared/components/ui';

const webhookUrl = (token: string) => `${API_BASE_URL}/webhook/google-ads/${token}`;

const STEPS = [
  'Generate a token for the organization.',
  'Copy the details and send them to the organization.',
  'The organization points its website form at the address.',
  'Send one test entry and check that the lead appears in its CRM.',
];

interface OrganizationToken {
  id: string;
  name: string;
  email: string;
  organization_token: string | null;
  created_at: string;
}

export default function OrganizationTokens() {

  const { data: profile } = useProfile();
  const [organizations, setOrganizations] = useState<OrganizationToken[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState<string | null>(null);

  useEffect(() => {
    if (profile?.role === 'administrator') {
      fetchOrganizations();
    }
  }, [profile]);

  const fetchOrganizations = async () => {
    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('users')
        .select('id, name, email, organization_token, created_at')
        .eq('role', 'organization')
        .order('name');

      if (error) throw error;
      setOrganizations(data || []);
    } catch (error) {
      console.error('Error fetching organizations:', error);
      Swal.fire('Error', 'Failed to fetch organizations', 'error');
    } finally {
      setLoading(false);
    }
  };

  const generateToken = async (organizationId: string, organizationName: string) => {
    try {
      setGenerating(organizationId);

      // Generate a unique token
      const tokenPrefix = organizationName.toLowerCase().replace(/[^a-z]/g, '').substring(0, 3);
      const randomSuffix = Math.random().toString(36).substring(2, 10);
      const newToken = `${tokenPrefix}_${randomSuffix}`;

      // Check if token already exists
      const { data: existingToken } = await supabase
        .from('users')
        .select('id')
        .eq('organization_token', newToken)
        .single();

      if (existingToken) {
        // If token exists, generate a new one
        return generateToken(organizationId, organizationName);
      }

      // Update the organization with new token
      const { error } = await supabase
        .from('users')
        .update({ organization_token: newToken })
        .eq('id', organizationId);

      if (error) throw error;

      // Refresh the list
      await fetchOrganizations();

      Swal.fire({
        title: 'Token Generated!',
        html: `
          <div class="text-left">
            <p><strong>Organization:</strong> ${organizationName}</p>
            <p><strong>Token:</strong> <code class="bg-neutral-100 px-2 py-1 rounded">${newToken}</code></p>
            <p><strong>Integration URL:</strong></p>
            <code class="bg-primary-100 px-2 py-1 rounded block mt-2">${webhookUrl(newToken)}</code>
          </div>
        `,
        icon: 'success',
        confirmButtonText: 'Copy URL',
        showCancelButton: true,
        cancelButtonText: 'Close'
      }).then((result) => {
        if (result.isConfirmed) {
          navigator.clipboard.writeText(webhookUrl(newToken));
          Swal.fire('Copied!', 'Integration URL copied to clipboard', 'success');
        }
      });

    } catch (error) {
      console.error('Error generating token:', error);
      Swal.fire('Error', 'Failed to generate token', 'error');
    } finally {
      setGenerating(null);
    }
  };

  const copyIntegrationDetails = (organization: OrganizationToken) => {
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

    navigator.clipboard.writeText(details);
    Swal.fire('Copied!', 'Integration details copied to clipboard', 'success');
  };

  const columns: DataTableColumn<OrganizationToken>[] = [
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

      <DataTable
        data={organizations}
        columns={columns}
        loading={loading}
        searchKeys={['name', 'email', 'organization_token']}
        searchPlaceholder="Search organization or token"
        emptyTitle="No organizations yet"
        rowActions={(org) =>
          org.organization_token ? (
            <Button size="xs" variant="secondary" icon="fas fa-copy" onClick={() => copyIntegrationDetails(org)}>
              Copy
            </Button>
          ) : (
            <Button size="xs" icon="fas fa-plus" loading={generating === org.id} onClick={() => void generateToken(org.id, org.name)}>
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
