import React, { useEffect, useState, useRef } from 'react'
import { createPortal } from 'react-dom'

interface TooltipProps {
    children: React.ReactNode
    content: string
    className?: string
    maxLength?: number
}

const Tooltip: React.FC<TooltipProps> = ({ content, className = '', maxLength = 20, children }) => {
    const [isVisible, setIsVisible] = useState(false)
    const [tooltipPosition, setTooltipPosition] = useState({ top: 0, left: 0 })
    const elementRef = useRef<HTMLDivElement>(null)

    // Show tooltip if content is long enough to potentially be truncated
    // For URLs, always show tooltip if longer than 15 chars
    const isURL = content ? (content.startsWith('http://') || content.startsWith('https://') || content.startsWith('www.')) : false
    const shouldShowTooltip = content ? (content.length > maxLength || (isURL && content.length > 15)) : false

    const updateTooltipPosition = useRef(() => {
        if (elementRef.current && shouldShowTooltip) {
            const rect = elementRef.current.getBoundingClientRect()
            setTooltipPosition({
                top: rect.top - 10,
                left: rect.left + (rect.width / 2)
            })
        }
    })

    useEffect(() => {
        updateTooltipPosition.current = () => {
            if (elementRef.current && shouldShowTooltip) {
                const rect = elementRef.current.getBoundingClientRect()
                setTooltipPosition({
                    top: rect.top - 10,
                    left: rect.left + (rect.width / 2)
                })
            }
        }
    }, [shouldShowTooltip])

    const handleMouseEnter = () => {
        if (shouldShowTooltip) {
            updateTooltipPosition.current()
            setIsVisible(true)
        }
    }

    const handleMouseLeave = () => {
        setIsVisible(false)
    }

    useEffect(() => {
        if (isVisible) {
            const handleScroll = () => {
                updateTooltipPosition.current()
            }
            window.addEventListener('scroll', handleScroll, true)
            return () => {
                window.removeEventListener('scroll', handleScroll, true)
            }
        }
    }, [isVisible])

    if (!content) return <span className={className}>-</span>

    return (
        <>
            <div
                ref={elementRef}
                className={`select-none ${className}`}
                onMouseEnter={handleMouseEnter}
                onMouseLeave={handleMouseLeave}
            >
                {children}
            </div>
            {isVisible && shouldShowTooltip && typeof window !== 'undefined' && createPortal(
                <div
                    className="fixed px-3 py-2 bg-neutral-800 text-white text-sm rounded-lg shadow-lg z-[9999] max-w-md break-words whitespace-pre-line pointer-events-none"
                    style={{
                        top: `${tooltipPosition.top}px`,
                        left: `${tooltipPosition.left}px`,
                        transform: 'translate(-50%, -100%)',
                        marginTop: '-8px'
                    }}
                >
                    <div className="absolute top-full left-1/2 transform -translate-x-1/2 border-4 border-transparent border-t-neutral-800"></div>
                    {content}
                </div>,
                document.body
            )}
        </>
    )
}

export default Tooltip

