import { defineConfig } from 'vitepress'

export default defineConfig({
  title: 'MUI Universal Table',
  description: 'Documentation for the Material UI universal table component',
  lang: 'en-US',
  base: '/MUI-universal-table/',
  srcExclude: ['README.md'],
  head: [
    ['link', { rel: 'icon', type: 'image/x-icon', href: '/MUI-universal-table/favicon.ico' }],
  ],
  markdown: {
    theme: { light: 'github-light-high-contrast', dark: 'github-dark-high-contrast' },
  },
  themeConfig: {
    notFound: { linkLabel: 'Take me home' },
    logo: '/logo.svg',
    nav: [
      { text: 'Guide', link: '/docs/getting-started' },
      { text: 'API', link: '/docs/props' },
      { text: 'npm', link: 'https://www.npmjs.com/package/mui-universal-table' },
      { text: 'Sponsor', link: 'https://ko-fi.com/skulldorom' },
    ],
    sidebar: [
      {
        text: 'Guide',
        items: [
          { text: 'Introduction', link: '/docs/intro' },
          { text: 'Getting Started', link: '/docs/getting-started' },
          { text: 'Data Loading Modes', link: '/docs/data-loading' },
          { text: 'Controlled Server-side Tables', link: '/docs/controlled-server' },
          { text: 'Responsive Toolbar', link: '/docs/toolbar' },
          { text: 'Advanced Usage', link: '/docs/advanced-usage' },
          { text: 'Legacy Async and Progress', link: '/docs/async-usage' },
          { text: 'API Reference', link: '/docs/props' },
        ],
      },
    ],
    socialLinks: [
      { icon: 'github', link: 'https://github.com/Skulldorom/MUI-universal-table' },
    ],
    footer: {
      message: 'Released under the MIT License.',
      copyright: 'Copyright © 2026 Skulldorom',
    },
    outline: { label: 'On this page', level: [2, 3] },
  },
})
