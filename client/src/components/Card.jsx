function Card({ children, className = '' }) {
  return (
    <section
      className={`rounded-2xl border border-white/10 bg-brand-card/85 p-6 shadow-soft backdrop-blur-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:border-white/20 ${className}`}
    >
      {children}
    </section>
  )
}

export default Card
