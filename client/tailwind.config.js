/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef5f0',
          100: '#dce9df',
          200: '#b9d2c0',
          300: '#8fb49c',
          400: '#5d9276',
          500: '#2f7d62',
          600: '#1f6a52',
          700: '#185743',
          800: '#124636',
          900: '#0e3529',
          950: '#09271e',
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
