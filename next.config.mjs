/** @type {import('next').NextConfig} */
export default {
    async rewrites() {
        return [
            { source: '/index.html', destination: '/' },
            { source: '/decimal_to_binary_converter.html', destination: '/converter' }
        ];
    }
};
