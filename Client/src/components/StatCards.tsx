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
}

export function StatCard({ title, value, icon, subtext, onClick, isActive, variant, hoverEffect = true }: StatCardProps) {
    const colors: Record<string, { bg: string, hoverBg: string, accent: string, text: string, circle: string, border:string }> = {
        primary: { bg: 'bg-primary/5', hoverBg: 'hover:bg-primary/10', accent: 'bg-primary', text: 'text-primary', circle: 'bg-[#E4EAF4]', border:'border border-primary' },
        success: { bg: 'bg-success/5', hoverBg: 'hover:bg-success/10', accent: 'bg-success', text: 'text-success', circle: 'bg-[#E0ECE8]', border:'border border-success' },
        error: { bg: 'bg-error/5', hoverBg: 'hover:bg-error/10', accent: 'bg-error', text: 'text-error', circle: 'bg-[#F4E5E6]', border:'border border-error' },
        warning: { bg: 'bg-warning/5', hoverBg: 'hover:bg-warning/10', accent: 'bg-warning', text: 'text-warning', circle: 'bg-[#F6ECE1]', border:'border border-warning' },
        info: { bg: 'bg-info/5', hoverBg: 'hover:bg-info/10', accent: 'bg-info', text: 'text-info', circle: 'bg-[#E0F0F8]', border:'border border-info' },
    };

    const selectedVariant = variant || 'primary';
    const style = colors[selectedVariant] || colors.primary;

    return (
        <div
            onClick={onClick}
            className={`group relative overflow-hidden p-5 rounded-xl transition-all duration-200 min-h-[90px] flex flex-col justify-center ${style.border} shadow-sm ${isActive ? `${style.circle}` : onClick ? `cursor-pointer hover:shadow-md` : ''
                }`}
        >
            {/* Left Colored Accent Bar */}
            <div className={`absolute z-10 left-0 top-0 bottom-0 w-[4px] ${style.accent}`}></div>

            {/* Background decoration circles */}
            <div className={`absolute -top-6 -right-6 w-24 h-24 rounded-full pointer-events-none transition-transform duration-250 ease ${hoverEffect ? 'group-hover:scale-[15]' : ''} ${style.circle}`}></div>

            <div className="relative z-10 flex justify-between items-start w-full gap-4">
                <div className="flex-1">
                    <div className={`text-[11px] font-bold ${style.text} tracking-[0.1em] uppercase mb-1`}>{title}</div>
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
