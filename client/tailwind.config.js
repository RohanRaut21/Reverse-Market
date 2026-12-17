/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        darkBg: {
          DEFAULT: '#0f1115',
          card: '#161920',
          border: '#262b36',
          hover: '#1d222b',
        },
        brand: {
          DEFAULT: '#2563eb',
          hover: '#1d4ed8',
          purple: '#4f46e5',
          blue: '#38bdf8',
        },
        luxuryGold: '#d97706',
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
