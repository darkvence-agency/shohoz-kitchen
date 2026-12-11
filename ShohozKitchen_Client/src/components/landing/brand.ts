/* eslint-disable @typescript-eslint/no-explicit-any */
import type { LandingBrand } from './LandingView';

/** The shop's name and logo from site content, for a landing page's logo bar and footer. */
export function brandOf(site: any): LandingBrand {
    return { name: String(site?.general?.storeName || ''), logo: String(site?.theme?.logoUrl || '') };
}
