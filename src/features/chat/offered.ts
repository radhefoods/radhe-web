import { footerContact } from "@/features/footer/contact";
import type { Locale } from "@/i18n/routing";
import type { ChatSupport, ShopSettings } from "@/lib/api/types";

/**
 * Whether the shop shows the chat button (doc 36): only while the
 * settings say `chatbot.enabled: true`. An API without the switch, and
 * settings that could not be read, mean no.
 */
export function chatOffered(
  settings: ShopSettings | null | undefined,
): boolean {
  return settings?.chatbot?.enabled === true;
}

/**
 * How to reach a person, as the settings of the shop state it (the
 * details the footer shows), in the shape of `chat.support`. The chat
 * window shows the API's own `chat.support`; this stands in only when
 * the API cannot be reached at all, so that the way to a person is there
 * even then. `null`: the settings state neither an address nor a number.
 */
export function supportOfSettings(
  settings: ShopSettings | null | undefined,
  locale: Locale,
): ChatSupport | null {
  const contact = footerContact(settings, locale);
  if (contact.email === null && contact.phone === null) return null;
  return {
    name: contact.address[0] ?? "",
    email: contact.email,
    phone: contact.phone?.text ?? null,
    // The days and the hours, already joined in the language of the page.
    openingDays: contact.hours,
    openingHours: null,
  };
}
