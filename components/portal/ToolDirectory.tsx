import { Fragment } from 'react';
import { directory } from '../../lib/directory';

export default function ToolDirectory() {
    return (
        <section id="tool-directory" className="max-w-[1440px] mx-auto px-4 sm:px-6 py-8 border-t border-slate-800/80 scroll-mt-16">
            <h2 className="text-xl font-bold text-slate-100 mb-4">Tool Directory</h2>
            <div className="space-y-3">
                {directory.map(group => (
                    <details key={group.name} className="rounded-2xl border border-slate-800 bg-slate-900/80 px-4">
                        <summary className="cursor-pointer py-4 text-sm font-bold text-sky-300">{group.name}</summary>
                        {group.sections.map(section => (
                            <Fragment key={section.name}>
                                <h3 className="text-xs font-bold text-slate-300 mb-2">{section.name}</h3>
                                <ul className="tool-list grid gap-2 md:grid-cols-2 xl:grid-cols-3 mb-5">
                                    {section.tools.map(tool => (
                                        <li key={tool.name}>
                                            {tool.href ? <>
                                                <a className="text-sky-300 hover:underline" href={tool.href}>{tool.name}</a>
                                                <span className="text-emerald-300">Live</span>
                                            </> : <>{tool.name}<span>Coming Soon</span></>}
                                        </li>
                                    ))}
                                </ul>
                            </Fragment>
                        ))}
                    </details>
                ))}
            </div>
        </section>
    );
}
