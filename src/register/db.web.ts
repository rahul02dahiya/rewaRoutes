// Browser preview only. Expo SQLite's synchronous worker calls can time out on web.
// Android uses db.ts and never reads browser storage.
import { blank, checkBook, type Book } from "./model";
const key = "rewa-register-web-v1";
type Local = { revision: number; book: Book; safety?: Book };
function read(): Local {
  const text = localStorage.getItem(key);
  return text ? JSON.parse(text) : { revision: 0, book: blank() };
}
export async function initialize() {
  checkBook(read().book);
}
export function register() {
  return {
    get: (k: string) => (k === "safety" && read().safety ? "yes" : undefined),
    setDrive: (_: object) => {
      throw Error("native");
    },
    rev: () => read().revision,
    load: () => read().book,
    recovery: () => read().safety ?? null,
    save(input: Book, expected: number, safety = false) {
      const old = read();
      if (expected !== old.revision) throw Error("stale");
      localStorage.setItem(
        key,
        JSON.stringify({
          book: checkBook(input),
          revision: expected + 1,
          safety: safety ? old.book : old.safety,
        }),
      );
    },
    restore(book: Book, expected: number) {
      this.save(book, expected, true);
    },
  };
}
