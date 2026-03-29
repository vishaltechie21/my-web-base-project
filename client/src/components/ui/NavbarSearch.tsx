import { Search } from 'lucide-react'

interface NavbarSearchProps {
  value: string
  onChange: (value: string) => void
  onEnter?: () => void
  placeholder?: string
  className?: string
}

export function NavbarSearch({ 
  value, 
  onChange, 
  onEnter, 
  placeholder = 'Search...', 
  className = '' 
}: NavbarSearchProps) {
  return (
    <div className={`relative min-w-0 w-full max-w-full flex-1 sm:max-w-[28rem] lg:max-w-[36rem] xl:max-w-[40rem] ${className}`}>
      <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-primary/70" />
      <input
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && onEnter) {
            onEnter()
          }
        }}
        className="w-full min-w-0 rounded-2xl border border-[#dbead9] bg-white/80 py-2.5 pl-12 pr-4 text-sm text-neutral-700 shadow-sm outline-none transition-all duration-300 focus:border-primary focus:ring-4 focus:ring-primary/10 focus:bg-white"
      />
    </div>
  )
}

export default NavbarSearch
