import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        obsidian: {
          950: '#08080A',
          900: '#0D0D10',
          850: '#131318',
          800: '#191920',
          700: '#24242E',
        },
        champagne: {
          300: '#EBD38A',
          400: '#DEC06A',
          500: '#C9A44C',
          600: '#A88432',
        },
        ivory: {
          100: '#FAF7F0',
          200: '#EDE7DA',
          300: '#C8C0B0',
          400: '#948D80',
        },
      },
      fontFamily: {
        arabicDisplay: ['"Readex Pro"', 'sans-serif'],
        arabicSans: ['"IBM Plex Sans Arabic"', 'sans-serif'],
        latinDisplay: ['"Playfair Display"', 'serif'],
        latinSans: ['"Plus Jakarta Sans"', 'sans-serif'],
      },
      boxShadow: {
        studio: '0 24px 60px -15px rgba(0, 0, 0, 0.78)',
        goldGlow: '0 8px 30px -6px rgba(201, 164, 76, 0.32)',
      },
    },
  },
  plugins: [],
};

export default config;
