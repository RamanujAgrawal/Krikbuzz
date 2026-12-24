/** @type {import('tailwindcss').Config} */
export default {
  content: ['./client/index.html', './client/src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        pitch: {
          950: '#070b12',
          900: '#0c1320',
          800: '#131d2f',
          700: '#1c2a42',
        },
      },
    },
  },
  plugins: [],
};
