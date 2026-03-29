import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Search, Check } from 'lucide-react';
import type { ReactNode } from 'react';

export interface SelectOption {
    value: string | number;
    label: string;
    icon?: ReactNode;
}

interface CustomSelectProps {
    options: SelectOption[];
    value: string | number;
    onChange: (value: string | number) => void;
    placeholder?: string;
    className?: string;
    disabled?: boolean;
    align?: 'left' | 'right';
    variant?: 'outline' | 'ghost' | 'filled';
}

export const CustomSelect: React.FC<CustomSelectProps> = ({
    options,
    value,
    onChange,
    placeholder = 'Select an option',
    className = '',
    disabled = false,
    align = 'left',
    variant = 'outline'
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const containerRef = useRef<HTMLDivElement>(null);

    const selectedOption = options.find((opt) => opt.value === value);

    const filteredOptions = options.filter((opt) =>
        opt.label.toLowerCase().includes(searchTerm.toLowerCase())
    );

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    useEffect(() => {
        if (!isOpen) setSearchTerm('');
    }, [isOpen]);

    const getVariantStyles = () => {
        switch (variant) {
            case 'ghost':
                return isOpen ? 'bg-primary/10 text-primary' : 'hover:bg-primary/5 text-neutral-700';
            case 'filled':
                return 'bg-neutral-100 border-transparent hover:bg-neutral-200';
            case 'outline':
            default:
                return isOpen
                    ? 'border-primary ring-2 ring-primary/20 bg-white'
                    : 'border-neutral-300 bg-white hover:border-primary/40 hover:shadow-sm';
        }
    };

    return (
        <div className={`relative inline-block ${className}`} ref={containerRef}>
            <button
                type="button"
                disabled={disabled}
                onClick={() => setIsOpen(!isOpen)}
                className={`
          flex items-center justify-between gap-3 px-4 py-2 text-sm font-semibold 
          transition-all duration-200 border rounded-xl
          focus:outline-none focus:ring-2 focus:ring-primary/20
          ${getVariantStyles()}
          ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
        `}
            >
                <div className="flex items-center gap-2">
                    {selectedOption?.icon && (
                        <span className="text-primary">
                            {typeof selectedOption.icon === 'string' ? (
                                <i className={selectedOption.icon}></i>
                            ) : (
                                selectedOption.icon
                            )}
                        </span>
                    )}
                    <span className={selectedOption ? 'text-neutral-900' : 'text-neutral-500'}>
                        {selectedOption ? selectedOption.label : placeholder}
                    </span>
                </div>
                <motion.div
                    animate={{ rotate: isOpen ? 180 : 0 }}
                    transition={{ duration: 0.2 }}
                    className="text-neutral-400"
                >
                    <ChevronDown className="w-4 h-4" />
                </motion.div>
            </button>

            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        initial={{ opacity: 0, y: 8, scale: 0.95 }}
                        animate={{ opacity: 1, y: 4, scale: 1 }}
                        exit={{ opacity: 0, y: 8, scale: 0.95 }}
                        transition={{ duration: 0.15, ease: [0.23, 1, 0.32, 1] }}
                        className={`
              absolute z-[100] mt-1 bg-white border border-neutral-200 rounded-xl 
              shadow-2xl overflow-hidden min-w-[200px] p-1.5
              backdrop-blur-md bg-white/95
              ${align === 'right' ? 'right-0' : 'left-0'}
            `}
                        style={{ width: 'max-content', minWidth: '100%' }}
                    >
                        {options.length > 5 && (
                            <div className="p-2 border-b border-neutral-100 mb-1">
                                <div className="relative">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 w-3.5 h-3.5" />
                                    <input
                                        autoFocus
                                        type="text"
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                        placeholder="Search..."
                                        className="w-full pl-8 pr-3 py-1.5 text-xs border border-neutral-200 rounded-lg focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20"
                                    />
                                </div>
                            </div>
                        )}
                        <div className="max-h-60 overflow-y-auto custom-scrollbar flex flex-col gap-0.5">
                            {filteredOptions.length === 0 ? (
                                <div className="p-4 text-center text-xs text-neutral-400">No options found</div>
                            ) : (
                                filteredOptions.map((option) => (
                                    <button
                                        key={option.value}
                                        type="button"
                                        onClick={() => {
                                            onChange(option.value);
                                            setIsOpen(false);
                                        }}
                                        className={`
                      flex items-center gap-3 w-full px-3 py-2.5 text-sm text-left rounded-lg
                      transition-all duration-150 group
                      ${option.value === value
                                                ? 'bg-primary text-white shadow-md shadow-primary/20'
                                                : 'text-neutral-700 hover:bg-primary/10 hover:text-primary'
                                            }
                    `}
                                    >
                                        {option.icon && (
                                            <span className={`${option.value === value ? 'text-white' : 'text-neutral-400 group-hover:text-primary'}`}>
                                                {typeof option.icon === 'string' ? (
                                                    <i className={option.icon}></i>
                                                ) : (
                                                    option.icon
                                                )}
                                            </span>
                                        )}
                                        <span className="flex-1 font-medium">{option.label}</span>
                                        {option.value === value && (
                                            <motion.div
                                                initial={{ scale: 0 }}
                                                animate={{ scale: 1 }}
                                                className="text-white"
                                            >
                                                <Check className="w-3.5 h-3.5" />
                                            </motion.div>
                                        )}
                                    </button>
                                ))
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
};
