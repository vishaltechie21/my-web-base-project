import React from 'react';

interface StatCardProps {
    title: string;
    value: React.ReactNode;
    icon?: string;
    subtext?: string;
    onClick?: () => void;
    isActive?: boolean;
    variant?: string;
    color?: string;
    isDate?: boolean;
}

export function StatCard({ title, value, icon, subtext, onClick, isActive, variant }: StatCardProps) {
    const colors: Record<string, { bg: string, hoverBg: string, accent: string, text: string, circle: string }> = {
        primary: { bg: 'bg-primary/5', hoverBg: 'hover:bg-primary/10', accent: 'bg-primary', text: 'text-primary', circle: 'bg-primary/10' },
        success: { bg: 'bg-success/5', hoverBg: 'hover:bg-success/10', accent: 'bg-success', text: 'text-success', circle: 'bg-success/10' },
        error: { bg: 'bg-error/5', hoverBg: 'hover:bg-error/10', accent: 'bg-error', text: 'text-error', circle: 'bg-error/10' },
        warning: { bg: 'bg-warning/5', hoverBg: 'hover:bg-warning/10', accent: 'bg-warning', text: 'text-warning', circle: 'bg-warning/10' },
        info: { bg: 'bg-info/5', hoverBg: 'hover:bg-info/10', accent: 'bg-info', text: 'text-info', circle: 'bg-info/10' },
    };

    const selectedVariant = variant || 'primary';
    const style = colors[selectedVariant] || colors.primary;

    return (
        <div
            onClick={onClick}
            className={`relative overflow-hidden ${style.bg} p-5 rounded-xl transition-all duration-200 min-h-[90px] flex flex-col justify-center border border-neutral-200 shadow-sm ${isActive ? `ring-1 ring-primary/50 shadow-md` : onClick ? `cursor-pointer ${style.hoverBg} hover:shadow-md` : ''
                }`}
        >
            {/* Left Colored Accent Bar */}
            <div className={`absolute left-0 top-0 bottom-0 w-[4px] ${style.accent}`}></div>

            {/* Background decoration circles */}
            <div className={`absolute -top-6 -right-6 w-24 h-24 rounded-full pointer-events-none ${style.circle}`}></div>
            <div className={`absolute -bottom-8 right-16 w-20 h-20 rounded-full pointer-events-none ${style.circle}`}></div>

            <div className="relative z-10 flex justify-between items-start w-full gap-4">
                <div className="flex-1">
                    <p className={`text-[11px] font-bold ${style.text} tracking-[0.1em] uppercase mb-1`}>{title}</p>
                    <p className="text-3xl font-bold text-neutral-800 leading-none">{value}</p>
                    {subtext && <p className="text-xs font-medium text-neutral-500 mt-2">{subtext}</p>}
                </div>
                {icon && (
                    <div className={`flex-shrink-0 opacity-60 mt-1`}>
                        <i className={`${icon} text-2xl ${style.text}`}></i>
                    </div>
                )}
            </div>
        </div>
    );
}

export default StatCard;
