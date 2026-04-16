function Button({
  children,
  variant = 'primary',
  loading = false,
  className = '',
  ...props
}) {
  const baseClass = `
    inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold 
    transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/60 
    disabled:cursor-not-allowed disabled:opacity-50 disabled:pointer-events-none
    active:scale-95
    touch-manipulation
  `.replace(/\s+/g, ' ')

  const styles = {
    primary: `
      bg-brand-primary text-white shadow-lg shadow-brand-primary/20 
      hover:-translate-y-1 hover:shadow-xl hover:shadow-brand-primary/40 
      hover:scale-105
    `.replace(/\s+/g, ' '),
    secondary: `
      border border-white/15 bg-white/5 text-brand-text 
      hover:border-brand-primary/40 hover:bg-white/10 
      hover:shadow-md hover:-translate-y-0.5
      transition-all
    `.replace(/\s+/g, ' '),
  }

  return (
    <button 
      className={`${baseClass} ${styles[variant]} ${className}`} 
      disabled={loading || props.disabled} 
      {...props}
    >
      {loading ? (
        <>
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/25 border-t-white" />
          Loading
        </>
      ) : (
        children
      )}
    </button>
  )
}

export default Button
