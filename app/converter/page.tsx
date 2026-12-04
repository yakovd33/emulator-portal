import { pageMetadata } from '../../lib/metadata';
import Converter from './Converter';

export async function generateMetadata({ searchParams }: PageProps<'/converter'>) {
    const binary = (await searchParams).from === 'binary';
    return pageMetadata(
        (binary ? 'Binary to Decimal' : 'Decimal to Binary') + ' Converter | SiliconBench',
        'Convert signed integers and fractions between decimal and binary in your browser.'
    );
}

export default async function ConverterPage({ searchParams }: PageProps<'/converter'>) {
    return <Converter initialBinary={(await searchParams).from === 'binary'} />;
}
