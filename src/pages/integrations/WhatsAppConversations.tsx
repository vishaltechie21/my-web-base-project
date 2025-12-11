import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

interface ConversationLead {
  id: number;
  name: string;
  phoneNumber: string;
  unread: number | null;
}

export default function WhatsAppConversations() {
  const navigate = useNavigate();
  // Mock data - no functionality, just UI
  const leads: ConversationLead[] = [
    {
      id: 1,
      name: 'piyu5694 uoy89yopoi098hlj;',
      phoneNumber: '5656565656',
      unread: null
    },
    {
      id: 2,
      name: 'piyu56 uoy89yopoi098hlj;',
      phoneNumber: '1111111111',
      unread: null
    }
  ];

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
                      onClick={() => navigate(`/lead_whatsapp/${lead.phoneNumber}`)}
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
      </div>
    </div>
  );
}

