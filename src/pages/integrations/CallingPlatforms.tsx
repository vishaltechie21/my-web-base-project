import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProfile } from '../../hooks/useProfile';
import { supabase } from '../../../supabase/lib/supabase';

interface TataTeleConfig {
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
  const [tataTeleConfig, setTataTeleConfig] = useState<TataTeleConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Load Tata Tele configurations
  useEffect(() => {
    if (user?.id) {
      loadTataTeleConfig();
    }
  }, [user?.id]);

  const loadTataTeleConfig = async () => {
    try {
      const { data, error } = await supabase
        .from('organization_tata_tele_config')
        .select('*')
        .eq('organization_id', user?.id)
        .single();

      if (error && error.code !== 'PGRST116') {
        throw error;
      }
      
      setTataTeleConfig(data || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Tata Tele configuration');
    } finally {
      setLoading(false);
    }
  };

  const handleTataTeleConfig = () => {
    navigate('/integrations/tata-tele');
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
          <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
            <i className="fas fa-phone-alt text-white text-xl"></i>
          </div>
          <div>
            <h1 className="text-4xl font-bold text-neutral-800 mb-2">Calling Platforms</h1>
            <p className="text-neutral-600 text-lg">
              Configure your calling and communication platforms to manage customer interactions
            </p>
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

      {/* Available Calling Platforms */}
      <div className="mb-8">
        <h2 className="text-2xl font-semibold text-neutral-900 mb-6">Available Calling Platforms</h2>
        
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* Tata Tele Card */}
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

          {/* Coming Soon Cards */}
          <div className="bg-neutral-50 border border-neutral-200 rounded-lg p-6 shadow-sm">
            <div className="flex items-start mb-4">
              <div className="w-16 h-16 bg-neutral-300 rounded-xl flex items-center justify-center mr-4">
                <i className="fas fa-headset text-neutral-500 text-2xl"></i>
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-semibold text-neutral-600 mb-1">VoIP Platform</h3>
                <p className="text-neutral-500 text-sm">
                  Advanced VoIP calling solution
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

          <div className="bg-neutral-50 border border-neutral-200 rounded-lg p-6 shadow-sm">
            <div className="flex items-start mb-4">
              <div className="w-16 h-16 bg-neutral-300 rounded-xl flex items-center justify-center mr-4">
                <i className="fab fa-skype text-neutral-500 text-2xl"></i>
              </div>
              <div className="flex-1">
                <h3 className="text-xl font-semibold text-neutral-600 mb-1">Skype Business</h3>
                <p className="text-neutral-500 text-sm">
                  Microsoft Teams integration
                </p>
              </div>
            </div>

            <div className="space-y-3 mb-6">
              <div className="flex items-center">
                <i className="fas fa-clock text-neutral-400 mr-2"></i>
                <span className="text-sm text-neutral-500">Video conferencing</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-clock text-neutral-400 mr-2"></i>
                <span className="text-sm text-neutral-500">Screen sharing</span>
              </div>
              <div className="flex items-center">
                <i className="fas fa-clock text-neutral-400 mr-2"></i>
                <span className="text-sm text-neutral-500">Chat integration</span>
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

      {/* Current Configuration Status */}
      {tataTeleConfig && (
        <div className="mb-8">
          <h2 className="text-2xl font-semibold text-neutral-900 mb-6">Current Configurations</h2>
          
          <div className="bg-white border border-neutral-200 rounded-lg p-6 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center">
                <div className="w-12 h-12 bg-primary rounded-lg flex items-center justify-center mr-4">
                  <i className="fas fa-phone text-white"></i>
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-neutral-900">Tata Tele Configuration</h3>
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
    </div>
  );
}
