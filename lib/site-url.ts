export function getSiteUrl(): URL | undefined {
    const configuredUrl = process.env.NEXT_PUBLIC_SITE_URL ?? process.env.VERCEL_PROJECT_PRODUCTION_URL;
    if (!configuredUrl) return undefined;

    return new URL(configuredUrl.includes('://') ? configuredUrl : `https://${configuredUrl}`);
}
