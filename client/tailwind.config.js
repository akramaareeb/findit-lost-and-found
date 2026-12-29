/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef4fb',
          100: '#d9e6f5',
          200: '#b3cbe8',
          300: '#84a9d6',
          400: '#5583bd',
          500: '#35639e',
          600: '#274e80',
          700: '#1e3d66',
          800: '#17304f',
          900: '#12253d',
          950: '#0a1829',
        },
        paper: '#faf6ef',
        cream: '#fffefa',
      },
      fontFamily: {
        sans: ['ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: { soft: '0 10px 30px rgba(68, 52, 35, 0.08)' },
    },
  },
  plugins: [],
};
