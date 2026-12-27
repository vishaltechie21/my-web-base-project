import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

export interface SelectOption {
    value: string | number;
    label: string;
    icon?: string;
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
    /** Stretch trigger and dropdown to container width */
    fullWidth?: boolean;
    /** Always show search input inside dropdown (default: auto when more than 5 options) */
    searchable?: boolean;
    /** Use the main trigger as the search input (combobox style) */
    searchInTrigger?: boolean;
    /** Extra classes for the trigger button / input row */
    triggerClassName?: string;
    /** Max height class for the scrollable options list */
    listMaxHeightClass?: string;
}

export const CustomSelect: React.FC<CustomSelectProps> = ({
    options,
    value,
    onChange,
    placeholder = 'Select an option',
    className = '',
    disabled = false,
    align = 'left',
    variant = 'outline',
    fullWidth = false,
    searchable = false,
    searchInTrigger = false,
    triggerClassName = '',
    listMaxHeightClass = 'max-h-60',
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const containerRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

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
        if (!isOpen) {
            setSearchTerm(searchInTrigger ? (selectedOption?.label || '') : '');
        }
    }, [isOpen, selectedOption?.label, searchInTrigger]);

    const getVariantStyles = () => {
        switch (variant) {
            case 'ghost':
                return isOpen ? 'bg-primary/10 text-primary-700' : 'hover:bg-primary/5 text-neutral-700';
            case 'filled':
                return 'bg-neutral-100 border-transparent hover:bg-neutral-200';
            case 'outline':
            default:
                return isOpen
                    ? 'border-primary ring-2 ring-primary/20 bg-white'
                    : 'border-neutral-300 bg-white hover:border-primary/40 hover:shadow-sm';
        }
    };

    const showSearch = !searchInTrigger && (searchable || options.length > 5);

    const openDropdown = () => {
        if (disabled) return;
        setIsOpen(true);
        if (searchInTrigger) {
            requestAnimationFrame(() => inputRef.current?.select());
        }
    };

    const renderDropdown = () => (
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
                    {showSearch && (
                        <div className="p-2 border-b border-neutral-100 mb-1">
                            <div className="relative">
                                <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-xs"></i>
                                <input
                                    autoFocus
                                    type="text"
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    placeholder="Search..."
                                    className="w-full pl-8 pr-3 py-1.5 text-xs border border-neutral-200 rounded-lg focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20"
                                    onKeyDown={(e) => e.stopPropagation()}
                                />
                            </div>
                        </div>
                    )}
                    <div className={`${listMaxHeightClass} overflow-y-auto custom-scrollbar flex flex-col gap-0.5`}>
                        {filteredOptions.length === 0 ? (
                            <div className="p-4 text-center text-xs text-neutral-400">No options found</div>
                        ) : (
                            filteredOptions.map((option) => (
                                <button
                                    key={option.value}
                                    type="button"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => {
                                        onChange(option.value);
                                        if (searchInTrigger) setSearchTerm(option.label);
                                        setIsOpen(false);
                                    }}
                                    className={`
                      flex items-center gap-3 w-full px-3 py-2.5 text-sm text-left rounded-lg
                      transition-all duration-150 group cursor-pointer
                      ${option.value === value
                                                ? 'bg-primary text-white shadow-md shadow-primary/20'
                                                : 'text-neutral-700 hover:bg-primary/10 hover:text-primary-700'
                                            }
                    `}
                                >
                                    {option.icon && (
                                        <i className={`${option.icon} ${option.value === value ? 'text-white' : 'text-neutral-400 group-hover:text-primary'
                                            }`}></i>
                                    )}
                                    <span className="flex-1 font-medium">{option.label}</span>
                                    {option.value === value && (
                                        <motion.i
                                            initial={{ scale: 0 }}
                                            animate={{ scale: 1 }}
                                            className="fas fa-check text-[10px]"
                                        ></motion.i>
                                    )}
                                </button>
                            ))
                        )}
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    );

    if (searchInTrigger) {
        return (
            <div
                className={`relative ${fullWidth ? 'block w-full' : 'inline-block'} ${className}`}
                ref={containerRef}
            >
                <div
                    className={`
            flex items-center gap-2 border rounded-lg transition-all duration-200
            focus-within:ring-2 focus-within:ring-primary/20 focus-within:border-primary
            ${fullWidth ? 'w-full' : ''}
            ${getVariantStyles()}
            ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
            ${triggerClassName}
          `}
                    onClick={() => {
                        if (!disabled && !isOpen) openDropdown();
                    }}
                >
                    <input
                        ref={inputRef}
                        type="text"
                        disabled={disabled}
                        value={searchTerm}
                        placeholder={placeholder}
                        onChange={(e) => {
                            setSearchTerm(e.target.value);
                            if (!isOpen) setIsOpen(true);
                        }}
                        onFocus={openDropdown}
                        className={`
              flex-1 min-w-0 bg-transparent border-0 py-2 pr-1 text-sm font-semibold
              focus:outline-none focus:ring-0
              ${selectedOption || searchTerm ? 'text-neutral-900' : 'text-neutral-500 placeholder:text-neutral-500'}
              ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}
            `}
                    />
                    <button
                        type="button"
                        disabled={disabled}
                        tabIndex={-1}
                        onClick={(e) => {
                            e.stopPropagation();
                            if (disabled) return;
                            if (isOpen) {
                                setIsOpen(false);
                            } else {
                                openDropdown();
                            }
                        }}
                        className={`flex-shrink-0 pr-3 ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}
                        aria-label={isOpen ? 'Close options' : 'Open options'}
                    >
                        <motion.i
                            animate={{ rotate: isOpen ? 180 : 0 }}
                            transition={{ duration: 0.2 }}
                            className="fas fa-chevron-down text-neutral-400 text-xs"
                        />
                    </button>
                </div>
                {renderDropdown()}
            </div>
        );
    }

    return (
        <div
            className={`relative ${fullWidth ? 'block w-full' : 'inline-block'} ${className}`}
            ref={containerRef}
        >
            <button
                type="button"
                disabled={disabled}
                onClick={() => setIsOpen(!isOpen)}
                className={`
          flex items-center justify-between gap-3 px-4 py-2 text-sm font-semibold 
          transition-all duration-200 border rounded-xl
          focus:outline-none focus:ring-2 focus:ring-primary/20
          ${fullWidth ? 'w-full' : ''}
          ${getVariantStyles()}
          ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
          ${triggerClassName}
        `}
            >
                <div className="flex items-center gap-2">
                    {selectedOption?.icon && <i className={`${selectedOption.icon} text-primary`}></i>}
                    <span className={selectedOption ? 'text-neutral-900' : 'text-neutral-500'}>
                        {selectedOption ? selectedOption.label : placeholder}
                    </span>
                </div>
                <motion.i
                    animate={{ rotate: isOpen ? 180 : 0 }}
                    transition={{ duration: 0.2 }}
                    className="fas fa-chevron-down text-neutral-400 text-xs"
                ></motion.i>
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
                        {showSearch && (
                            <div className="p-2 border-b border-neutral-100 mb-1">
                                <div className="relative">
                                    <i className="fas fa-search absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 text-xs"></i>
                                    <input
                                        autoFocus
                                        type="text"
                                        value={searchTerm}
                                        onChange={(e) => setSearchTerm(e.target.value)}
                                        placeholder="Search..."
                                        className="w-full pl-8 pr-3 py-1.5 text-xs border border-neutral-200 rounded-lg focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary/20"
                                        onKeyDown={(e) => e.stopPropagation()}
                                    />
                                </div>
                            </div>
                        )}
                        <div className={`${listMaxHeightClass} overflow-y-auto custom-scrollbar flex flex-col gap-0.5`}>
                            {filteredOptions.length === 0 ? (
                                <div className="p-4 text-center text-xs text-neutral-400">No options found</div>
                            ) : (
                                filteredOptions.map((option) => (
                                    <button
                                        key={option.value}
                                        type="button"
                                        onClick={() => {
                                            onChange(option.value);
                                            if (searchInTrigger) setSearchTerm(option.label);
                                            setIsOpen(false);
                                        }}
                                        className={`
                      flex items-center gap-3 w-full px-3 py-2.5 text-sm text-left rounded-lg
                      transition-all duration-150 group cursor-pointer
                      ${option.value === value
                                                ? 'bg-primary text-white shadow-md shadow-primary/20'
                                                : 'text-neutral-700 hover:bg-primary/10 hover:text-primary-700'
                                            }
                    `}
                                    >
                                        {option.icon && (
                                            <i className={`${option.icon} ${option.value === value ? 'text-white' : 'text-neutral-400 group-hover:text-primary'
                                                }`}></i>
                                        )}
                                        <span className="flex-1 font-medium">{option.label}</span>
                                        {option.value === value && (
                                            <motion.i
                                                initial={{ scale: 0 }}
                                                animate={{ scale: 1 }}
                                                className="fas fa-check text-[10px]"
                                            ></motion.i>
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
