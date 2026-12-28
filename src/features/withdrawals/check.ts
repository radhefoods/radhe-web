import { checkEmail } from "@/features/auth/validation";
import type { WithdrawalCheck, WithdrawalCheckInput } from "@/lib/api/types";

// The hints of the withdrawal form (doc 31, `POST
// /v1/store/withdrawals/check`, 2026-12-28): while the form is filled in,
// the API says whether an order has the number typed and whether the
// email address belongs to it, so that a slip is noticed before the
// declaration is sent. A hint decides nothing: the declaration is sent as
// it stands, whatever was answered and whether or not the call worked.
// The right of withdrawal does not depend on a form field.

/** The lengths the API takes for the two fields of the check. */
const MAX = { orderNumber: 40, email: 254 } as const;

/** The hint under a field (messages `withdraw.hints.<key>`), or none. */
export interface WithdrawalHints {
  orderNumber: "orderNotFound" | "orderInvalid" | null;
  email: "emailNoMatch" | null;
}

export const NO_HINTS: WithdrawalHints = { orderNumber: null, email: null };

/**
 * What the check is asked with the fields as they stand, or `null` when
 * there is nothing to ask: without an order number the API has nothing to
 * look for, and one that is too long it refuses. The address goes along
 * only when it is one; otherwise only the number is looked at.
 */
export function checkInput(
  orderNumber: string,
  email: string,
): WithdrawalCheckInput | null {
  const number = orderNumber.trim();
  if (number === "" || number.length > MAX.orderNumber) return null;
  const address = email.trim();
  return checkEmail(address) === null && address.length <= MAX.email
    ? { orderNumber: number, email: address }
    : { orderNumber: number };
}

/**
 * What the form says to an answer. `found`, `match` and `not_checked` say
 * nothing, and so does a value this shop does not know.
 */
export function withdrawalHints(answer: WithdrawalCheck): WithdrawalHints {
  return {
    orderNumber:
      answer.orderNumber === "not_found"
        ? "orderNotFound"
        : answer.orderNumber === "invalid"
          ? "orderInvalid"
          : null,
    email: answer.email === "no_match" ? "emailNoMatch" : null,
  };
}

/**
 * Asks the check and reads its answer. `null` when the call failed (a
 * refused request, too many calls, the network): the form then shows
 * nothing and goes on, and the same fields may be asked about again.
 */
export async function askWithdrawalHints(
  input: WithdrawalCheckInput,
  send: (input: WithdrawalCheckInput) => Promise<WithdrawalCheck>,
): Promise<WithdrawalHints | null> {
  try {
    return withdrawalHints(await send(input));
  } catch {
    return null;
  }
}

/**
 * The hints to show once an answer has arrived, with the fields as they
 * stand now. An answer about an order number that was changed meanwhile
 * says nothing any more (`null`: leave what is shown); the hint about the
 * address counts only for the address that was asked about.
 */
export function hintsFor(
  asked: WithdrawalCheckInput,
  now: WithdrawalCheckInput | null,
  found: WithdrawalHints,
): WithdrawalHints | null {
  if (now === null || now.orderNumber !== asked.orderNumber) return null;
  return {
    orderNumber: found.orderNumber,
    email: now.email === asked.email ? found.email : null,
  };
}
