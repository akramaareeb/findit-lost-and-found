/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#fdf3ec',
          100: '#fae3d3',
          200: '#f4c3a3',
          300: '#ec9a6d',
          400: '#e06f3a',
          500: '#c6531f',
          600: '#a8431a',
          700: '#8a3617',
          800: '#6e2c15',
          900: '#572413',
          950: '#30130a',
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
