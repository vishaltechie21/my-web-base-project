import { useState, useEffect } from 'react';
import { useProfile } from '@shared/hooks/useProfile';
import WebsiteConfigModal from '../../../components/integrations/WebsiteConfigModal';
import { WebsiteManagementService, type Website } from '../../../services/websiteManagementService';
import { formatDate } from '@shared/utils/dateFormat';
import { API_BASE_URL } from '@core/http/api';
import { toast } from 'sonner';

export default function WebsiteIntegrations() {
  const { data: user, loading: profileLoading } = useProfile();
  const [websites, setWebsites] = useState<Website[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showWebsiteModal, setShowWebsiteModal] = useState(false);
  const [selectedWebsite, setSelectedWebsite] = useState<Website | null>(null);

  // Load websites
  useEffect(() => {
    if (user?.organization_token) {
      loadWebsites();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.organization_token]);

  const loadWebsites = async () => {
    try {
      if (!user?.organization_token) {
        throw new Error('Organization token not found');
      }
      const websitesData = await WebsiteManagementService.getWebsites(user.organization_token);
      setWebsites(websitesData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load websites');
    } finally {
      setLoading(false);
    }
  };

  const handleConfigureWebsite = () => {
    setSelectedWebsite(null);
    setShowWebsiteModal(true);
  };

  const handleEditWebsite = (website: Website) => {
    setSelectedWebsite(website);
    setShowWebsiteModal(true);
  };

  const handleWebsiteModalClose = () => {
    setShowWebsiteModal(false);
    setSelectedWebsite(null);
  };

  const handleWebsiteSave = () => {
    loadWebsites(); // Reload websites after save
  };

  if (profileLoading || loading) {
    return (
      <div className="mx-auto w-full max-w-7xl">
        <div className="animate-pulse">
          <div className="h-8 bg-neutral-200 rounded w-1/4 mb-4"></div>
          <div className="h-4 bg-neutral-200 rounded w-1/2 mb-8"></div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="h-64 bg-neutral-200 rounded-lg"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl">
      
      <div className="mb-8">
        <div className="flex items-center mb-2">
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-globe text-white text-xl"></i>
          </div>
          <h1 className="text-4xl font-bold text-neutral-800">Website Integrations</h1>
        </div>
        <p className="text-neutral-600 text-lg mb-6">
          Capture leads directly from your website forms and landing pages
        </p>

        {error && (
          <div className="bg-error/10 border border-error/20 rounded-lg p-4 mb-6">
            <div className="flex items-center">
              <i className="fas fa-exclamation-triangle text-error mr-2"></i>
              <span className="text-error font-medium">Error: {error}</span>
            </div>
          </div>
        )}
      </div>

      <div className="mb-8 bg-white border border-neutral-200 rounded-lg p-6 shadow-sm">
        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center text-primary font-semibold text-lg">
            <i className="far fa-paper-plane mr-2 text-xl"></i>
            POST API Endpoint
          </div>
          <button className="text-neutral-400 hover:text-neutral-600 transition-colors">
            <i className="fas fa-pencil-alt"></i>
          </button>
        </div>

        <div className="bg-neutral-50 border border-neutral-200 rounded px-4 py-3 mb-4 font-mono text-sm text-neutral-700 flex items-center overflow-x-auto whitespace-nowrap">
          {API_BASE_URL}/api/website-lead/leads/{user?.organization_token || 'YOUR_ORGANIZATION_TOKEN'}
        </div>

        <div className="space-y-1 mb-6 text-sm">
          <p><span className="text-neutral-500 w-32 inline-block">Method:</span> <span className="font-semibold text-neutral-800">POST</span></p>
          <p><span className="text-neutral-500 w-32 inline-block">Content-Type:</span> <span className="font-semibold text-neutral-800">application/json</span></p>
          <p><span className="text-neutral-500 w-32 inline-block">Authentication:</span> <span className="font-semibold text-neutral-800">None required</span></p>
        </div>

        <div className="border-t border-neutral-100 pt-4 flex">
          <button
            onClick={() => {
              navigator.clipboard.writeText(`${API_BASE_URL}/api/website-lead/leads/${user?.organization_token || 'YOUR_ORGANIZATION_TOKEN'}`);
              toast.success('API Endpoint copied to clipboard!');
            }}
            className="border border-primary text-primary hover:bg-primary/5 px-4 py-2 rounded font-medium transition-colors flex items-center text-sm"
          >
            <i className="far fa-copy mr-2"></i>
            Copy URL
          </button>
        </div>
      </div>

      <div className="mb-8">
        <h2 className="text-2xl font-semibold text-neutral-900 mb-6">Website Lead Capture</h2>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          
          <div className="bg-white border border-neutral-200 rounded-lg p-6 shadow-sm hover:shadow-md transition-shadow duration-200">
            <div className="flex items-start mb-4">
              <div className="w-16 h-16 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                <i className="fas fa-globe text-white text-2xl"></i>
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-semibold text-neutral-900 mb-1">Website</h3>
                <p className="text-neutral-600 text-sm">
                  Capture leads directly from your website
                </p>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Custom form submissions</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">URL-based lead routing</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Automatic assignment rules</span>
              </div>
            </div>

            <button
              onClick={handleConfigureWebsite}
              className="w-full bg-primary text-white px-4 py-3 rounded-lg hover:bg-primary-dark transition-colors duration-200 font-medium flex items-center justify-center"
            >
              <i className="fas fa-plus mr-2"></i>
              Configure Website
            </button>
          </div>
        </div>
      </div>

      
      {websites.length > 0 && (
        <div className="mb-8">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-semibold text-neutral-900">Configured Websites</h2>
            <button
              onClick={handleConfigureWebsite}
              className="bg-primary text-white px-4 py-2 rounded-lg hover:bg-primary-dark transition-colors duration-200 font-medium flex items-center"
            >
              <i className="fas fa-plus mr-2"></i>
              Add Website
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {websites.map((website) => (
              <div key={website.id} className="bg-white border border-neutral-200 rounded-lg p-4 shadow-sm hover:shadow-md transition-shadow duration-200">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center">
                    <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center mr-3">
                      <i className="fas fa-globe text-white"></i>
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold text-neutral-900">{website.website_name}</h3>
                      <p className="text-sm text-neutral-600">{website.website_url}</p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleEditWebsite(website)}
                    className="text-neutral-400 hover:text-neutral-600 transition-colors duration-200"
                  >
                    <i className="fas fa-edit"></i>
                  </button>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-neutral-600">Status:</span>
                    <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${website.is_active
                      ? 'bg-success/10 text-success border border-success/20'
                      : 'bg-neutral-100 text-neutral-600 border border-neutral-200'
                      }`}>
                      <span className={`w-1.5 h-1.5 rounded-full mr-1 ${website.is_active ? 'bg-success' : 'bg-neutral-400'
                        }`}></span>
                      {website.is_active ? 'Active' : 'Inactive'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <span className="text-neutral-600">Source Type:</span>
                    <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-medium ${
                      website.source_type === 'job_application'
                        ? 'bg-primary/10 text-primary border border-primary/20'
                        : 'bg-neutral-100 text-neutral-600 border border-neutral-200'
                    }`}>
                      <i className={`fas ${website.source_type === 'job_application' ? 'fa-user-tie' : 'fa-bullseye'} mr-1 text-[10px]`}></i>
                      {website.source_type === 'job_application' ? 'Job Application' : 'Lead'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <span className="text-neutral-600">Created:</span>
                    <span className="text-neutral-900">
                      {formatDate(website.created_at)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-sm">
                    <span className="text-neutral-600">Rule:</span>
                    <span className="text-neutral-900">
                      {(() => {
                        const rule = Array.isArray(website.assignment_rules)
                          ? website.assignment_rules[0]
                          : website.assignment_rules;
                        return rule?.rule_name || 'No rule assign';
                      })()}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      
      {websites.length === 0 && (
        <div className="mb-8">
          <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
            <div className="flex items-center mb-4">
              <div className="w-12 h-12 bg-info rounded-lg flex items-center justify-center mr-4">
                <i className="fas fa-info-circle text-white"></i>
              </div>
              <div>
                <h3 className="text-lg font-semibold text-neutral-900">Getting Started</h3>
                <p className="text-neutral-600">Set up your first website integration in 3 simple steps</p>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-start">
                <div className="w-6 h-6 bg-primary rounded-full flex items-center justify-center mr-3 mt-0.5 text-white text-xs font-bold">1</div>
                <div>
                  <h4 className="font-medium text-neutral-900">Configure Your Website</h4>
                  <p className="text-sm text-neutral-600">Add your website URL and configure lead capture settings</p>
                </div>
              </div>

              <div className="flex items-start">
                <div className="w-6 h-6 bg-primary rounded-full flex items-center justify-center mr-3 mt-0.5 text-white text-xs font-bold">2</div>
                <div>
                  <h4 className="font-medium text-neutral-900">Set Assignment Rules</h4>
                  <p className="text-sm text-neutral-600">Choose how leads from your website should be assigned to your team</p>
                </div>
              </div>

              <div className="flex items-start">
                <div className="w-6 h-6 bg-primary rounded-full flex items-center justify-center mr-3 mt-0.5 text-white text-xs font-bold">3</div>
                <div>
                  <h4 className="font-medium text-neutral-900">Start Capturing Leads</h4>
                  <p className="text-sm text-neutral-600">Your website forms will automatically send leads to your CRM</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      
      {showWebsiteModal && user?.organization_token && (
        <WebsiteConfigModal
          isOpen={showWebsiteModal}
          onClose={handleWebsiteModalClose}
          onSave={handleWebsiteSave}
          organizationToken={user.organization_token}
          website={selectedWebsite}
        />
      )}
    </div>
  );
}
