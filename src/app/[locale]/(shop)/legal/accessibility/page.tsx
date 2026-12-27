import type { Metadata } from "next";
import {
  LegalDocumentPage,
  legalMetadata,
} from "@/components/legal/legal-document-page";
import { localeOf } from "@/i18n/locale";
import { legalVersionOf } from "@/lib/legal/pages";

type Props = PageProps<"/[locale]/legal/accessibility">;

// `?version=N` shows an earlier published version, linked from an order:
// the page is rendered for each request, from the API's answers that are
// kept for five minutes.

export async function generateMetadata({
  params,
  searchParams,
}: Props): Promise<Metadata> {
  const [locale, query] = await Promise.all([localeOf(params), searchParams]);
  return legalMetadata("accessibility", locale, legalVersionOf(query.version));
}

export default async function Page({ params, searchParams }: Props) {
  const [locale, query] = await Promise.all([localeOf(params), searchParams]);
  return (
    <LegalDocumentPage
      type="accessibility"
      locale={locale}
      version={legalVersionOf(query.version)}
    />
  );
}
