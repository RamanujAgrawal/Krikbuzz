/** @type {import('tailwindcss').Config} */
export default {
  content: ['./client/index.html', './client/src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#101522',
          900: '#171D2D',
          800: '#20283A',
          700: '#2B354B',
        },
        limeaccent: '#B5F34D',
        cyangrad: {
          start: '#54D4E8',
          end: '#72CDEB',
        },
        wicket: '#FF5B65',
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
