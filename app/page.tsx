import { PortalProvider } from '../components/portal/PortalState';
import PortalHeader from '../components/portal/PortalHeader';
import Hero from '../components/portal/Hero';
import TopAdvertisement from '../components/portal/TopAdvertisement';
import SimulatorCatalog from '../components/portal/SimulatorCatalog';
import CatalogSidebar from '../components/portal/CatalogSidebar';
import ToolDirectory from '../components/portal/ToolDirectory';
import LearningPaths from '../components/portal/LearningPaths';
import PortalFooter from '../components/portal/PortalFooter';
import SimulatorPreview from '../components/portal/SimulatorPreview';
import '../assets/css/portal.css';
import { pageMetadata } from '../lib/metadata';

export const metadata = pageMetadata(
    '8051 Simulator & Chip Architecture Portal | SiliconBench',
    "Explore chip architectures and run 8051 assembly in your browser with SiliconBench's interactive MCS-51 simulator."
);

export default function PortalPage() {
    return (
        <PortalProvider>
            <PortalHeader />
            <Hero />
            <TopAdvertisement />
            <main id="catalog" className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6 scroll-mt-16">
                <div className="flex flex-col lg:flex-row gap-6 items-start">
                    <SimulatorCatalog />
                    <CatalogSidebar />
                </div>
            </main>
            <ToolDirectory />
            <LearningPaths />
            <PortalFooter />
            <SimulatorPreview />
        </PortalProvider>
    );
}
