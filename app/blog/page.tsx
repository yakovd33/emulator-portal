import type { Metadata } from 'next';
import Link from 'next/link';
import { blogPosts } from '../../lib/blog';
import { getSiteUrl } from '../../lib/site-url';

const description = 'In-depth guides to microcontrollers, assembly language, processor architecture, digital logic, and embedded systems.';
const siteUrl = getSiteUrl();

export const metadata: Metadata = {
    title: 'Engineering Blog: Microcontrollers, CPUs & Digital Logic | SiliconBench',
    description,
    ...(siteUrl ? { alternates: { canonical: new URL('/blog', siteUrl) } } : {}),
    openGraph: {
        type: 'website',
        siteName: 'SiliconBench',
        title: 'Engineering Blog: Microcontrollers, CPUs & Digital Logic',
        description
    },
    twitter: { card: 'summary', title: 'SiliconBench Engineering Blog', description }
};

export default function BlogPage() {
    const jsonLd = {
        '@context': 'https://schema.org',
        '@type': 'Blog',
        name: 'SiliconBench Engineering Blog',
        description,
        ...(siteUrl ? { url: new URL('/blog', siteUrl).toString() } : {}),
        publisher: { '@type': 'Organization', name: 'SiliconBench' }
    };

    return (
        <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
            />
            <div className="max-w-3xl">
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-sky-400">SiliconBench learning center</p>
                <h1 className="mt-4 text-4xl font-extrabold tracking-tight text-white sm:text-5xl">Engineering guides for curious builders</h1>
                <p className="mt-5 text-lg leading-8 text-slate-300">
                    Clear, practical articles about microcontrollers, assembly programming, processor architecture, number systems, and digital logic.
                </p>
            </div>

            <section aria-label="All articles" className="mt-12 grid gap-5 md:grid-cols-2">
                {blogPosts.map((post) => (
                    <article key={post.slug} className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 transition hover:border-sky-500/50">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
                            <span className="font-semibold text-sky-300">{post.category}</span>
                            <span aria-hidden="true">·</span>
                            <time dateTime={post.publishedAt}>{new Date(`${post.publishedAt}T12:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })}</time>
                            <span aria-hidden="true">·</span>
                            <span>{post.readingTime}</span>
                        </div>
                        <h2 className="mt-4 text-xl font-bold leading-snug text-white">
                            <Link href={`/blog/${post.slug}`} className="hover:text-sky-300">{post.title}</Link>
                        </h2>
                        <p className="mt-3 leading-7 text-slate-300">{post.excerpt}</p>
                        <Link href={`/blog/${post.slug}`} className="mt-5 inline-flex font-semibold text-sky-400 hover:text-sky-300">
                            Read article <span aria-hidden="true" className="ml-1">→</span>
                        </Link>
                    </article>
                ))}
            </section>
        </main>
    );
}
