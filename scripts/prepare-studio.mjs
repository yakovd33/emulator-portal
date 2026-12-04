// Next serves public/ verbatim. Keep the standalone simulator as the source of truth.
import { copyFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

const files = [
    '8051_studio_mcs_51_assembly_simulator.html',
    'assets/css/site.css',
    'assets/css/studio.css',
    'assets/js/site.js',
    'assets/js/studio.js'
];

for (const file of files) {
    const destination = 'public/' + file;
    await mkdir(dirname(destination), { recursive: true });
    await copyFile(file, destination);
}
