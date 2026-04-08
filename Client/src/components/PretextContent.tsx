import React from 'react';
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore - Missing type definitions for @chenglou/pretext
import { prepareWithSegments, layoutWithLines } from '@chenglou/pretext';

interface PretextLayout {
    lines: Array<{ text: string }>;
}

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
}) => {
    try {
        if (!text) return null;
        // Increase maxWidth to prevent premature truncation in the layout engine
        const prepared = prepareWithSegments(text, font);
        // Use a very high maxWidth for the layout calculation to avoid truncation,
        // but let React/CSS handle the actual visual wrapping.
        const layout = layoutWithLines(prepared, 5000, lineHeight) as PretextLayout;
        
        return (
            <div className={className} style={{ width: '100%', wordBreak: 'break-word', whiteSpace: 'normal' }}>
                {layout.lines.map((line: { text: string }, i: number) => (
                    <span key={i}>
                        {line.text}
                        {i < layout.lines.length - 1 ? ' ' : ''}
                    </span>
                ))}
            </div>
        );
    } catch (_e) {
        // Fallback to normal rendering if pretext fails
        return <span className={className}>{text}</span>;
    }
};
