import { Platform } from "react-native";
import * as Crypto from "expo-crypto";
import * as Background from "expo-background-task";
import * as Tasks from "expo-task-manager";
import { register } from "./db";
import { chooseUpload, encodeBackup, decodeBackup, prune } from "./snapshot";
import { driveClient } from "./driveClient";
import type { Book } from "./model";

const scope = "https://www.googleapis.com/auth/drive.appdata";
const task = "rewa-drive-v1";
const hash = (s: string) =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, s);
type State = {
  email: string;
  account: string;
  head: string | null;
  saved: number;
  time?: number;
  error?: string;
  background?: boolean;
};
const offline: State = { email: "", account: "", head: null, saved: -1 };
export const state = (): State =>
  JSON.parse(register().get("drive") || "null") ?? offline;
export const pending = () => state().saved !== register().rev();
export function reason(e: unknown) {
  const key = e instanceof Error ? e.message : "";
  return [
    "full",
    "auth",
    "conflict",
    "empty",
    "corrupt",
    "unsupported",
    "native",
    "busy",
    "stale",
    "setup",
    "offline",
  ].includes(key)
    ? key
    : "network";
}
let running = false;
async function serialized<T>(fn: () => Promise<T>) {
  if (running) throw Error("busy");
  running = true;
  try {
    return await fn();
  } finally {
    running = false;
  }
}
async function google() {
  if (Platform.OS !== "android") throw Error("native");
  try {
    // Load the native module only when the owner connects Drive, so offline use works in Expo Go.
    const { GoogleSignin } =
      await import("@react-native-google-signin/google-signin");
    GoogleSignin.configure({ scopes: [scope] });
    return GoogleSignin;
  } catch {
    throw Error("native");
  }
}
async function client() {
  const g = await google();
  try {
    const signed = await g.signInSilently();
    if (
      signed.type !== "success" ||
      signed.data.user.id !== state().account ||
      !signed.data.scopes.includes(scope)
    )
      throw Error();
    return driveClient((await g.getTokens()).accessToken);
  } catch (e) {
    const code = (e as { code?: string })?.code;
    if (code === "7" || code === "NETWORK_ERROR") throw Error("network");
    throw Error("auth");
  }
}
async function background() {
  try {
    if (!(await Tasks.isTaskRegisteredAsync(task)))
      await Background.registerTaskAsync(task, { minimumInterval: 15 });
    return true;
  } catch {
    return false;
  }
}
export const connect = () =>
  serialized(async () => {
    const g = await google();
    try {
      await g.hasPlayServices();
      const user = await g.signIn();
      if (user.type !== "success") return false;
      if (!user.data.scopes.includes(scope)) throw Error("auth");
      const { email, id } = user.data.user;
      const old = state();
      register().setDrive({
        ...(old.account === id ? old : offline),
        email,
        account: id,
        background: await background(),
        error: undefined,
      });
      return true;
    } catch (e) {
      if (reason(e) === "auth") throw e;
      throw Error("setup");
    }
  });
export const disconnect = () =>
  serialized(async () => {
    register().setDrive(offline);
    await Background.unregisterTaskAsync(task).catch(() => {});
    await (await google()).signOut().catch(() => {});
  });
export const versions = () => serialized(async () => (await client()).list());
export const upload = (manual = false, approvedHead?: string) =>
  serialized(async () => {
    const old = state(),
      db = register();
    if (
      !old.account ||
      (!manual &&
        (!pending() || ["conflict", "auth", "full"].includes(old.error || "")))
    )
      return;
    const rev = db.rev(),
      book = db.load();
    if (!manual && !book.people.length) return;
    try {
      const api = await client(),
        files = await api.list(),
        remote = files[0]?.id ?? null;
      const action = chooseUpload(book, approvedHead ?? old.head, remote);
      if (action !== "upload") throw Error(action);
      const raw = await encodeBackup(book, rev, hash);
      const id = await api.upload(raw, book.people.length);
      db.setDrive({
        ...old,
        head: id,
        saved: rev,
        time: Date.now(),
        error: undefined,
      });
      for (const expired of prune([id, ...files.map((f) => f.id)]))
        await api.remove(expired).catch(() => {});
    } catch (e) {
      db.setDrive({ ...old, error: reason(e) });
      throw e;
    }
  });
export const inspect = (id: string) =>
  serialized(async () => {
    const api = await client();
    const raw = await api.download(id);
    return (await decodeBackup(raw, hash)).book;
  });
export function restore(book: Book, expected: number, head: string | null) {
  if (running) throw Error("busy");
  const db = register();
  db.restore(book, expected, { ...state(), head, saved: -1, error: undefined });
}
if (Platform.OS === "android")
  Tasks.defineTask(task, async () => {
    try {
      await upload();
      return Background.BackgroundTaskResult.Success;
    } catch {
      return Background.BackgroundTaskResult.Failed;
    }
  });
