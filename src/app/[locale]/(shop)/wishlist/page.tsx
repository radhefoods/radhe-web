import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { WishlistView } from "@/components/wishlist/wishlist-view";
import { AreaMessages } from "@/i18n/area-messages";
import { localeOf } from "@/i18n/locale";

type Props = PageProps<"/[locale]/wishlist">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await localeOf(params);
  const t = await getTranslations("wishlist");
  // The list belongs to one visitor: nothing for a search engine.
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

/**
 * The wishlist (doc 16), for visitors and customers alike: a visitor's list
 * is read from the browser and rendered by the API, a customer's comes from
 * the account and stands in the account's frame. Everything is read in the
 * browser, and the view sets the width of its page for that reason.
 */
export default async function WishlistPage({ params }: Props) {
  await localeOf(params);
  // The title is the list's name for a customer (doc 16.2): the view sets it.
  return (
    <AreaMessages area="wishlist">
      <WishlistView />
    </AreaMessages>
  );
}
