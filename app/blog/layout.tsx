import Link from 'next/link';

export default function BlogLayout({ children }: { children: React.ReactNode }) {
    return (
        <div className="min-h-screen bg-[#0b1120] text-slate-200">
            <header className="border-b border-slate-800 bg-[#0b1120]/95">
                <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
                    <Link href="/" className="text-lg font-extrabold tracking-tight text-white">
                        SiliconBench <span className="text-sky-400">Blog</span>
                    </Link>
                    <nav aria-label="Main navigation" className="flex items-center gap-5 text-sm text-slate-300">
                        <Link href="/blog" className="hover:text-sky-300">Articles</Link>
                        <Link href="/#catalog" className="hover:text-sky-300">Simulators</Link>
                    </nav>
                </div>
            </header>
            {children}
            <footer className="border-t border-slate-800">
                <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-slate-400 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    <span>Practical guides to processors, embedded systems, and digital logic.</span>
                    <Link href="/" className="text-sky-400 hover:text-sky-300">Explore SiliconBench</Link>
                </div>
            </footer>
        </div>
    );
}
