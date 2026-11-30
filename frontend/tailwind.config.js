/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: { sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'] },
      colors: {
        ink: { 950: '#070B16', 900: '#0B1020', 800: '#111936', 700: '#1A2447', 600: '#25315D' },
        brand: { 400: '#5B8CFF', 500: '#3B6CFF', 600: '#2A55E5' },
        violet: { 400: '#9B8CFF', 500: '#7C5CFF', 600: '#6A47F0' },
      },
      boxShadow: {
        card: '0 1px 2px rgba(15,23,42,.06), 0 8px 24px -12px rgba(15,23,42,.12)',
        glow: '0 8px 30px -8px rgba(59,108,255,.55)',
      },
    },
  },
  plugins: [],
};
