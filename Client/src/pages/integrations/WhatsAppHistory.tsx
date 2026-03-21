import { useState, useEffect } from 'react';
import { whatsappService } from '../../services/whatsappService';

interface WhatsAppData {
    id: string;
    phone_number: string;
    is_chat_added: boolean;
    approved_template_name: string | null;
    template_status: string | null;
    last_message_sent_at: string | null;
    updated_at: string;
}

export default function WhatsAppHistory() {
    const [data, setData] = useState<WhatsAppData[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchData = async () => {
        setLoading(true);
        try {
            const response = await whatsappService.getWhatsAppData();
            if (response.success) {
                setData(response.data || []);
            } else {
                setError(response.error || 'Failed to fetch WhatsApp data');
            }
        } catch (error: unknown) {
            console.error('Error fetching WhatsApp history:', error);
            setError(error instanceof Error ? error.message : 'Failed to connect to server');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    return (
        <div className="mx-auto w-full max-w-7xl">
            {/* Page Title */}
            <div className="mb-8">
                <div className="flex items-center mb-6">
                    <div className="w-12 h-12 bg-primary rounded-xl flex items-center justify-center mr-4 shadow-lg">
                        <i className="fab fa-whatsapp text-white text-xl"></i>
                    </div>
                    <div>
                        <h1 className="text-4xl font-bold text-neutral-800 mb-2">WhatsApp Data Management</h1>
                        <p className="text-neutral-600 text-lg">
                            Track WhatsApp communication status, chat initialization, and approved templates.
                        </p>
                    </div>
                </div>
            </div>

            {/* Summary Info */}
            <div className="mb-6 flex justify-between items-center">
                <div>
                    <p className="text-neutral-600">
                        Total Records: <span className="font-semibold text-neutral-800">{data.length}</span>
                    </p>
                </div>
                <button
                    onClick={fetchData}
                    className="text-primary hover:text-primary-dark font-medium flex items-center"
                >
                    <i className={`fas fa-sync-alt mr-2 ${loading ? 'fa-spin' : ''}`}></i>
                    Refresh Data
                </button>
            </div>

            {/* History Table */}
            <div className="bg-white rounded-lg shadow-lg border overflow-hidden">
                {loading ? (
                    <div className="p-20 text-center">
                        <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                        <p className="text-neutral-600 font-medium">Loading WhatsApp history...</p>
                    </div>
                ) : error ? (
                    <div className="p-20 text-center">
                        <div className="w-16 h-16 bg-error/10 rounded-full flex items-center justify-center mx-auto mb-4 text-error">
                            <i className="fas fa-exclamation-triangle text-3xl"></i>
                        </div>
                        <h3 className="text-xl font-semibold text-neutral-800 mb-2">Error Loading Data</h3>
                        <p className="text-neutral-600 mb-6">{error}</p>
                        <button
                            onClick={fetchData}
                            className="bg-primary text-white px-6 py-2 rounded-lg hover:bg-primary-dark transition-colors"
                        >
                            Try Again
                        </button>
                    </div>
                ) : data.length === 0 ? (
                    <div className="p-20 text-center">
                        <div className="w-16 h-16 bg-neutral-100 rounded-full flex items-center justify-center mx-auto mb-4 text-neutral-400">
                            <i className="fas fa-history text-3xl"></i>
                        </div>
                        <h3 className="text-xl font-semibold text-neutral-800 mb-2">No Records Found</h3>
                        <p className="text-neutral-600">
                            When you send WhatsApp messages or templates, the history will appear here.
                        </p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead className="bg-neutral-50 border-b border-neutral-200">
                                <tr>
                                    <th className="px-6 py-4 text-left text-xs font-bold text-neutral-700 uppercase tracking-wider">
                                        Phone Number
                                    </th>
                                    <th className="px-6 py-4 text-left text-xs font-bold text-neutral-700 uppercase tracking-wider">
                                        Chat Added
                                    </th>
                                    <th className="px-6 py-4 text-left text-xs font-bold text-neutral-700 uppercase tracking-wider">
                                        Approved Template
                                    </th>
                                    <th className="px-6 py-4 text-left text-xs font-bold text-neutral-700 uppercase tracking-wider">
                                        Template Status
                                    </th>
                                    <th className="px-6 py-4 text-left text-xs font-bold text-neutral-700 uppercase tracking-wider">
                                        Last Message
                                    </th>
                                    <th className="px-6 py-4 text-left text-xs font-bold text-neutral-700 uppercase tracking-wider">
                                        Updated At
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-neutral-200">
                                {data.map((item) => (
                                    <tr key={item.id} className="hover:bg-neutral-50 transition-colors">
                                        <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-neutral-800">
                                            {item.phone_number}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            {item.is_chat_added ? (
                                                <span className="px-2 py-1 bg-success/10 text-success rounded-full text-xs font-bold flex items-center w-fit">
                                                    <i className="fas fa-check-circle mr-1"></i> YES
                                                </span>
                                            ) : (
                                                <span className="px-2 py-1 bg-neutral-100 text-neutral-500 rounded-full text-xs font-bold flex items-center w-fit">
                                                    <i className="fas fa-times-circle mr-1"></i> NO
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-600">
                                            {item.approved_template_name || '—'}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap">
                                            {item.template_status ? (
                                                <span className={`px-2 py-1 rounded-full text-xs font-bold ${item.template_status === 'APPROVED' ? 'bg-success/10 text-success' :
                                                    item.template_status === 'PENDING' ? 'bg-warning/10 text-warning' :
                                                        'bg-error/10 text-error'
                                                    }`}>
                                                    {item.template_status}
                                                </span>
                                            ) : (
                                                <span className="text-neutral-400">—</span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-600">
                                            {item.last_message_sent_at ? new Date(item.last_message_sent_at).toLocaleString() : '—'}
                                        </td>
                                        <td className="px-6 py-4 whitespace-nowrap text-sm text-neutral-600">
                                            {new Date(item.updated_at).toLocaleString()}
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
