import validator from 'validator';
import dns from 'node:dns/promises';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const disposableDomains = new Set(require('disposable-email-domains'));

export const normalizeEmail = (email) => {
    if (typeof email !== 'string') return '';
    return email.trim().toLowerCase();
};

/**
 * Checks basic RFC syntax and length limits.
 */
export const isValidEmailFormat = (email) => {
    const normalized = normalizeEmail(email);
    if (!normalized || normalized.length > 254) return false;

    const [localPart] = normalized.split('@');
    if (!localPart || localPart.length > 64) return false;

    return validator.isEmail(normalized, {
        allow_utf8_local_part: false,
        require_tld: true,
    });
};

/**
 * Checks whether the domain is a known temporary/burner provider.
 */
export const isDisposableEmail = (email) => {
    const domain = normalizeEmail(email).split('@')[1];
    return Boolean(domain && disposableDomains.has(domain));
};

/**
 * Checks whether the domain has at least one MX (mail exchange) DNS record.
 * Uses a short timeout so slow DNS does not hang registration.
 */
export const hasValidMxRecord = async (email, timeoutMs = 2500) => {
    const domain = normalizeEmail(email).split('@')[1];
    if (!domain) return false;

    const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('DNS_TIMEOUT')), timeoutMs)
    );

    try {
        const records = await Promise.race([dns.resolveMx(domain), timeoutPromise]);
        return Array.isArray(records) && records.length > 0;
    } catch (err) {
        // Domain does not exist or has no mail servers
        if (err.code === 'ENOTFOUND' || err.code === 'ENODATA' || err.code === 'ESERVFAIL') {
            return false;
        }
        // On transient network timeout, fail open (or log) so valid users aren't blocked
        return true;
    }
};

/**
 * Runs all email checks in order (cheap checks first, network check last).
 */
export const validateRegistrationEmail = async (rawEmail) => {
    const email = normalizeEmail(rawEmail);

    if (!isValidEmailFormat(email)) {
        return { valid: false, email, message: 'Please provide a valid email address.' };
    }

    if (isDisposableEmail(email)) {
        return { valid: false, email, message: 'Disposable or temporary email addresses are not allowed.' };
    }

    const mxExists = await hasValidMxRecord(email);
    if (!mxExists) {
        return { valid: false, email, message: 'This email domain cannot receive emails. Please check for typos.' };
    }

    return { valid: true, email };
};