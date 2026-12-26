import type { Metadata } from "next";
import { SHOP_SHARE_CARDS, shopShareMetadata } from "@/app/lib/shop-share";
import ShopView from "../../ShopView";

// Reached as /shop?filter=featured (rewrite in next.config.ts). Built once, like /shop.
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(SHOP_SHARE_CARDS).map((filter) => ({ filter }));
}

type Props = { params: Promise<{ filter: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return shopShareMetadata((await params).filter);
}

export default async function FilteredShop({ params }: Props) {
  return <ShopView filter={(await params).filter} />;
}
