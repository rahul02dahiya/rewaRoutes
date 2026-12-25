export interface Remote {
  id: string;
  createdTime: string;
  appProperties?: { customers: string };
}
const host = "https://www.googleapis.com";
const files = host + "/drive/v3/files";
export function driveClient(token: string, request = fetch) {
  async function call(url: string, method = "GET", body?: string) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 90000);
    try {
      const res = await request(url, {
        method,
        body,
        signal: controller.signal,
        headers: {
          Authorization: "Bearer " + token,
          ...(body
            ? { "Content-Type": "application/json; charset=UTF-8" }
            : {}),
          ...(method === "POST"
            ? { "X-Upload-Content-Type": "application/json" }
            : {}),
        },
      });
      if (!res.ok) {
        const info = await res.json().catch(() => null);
        const reason = info?.error?.errors?.[0]?.reason;
        if (reason === "storageQuotaExceeded") throw Error("full");
        if (res.status === 401 || reason === "insufficientPermissions")
          throw Error("auth");
        throw Error("network");
      }
      return res;
    } finally {
      clearTimeout(timer);
    }
  }
  const download = async (id: string) =>
    (await call(files + "/" + encodeURIComponent(id) + "?alt=media")).text();
  return {
    download,
    async list() {
      const q = encodeURIComponent(
        "trashed=false and name contains 'rewa-register-'",
      );
      const res = await call(
        files +
          "?spaces=appDataFolder&orderBy=createdTime%20desc&pageSize=100&q=" +
          q +
          "&fields=files(id,createdTime,appProperties)",
      );
      return (await res.json()).files as Remote[];
    },
    async upload(raw: string, count: number) {
      const metadata = {
        name: "rewa-register-" + Date.now() + ".json",
        parents: ["appDataFolder"],
        appProperties: { customers: String(count) },
      };
      const start = await call(
        host + "/upload/drive/v3/files?uploadType=resumable&fields=id",
        "POST",
        JSON.stringify(metadata),
      );
      const url = start.headers.get("location");
      if (!url?.startsWith(host + "/")) throw Error("network");
      const { id } = await (await call(url, "PUT", raw)).json();
      if (!id || (await download(id)) !== raw) throw Error("corrupt");
      return String(id);
    },
    async remove(id: string) {
      await call(files + "/" + encodeURIComponent(id), "DELETE");
    },
  };
}
