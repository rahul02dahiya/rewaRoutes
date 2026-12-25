import { test } from "node:test";
import assert from "node:assert/strict";
import { driveClient } from "../src/register/driveClient";
test("upload uses private Drive folder, follows only Google upload URLs and verifies remote bytes", async () => {
  const calls: string[] = [];
  const fake: typeof fetch = async (url, opts) => {
    const path = String(url);
    calls.push(path);
    if (path.includes("uploadType=resumable")) {
      assert.deepEqual(JSON.parse(String(opts?.body)).parents, [
        "appDataFolder",
      ]);
      return new Response("", {
        headers: { location: "https://www.googleapis.com/session" },
      });
    }
    if (path.endsWith("/session")) return Response.json({ id: "abcd" });
    return new Response("copy");
  };
  const api = driveClient("token", fake);
  assert.equal(await api.upload("copy", 1), "abcd");
  await assert.rejects(api.upload("different", 2));
  assert.equal(calls.length, 6);
  await assert.rejects(
    driveClient(
      "token",
      async () =>
        new Response("", { headers: { location: "https://example.com/" } }),
    ).upload("x", 1),
  );
});
test("storage full gets its own message and permission failures require reconnection", async () => {
  for (const [status, reason, err] of [
    [403, "storageQuotaExceeded", "full"],
    [401, "invalidCredentials", "auth"],
  ] as const) {
    const api = driveClient("token", async () =>
      Response.json({ error: { errors: [{ reason }] } }, { status }),
    );
    await assert.rejects(api.list(), new RegExp(err));
  }
});
