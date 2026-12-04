export const MAX_BASE64_BYTES = 1024 * 1024;

export function encodeBase64(bytes: Uint8Array): string {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return btoa(binary);
}

export function decodeBase64(text: string): Uint8Array | null {
    const value = text.replace(/[\t\n\r ]/g, '');
    if (value.length > Math.ceil(MAX_BASE64_BYTES / 3) * 4 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) return null;
    const binary = atob(value);
    const bytes = Uint8Array.from(binary, char => char.charCodeAt(0));
    if (bytes.length > MAX_BASE64_BYTES || encodeBase64(bytes) !== value) return null;
    return bytes;
}

export function utf8Text(bytes: Uint8Array): string | null {
    try {
        return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    } catch (issue) {
        if (!(issue instanceof TypeError)) throw issue;
        return null;
    }
}
