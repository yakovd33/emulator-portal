import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { blogPosts, getBlogPost } from '../../../lib/blog';
import { getSiteUrl } from '../../../lib/site-url';

type BlogPostPageProps = {
    params: Promise<{ slug: string }>;
};

export function generateStaticParams() {
    return blogPosts.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: BlogPostPageProps): Promise<Metadata> {
    const { slug } = await params;
    const post = getBlogPost(slug);
    if (!post) return {};

    const siteUrl = getSiteUrl();
    return {
        title: `${post.title} | SiliconBench`,
        description: post.description,
        ...(siteUrl ? { alternates: { canonical: new URL(`/blog/${post.slug}`, siteUrl) } } : {}),
        openGraph: {
            type: 'article',
            siteName: 'SiliconBench',
            title: post.title,
            description: post.description,
            publishedTime: post.publishedAt,
            modifiedTime: post.publishedAt,
            authors: ['SiliconBench']
        },
        twitter: { card: 'summary', title: post.title, description: post.description }
    };
}

export default async function BlogPostPage({ params }: BlogPostPageProps) {
    const { slug } = await params;
    const post = getBlogPost(slug);
    if (!post) notFound();

    const siteUrl = getSiteUrl();
    const articleUrl = siteUrl ? new URL(`/blog/${post.slug}`, siteUrl).toString() : undefined;
    const jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        headline: post.title,
        description: post.description,
        datePublished: post.publishedAt,
        dateModified: post.publishedAt,
        articleSection: post.category,
        author: { '@type': 'Organization', name: 'SiliconBench' },
        publisher: { '@type': 'Organization', name: 'SiliconBench' },
        ...(articleUrl ? { mainEntityOfPage: { '@type': 'WebPage', '@id': articleUrl }, url: articleUrl } : {})
    };
    const relatedPosts = post.relatedSlugs
        .map((relatedSlug) => getBlogPost(relatedSlug))
        .filter((relatedPost) => relatedPost !== undefined);

    return (
        <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
            />
            <nav aria-label="Breadcrumb" className="mb-8 text-sm text-slate-400">
                <Link href="/blog" className="hover:text-sky-300">Blog</Link>
                <span aria-hidden="true" className="mx-2">/</span>
                <span className="text-slate-300">{post.category}</span>
            </nav>

            <article>
                <header className="border-b border-slate-800 pb-8">
                    <p className="text-sm font-semibold uppercase tracking-[0.16em] text-sky-400">{post.category}</p>
                    <h1 className="mt-4 text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl">{post.title}</h1>
                    <p className="mt-5 text-lg leading-8 text-slate-300">{post.excerpt}</p>
                    <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-sm text-slate-400">
                        <span>By SiliconBench</span>
                        <time dateTime={post.publishedAt}>{new Date(`${post.publishedAt}T12:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })}</time>
                        <span>{post.readingTime}</span>
                    </div>
                </header>

                <div className="mt-8">
                    {post.sections.map((section) => (
                        <section key={section.heading} className="mb-10">
                            <h2 className="text-2xl font-bold tracking-tight text-white">{section.heading}</h2>
                            {section.paragraphs.map((paragraph) => (
                                <p key={paragraph} className="mt-4 leading-8 text-slate-300">{paragraph}</p>
                            ))}
                            {section.bullets && (
                                <ul className="mt-4 list-disc space-y-2 pl-6 leading-7 text-slate-300">
                                    {section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
                                </ul>
                            )}
                        </section>
                    ))}
                </div>

                {post.relatedLinks.length > 0 && (
                    <aside className="my-10 rounded-2xl border border-sky-900/80 bg-sky-950/30 p-6">
                        <h2 className="text-lg font-bold text-white">Explore related SiliconBench tools</h2>
                        <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
                            {post.relatedLinks.map((link) => (
                                <li key={link.href}><Link href={link.href} className="font-semibold text-sky-300 hover:text-sky-200">{link.label} →</Link></li>
                            ))}
                        </ul>
                    </aside>
                )}

                <section aria-labelledby="faq-heading" className="mt-12 border-t border-slate-800 pt-8">
                    <h2 id="faq-heading" className="text-2xl font-bold text-white">Frequently asked questions</h2>
                    <div className="mt-5 divide-y divide-slate-800">
                        {post.faqs.map((faq) => (
                            <div key={faq.question} className="py-5">
                                <h3 className="font-semibold text-slate-100">{faq.question}</h3>
                                <p className="mt-2 leading-7 text-slate-300">{faq.answer}</p>
                            </div>
                        ))}
                    </div>
                </section>
            </article>

            <nav aria-label="Related articles" className="mt-12 border-t border-slate-800 pt-8">
                <h2 className="text-xl font-bold text-white">Continue learning</h2>
                <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                    {relatedPosts.map((relatedPost) => (
                        <li key={relatedPost.slug}>
                            <Link href={`/blog/${relatedPost.slug}`} className="block rounded-xl border border-slate-800 p-4 text-sky-300 hover:border-sky-500/50 hover:text-sky-200">
                                {relatedPost.title}
                            </Link>
                        </li>
                    ))}
                </ul>
                <Link href="/blog" className="mt-6 inline-block text-sm font-semibold text-slate-300 hover:text-white">← All engineering articles</Link>
            </nav>
        </main>
    );
}
