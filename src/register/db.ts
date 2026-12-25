import { openDatabaseAsync, openDatabaseSync } from "expo-sqlite";
import { Register } from "./storage";
let instance: Register | undefined;
const name = "rewa-register-v1.db";
export async function initialize() {
  if (!instance) instance = new Register(await openDatabaseAsync(name));
}
export function register() {
  return (instance ??= new Register(openDatabaseSync(name)));
}
