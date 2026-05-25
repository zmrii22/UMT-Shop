/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}', './providers/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#effaf5',
          100: '#d9f2e5',
          200: '#b8e4cf',
          300: '#87d1ad',
          400: '#4cb47f',
          500: '#23945f',
          600: '#18754c',
          700: '#145d3e',
          800: '#134a34',
          900: '#113d2c',
        },
        campus: '#0f766e',
        gold: '#f59e0b',
        ink: '#0f172a',
        mist: '#f8fafc',
      },
      boxShadow: {
        soft: '0 10px 30px rgba(15, 23, 42, 0.08)',
      },
    },
  },
  plugins: [],
};
