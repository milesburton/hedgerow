// @ts-check
import starlight from '@astrojs/starlight';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://milesburton.com',
  base: '/hedgerow/docs',
  integrations: [
    starlight({
      title: 'Hedgerow docs',
      description: 'How the Hedgerow farm sim works, and the real pressures on British farming behind it.',
      favicon: '/favicon.svg',
      social: [{ icon: 'github', label: 'GitHub', href: 'https://github.com/milesburton/hedgerow' }],
      sidebar: [
        { label: 'Overview', slug: 'index' },
        {
          label: 'Guides',
          items: [
            { label: 'How to play', slug: 'guides/playing' },
            { label: 'Developing', slug: 'guides/developing' },
          ],
        },
        {
          label: 'The model',
          items: [
            { label: 'Real-world pressures', slug: 'model/pressures' },
            { label: 'Crops, soil and yield', slug: 'model/crops' },
            { label: 'Livestock', slug: 'model/livestock' },
            { label: 'Dairy', slug: 'model/dairy' },
            { label: 'Money', slug: 'model/money' },
            { label: 'Inheritance tax', slug: 'model/inheritance' },
          ],
        },
        {
          label: 'Reference',
          items: [
            { label: 'Numbers and sources', slug: 'reference/numbers' },
            { label: 'Architecture', slug: 'reference/architecture' },
            { label: 'Roadmap', slug: 'reference/roadmap' },
          ],
        },
      ],
    }),
  ],
});
