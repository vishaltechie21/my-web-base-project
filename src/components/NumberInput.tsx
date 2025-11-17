import React from 'react'

interface NumberInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
}

/**
 * NumberInput component that prevents mouse wheel from changing the value
 * when the input is focused. This prevents accidental value changes while scrolling.
 * 
 * Usage: Replace any <input type="number" /> with <NumberInput />
 * All standard input props are supported.
 */
export const NumberInput = React.forwardRef<HTMLInputElement, NumberInputProps>(
  ({ onWheel, ...props }, ref) => {
    const handleWheel = (e: React.WheelEvent<HTMLInputElement>) => {
      // Prevent mouse wheel from changing the number value by blurring the input
      e.currentTarget.blur()
      // Call any custom onWheel handler if provided
      onWheel?.(e)
    }

    return (
      <input
        {...props}
        type="number"
        ref={ref}
        onWheel={handleWheel}
      />
    )
  }
)

NumberInput.displayName = 'NumberInput'

