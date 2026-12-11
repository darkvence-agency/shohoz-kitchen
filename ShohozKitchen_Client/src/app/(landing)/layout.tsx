import MarketingTags from "@/components/marketing/MarketingTags";
import { getSiteContent } from "@/lib/siteContent.server";
import { cleanMarketingIds } from "@/lib/marketing";

// Landing pages (/lp/<slug>) stand alone for ads: no shop header or footer to wander
// off through, but the same Pixel / GTM tags as the storefront.
export default async function LandingLayout({ children }: Readonly<{ children: React.ReactNode }>) {
    const content = await getSiteContent();
    const ids = cleanMarketingIds(content?.marketing);
    return (
        <>
            <MarketingTags ids={ids} />
            <main>{children}</main>
        </>
    );
}
