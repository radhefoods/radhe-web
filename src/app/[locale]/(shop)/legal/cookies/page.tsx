import type { Metadata } from "next";
import {
  LegalDocumentPage,
  legalMetadata,
} from "@/components/legal/legal-document-page";
import { localeOf } from "@/i18n/locale";
import { legalVersionOf } from "@/lib/legal/pages";

type Props = PageProps<"/[locale]/legal/cookies">;

// The cookie policy is a text of the admin panel like the other six legal
// pages (the API's type `cookies`, since 2026-12-31; read by the shop
// since 2027-01-01, until then a file of the shop). `?version=N` shows an
// earlier published version, linked from an order: the page is rendered
// for each request, from the API's answers that are kept for five minutes.

export async function generateMetadata({
  params,
  searchParams,
}: Props): Promise<Metadata> {
  const [locale, query] = await Promise.all([localeOf(params), searchParams]);
  return legalMetadata("cookies", locale, legalVersionOf(query.version));
}

export default async function Page({ params, searchParams }: Props) {
  const [locale, query] = await Promise.all([localeOf(params), searchParams]);
  return (
    <LegalDocumentPage
      type="cookies"
      locale={locale}
      version={legalVersionOf(query.version)}
    />
  );
}
