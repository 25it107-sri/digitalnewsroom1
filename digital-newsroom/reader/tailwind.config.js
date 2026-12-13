/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#171717',
        muted: '#626262',
        rule: '#dedede',
        breaking: '#c51e2b',
        paper: '#fff',
      },
      fontFamily: {
        headline: ['Georgia', 'Times New Roman', 'serif'],
        sans: ['Arial', 'Helvetica Neue', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
