import { notFound } from 'next/navigation';
import { baseNames, converterPages } from '../../../lib/converter-pages';
import { pageMetadata } from '../../../lib/metadata';
import BaseConverter from './BaseConverter';

export function generateStaticParams() {
    return Object.keys(converterPages).map(conversion => ({ conversion }));
}

async function getConversion(params: PageProps<'/converter/[conversion]'>['params']) {
    const { conversion } = await params;
    if (!Object.hasOwn(converterPages, conversion)) notFound();
    return converterPages[conversion as keyof typeof converterPages];
}

export async function generateMetadata({ params }: PageProps<'/converter/[conversion]'>) {
    const { from, to } = await getConversion(params);
    const title = `${baseNames[from]} to ${baseNames[to]} Converter`;
    return pageMetadata(`${title} | SiliconBench`, `Convert signed integers and fractions from ${baseNames[from].toLowerCase()} to ${baseNames[to].toLowerCase()} in your browser.`);
}

export default async function ConverterPage({ params }: PageProps<'/converter/[conversion]'>) {
    const { from, to } = await getConversion(params);
    return <BaseConverter initialFrom={from} initialTo={to} />;
}
