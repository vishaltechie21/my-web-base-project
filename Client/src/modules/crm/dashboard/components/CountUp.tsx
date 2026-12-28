import { useEffect, useState } from 'react'

/** Counts up to `value`. Shows a dash when the number is not known. */
export default function CountUp({ value, duration = 800 }: { value: number | null | undefined; duration?: number }) {
  const [count, setCount] = useState(0)
  useEffect(() => {
    if (!value) { setCount(0); return }
    let start = 0
    const inc = Math.max(Math.floor(duration / value), 15)
    const timer = setInterval(() => {
      start += Math.ceil(value / (duration / inc))
      if (start >= value) { clearInterval(timer); setCount(value) }
      else setCount(start)
    }, inc)
    return () => clearInterval(timer)
  }, [value, duration])
  return <>{value == null ? '—' : count.toLocaleString()}</>
}
