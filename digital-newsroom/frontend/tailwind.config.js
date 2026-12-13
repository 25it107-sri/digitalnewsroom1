/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}', '../reader/index.html', '../reader/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: '#101a33',
          800: '#16233f',
          700: '#1f3052',
          600: '#2b4068',
          400: '#6b7e9f',
        },
        breaking: '#c81e1e',
        ink: '#14181f',
        paper: '#ffffff',
        rule: '#e3e6ec',
      },
      fontFamily: {
        display: ['"Source Serif 4"', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
