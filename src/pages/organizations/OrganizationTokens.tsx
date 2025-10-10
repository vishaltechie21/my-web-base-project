import React, { useState, useEffect } from 'react';
import { supabase } from '../../../supabase/lib/supabase';
import { useProfile } from '../../hooks/useProfile';
import Swal from 'sweetalert2';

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
        .eq('role', 'super_admin')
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
            <code class="bg-primary-100 px-2 py-1 rounded block mt-2">https://your-crm-backend.com/webhook/google-ads/${newToken}</code>
          </div>
        `,
        icon: 'success',
        confirmButtonText: 'Copy URL',
        showCancelButton: true,
        cancelButtonText: 'Close'
      }).then((result) => {
        if (result.isConfirmed) {
          navigator.clipboard.writeText(`https://your-crm-backend.com/webhook/google-ads/${newToken}`);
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

  const regenerateToken = async (organizationId: string, organizationName: string) => {
    const result = await Swal.fire({
      title: 'Regenerate Token?',
      text: 'This will invalidate the current token and generate a new one.',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Yes, regenerate',
      cancelButtonText: 'Cancel'
    });

    if (result.isConfirmed) {
      await generateToken(organizationId, organizationName);
    }
  };

  const copyIntegrationDetails = (organization: OrganizationToken) => {
    const integrationUrl = `https://your-crm-backend.com/api/webhooks/leads/${organization.organization_token}`;
    
    const details = `
Organization: ${organization.name}
Token: ${organization.organization_token}
Integration URL: ${integrationUrl}

Required Fields:
- name (Full Name)
- email (Email Address)
- phone (Phone Number)

Optional Fields:
- company (Company Name)
- subject (Subject)
- message (Message)
- location (Location)
- areaInYards (Area in Yards)

Example Integration:
<form action="${integrationUrl}" method="POST">
    <input type="text" name="name" required>
    <input type="email" name="email" required>
    <input type="tel" name="phone" required>
    <button type="submit">Submit</button>
</form>
    `;

    navigator.clipboard.writeText(details);
    Swal.fire('Copied!', 'Integration details copied to clipboard', 'success');
  };

  if (profile?.role !== 'administrator') {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-error-light rounded-full mb-4">
            <i className="fas fa-lock text-error text-2xl"></i>
          </div>
          <h3 className="text-xl font-semibold text-neutral-900 mb-2">Access Denied</h3>
          <p className="text-neutral-600">Only administrators can manage organization tokens.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center mb-4">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-key text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Organization Tokens</h1>
            <p className="text-neutral-600 text-lg">
              Manage integration tokens for website lead submissions
            </p>
          </div>
        </div>
      </div>

      {/* Organizations List */}
      <div className="bg-white rounded-lg shadow-lg border overflow-hidden">
        {loading ? (
          <div className="p-12 text-center">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-primary-100 rounded-full mb-4">
              <i className="fas fa-spinner fa-spin text-primary text-2xl"></i>
            </div>
            <h3 className="text-lg font-semibold text-neutral-900 mb-2">Loading...</h3>
            <p className="text-neutral-600">Fetching organization tokens...</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-neutral-200">
              <thead className="bg-neutral-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">
                    Organization
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">
                    Email
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">
                    Token
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-neutral-500 uppercase tracking-wider">
                    Integration URL
                  </th>
                  <th className="px-6 py-3 text-center text-xs font-medium text-neutral-500 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-neutral-200">
                {organizations.map((org) => (
                  <tr key={org.id} className="hover:bg-neutral-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center">
                        <div className="w-10 h-10 bg-primary-100 rounded-full flex items-center justify-center mr-3">
                          <i className="fas fa-building text-primary"></i>
                        </div>
                        <div>
                          <div className="text-sm font-medium text-neutral-900">{org.name}</div>
                          <div className="text-sm text-neutral-500">Super Admin</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-900">
                      {org.email}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {org.organization_token ? (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-success-light text-success-dark">
                          <i className="fas fa-check-circle mr-1"></i>
                          {org.organization_token}
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-neutral-100 text-neutral-800">
                          <i className="fas fa-times-circle mr-1"></i>
                          No Token
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-500">
                      {org.organization_token ? (
                        <code className="bg-neutral-100 px-2 py-1 rounded text-xs">
                          /api/webhooks/leads/{org.organization_token}
                        </code>
                      ) : (
                        <span className="text-neutral-400">Generate token first</span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-500 text-center">
                      <div className="flex items-center justify-center space-x-2">
                        {org.organization_token ? (
                          <>
                            <button
                              onClick={() => copyIntegrationDetails(org)}
                              className="bg-primary text-white px-3 py-1 rounded text-xs hover:bg-primary-dark transition-colors"
                              title="Copy Integration Details"
                            >
                              <i className="fas fa-copy mr-1"></i>
                              Copy
                            </button>
                            <button
                              onClick={() => regenerateToken(org.id, org.name)}
                              className="bg-yellow-500 text-white px-3 py-1 rounded text-xs hover:bg-yellow-600 transition-colors cursor-pointer"
                              title="Regenerate Token"
                            >
                              <i className="fas fa-sync mr-1"></i>
                              Regenerate
                            </button>
                          </>
                        ) : (
                          <button
                            onClick={() => generateToken(org.id, org.name)}
                            disabled={generating === org.id}
                            className="bg-green-500 text-white px-3 py-1 rounded text-xs hover:bg-green-600 transition-colors disabled:opacity-50 cursor-pointer"
                            title="Generate Token"
                          >
                            {generating === org.id ? (
                              <i className="fas fa-spinner fa-spin mr-1"></i>
                            ) : (
                              <i className="fas fa-plus mr-1"></i>
                            )}
                            Generate
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Instructions */}
      <div className="mt-8 bg-primary-100 border border-primary-100 rounded-lg p-6">
        <h3 className="text-lg font-semibold text-primary-dark mb-3">
          <i className="fas fa-info-circle mr-2"></i>
          How to Use Organization Tokens
        </h3>
        <div className="text-primary-dark space-y-2">
          <p><strong>1. Generate Token:</strong> Click "Generate" for each organization to create a unique token.</p>
          <p><strong>2. Copy Integration Details:</strong> Click "Copy" to get all integration information.</p>
          <p><strong>3. Send to Organization:</strong> Share the integration details with the organization.</p>
          <p><strong>4. Update Website Form:</strong> Organization updates their form to use the integration URL.</p>
          <p><strong>5. Test Integration:</strong> Verify that leads appear in the correct organization's CRM.</p>
        </div>
      </div>
    </div>
  );
}
