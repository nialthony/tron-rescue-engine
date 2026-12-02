/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          950: '#070b10',
          900: '#0b1118',
          850: '#0f1620',
          800: '#141d29',
          700: '#1d2938',
          600: '#2b3a4d',
        },
        cyber: {
          cyan: '#22d3ee',
          teal: '#2dd4bf',
          green: '#34d399',
          amber: '#fbbf24',
          red: '#fb7185',
          violet: '#a78bfa',
        },
      },
      fontFamily: {
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(34,211,238,.15), 0 12px 40px -12px rgba(34,211,238,.18)',
      },
    },
  },
  plugins: [],
};