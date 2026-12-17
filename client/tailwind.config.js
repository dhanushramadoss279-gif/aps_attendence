/** Design tokens taken from the APS Fabrication reference page */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#071D42',
          900: '#0B2A5B', // primary buttons, footer, sidebar
          800: '#103670',
          700: '#17448A',
        },
        brand: {
          DEFAULT: '#1E88E5', // accent blue ("Premium Fabrication")
          600: '#1976D2',
          500: '#1E88E5',
          400: '#42A5F5',
          300: '#7CC0F8',
          100: '#DCEEFD',
          50: '#EEF6FE',
        },
        canvas: '#F4F8FD', // light blue page background
        line: '#E1EAF4', // card borders
        ink: { DEFAULT: '#0F1E3D', soft: '#475569', mute: '#7A8AA3' },
      },
      fontFamily: {
        sans: ['Poppins', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(11,42,91,0.04), 0 8px 24px -12px rgba(11,42,91,0.16)',
        lift: '0 18px 40px -18px rgba(11,42,91,0.35)',
      },
      borderRadius: { xl: '0.875rem', '2xl': '1.125rem' },
      backgroundImage: {
        hero: 'linear-gradient(180deg,#FFFFFF 0%,#EEF6FE 100%)',
        'brand-text': 'linear-gradient(90deg,#1E88E5 0%,#42A5F5 100%)',
        blueprint:
          'linear-gradient(rgba(255,255,255,.06) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.06) 1px,transparent 1px)',
      },
    },
  },
  plugins: [],
};
