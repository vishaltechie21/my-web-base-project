import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProfile } from '../../hooks/useProfile';
import { supabase } from '../../../supabase/lib/supabase';

interface CallingPlatformConfig {
  id: string;
  organization_id: string;
  smartflo_account_id: string;
  smartflo_phone_number: string;
  is_active: boolean;
  created_at: string;
}

export default function CallingPlatforms() {
  const { data: user, loading: profileLoading } = useProfile();
  const navigate = useNavigate();
  const [tataTeleConfig, setTataTeleConfig] = useState<CallingPlatformConfig | null>(null);
  const [callerDeskConfig, setCallerDeskConfig] = useState<CallingPlatformConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Load Calling Platform configurations
  useEffect(() => {
    const loadConfigurations = async () => {
      try {
        const organizationId = user?.id;
        if (!organizationId) {
          setLoading(false);
          return;
        }

        // Load Tata Tele Config
        const { data: tataData, error: tataError } = await supabase
          .from('organization_tata_tele_config')
          .select('*')
          .eq('organization_id', organizationId)
          .eq('calling_platform', 'tata_tele')
          .maybeSingle();

        if (tataError && tataError.code !== 'PGRST116') throw tataError;
        setTataTeleConfig(tataData ? {
          id: tataData.id,
          organization_id: tataData.organization_id,
          smartflo_account_id: tataData.smartflo_account_id || '',
          smartflo_phone_number: tataData.smartflo_phone_number || '',
          is_active: !!tataData.is_active,
          created_at: tataData.created_at || ''
        } : null);

        // Load Caller Desk Config
        const { data: callerData, error: callerError } = await supabase
          .from('organization_tata_tele_config')
          .select('*')
          .eq('organization_id', organizationId)
          .eq('calling_platform', 'callerdesk')
          .maybeSingle();

        if (callerError && callerError.code !== 'PGRST116') {
             // Ignore table not found error for caller desk as it might be a new migration
             if (callerError.code !== 'PGRST205') {
                 console.error('Error loading CallerDesk config:', callerError);
             }
        }
        setCallerDeskConfig(callerData ? {
          id: callerData.id,
          organization_id: callerData.organization_id,
          smartflo_account_id: callerData.smartflo_account_id || '',
          smartflo_phone_number: callerData.smartflo_phone_number || '',
          is_active: !!callerData.is_active,
          created_at: callerData.created_at || ''
        } : null);

      } catch (err) {
        console.error('Error loading configurations:', err);
        setError(err instanceof Error ? err.message : 'Failed to load configurations');
      } finally {
        setLoading(false);
      }
    };

    if (user?.id) {
      loadConfigurations();
    }
  }, [user?.id]);

  const handleTataTeleConfig = () => {
    navigate('/integrations/tata-tele');
  };

  const handleCallerDeskConfig = () => {
    navigate('/integrations/caller-desk');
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
        <div className="flex items-center mb-6">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fas fa-phone text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">Calling Platforms</h1>
              <p className="text-neutral-600 text-lg">
                Integrate and manage your calling platforms for seamless communication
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

      
      <div className="mb-8">
        <h2 className="text-2xl font-semibold text-neutral-900 mb-6">Available Calling Platforms</h2>
        
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          
          <div className="bg-white border border-neutral-200 rounded-lg p-6 shadow-sm hover:shadow-md transition-shadow duration-200">
            <div className="flex items-start mb-4">
              <div className="w-16 h-16 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                <i className="fas fa-phone text-white text-2xl"></i>
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-semibold text-neutral-900 mb-1">Tata Tele</h3>
                <p className="text-neutral-600 text-sm">
                  Call management and tracking system
                </p>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Inbound call routing</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Outbound calling</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Call logging & analytics</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Agent availability management</span>
              </div>
            </div>

            <button
              onClick={handleTataTeleConfig}
              className="w-full bg-primary text-white px-4 py-3 rounded-lg hover:bg-primary-dark transition-colors duration-200 font-medium flex items-center justify-center"
            >
              <i className="fas fa-cog mr-2"></i>
              {tataTeleConfig ? 'Manage Tata Tele' : 'Configure Tata Tele'}
            </button>

            {tataTeleConfig && (
              <div className="mt-4 p-3 bg-success/10 border border-success/20 rounded-lg">
                <div className="flex items-center text-success text-sm">
                  <i className="fas fa-check-circle mr-2"></i>
                  <span className="font-medium">Connected</span>
                </div>
                <div className="text-xs text-neutral-600 mt-1">
                  Phone: {tataTeleConfig.smartflo_phone_number}
                </div>
                <div className="text-xs text-neutral-600">
                  Status: {tataTeleConfig.is_active ? 'Active' : 'Inactive'}
                </div>
              </div>
            )}
          </div>

          
          <div className="bg-white border border-neutral-200 rounded-lg p-6 shadow-sm hover:shadow-md transition-shadow duration-200">
            <div className="flex items-start mb-4">
              <div className="w-16 h-16 bg-blue-600 rounded-xl flex items-center justify-center mr-4 shadow-lg">
                <i className="fas fa-headset text-white text-2xl"></i>
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-semibold text-neutral-900 mb-1">Caller Desk</h3>
                <p className="text-neutral-600 text-sm">
                  Advanced VoIP calling solution
                </p>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">IVR Integration</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Auto Dialer</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Call Recording</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-check-circle text-success mr-2"></i>
                <span className="text-sm text-neutral-700">Real-time Analytics</span>
              </div>
            </div>

            <button
              onClick={handleCallerDeskConfig}
              className="w-full bg-blue-600 text-white px-4 py-3 rounded-lg hover:bg-blue-700 transition-colors duration-200 font-medium flex items-center justify-center"
            >
              <i className="fas fa-cog mr-2"></i>
              {callerDeskConfig ? 'Manage Caller Desk' : 'Configure Caller Desk'}
            </button>

            {callerDeskConfig && (
              <div className="mt-4 p-3 bg-success/10 border border-success/20 rounded-lg">
                <div className="flex items-center text-success text-sm">
                  <i className="fas fa-check-circle mr-2"></i>
                  <span className="font-medium">Connected</span>
                </div>
                <div className="text-xs text-neutral-600 mt-1">
                  Phone: {callerDeskConfig.smartflo_phone_number}
                </div>
                <div className="text-xs text-neutral-600">
                  Status: {callerDeskConfig.is_active ? 'Active' : 'Inactive'}
                </div>
              </div>
            )}
          </div>

          
          <div className="bg-neutral-50 border border-neutral-200 rounded-lg p-6 shadow-sm">
            <div className="flex items-start mb-4">
              <div className="w-16 h-16 bg-neutral-300 rounded-xl flex items-center justify-center mr-4">
                <i className="fas fa-server text-neutral-500 text-2xl"></i>
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-semibold text-neutral-600 mb-1">Generic VoIP</h3>
                <p className="text-neutral-500 text-sm">
                  Standard VoIP calling solution
                </p>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center">
                <i className="fas fa-clock text-neutral-400 mr-2"></i>
                <span className="text-sm text-neutral-500">HD voice quality</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-clock text-neutral-400 mr-2"></i>
                <span className="text-sm text-neutral-500">Conference calling</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-clock text-neutral-400 mr-2"></i>
                <span className="text-sm text-neutral-500">Call recording</span>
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

      
      <div className="grid grid-cols-1 gap-8">
        {tataTeleConfig && (
          <div>
            <h2 className="text-2xl font-semibold text-neutral-900 mb-6">Tata Tele Configuration</h2>
            
            <div className="bg-white border border-neutral-200 rounded-lg p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center">
                  <div className="w-12 h-12 bg-primary rounded-lg flex items-center justify-center mr-4">
                    <i className="fas fa-phone text-white"></i>
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-neutral-900">Account Details</h3>
                    <p className="text-sm text-neutral-600">Account ID: {tataTeleConfig.smartflo_account_id}</p>
                  </div>
                </div>
                <div className="flex items-center">
                  <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${
                    tataTeleConfig.is_active 
                      ? 'bg-success/10 text-success border border-success/20' 
                      : 'bg-neutral-100 text-neutral-600 border border-neutral-200'
                  }`}>
                    <span className={`w-2 h-2 rounded-full mr-2 ${
                      tataTeleConfig.is_active ? 'bg-success' : 'bg-neutral-400'
                    }`}></span>
                    {tataTeleConfig.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">Phone Number</label>
                  <p className="text-sm text-neutral-900 bg-neutral-50 px-3 py-2 rounded">
                    {tataTeleConfig.smartflo_phone_number}
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">Created At</label>
                  <p className="text-sm text-neutral-900 bg-neutral-50 px-3 py-2 rounded">
                    {new Date(tataTeleConfig.created_at).toLocaleDateString()}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {callerDeskConfig && (
          <div>
            <h2 className="text-2xl font-semibold text-neutral-900 mb-6">Caller Desk Configuration</h2>
            
            <div className="bg-white border border-neutral-200 rounded-lg p-6 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center">
                  <div className="w-12 h-12 bg-blue-600 rounded-lg flex items-center justify-center mr-4">
                    <i className="fas fa-headset text-white"></i>
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold text-neutral-900">Account Details</h3>
                    <p className="text-sm text-neutral-600">Account ID: {callerDeskConfig.smartflo_account_id}</p>
                  </div>
                </div>
                <div className="flex items-center">
                  <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-medium ${
                    callerDeskConfig.is_active 
                      ? 'bg-success/10 text-success border border-success/20' 
                      : 'bg-neutral-100 text-neutral-600 border border-neutral-200'
                  }`}>
                    <span className={`w-2 h-2 rounded-full mr-2 ${
                      callerDeskConfig.is_active ? 'bg-success' : 'bg-neutral-400'
                    }`}></span>
                    {callerDeskConfig.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">Phone Number</label>
                  <p className="text-sm text-neutral-900 bg-neutral-50 px-3 py-2 rounded">
                    {callerDeskConfig.smartflo_phone_number}
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-neutral-700 mb-1">Created At</label>
                  <p className="text-sm text-neutral-900 bg-neutral-50 px-3 py-2 rounded">
                    {new Date(callerDeskConfig.created_at).toLocaleDateString()}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
