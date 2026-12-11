// Hosts terminate TLS before forwarding HTTP to Node. Prefer the configured or
// provider-supplied public origin when creating links and validating browsers.
export function publicBaseUrl(env = process.env) {
    const value = env.PUBLIC_BASE_URL || env.RENDER_EXTERNAL_URL;
    if (!value) return null;
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
        throw new Error("The public base URL must be an HTTP or HTTPS origin without credentials.");
    }
    return url.origin;
}
