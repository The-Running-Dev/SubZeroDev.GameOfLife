import type {Config} from '@docusaurus/types';
import type * as Preset from '@docusaurus/preset-classic';

/**
 * Local Docusaurus config — overrides the base image's default when this
 * directory is copied over /template (see ./Dockerfile). Content lives in
 * ./docs (games/); the sidebar is ./sidebar.ts.
 *
 * Placeholder title/url/tagline — edit to taste. Broken-link checks are 'warn'
 * (not 'throw') to keep authoring frictionless; flip to 'throw' to gate builds.
 */
const config: Config = {
  title: 'Goose in the Bus Lane',
  tagline: 'A deterministic narrative game platform and its flagship life-sim',
  // The docs workflow sets these from the repository's Pages settings when it deploys.
  url: process.env.DOCS_URL || 'https://goose-in-the-bus-lane.subzerodev.com',
  baseUrl: process.env.DOCS_BASE_URL || '/',

  onBrokenLinks: 'warn',

  markdown: {
    hooks: {
      onBrokenMarkdownLinks: 'warn',
    },
  },

  i18n: {defaultLocale: 'en', locales: ['en']},

  presets: [
    [
      'classic',
      {
        docs: {
          sidebarPath: './sidebar.ts',
          routeBasePath: 'docs',
        },
        blog: false,
      } satisfies Preset.Options,
    ],
  ],

  themeConfig: {
    navbar: {
      title: 'Goose in the Bus Lane',
      items: [
        {type: 'docSidebar', sidebarId: 'docs', position: 'left', label: 'Docs'},
      ],
    },
    footer: {style: 'dark', links: []},
  } satisfies Preset.ThemeConfig,
};

export default config;
