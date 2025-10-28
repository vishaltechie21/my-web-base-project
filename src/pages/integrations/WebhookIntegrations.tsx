import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProfile } from '../../hooks/useProfile';
import { supabase } from '../../../supabase/lib/supabase';

interface MetaWebhookConfig {
  id: string;
  organization_id: string;
  app_id: string;
  page_id: string;
  page_token: string;
  created_at: string;
}

export default function WebhookIntegrations() {
  const { data: user, loading: profileLoading } = useProfile();
  const navigate = useNavigate();
  const [metaWebhookConfigs, setMetaWebhookConfigs] = useState<MetaWebhookConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Load webhook configurations
  useEffect(() => {
    if (user?.id) {
      loadMetaWebhookConfigs();
    }
  }, [user?.id]);

  const loadMetaWebhookConfigs = async () => {
    try {
      const { data, error } = await supabase
        .from('meta_webhook_config')
        .select('*')
        .eq('organization_id', user?.id)
        .order('created_at', { ascending: false });

      if (error) throw error;
      setMetaWebhookConfigs(data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load webhook configurations');
    } finally {
      setLoading(false);
    }
  };

  const handleConfigureMetaWebhook = () => {
    navigate('/integrations/meta-webhook-config');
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
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center mb-6">
          <button
            onClick={() => navigate(-1)}
            className="mr-4 p-2 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-colors duration-200"
          >
            <i className="fas fa-arrow-left text-xl"></i>
          </button>
          <div className="flex items-center">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-webhook text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Webhook Integrations</h1>
              <p className="text-neutral-600 text-lg">
                Configure webhooks to automatically receive leads from external platforms
              </p>
            </div>
          </div>
        </div>

        {error && (
          <div className="bg-error/10 border border-error/20 rounded-lg p-4 mb-6">
            <div className="flex items-center">
              <i className="fas fa-exclamation-triangle text-error mr-2"></i>
              <span className="text-error font-medium">Error: {error}</span>
            </div>
          </div>
        )}
      </div>

      {/* Available Webhook Integrations */}
      <div className="mb-8">
        <h2 className="text-2xl font-semibold text-neutral-900 mb-6">Available Webhook Integrations</h2>
        
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Meta Webhook */}
          <div className="bg-white border border-neutral-200 rounded-lg p-6 shadow-sm hover:shadow-md transition-shadow duration-200">
            <div className="flex items-start mb-4">
              <div className="w-16 h-16 bg-blue-600 rounded-xl flex items-center justify-center mr-4 shadow-lg">
                <i className="fab fa-meta text-white text-2xl"></i>
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-semibold text-neutral-900 mb-1">Meta Webhook</h3>
                <p className="text-neutral-600 text-sm">
                  Configure Meta Ads with your business credentials
                </p>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Direct API integration</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Business Manager support</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Webhook-based lead import</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Organization-level management</span>
              </div>
            </div>

            <button
              onClick={handleConfigureMetaWebhook}
              className="w-full bg-blue-600 text-white px-4 py-3 rounded-lg hover:bg-blue-700 transition-colors duration-200 font-medium flex items-center justify-center"
            >
              <i className="fas fa-cog mr-2"></i>
              {metaWebhookConfigs.length > 0 ? 'Manage Meta Webhook' : 'Configure Meta Webhook'}
            </button>

            {metaWebhookConfigs.length > 0 && (
              <div className="mt-4 p-3 bg-success/10 border border-success/20 rounded-lg">
                <div className="flex items-center text-success text-sm">
                  <i className="fas fa-check-circle mr-2"></i>
                  <span className="font-medium">Configured</span>
                </div>
                <div className="text-xs text-neutral-600 mt-1">
                  {metaWebhookConfigs.length} configuration(s) active
                </div>
              </div>
            )}
          </div>

          {/* Generic Webhook */}
          <div className="bg-neutral-50 border border-neutral-200 rounded-lg p-6 shadow-sm">
            <div className="flex items-start mb-4">
              <div className="w-16 h-16 bg-neutral-300 rounded-xl flex items-center justify-center mr-4">
                <i className="fas fa-code text-neutral-500 text-2xl"></i>
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-semibold text-neutral-600 mb-1">Custom Webhook</h3>
                <p className="text-neutral-500 text-sm">
                  Generic webhook endpoint for custom integrations
                </p>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center">
                <i className="fas fa-clock text-neutral-400 mr-2"></i>
                <span className="text-sm text-neutral-500">Custom payload support</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-clock text-neutral-400 mr-2"></i>
                <span className="text-sm text-neutral-500">Field mapping configuration</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-clock text-neutral-400 mr-2"></i>
                <span className="text-sm text-neutral-500">Authentication options</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-clock text-neutral-400 mr-2"></i>
                <span className="text-sm text-neutral-500">Real-time processing</span>
              </div>
            </div>

            <button
              disabled
              className="w-full bg-neutral-300 text-neutral-500 px-4 py-3 rounded-lg cursor-not-allowed font-medium flex items-center justify-center"
            >
              <i className="fas fa-clock mr-2"></i>
              Coming Soon
            </button>
          </div>

          {/* Zapier Integration */}
          <div className="bg-neutral-50 border border-neutral-200 rounded-lg p-6 shadow-sm">
            <div className="flex items-start mb-4">
              <div className="w-16 h-16 bg-neutral-300 rounded-xl flex items-center justify-center mr-4">
                <i className="fas fa-bolt text-neutral-500 text-2xl"></i>
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-semibold text-neutral-600 mb-1">Zapier Integration</h3>
                <p className="text-neutral-500 text-sm">
                  Connect with 5000+ apps via Zapier
                </p>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center">
                <i className="fas fa-clock text-neutral-400 mr-2"></i>
                <span className="text-sm text-neutral-500">5000+ app integrations</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-clock text-neutral-400 mr-2"></i>
                <span className="text-sm text-neutral-500">No-code automation</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-clock text-neutral-400 mr-2"></i>
                <span className="text-sm text-neutral-500">Multi-step workflows</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-clock text-neutral-400 mr-2"></i>
                <span className="text-sm text-neutral-500">Real-time triggers</span>
              </div>
            </div>

            <button
              disabled
              className="w-full bg-neutral-300 text-neutral-500 px-4 py-3 rounded-lg cursor-not-allowed font-medium flex items-center justify-center"
            >
              <i className="fas fa-clock mr-2"></i>
              Coming Soon
            </button>
          </div>
        </div>
      </div>

      {/* Current Webhook Configurations */}
      {metaWebhookConfigs.length > 0 && (
        <div className="mb-8">
          <h2 className="text-2xl font-semibold text-neutral-900 mb-6">Active Webhook Configurations</h2>
          
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {metaWebhookConfigs.map((config) => (
              <div key={config.id} className="bg-white border border-neutral-200 rounded-lg p-6 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center">
                    <div className="w-12 h-12 bg-blue-600 rounded-lg flex items-center justify-center mr-4">
                      <i className="fab fa-meta text-white"></i>
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold text-neutral-900">Meta Webhook</h3>
                      <p className="text-sm text-neutral-600">App ID: {config.app_id}</p>
                    </div>
                  </div>
                  <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-success/10 text-success border border-success/20">
                    <span className="w-2 h-2 rounded-full mr-2 bg-success"></span>
                    Active
                  </span>
                </div>
                
                <div className="grid grid-cols-1 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-neutral-700 mb-1">Page ID</label>
                    <p className="text-sm text-neutral-900 bg-neutral-50 px-3 py-2 rounded border">
                      {config.page_id}
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-neutral-700 mb-1">Created</label>
                    <p className="text-sm text-neutral-900 bg-neutral-50 px-3 py-2 rounded border">
                      {new Date(config.created_at).toLocaleDateString()}
                    </p>
                  </div>
                </div>
                
                <div className="mt-4 pt-4 border-t border-neutral-200">
                  <button
                    onClick={handleConfigureMetaWebhook}
                    className="text-primary hover:text-primary-dark text-sm font-medium flex items-center"
                  >
                    <i className="fas fa-edit mr-2"></i>
                    Edit Configuration
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Webhook Setup Guide */}
      {metaWebhookConfigs.length === 0 && (
        <div className="mb-8">
          <div className="bg-background-secondary p-6 rounded-lg shadow-lg border">
            <div className="flex items-center mb-4">
              <div className="w-12 h-12 bg-info rounded-lg flex items-center justify-center mr-4">
                <i className="fas fa-info-circle text-white"></i>
              </div>
              <div>
                <h3 className="text-lg font-semibold text-neutral-900">Webhook Setup Guide</h3>
                <p className="text-neutral-600">Learn how to configure webhooks for automatic lead import</p>
              </div>
            </div>
            
            <div className="space-y-4">
              <div className="flex items-start">
                <div className="w-6 h-6 bg-primary rounded-full flex items-center justify-center mr-3 mt-0.5 text-white text-xs font-bold">1</div>
                <div>
                  <h4 className="font-medium text-neutral-900">Choose Your Platform</h4>
                  <p className="text-sm text-neutral-600">Select the platform you want to integrate with (currently supporting Meta/Facebook)</p>
                </div>
              </div>
              
              <div className="flex items-start">
                <div className="w-6 h-6 bg-primary rounded-full flex items-center justify-center mr-3 mt-0.5 text-white text-xs font-bold">2</div>
                <div>
                  <h4 className="font-medium text-neutral-900">Configure Webhook Settings</h4>
                  <p className="text-sm text-neutral-600">Enter your platform credentials and configure webhook endpoints</p>
                </div>
              </div>
              
              <div className="flex items-start">
                <div className="w-6 h-6 bg-primary rounded-full flex items-center justify-center mr-3 mt-0.5 text-white text-xs font-bold">3</div>
                <div>
                  <h4 className="font-medium text-neutral-900">Test & Activate</h4>
                  <p className="text-sm text-neutral-600">Test your webhook configuration and start receiving leads automatically</p>
                </div>
              </div>
            </div>
            
            <div className="mt-6 pt-4 border-t border-neutral-200">
              <button
                onClick={handleConfigureMetaWebhook}
                className="bg-primary text-white px-6 py-3 rounded-lg hover:bg-primary-dark transition-colors duration-200 font-medium flex items-center"
              >
                <i className="fas fa-rocket mr-2"></i>
                Get Started with Meta Webhook
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Webhook Security Information */}
      <div className="mb-8">
        <div className="bg-warning/10 border border-warning/20 rounded-lg p-6">
          <div className="flex items-start">
            <div className="w-12 h-12 bg-warning rounded-lg flex items-center justify-center mr-4 flex-shrink-0">
              <i className="fas fa-shield-alt text-white"></i>
            </div>
            <div>
              <h3 className="text-lg font-semibold text-neutral-900 mb-2">Security & Privacy</h3>
              <p className="text-neutral-700 mb-3">
                All webhook communications are secured with industry-standard encryption and authentication methods.
              </p>
              <ul className="text-sm text-neutral-600 space-y-1">
                <li className="flex items-center">
                  <i className="fas fa-check text-success mr-2"></i>
                  HTTPS/TLS encryption for all data transmission
                </li>
                <li className="flex items-center">
                  <i className="fas fa-check text-success mr-2"></i>
                  Webhook signature verification
                </li>
                <li className="flex items-center">
                  <i className="fas fa-check text-success mr-2"></i>
                  Rate limiting and DDoS protection
                </li>
                <li className="flex items-center">
                  <i className="fas fa-check text-success mr-2"></i>
                  GDPR and privacy compliance
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
