const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/** Long enough to pass a link on, and for the person to start tomorrow. */
export const passwordLinkExpiry = () => new Date(Date.now() + ONE_DAY_MS);
