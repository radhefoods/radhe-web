/**
 * The letters of the round badge that stands for a customer (the header,
 * the account): the first letters of the two names; without a name, the
 * first letter of the email address.
 */
export function initialsOf(person: {
  firstName?: string | null;
  lastName?: string | null;
  email: string;
}): string {
  const letters = [person.firstName, person.lastName]
    .map((name) => [...(name?.trim() ?? "")][0] ?? "")
    .join("");
  return (letters || [...person.email.trim()][0] || "").toUpperCase();
}
