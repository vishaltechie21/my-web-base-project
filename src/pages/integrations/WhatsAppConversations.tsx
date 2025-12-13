import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../../../supabase/lib/supabase';
import { useProfile } from '../../hooks/useProfile';

interface ConversationLead {
  id: string;
  name: string;
  phoneNumber: string;
  unread: number | null;
}

export default function WhatsAppConversations() {
  const navigate = useNavigate();
  const { data: profile } = useProfile();
  const [leads, setLeads] = useState<ConversationLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    (async () => {
      if (!profile) {
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError(null);

        // Build base query
        let query = supabase
          .from('leads')
          .select('id, full_name, phone')
          .not('phone', 'is', null)
          .order('created_at', { ascending: false });

        // Apply role-based filtering
        if (profile.role === 'organization') {
          query = query.eq('organization_id', profile.id);
        } else if (profile.role === 'manager') {
          // Managers can only see leads assigned to their agents
          const { data: managerAgents, error: agentsError } = await supabase
            .from('users')
            .select('id')
            .eq('parent_id', profile.id)
            .eq('role', 'agent');

          if (agentsError) throw agentsError;

          const agentIds = managerAgents?.map(agent => agent.id) || [];
          const allowedAssignees = [profile.id, ...agentIds];
          query = query.in('assigned_to', allowedAssignees);
        } else if (profile.role === 'agent') {
          // Agents can only see leads assigned to them
          query = query.eq('assigned_to', profile.id);
        }
        // Administrators can see all leads (no additional filter)

        // Fetch leads in chunks to bypass 1000 limit
        const allLeads: Array<{ id: string; full_name: string | null; phone: string | null }> = [];
        let offset = 0;
        const chunkSize = 1000;
        let hasMore = true;

        while (hasMore && isMounted) {
          const { data, error: fetchError } = await query
            .range(offset, offset + chunkSize - 1);

          if (fetchError) throw fetchError;

          if (data && data.length > 0) {
            allLeads.push(...(data as Array<{ id: string; full_name: string | null; phone: string | null }>));
            offset += chunkSize;
            hasMore = data.length === chunkSize;
          } else {
            hasMore = false;
          }
        }

        if (!isMounted) return;

        // Transform leads to ConversationLead format
        const conversationLeads: ConversationLead[] = allLeads
          .filter(lead => lead.phone) // Ensure phone exists
          .map(lead => ({
            id: lead.id,
            name: lead.full_name || 'Unnamed Lead',
            phoneNumber: lead.phone || '',
            unread: null // TODO: Implement unread count if needed
          }));

        setLeads(conversationLeads);
      } catch (err) {
        console.error('Error fetching leads:', err);
        if (isMounted) {
          setError(err instanceof Error ? err.message : 'Failed to load leads');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [profile]);

  const totalNumbers = leads.length;

  return (
    <div className="mx-auto w-full max-w-7xl">
      {/* Page Title */}
      <div className="mb-8">
        <div className="flex items-center mb-6">
          <div className="flex items-center">
            <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
              <i className="fab fa-whatsapp text-white text-xl"></i>
            </div>
            <div>
              <h1 className="text-4xl font-bold text-neutral-800 mb-2">WhatsApp Conversations</h1>
              <p className="text-neutral-600 text-lg">
                View all leads with WhatsApp numbers available in your account.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Summary Info */}
      <div className="mb-6">
        <p className="text-neutral-600 mb-1">
          Total numbers in list: <span className="font-semibold text-neutral-800">{totalNumbers}</span>
        </p>
        <p className="text-neutral-500 text-sm">
          Only leads with valid phone numbers are shown here.
        </p>
      </div>

      {/* Conversations Table */}
      <div className="bg-background-secondary rounded-lg shadow-lg border overflow-hidden">
        {loading ? (
          <div className="p-8 text-center">
            <i className="fas fa-spinner fa-spin text-2xl text-primary mb-4"></i>
            <p className="text-neutral-600">Loading leads...</p>
          </div>
        ) : error ? (
          <div className="p-8 text-center">
            <i className="fas fa-exclamation-circle text-2xl text-error mb-4"></i>
            <p className="text-error">{error}</p>
          </div>
        ) : leads.length === 0 ? (
          <div className="p-8 text-center">
            <i className="fab fa-whatsapp text-4xl text-neutral-400 mb-4"></i>
            <p className="text-neutral-600">No leads with phone numbers found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-neutral-50 border-b border-neutral-200">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-neutral-700 uppercase tracking-wider">
                    #
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-neutral-700 uppercase tracking-wider">
                    LEAD NAME
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-neutral-700 uppercase tracking-wider">
                    PHONE NUMBER
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-neutral-700 uppercase tracking-wider">
                    UNREAD
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-neutral-700 uppercase tracking-wider">
                    ACTION
                  </th>
                </tr>
              </thead>
              <tbody className="bg-background-secondary divide-y divide-neutral-200">
                {leads.map((lead, index) => (
                  <tr key={lead.id} className="hover:bg-neutral-50 transition-colors">
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-800">
                      {index + 1}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-800">
                      {lead.name}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-800">
                      {lead.phoneNumber}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-800">
                      {lead.unread !== null ? lead.unread : '—'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      <button 
                        onClick={() => navigate(`/lead_whatsapp/${encodeURIComponent(lead.phoneNumber)}`)}
                        className="bg-primary text-white px-4 py-2 rounded-lg hover:bg-primary-dark transition-colors duration-200 font-medium flex items-center"
                      >
                        <i className="fab fa-whatsapp mr-2"></i>
                        Open Chat
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

