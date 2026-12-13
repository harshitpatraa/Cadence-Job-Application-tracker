/** Cadence design tokens (dark-first), taken from cadence_design_system.md */
/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        indigo: { accent: '#4F46E5' },
        cyan: { accent: '#06B6D4' },
        success: { DEFAULT: '#22C55E', container: '#064E3B', on: '#A7F3D0' },
        warning: { DEFAULT: '#F59E0B', container: '#451A03', on: '#FDE68A' },
        rejected: { DEFAULT: '#EF4444', container: '#450A0A', on: '#FECACA' },
        surface: {
          DEFAULT: '#111319',
          lowest: '#0C0E14',
          low: '#191B22',
          container: '#1E1F26',
          high: '#282A30',
          highest: '#33343B',
          bright: '#373940',
        },
        ink: { DEFAULT: '#E2E2EB', variant: '#C7C4D8' },
        outline: { DEFAULT: '#918FA1', variant: '#464555' },
        brand: { DEFAULT: '#C3C0FF', on: '#1D00A5', container: '#4F46E5', 'on-container': '#DAD7FF' },
        error: { DEFAULT: '#FFB4AB', container: '#93000A', on: '#FFDAD6' },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['"Source Code Pro"', 'ui-monospace', 'monospace'],
      },
      fontSize: {
        'headline-lg': ['36px', { lineHeight: '44px', letterSpacing: '-0.75px', fontWeight: '700' }],
        'headline-lg-m': ['28px', { lineHeight: '34px', letterSpacing: '-0.5px', fontWeight: '700' }],
        'headline-md': ['24px', { lineHeight: '32px', letterSpacing: '-0.4px', fontWeight: '600' }],
        'headline-sm': ['18px', { lineHeight: '26px', letterSpacing: '-0.2px', fontWeight: '600' }],
        'title-lg': ['16px', { lineHeight: '24px', letterSpacing: '-0.15px', fontWeight: '600' }],
        'title-md': ['14px', { lineHeight: '20px', letterSpacing: '-0.1px', fontWeight: '600' }],
        'body-md': ['14px', { lineHeight: '20px', fontWeight: '400' }],
        'body-sm': ['12px', { lineHeight: '16px', fontWeight: '400' }],
        'label-lg': ['14px', { lineHeight: '20px', fontWeight: '500' }],
        'label-md': ['12px', { lineHeight: '16px', letterSpacing: '0.1px', fontWeight: '500' }],
        'mono-md': ['13px', { lineHeight: '18px', fontWeight: '500' }],
      },
      borderRadius: { sm: '8px', DEFAULT: '12px', md: '16px', lg: '20px', xl: '24px' },
      spacing: { 'g-xs': '4px', 'g-sm': '8px', 'g-md': '16px', 'g-lg': '24px', 'g-xl': '32px' },
      transitionDuration: { state: '120ms', surface: '220ms' },
      transitionTimingFunction: { surface: 'cubic-bezier(0.2, 0, 0, 1)' },
    },
  },
  plugins: [],
};
