// Build-time facts injected by astro.config.mjs, so the client bundle can link
// back to the source and show its version without a runtime API call.
export const APP_VERSION = __APP_VERSION__;
export const REPO_URL = __REPO_URL__;
export const RELEASES_URL = `${REPO_URL}/releases`;
