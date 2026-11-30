import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const categoryEnum = z.enum([
  'payments',
  'infrastructure',
  'custom-software',
  'ai-automation',
  'cybersecurity',
  'mobile-apps',
  'api-integrations',
  'website-development'
]);

const blog = defineCollection({
  loader: glob({ pattern: '**/*.md', base: 'src/content/blog' }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    publishDate: z.coerce.date(),
    author: z.string().default('Chelon Labs'),
    category: categoryEnum,
    tags: z.array(z.string()).default([]),
    featured: z.boolean().default(false),
    // Hidden posts keep their URL but are left out of listings and category pages.
    hidden: z.boolean().default(false),
  }),
});

export const collections = { blog };
