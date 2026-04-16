function LoadingSkeleton({ className = '' }) {
  return (
    <div className={`animate-pulse rounded-lg bg-white/10 ${className}`} aria-hidden="true" />
  )
}

export default LoadingSkeleton
