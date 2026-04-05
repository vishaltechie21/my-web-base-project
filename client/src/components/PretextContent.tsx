import React from 'react';
import { prepareWithSegments, layoutWithLines } from '@chenglou/pretext';

/**
 * A component to render text using @chenglou/pretext for optimal layout.
 * Shared across the Lead Profile and other components.
 */
export const PretextContent: React.FC<{ 
    text: string; 
    className?: string;
    font?: string;
    lineHeight?: number;
    maxWidth?: number;
}> = ({ 
    text, 
    className, 
    font = '16px "Inter", ui-sans-serif, system-ui, sans-serif',
    lineHeight = 24,
    maxWidth = 2000
}) => {
    try {
        if (!text) return null;
        // Increase maxWidth to prevent premature truncation in the layout engine
        const prepared = prepareWithSegments(text, font);
        // Use a very high maxWidth for the layout calculation to avoid truncation,
        // but let React/CSS handle the actual visual wrapping.
        const layout = layoutWithLines(prepared, 5000, lineHeight);
        
        return (
            <div className={className} style={{ width: '100%', wordBreak: 'break-word', whiteSpace: 'normal' }}>
                {layout.lines.map((line, i) => (
                    <span key={i}>
                        {line.text}
                        {i < layout.lines.length - 1 ? ' ' : ''}
                    </span>
                ))}
            </div>
        );
    } catch (e) {
        // Fallback to normal rendering if pretext fails
        return <span className={className}>{text}</span>;
    }
};
