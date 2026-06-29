import React from 'react';

interface StatCardProps {
    title: React.ReactNode;
    value: React.ReactNode;
    icon?: string;
    subtext?: React.ReactNode;
    onClick?: () => void;
    isActive?: boolean;
    variant?: string;
    color?: string;
    isDate?: boolean;
    hoverEffect?: boolean;
    // Drag and Drop properties
    draggable?: boolean;
    onDragStart?: (e: React.DragEvent<HTMLDivElement>) => void;
    onDragOver?: (e: React.DragEvent<HTMLDivElement>) => void;
    onDragEnd?: (e: React.DragEvent<HTMLDivElement>) => void;
    onDrop?: (e: React.DragEvent<HTMLDivElement>) => void;
    onDragEnter?: (e: React.DragEvent<HTMLDivElement>) => void;
    onDragLeave?: (e: React.DragEvent<HTMLDivElement>) => void;
    isDragging?: boolean;
    isDragOver?: boolean;
}

export function StatCard({
    title,
    value,
    icon,
    subtext,
    onClick,
    isActive,
    variant,
    hoverEffect = true,
    draggable,
    onDragStart,
    onDragOver,
    onDragEnd,
    onDrop,
    onDragEnter,
    onDragLeave,
    isDragging,
    isDragOver
}: StatCardProps) {
    const colors: Record<string, { bg: string, hoverBg: string, accent: string, text: string, circle: string, border:string, hoverShadow: string, hoverRing: string }> = {
        primary: { bg: 'bg-gradient-to-br from-white via-primary/[0.01] to-primary/[0.08]', hoverBg: 'hover:bg-primary/15', accent: 'bg-primary', text: 'text-primary', circle: 'bg-[#E4EAF4]', border:'border border-transparent', hoverShadow: 'hover:shadow-[0_8px_30px_rgba(59,130,246,0.12)]', hoverRing: 'hover:ring-primary/20' },
        success: { bg: 'bg-gradient-to-br from-white via-success/[0.01] to-success/[0.08]', hoverBg: 'hover:bg-success/15', accent: 'bg-success', text: 'text-success', circle: 'bg-[#E0ECE8]', border:'border border-transparent', hoverShadow: 'hover:shadow-[0_8px_30px_rgba(34,197,94,0.12)]', hoverRing: 'hover:ring-success/20' },
        error: { bg: 'bg-gradient-to-br from-white via-error/[0.01] to-error/[0.08]', hoverBg: 'hover:bg-error/15', accent: 'bg-error', text: 'text-error', circle: 'bg-[#F4E5E6]', border:'border border-transparent', hoverShadow: 'hover:shadow-[0_8px_30px_rgba(239,68,68,0.12)]', hoverRing: 'hover:ring-error/20' },
        warning: { bg: 'bg-gradient-to-br from-white via-warning/[0.01] to-warning/[0.08]', hoverBg: 'hover:bg-warning/15', accent: 'bg-warning', text: 'text-warning', circle: 'bg-[#F6ECE1]', border:'border border-transparent', hoverShadow: 'hover:shadow-[0_8px_30px_rgba(245,158,11,0.12)]', hoverRing: 'hover:ring-warning/20' },
        info: { bg: 'bg-gradient-to-br from-white via-info/[0.01] to-info/[0.08]', hoverBg: 'hover:bg-info/15', accent: 'bg-info', text: 'text-info', circle: 'bg-[#E0F0F8]', border:'border border-transparent', hoverShadow: 'hover:shadow-[0_8px_30px_rgba(6,182,212,0.12)]', hoverRing: 'hover:ring-info/20' },
    };

    const selectedVariant = variant || 'primary';
    const style = colors[selectedVariant] || colors.primary;

    return (
        <div
            onClick={onClick}
            draggable={draggable}
            onDragStart={onDragStart}
            onDragOver={onDragOver}
            onDragEnd={onDragEnd}
            onDrop={onDrop}
            onDragEnter={onDragEnter}
            onDragLeave={onDragLeave}
            className={`group relative overflow-hidden p-5 rounded-xl transition-all duration-300 min-h-[90px] flex flex-col justify-center shadow-sm
                ${style.border}
                ${isActive ? `${style.circle}` : `${style.bg} ${onClick ? `cursor-pointer hover:-translate-y-0.5 hover:border-transparent hover:ring-2 ${style.hoverRing} ${style.hoverShadow}` : ''}`}
                ${draggable ? 'cursor-grab active:cursor-grabbing select-none' : ''}
                ${isDragging ? 'opacity-40 scale-95 border-dashed border-neutral-400 bg-neutral-50/50' : ''}
                ${isDragOver ? 'scale-[1.03] border-primary border-dashed ring-2 ring-primary/20 z-20 shadow-md' : ''}
            `}
        >
            {/* Left Colored Accent Bar */}
            <div className={`absolute z-10 left-0 top-0 bottom-0 w-[4px] ${style.accent}`}></div>

            {/* Background decoration circles */}
            <div className={`absolute -top-6 -right-6 w-24 h-24 rounded-full pointer-events-none transition-transform duration-250 ease ${hoverEffect && !isDragging ? 'group-hover:scale-[15]' : ''} ${style.circle}`}></div>

            <div className="relative z-10 flex justify-between items-start w-full gap-4">
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 mb-1.5">
                        {draggable && (
                            <i className="fas fa-grip-vertical text-xs text-neutral-400 opacity-40 group-hover:opacity-100 transition-opacity duration-150 cursor-grab active:cursor-grabbing" title="Drag to reorder"></i>
                        )}
                        <div className={`text-[11px] font-bold ${style.text} tracking-[0.1em] uppercase truncate`}>{title}</div>
                    </div>
                    <div className="text-3xl font-bold text-neutral-800 leading-none">{value}</div>
                    {subtext && <div className="text-xs font-medium text-neutral-500 mt-2">{subtext}</div>}
                </div>
                {icon && (
                    <div className={`flex-shrink-0 opacity-80 mt-1`}>
                        <i className={`${icon} text-2xl ${style.text}`}></i>
                    </div>
                )}
            </div>
        </div>
    );
}

export default StatCard;
