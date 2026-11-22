/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    './public/**/*.html',
    './public/**/*.js',
    '!./public/index-old.html',
    '!./public/v2-ultimate/**/*',
    '!./public/apple-vision/**/*'
  ],
  theme: {
    extend: {
      colors: {
        'surface-tint': '#af3007',
        'on-tertiary': '#ffffff',
        'error-container': '#ffdad6',
        'on-secondary-container': '#565e7f',
        'tertiary-container': '#6f706f',
        'tertiary': '#575856',
        'on-secondary': '#ffffff',
        'on-error-container': '#93000a',
        'secondary-fixed-dim': '#bdc5eb',
        'on-primary-fixed': '#3b0900',
        'surface-container-high': '#e8e8e8',
        'outline': '#8d7069',
        'on-error': '#ffffff',
        'tertiary-fixed-dim': '#c7c6c5',
        'secondary-container': '#d1d8ff',
        'on-secondary-fixed-variant': '#3d4565',
        'surface': '#f9f9f9',
        'on-primary-fixed-variant': '#882000',
        'secondary': '#555d7e',
        'error': '#ba1a1a',
        'surface-container-low': '#f3f3f4',
        'surface-container': '#eeeeee',
        'surface-variant': '#e2e2e2',
        'primary-container': '#c8411a',
        'on-tertiary-fixed-variant': '#464746',
        'on-primary': '#ffffff',
        'inverse-primary': '#ffb5a1',
        'on-secondary-fixed': '#111a37',
        'on-background': '#1a1c1c',
        'surface-bright': '#f9f9f9',
        'inverse-on-surface': '#f0f1f1',
        'on-primary-container': '#fff2ef',
        'surface-container-lowest': '#ffffff',
        'primary-fixed-dim': '#ffb5a1',
        'primary-fixed': '#ffdbd1',
        'on-surface-variant': '#59413b',
        'on-tertiary-container': '#f6f5f3',
        'on-surface': '#1a1c1c',
        'surface-dim': '#dadada',
        'on-tertiary-fixed': '#1a1c1b',
        'inverse-surface': '#2f3131',
        'surface-container-highest': '#e2e2e2',
        'outline-variant': '#e2bfb6',
        'secondary-fixed': '#dce1ff',
        'primary': '#851c00',
        'background': '#fcfbf9',
        'tertiary-fixed': '#e3e2e0'
      },
      borderRadius: {
        DEFAULT: '0.25rem',
        lg: '0.5rem',
        xl: '0.75rem',
        full: '9999px'
      },
      spacing: {
        'stack-gap': '1rem',
        'margin-mobile': '1.25rem',
        'margin-desktop': '5rem',
        'container-max': '1280px',
        'section-gap': '8rem',
        'gutter': '1.5rem'
      },
      fontFamily: {
        'label-sm': ['DM Sans', 'sans-serif'],
        'headline-sm': ['Playfair Display', 'serif'],
        'label-bold': ['DM Sans', 'sans-serif'],
        'headline-md': ['Playfair Display', 'serif'],
        'display-lg-mobile': ['Playfair Display', 'serif'],
        'display-lg': ['Playfair Display', 'serif'],
        'body-md': ['DM Sans', 'sans-serif'],
        'body-lg': ['DM Sans', 'sans-serif']
      },
      fontSize: {
        'label-sm': ['12px', { lineHeight: '16px', fontWeight: '500' }],
        'headline-sm': ['24px', { lineHeight: '32px', fontWeight: '600' }],
        'label-bold': ['14px', { lineHeight: '20px', letterSpacing: '0.05em', fontWeight: '700' }],
        'headline-md': ['36px', { lineHeight: '44px', fontWeight: '700' }],
        'display-lg-mobile': ['40px', { lineHeight: '48px', letterSpacing: '-0.01em', fontWeight: '700' }],
        'display-lg': ['64px', { lineHeight: '72px', letterSpacing: '-0.02em', fontWeight: '700' }],
        'body-md': ['16px', { lineHeight: '24px', fontWeight: '400' }],
        'body-lg': ['18px', { lineHeight: '28px', fontWeight: '400' }]
      }
    }
  },
  safelist: [
    // Dynamic classes that may be added via JS at runtime
    'active',
    'hidden',
    'reveal',
    'in-view',
    'open',
    'is-active'
  ],
  plugins: [
    require('@tailwindcss/forms'),
    require('@tailwindcss/container-queries')
  ]
};
