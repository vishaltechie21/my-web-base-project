import { motion } from 'framer-motion'

export const Balloon = ({ delay = 0, color = '#FF4D4D', className = '' }) => (
  <motion.div
    initial={{ y: '110vh', opacity: 0, x: -20 }}
    animate={{
      y: '-20vh',
      opacity: [0, 1, 1, 0],
      x: [0, 80, -80, 40],
      rotate: [0, 20, -20, 10]
    }}
    transition={{
      duration: 15,
      delay,
      repeat: Infinity,
      ease: "linear"
    }}
    className={`fixed pointer-events-none z-[9998] ${className}`}
  >
    <svg width="50" height="65" viewBox="0 0 100 120">
      <defs>
        <radialGradient id={`balloon-grad-${delay}`} cx="40%" cy="40%" r="50%">
          <stop offset="0%" stopColor="#FFF" stopOpacity="0.4" />
          <stop offset="100%" stopColor={color} />
        </radialGradient>
      </defs>
      <ellipse cx="50" cy="50" rx="40" ry="50" fill={`url(#balloon-grad-${delay})`} />
      <path d="M50 100 Q40 110 50 120 Q60 110 50 100" fill={color} />
      <path d="M50 100 L50 180" stroke={color} strokeWidth="1" fill="none" opacity="0.5" />
    </svg>
  </motion.div>
)

export const Confetti = () => {
  const colors = ['#FF4D4D', '#FFD700', '#4CAF50', '#2196F3', '#9C27B0', '#FF9800']
  return (
    <div className="fixed inset-0 overflow-hidden pointer-events-none z-[9998]">
      {[...Array(30)].map((_, i) => (
        <motion.div
          key={i}
          initial={{
            top: -20,
            left: `${Math.random() * 100}%`,
            rotate: 0,
            opacity: 1
          }}
          animate={{
            top: '110%',
            rotate: 720,
            x: [0, 40, -40, 0]
          }}
          transition={{
            duration: 5 + Math.random() * 5,
            repeat: Infinity,
            delay: Math.random() * 10,
            ease: "linear"
          }}
          className="absolute w-3 h-3 rounded-sm"
          style={{ backgroundColor: colors[i % colors.length] }}
        />
      ))}
    </div>
  )
}
