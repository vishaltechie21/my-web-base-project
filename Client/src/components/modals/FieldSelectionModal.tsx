import React, { useState } from 'react';

interface FieldSelectionModalProps {
    isOpen: boolean;
    onClose: () => void;
    onExport: (selectedFields: string[]) => void;
    availableFields: { label: string; key: string }[];
    title?: string;
}

export const FieldSelectionModal: React.FC<FieldSelectionModalProps> = ({
    isOpen,
    onClose,
    onExport,
    availableFields,
    title = 'Select Fields to Export'
}) => {
    const [selectedFields, setSelectedFields] = useState<string[]>(
        availableFields.map(f => f.key)
    );

    if (!isOpen) return null;

    const toggleField = (key: string) => {
        setSelectedFields(prev =>
            prev.includes(key)
                ? prev.filter(k => k !== key)
                : [...prev, key]
        );
    };

    const selectAll = () => {
        setSelectedFields(availableFields.map(f => f.key));
    };

    const selectNone = () => {
        setSelectedFields([]);
    };

    const handleExport = () => {
        onExport(selectedFields);
        onClose();
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
                {/* Header */}
                <div className="px-6 py-4 border-b border-neutral-100 flex items-center justify-between bg-neutral-50/50">
                    <div>
                        <h3 className="text-xl font-bold text-neutral-800">{title}</h3>
                        <p className="text-sm text-neutral-500 mt-0.5">Choose which columns you want to include in your export</p>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 hover:bg-neutral-100 rounded-full transition-colors text-neutral-400 hover:text-neutral-600"
                    >
                        <i className="fas fa-times text-lg"></i>
                    </button>
                </div>

                {/* Selection Actions */}
                <div className="px-6 py-3 bg-white border-b border-neutral-100 flex items-center gap-4">
                    <button
                        onClick={selectAll}
                        className="text-sm font-semibold text-primary hover:text-primary-dark transition-colors"
                    >
                        Select All
                    </button>
                    <button
                        onClick={selectNone}
                        className="text-sm font-semibold text-neutral-500 hover:text-neutral-700 transition-colors"
                    >
                        Select None
                    </button>
                    <div className="ml-auto text-sm text-neutral-500">
                        <span className="font-bold text-primary">{selectedFields.length}</span> of {availableFields.length} fields selected
                    </div>
                </div>

                {/* Fields List */}
                <div className="flex-1 overflow-y-auto p-6 bg-neutral-50/30">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {availableFields.map(field => (
                            <label
                                key={field.key}
                                className={`
                  flex items-center p-3 rounded-xl border-2 transition-all cursor-pointer
                  ${selectedFields.includes(field.key)
                                        ? 'border-primary bg-primary/5 text-primary shadow-sm'
                                        : 'border-neutral-200 bg-white text-neutral-600 hover:border-neutral-300'}
                `}
                            >
                                <div className={`
                  w-5 h-5 rounded border-2 flex items-center justify-center mr-3 transition-colors
                  ${selectedFields.includes(field.key) ? 'bg-primary border-primary' : 'bg-white border-neutral-300'}
                `}>
                                    {selectedFields.includes(field.key) && <i className="fas fa-check text-[10px] text-white"></i>}
                                </div>
                                <input
                                    type="checkbox"
                                    className="hidden"
                                    checked={selectedFields.includes(field.key)}
                                    onChange={() => toggleField(field.key)}
                                />
                                <span className="font-medium">{field.label}</span>
                            </label>
                        ))}
                    </div>
                </div>

                {/* Footer */}
                <div className="px-6 py-4 border-t border-neutral-100 bg-white flex items-center justify-end gap-3">
                    <button
                        onClick={onClose}
                        className="px-6 py-2.5 rounded-xl font-bold text-neutral-600 hover:bg-neutral-100 transition-colors"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleExport}
                        disabled={selectedFields.length === 0}
                        className={`
              px-8 py-2.5 rounded-xl font-bold text-white shadow-lg shadow-primary/20 
              transition-all flex items-center gap-2
              ${selectedFields.length === 0
                                ? 'bg-neutral-300 cursor-not-allowed shadow-none'
                                : 'bg-primary hover:bg-primary-dark active:scale-95'}
            `}
                    >
                        <i className="fas fa-download"></i>
                        Export {selectedFields.length} Fields
                    </button>
                </div>
            </div>
        </div>
    );
};
