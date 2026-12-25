import { checkBook, type Book } from "./model";
type Hash = (input: string) => Promise<string>;
export async function encodeBackup(book: Book, revision: number, hash: Hash) {
  const payload = JSON.stringify({
    schema: book.people.some((c) => !c.mobile) || book.entries.some((e) => e.legacyPayment) ? 2 : 1,
    revision,
    book: checkBook(book),
  });
  return JSON.stringify({ checksum: await hash(payload), payload });
}
export async function decodeBackup(raw: string, hash: Hash) {
  try {
    const { checksum, payload } = JSON.parse(raw);
    if (typeof payload !== "string" || (await hash(payload)) !== checksum)
      throw Error("corrupt");
    const { schema, revision, book } = JSON.parse(payload);
    if (schema !== 1 && schema !== 2) throw Error("unsupported");
    if (!Number.isSafeInteger(revision) || revision < 0) throw Error("corrupt");
    return { revision, book: checkBook(book) };
  } catch (e) {
    if (e instanceof Error && e.message === "unsupported") throw e;
    throw Error("corrupt");
  }
}
export function chooseUpload(
  book: Book,
  last: string | null,
  remote: string | null,
) {
  if (!book.people.length) return "empty";
  if (remote && last !== remote) return "conflict";
  return "upload";
}
export const prune = (ids: string[]) => ids.slice(7);
