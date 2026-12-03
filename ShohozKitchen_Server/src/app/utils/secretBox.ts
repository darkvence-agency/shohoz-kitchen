import crypto from 'crypto';
import config from '../config';

// ── Secrets kept in the database (e.g. courier API keys typed in the dashboard) ──
// AES-256-GCM, so a copy of the database alone does not give the keys away. The key
// comes from SETTINGS_ENCRYPTION_KEY, else from the JWT access secret. Changing it
// makes earlier values unreadable: open() then returns '' and the caller treats the
// secret as not set, so it has to be typed in again.

const key = (): Buffer =>
    crypto.createHash('sha256').update(`settings:${process.env.SETTINGS_ENCRYPTION_KEY || config.jwt.access_secret}`).digest();

/** "v1:<iv>:<tag>:<ciphertext>", all base64. */
export function seal(plain: string): string {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
    const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), data.toString('base64')].join(':');
}

/** The plain text, or '' when the value is empty, malformed or sealed with another key. */
export function open(sealed: unknown): string {
    const parts = typeof sealed === 'string' ? sealed.split(':') : [];
    if (parts.length !== 4 || parts[0] !== 'v1') return '';
    try {
        const [, iv, tag, data] = parts;
        const decipher = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'));
        decipher.setAuthTag(Buffer.from(tag, 'base64'));
        return Buffer.concat([decipher.update(Buffer.from(data, 'base64')), decipher.final()]).toString('utf8');
    } catch {
        return '';
    }
}
