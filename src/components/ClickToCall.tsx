import { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useProfile } from '../hooks/useProfile';
import { tataTeleAPI } from '../lib/tata-tele-api';
import { callerdeskAPI } from '../lib/callerdesk-api';
import { createCallTimelineEvent } from '../utils/timelineUtils';
import { supabase } from '../../supabase/lib/supabase';
import Swal from 'sweetalert2';

const normalizeForCallerDesk = (input?: string | null): string => {
  if (!input) return '';
  let value = input.trim();
  if (value.startsWith('+91')) {
    value = value.slice(3);
  }
  if (value.startsWith('0')) {
    value = value.slice(1);
  }
  value = value.replace(/\s+/g, '').replace(/[^\d]/g, '');
  if (value.length > 10) {
    value = value.slice(-10);
  }
  return value;
};

type OrganizationConfigRow = {
  id: string;
  organization_id: string;
  calling_platform: string | null;
  integration_key: string | null;
  is_active: boolean | null;
};

interface ClickToCallProps {
  leadId: string;
  phoneNumber: string;
  leadName?: string;
  assignedAgentId?: string | null;
  className?: string;
}

export default function ClickToCall({ leadId, phoneNumber, leadName: _leadName, assignedAgentId, className = '' }: ClickToCallProps) {
  const { data: user } = useProfile();
  const [isCalling, setIsCalling] = useState(false);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showMenu, setShowMenu] = useState(false);
  const [tataTeleConfigured, setTataTeleConfigured] = useState(false);
  const [callerDeskConfigured, setCallerDeskConfigured] = useState(false);
  const [showTooltip, setShowTooltip] = useState(false);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });
  const [tooltipPosition, setTooltipPosition] = useState({ top: 0, left: 0 });
  const [messagePosition, setMessagePosition] = useState({ top: 0, left: 0 });
  
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  // Check which platforms are configured
  const checkPlatforms = useCallback(async () => {
    if (!user?.id) return;

    // Use organization_id if user is an agent/manager, otherwise use user.id (for organization users)
    const organizationId = user.organization_id || user.id;

    try {
      // Check Tata Tele - try with calling_platform filter first
      let tataConfig = null;
      let tataError = null;
      
      try {
        const result = await supabase
          .from('organization_tata_tele_config')
          .select('id, calling_platform')
          .eq('organization_id', organizationId)
          .eq('is_active', true)
          .eq('calling_platform', 'tata_tele')
          .maybeSingle();
        
        tataConfig = result.data;
        tataError = result.error;

        // Log database errors
        if (tataError) {
          console.error('❌ [ClickToCall] Database error checking Tata Tele config:', {
            code: tataError.code,
            message: tataError.message,
            details: tataError.details,
            hint: tataError.hint
          });
        }
      } catch (err: unknown) {
        const typedError = err as { code?: string; message?: string };
        // If column doesn't exist (PGRST205), try without calling_platform filter
        if (typedError?.code === 'PGRST205' || typedError?.message?.includes('calling_platform')) {
          console.warn('⚠️ [ClickToCall] calling_platform column not found for Tata Tele, trying fallback');
          const result = await supabase
            .from('organization_tata_tele_config')
            .select('id')
            .eq('organization_id', organizationId)
            .eq('is_active', true)
            .maybeSingle();
          
          tataConfig = result.data;
          tataError = result.error;

          // Log fallback query errors
          if (result.error) {
            console.error('❌ [ClickToCall] Database error in Tata Tele fallback query:', {
              code: result.error.code,
              message: result.error.message,
              details: result.error.details,
              hint: result.error.hint
            });
          }
        } else {
          tataError = typedError as Error | null;
          console.error('❌ [ClickToCall] Unexpected error checking Tata Tele config:', err);
        }
      }

      setTataTeleConfigured(!tataError && !!tataConfig);

      // Check CallerDesk - try with calling_platform filter first
      let callerDeskConfig = null;
      let callerDeskError = null;
      let queryMethod = 'primary';
      
      const callerDeskResult = await supabase
        .from('organization_tata_tele_config')
        .select('id, calling_platform, integration_key, is_active, organization_id')
        .eq('organization_id', organizationId)
        .eq('is_active', true)
        .eq('calling_platform', 'callerdesk')
        .maybeSingle();
      
      callerDeskConfig = (callerDeskResult.data as OrganizationConfigRow | null) ?? null;
      callerDeskError = callerDeskResult.error;

      // Log database errors immediately
      if (callerDeskError) {
        console.error('❌ [ClickToCall] Database error checking CallerDesk config:', {
          code: callerDeskError.code,
          message: callerDeskError.message,
          details: callerDeskError.details,
          hint: callerDeskError.hint
        });
      }

      // If query failed due to missing column (PGRST205), try fallback method
      if (callerDeskError && callerDeskError.code === 'PGRST205') {
        console.warn('⚠️ [ClickToCall] calling_platform column not found, trying fallback method');
        queryMethod = 'fallback_by_integration_key';
        const fallbackResult = await supabase
          .from('organization_tata_tele_config')
          .select('id, integration_key, is_active, organization_id, calling_platform')
          .eq('organization_id', organizationId)
          .eq('is_active', true)
          .not('integration_key', 'is', null)
          .maybeSingle();
        
        callerDeskConfig = (fallbackResult.data as OrganizationConfigRow | null) ?? null;
        callerDeskError = fallbackResult.error;

        // Log fallback query errors
        if (fallbackResult.error) {
          console.error('❌ [ClickToCall] Database error in fallback query:', {
            code: fallbackResult.error.code,
            message: fallbackResult.error.message,
            details: fallbackResult.error.details,
            hint: fallbackResult.error.hint
          });
        }
      }

      // If still no config found, try querying all configs to see what exists
      if (!callerDeskConfig && (!callerDeskError || callerDeskError.code === 'PGRST116')) {
        queryMethod = 'debug_all_configs';
        const debugResult = await supabase
          .from('organization_tata_tele_config')
          .select('id, calling_platform, integration_key, is_active, organization_id')
          .eq('organization_id', organizationId);
        
        // Log database errors from debug query
        if (debugResult.error) {
          console.error('❌ [ClickToCall] Database error in debug query:', {
            code: debugResult.error.code,
            message: debugResult.error.message,
            details: debugResult.error.details,
            hint: debugResult.error.hint
          });
        }
        
        // If we found configs, check if any have integration_key (CallerDesk)
        const debugRows = (debugResult.data as OrganizationConfigRow[] | null) ?? null;
        if (debugRows && debugRows.length > 0) {
          const allConfigsInfo = debugRows.map((cfg) => ({
            id: cfg.id,
            calling_platform: cfg.calling_platform,
            has_integration_key: !!cfg.integration_key,
            integration_key: cfg.integration_key ? `${cfg.integration_key.substring(0, 10)}...` : null,
            is_active: cfg.is_active,
            organization_id: cfg.organization_id
          }));
          
          console.log('📋 [ClickToCall] All configs found in database:', allConfigsInfo);
          
          // Try to find CallerDesk config - check multiple criteria
          let callerDeskMatch = debugRows.find(
            (cfg) => cfg.integration_key && cfg.is_active === true
          );
          
          // If not found, try without is_active check (maybe it's null or false but still valid)
          if (!callerDeskMatch) {
            callerDeskMatch = debugRows.find(
              (cfg) => cfg.integration_key
            );
            
            if (callerDeskMatch) {
              console.warn('⚠️ [ClickToCall] Found CallerDesk config but is_active is not true!');
              console.warn('   Current is_active value:', callerDeskMatch.is_active);
              console.warn('   Please enable the config in /integrations/callerdesk');
            }
          }
          
          // If still not found, check if calling_platform is set to 'callerdesk'
          if (!callerDeskMatch) {
            callerDeskMatch = debugRows.find(
              (cfg) => cfg.calling_platform === 'callerdesk'
            );
            
            if (callerDeskMatch) {
              console.warn('⚠️ [ClickToCall] Found config with calling_platform="callerdesk" but missing integration_key!');
              console.warn('   Please add Integration Key in /integrations/callerdesk');
            }
          }
          
          if (callerDeskMatch) {
            console.log('✅ [ClickToCall] Found CallerDesk config via debug query:', {
              id: callerDeskMatch.id,
              calling_platform: callerDeskMatch.calling_platform,
              has_integration_key: !!callerDeskMatch.integration_key,
              is_active: callerDeskMatch.is_active
            });
            
            // If calling_platform is missing or wrong, log a warning but still use it
            if (!callerDeskMatch.calling_platform || callerDeskMatch.calling_platform !== 'callerdesk') {
              console.warn('⚠️ [ClickToCall] CallerDesk config found but calling_platform is not set correctly!');
              console.warn('   Current value:', callerDeskMatch.calling_platform);
              console.warn('   Expected: "callerdesk"');
              console.warn('   Please update the config in /integrations/callerdesk and save again');
            }
            
            // Use the config even if is_active is false, but warn about it
            // Only mark as configured if is_active is true
            if (callerDeskMatch.is_active === true) {
              callerDeskConfig = callerDeskMatch;
              callerDeskError = null;
            } else {
              console.warn('⚠️ [ClickToCall] CallerDesk config found but is_active is not true!');
              console.warn('   Current is_active value:', callerDeskMatch.is_active);
              console.warn('   Setting callerDeskConfig but will be disabled in UI');
              // Still set it so we can show it in logs, but mark as not configured
              callerDeskConfig = null;
              callerDeskError = null;
            }
          } else {
            console.log('❌ [ClickToCall] No CallerDesk config found in database');
            console.log('   Configs found:', debugRows.length);
            console.log('   All configs:', allConfigsInfo);
            console.log('   Looking for: config with integration_key AND is_active=true');
            console.log('   💡 Solution: Go to /integrations/callerdesk and save the configuration');
          }
        } else {
          console.log('❌ [ClickToCall] No configs found in database for this organization');
        }
      }

      // PGRST116 (no rows found) is OK - just means not configured yet, but log it
      if (callerDeskError && callerDeskError.code === 'PGRST116') {
        console.log('ℹ️ [ClickToCall] No CallerDesk config found (PGRST116 - no rows found)');
        callerDeskError = null;
        // Don't set callerDeskConfig to null here if we found it via debug query
        if (!callerDeskConfig) {
          callerDeskConfig = null;
        }
      }

      // Set configured if we have config and no error
      const isCallerDeskConfigured = !callerDeskError && !!callerDeskConfig;
      
      // Always log the status for debugging
      console.log('🔍 [ClickToCall] Platform check result:', {
        userId: user.id,
        userRole: user.role,
        organizationId: organizationId,
        tataTeleConfigured: !tataError && !!tataConfig,
        callerDeskConfigured: isCallerDeskConfigured,
        hasCallerDeskConfig: !!callerDeskConfig,
        callerDeskConfigData: callerDeskConfig ? {
          id: callerDeskConfig.id,
          calling_platform: callerDeskConfig.calling_platform,
          has_integration_key: !!callerDeskConfig.integration_key,
          is_active: callerDeskConfig.is_active
        } : null,
        queryMethod: queryMethod,
      });
      
      setCallerDeskConfigured(isCallerDeskConfigured);


      // Log migration status if there's an error
      if (callerDeskError && callerDeskError.code === 'PGRST205') {
        console.warn('⚠️ [ClickToCall] Migration 040_add_callerdesk_support.sql may not have been run!');
        console.warn('   Error code PGRST205 indicates the column "calling_platform" does not exist.');
        console.warn('   Please run: npm run db:push:dev (or npm run db:push:prod for production)');
      }
    } catch (err) {
      console.error('Error checking platform configurations:', err);
    }
  }, [user]);

  useEffect(() => {
    checkPlatforms();
  }, [checkPlatforms]);

  // Update menu position when shown
  useEffect(() => {
    if (showMenu && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setMenuPosition({
        top: rect.bottom + window.scrollY + 8,
        left: rect.left + window.scrollX
      });
    }
  }, [showMenu]);

  // Update tooltip position
  useEffect(() => {
    if (showTooltip && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setTooltipPosition({
        top: rect.top + window.scrollY - 35,
        left: rect.left + window.scrollX + rect.width / 2
      });
    }
  }, [showTooltip]);

  // Update error/success message position
  useEffect(() => {
    const updateMessagePosition = () => {
      if ((error || success) && buttonRef.current) {
        const rect = buttonRef.current.getBoundingClientRect();
        // Position above the button to avoid clipping
        setMessagePosition({
          top: rect.top + window.scrollY - 8,
          left: rect.left + window.scrollX + rect.width / 2
        });
      }
    };

    // Use requestAnimationFrame to ensure DOM is ready
    if (error || success) {
      const timeoutId = setTimeout(() => {
        updateMessagePosition();
      }, 0);

      window.addEventListener('scroll', updateMessagePosition, true);
      window.addEventListener('resize', updateMessagePosition);
      return () => {
        clearTimeout(timeoutId);
        window.removeEventListener('scroll', updateMessagePosition, true);
        window.removeEventListener('resize', updateMessagePosition);
      };
    }
  }, [error, success]);

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node) && 
          buttonRef.current && !buttonRef.current.contains(event.target as Node)) {
        setShowMenu(false);
      }
    };

    if (showMenu) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [showMenu]);

  const handleButtonClick = () => {
    if (isCalling || !phoneNumber) return;
    
    // Refresh platform status when opening menu
    checkPlatforms();
    
    // Always show menu when clicked
    setShowMenu(true);
  };

  const showErrorAlert = (message: string) => {
    setError(message);
    setSuccess(null);
    void Swal.fire({
      title: 'Call Unavailable',
      text: message,
      icon: 'error',
      confirmButtonText: 'OK'
    });
  };

  const handleCall = async (platform: 'tata_tele' | 'callerdesk') => {
    setShowMenu(false);
    
    // Use inherited token if organization_token is not available
    const orgToken = user?.organization_token || user?.organization_token_inherited;

    if (!orgToken) {
      showErrorAlert('Organization token not found');
      return;
    }

    if (!assignedAgentId) {
      setError('No agent assigned to this lead. Please assign an agent first.');
      return;
    }

    try {
      setIsCalling(true);
      setSuccess(null);

      let result;
      
      if (platform === 'tata_tele') {
        // Get available agents for Tata Tele
        const availableAgents = await tataTeleAPI.getAvailableAgents(orgToken);
        console.log(`📊 [ClickToCall] Available agents: ${availableAgents.length}`, availableAgents.map(a => ({ id: a.agent_id, name: a.agent_name, available: a.is_available })));
        console.log(`📊 [ClickToCall] Looking for assigned agent: ${assignedAgentId}`);
        console.log(`🔍 [ClickToCall] Available agent IDs:`, availableAgents.map(a => a.agent_id));
        console.log(`🔍 [ClickToCall] Match check:`, availableAgents.some(a => a.agent_id === assignedAgentId));

        const assignedAgent = availableAgents.find(a => a.agent_id === assignedAgentId);

        if (!assignedAgent) {
          showErrorAlert('The assigned agent is not available. Please try again later or assign a different agent.');
          return;
        }

        console.log(`✅ [ClickToCall] Using assigned agent: ${assignedAgent.agent_name}`);
        console.log(`🚀 [ClickToCall] Initiating call with agent: ${assignedAgent.agent_name} (ID: ${assignedAgent.agent_id})`);

        result = await tataTeleAPI.initiateCall({
          organizationToken: orgToken,
          leadId,
          phoneNumber,
          agentId: assignedAgent.agent_id
        });
      } else {
        // For CallerDesk, we'll try to initiate the call directly
        // The backend will validate if the agent exists and is available
        // This allows for more flexible agent availability checking
        console.log('📞 [ClickToCall] Initiating CallerDesk call with agent:', assignedAgentId);

        let agentNumber = '';
        try {
          const agentResponse = await supabase
            .from('users')
            .select('phone, extension')
            .eq('id', assignedAgentId)
            .maybeSingle();

          let agentRow: { phone: string | null; extension?: string | null } | null = agentResponse.data ?? null;
          let agentLookupError: Error | null = agentResponse.error ?? null;

          if (agentResponse.error && agentResponse.error.code === '42703') {
            const fallbackResponse = await supabase
              .from('users')
              .select('phone')
              .eq('id', assignedAgentId)
              .maybeSingle();

            agentRow = fallbackResponse.data
              ? { phone: fallbackResponse.data.phone, extension: undefined }
              : null;
            agentLookupError = fallbackResponse.error ?? null;
          }

          if (agentLookupError) {
            console.warn('⚠️ [ClickToCall] Unable to fetch agent phone for CallerDesk:', agentLookupError);
          }

          if (agentRow?.extension && agentRow.extension.trim().startsWith('*')) {
            agentNumber = agentRow.extension.trim();
          } else if (agentRow?.phone) {
            agentNumber = normalizeForCallerDesk(agentRow.phone);
          }
        } catch (agentLookupError) {
          console.warn('⚠️ [ClickToCall] Unexpected error fetching agent phone for CallerDesk:', agentLookupError);
        }
        
        const customerNumber = normalizeForCallerDesk(phoneNumber);
        const callFromDid = '1';
        
        result = await callerdeskAPI.initiateCall({
          organizationToken: orgToken,
          leadId,
          phoneNumber,
          agentId: assignedAgentId,
          agentNumber: agentNumber || undefined,
          customerNumber: customerNumber || undefined,
          callFromDid
        });
      }

      if (result.success) {
        setSuccess(`Call initiated successfully via ${platform === 'tata_tele' ? 'Tata Tele' : 'CallerDesk'}! Call ID: ${result.callId}`);

        // Create timeline event for the call
        try {
          await createCallTimelineEvent(
            leadId,
            phoneNumber,
            'outbound',
            undefined,
            0
          );
        } catch (timelineError) {
          console.error('⚠️ Failed to create timeline event (call still initiated):', timelineError);
        }

        setTimeout(() => setSuccess(null), 5000);
      } else {
        // Show the backend error message if available
        const errorMessage = result.message || result.error || 'Failed to initiate call';
        showErrorAlert(errorMessage);
        
        // Log detailed error for debugging
        console.error('❌ [ClickToCall] Call initiation failed:', {
          platform,
          error: result.error,
          message: result.message,
          result
        });
      }
    } catch (err) {
      console.error('Error initiating call:', err);
      showErrorAlert('Failed to initiate call');
    } finally {
      setIsCalling(false);
    }
  };

  // Only show call button to agents
  if (user?.role !== 'agent') {
    return null;
  }

  return (
    <>
      <div className={`relative ${className}`}>
        <button
          ref={buttonRef}
          onClick={handleButtonClick}
          disabled={isCalling || !phoneNumber}
          onMouseEnter={() => setShowTooltip(true)}
          onMouseLeave={() => setShowTooltip(false)}
          className={`w-10 h-10 rounded-full font-medium text-sm flex items-center justify-center transition-all duration-200 shadow-lg ${isCalling || !phoneNumber
              ? 'bg-neutral-300 text-neutral-500 cursor-not-allowed shadow-none'
              : 'bg-success text-white hover:bg-success-dark cursor-pointer hover:shadow-xl hover:scale-105'
            }`}
        >
          {isCalling ? (
            <i className="fas fa-spinner fa-spin"></i>
          ) : (
            <i className="fas fa-phone"></i>
          )}
        </button>

      </div>

      {/* Error/Success messages - Using Portal */}
      {(error || success) && typeof window !== 'undefined' && createPortal(
        <div
          className="fixed z-[99999] min-w-[200px] max-w-[300px] pointer-events-none"
          style={{
            top: `${messagePosition.top}px`,
            left: `${messagePosition.left}px`,
            transform: 'translate(-50%, -100%)',
            marginTop: '-8px',
          }}
        >
          {error && (
            <div className="text-xs text-error bg-error-light p-2 rounded shadow-lg border border-error/20">
              <i className="fas fa-exclamation-triangle mr-1"></i>
              {error}
              <div className="absolute top-full left-1/2 transform -translate-x-1/2 border-4 border-transparent border-t-error-light"></div>
            </div>
          )}

          {success && (
            <div className="text-xs text-success bg-success-light p-2 rounded shadow-lg border border-success/20">
              <i className="fas fa-check-circle mr-1"></i>
              {success}
              <div className="absolute top-full left-1/2 transform -translate-x-1/2 border-4 border-transparent border-t-success-light"></div>
            </div>
          )}
        </div>,
        document.body
      )}

      {/* Platform Selection Menu - Using Portal */}
      {showMenu && createPortal(
        <div
          ref={menuRef}
          className="fixed z-[99999] bg-white rounded-lg shadow-xl border border-gray-200 py-2 min-w-[200px]"
          style={{
            top: `${menuPosition.top}px`,
            left: `${menuPosition.left}px`,
          }}
        >
          <div className="px-3 py-2 text-xs font-semibold text-gray-500 uppercase border-b border-gray-200">
            Select Platform
          </div>
          
          <button
            onClick={() => handleCall('tata_tele')}
            disabled={!tataTeleConfigured || isCalling}
            className={`w-full text-left px-4 py-2 text-sm hover:bg-gray-50 transition-colors flex items-center justify-between ${
              !tataTeleConfigured ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
            }`}
          >
            <div className="flex items-center">
              <i className="fas fa-phone mr-2 text-primary"></i>
              <span>1. Want to use Tata Tele</span>
            </div>
            {!tataTeleConfigured && (
              <span className="text-xs text-gray-400 ml-2">
                <i className="fas fa-exclamation-triangle"></i>
              </span>
            )}
          </button>

          <button
            onClick={() => handleCall('callerdesk')}
            disabled={!callerDeskConfigured || isCalling}
            className={`w-full text-left px-4 py-2 text-sm hover:bg-gray-50 transition-colors flex items-center justify-between ${
              !callerDeskConfigured ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
            }`}
          >
            <div className="flex items-center">
              <i className="fas fa-phone mr-2 text-success"></i>
              <span>2. CallerDesk</span>
            </div>
            {!callerDeskConfigured && (
              <span className="text-xs text-gray-400 ml-2">
                <i className="fas fa-exclamation-triangle"></i>
              </span>
            )}
          </button>

          {(!tataTeleConfigured && !callerDeskConfigured) && (
            <div className="px-4 py-2 text-xs text-gray-500 border-t border-gray-200 mt-1">
              <i className="fas fa-info-circle mr-1"></i>
              No platforms configured
            </div>
          )}
        </div>,
        document.body
      )}

      {/* Hover Tooltip - Using Portal */}
      {showTooltip && !showMenu && createPortal(
        <div
          className="fixed z-[99999] bg-gray-900 text-white text-xs px-2 py-1 rounded shadow-lg pointer-events-none whitespace-nowrap"
          style={{
            top: `${tooltipPosition.top}px`,
            left: `${tooltipPosition.left}px`,
            transform: 'translateX(-50%)',
          }}
        >
          {isCalling ? 'Calling...' : 'Click to call'}
          <div 
            className="absolute top-full left-1/2 transform -translate-x-1/2 border-4 border-transparent border-t-gray-900"
            style={{ marginTop: '-1px' }}
          ></div>
        </div>,
        document.body
      )}
    </>
  );
}