/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          bg: '#0B0F19',
          card: '#111827',
          primary: '#6366F1',
          accent: '#22C55E',
          text: '#E5E7EB',
          muted: '#9CA3AF',
        },
      },
      boxShadow: {
        soft: '0 14px 35px rgba(0, 0, 0, 0.35)',
        glow: '0 0 0 1px rgba(99, 102, 241, 0.25), 0 16px 45px rgba(99, 102, 241, 0.25)',
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      animation: {
        float: 'float 5s ease-in-out infinite',
        pulseSoft: 'pulseSoft 1.8s ease-in-out infinite',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-8px)' },
        },
        pulseSoft: {
          '0%, 100%': { opacity: 0.5 },
          '50%': { opacity: 1 },
        },
      },
    },
  },
  plugins: [],
}

