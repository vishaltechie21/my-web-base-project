import { Filter } from 'lucide-react'

interface NavbarFilterButtonProps {
  showFilters: boolean
  setShowFilters: (show: boolean | ((prev: boolean) => boolean)) => void
  activeFilterCount: number
  label?: string
  className?: string
  disabled?: boolean
}

export function NavbarFilterButton({ 
  showFilters, 
  setShowFilters, 
  activeFilterCount,
  label,
  className = '',
  disabled = false
}: NavbarFilterButtonProps) {
  // Use a data attribute for the click-outside handler in FilterSlidebar
  const toggleData = { 'data-filter-toggle': 'true' }
  
  return (
    <button
      {...toggleData}
      type="button"
      onClick={(e) => {
        e.stopPropagation()
        if (!disabled) {
          setShowFilters(!showFilters)
        }
      }}
      className={`inline-flex shrink-0 items-center rounded-2xl px-5 py-2.5 text-sm font-bold transition-all duration-300 relative ${
        disabled 
          ? 'bg-neutral-100 text-neutral-400 border border-neutral-200 cursor-not-allowed opacity-50'
          : showFilters
            ? 'bg-primary text-white shadow-lg shadow-primary/20 scale-105 border-primary'
            : 'bg-white text-neutral-700 border border-[#dbead9] hover:bg-primary-50 hover:text-primary hover:border-primary/30 shadow-sm'
      } ${className}`}
    >
      <Filter 
        className={`w-4 h-4 mr-2 ${disabled ? 'text-neutral-300' : showFilters ? 'text-white' : 'text-primary'}`} 
        {...toggleData}
      />
      <span {...toggleData}>
        {label || (showFilters ? 'Hide Filters' : 'Show Filters')}
      </span>
      {activeFilterCount > 0 && !disabled && (
        <span 
          {...toggleData}
          className={`ml-2 flex items-center justify-center min-w-[1.25rem] h-5 rounded-full px-1 text-[10px] font-black leading-none ${
            showFilters ? 'bg-white text-primary' : 'bg-primary text-white'
          } shadow-sm border border-primary/10`}
        >
          {activeFilterCount}
        </span>
      )}
    </button>
  )
}

export default NavbarFilterButton
