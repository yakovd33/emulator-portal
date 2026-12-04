import type { MetadataRoute } from 'next';
import { blogPosts } from '../lib/blog';
import { getSiteUrl } from '../lib/site-url';

export default function sitemap(): MetadataRoute.Sitemap {
    const siteUrl = getSiteUrl();
    if (!siteUrl) return [];

    return [
        {
            url: new URL('/blog', siteUrl).toString(),
            changeFrequency: 'weekly',
            priority: 0.7
        },
        ...blogPosts.map((post) => ({
            url: new URL(`/blog/${post.slug}`, siteUrl).toString(),
            lastModified: post.publishedAt,
            changeFrequency: 'monthly' as const,
            priority: 0.6
        }))
    ];
}
