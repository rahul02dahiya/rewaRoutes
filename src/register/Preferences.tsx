import { useState, useCallback, useEffect } from "react";
import { AppState, Platform, Pressable, ScrollView, Text, View } from "react-native";
import {
  Cloud,
  CloudUpload,
  CloudOff,
  ChevronDown,
  ChevronRight,
  Download,
  FileDown,
  FileUp,
  History,
  Languages,
  Save,
  Users,
  UserRoundPlus,
} from "lucide-react-native";
import * as Crypto from "expo-crypto";
import * as Picker from "expo-document-picker";
import * as FS from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import NetInfo from "@react-native-community/netinfo";
import { type Book, dayInIndia, rs } from "./model";
import { csv, readCustomers } from "./csv";
import { readLegacy } from "./legacy";
import * as drive from "./backup";
import { register } from "./db";
import type { Remote } from "./driveClient";
import {
  Button,
  colors,
  Field,
  Line,
  Sheet,
  Tabs,
  confirmAction,
  s,
  useT,
  warn,
  type Commit,
  type Translate,
} from "./ui";

function message(error: string, t: Translate) {
  const messages: Record<string, string> = {
    unsupported: t(
      "Update the app to open this backup.",
      "यह बैकअप खोलने के लिए ऐप अपडेट करें।",
    ),
    auth: t("Reconnect Google Drive to back up.", "Google Drive दोबारा जोड़ें।"),
    full: t(
      "Drive is full. Free up space and try again.",
      "Drive में जगह बनाएँ और फिर कोशिश करें।",
    ),
    setup: t(
      "Check internet and Google sign-in setup for this build.",
      "इंटरनेट और Google साइन इन सेटअप जाँचें।",
    ),
    conflict: t(
      "Another backup exists. Choose which copy to keep.",
      "बैकअप पहले से है। कौन सा रखना है चुनें।",
    ),
    empty: t(
      "No customers yet. Add one or restore a backup.",
      "पहला ग्राहक जोड़ें या बैकअप वापस लाएँ।",
    ),
    corrupt: t(
      "This backup is damaged. Try an older one.",
      "बैकअप खराब है। पुराना बैकअप चुनें।",
    ),
    native: t(
      "Use the Android build with Google sign-in.",
      "Google साइन इन वाले Android ऐप में खोलें।",
    ),
    busy: t(
      "Backup in progress. Try again shortly.",
      "बैकअप चल रहा है। थोड़ी देर बाद कोशिश करें।",
    ),
    stale: t(
      "Records changed. Please try again.",
      "रिकॉर्ड बदल गए हैं। दोबारा कोशिश करें।",
    ),
  };
  return (
    messages[error] ||
    t(
      "Drive unavailable. Check internet and retry.",
      "Drive नहीं खुला। इंटरनेट जाँचें और फिर कोशिश करें।",
    )
  );
}
export function useBackup(rev: number, t: Translate) {
  const [info, setInfo] = useState<ReturnType<typeof drive.state>>();
  const refresh = useCallback(() => setInfo(drive.state()), []);
  useEffect(() => {
    if (rev >= 0) refresh();
  }, [rev, refresh]);
  const connected = !!info?.account;
  const status = info?.error === "empty" && rev > 0 ? undefined : info?.error;
  useEffect(() => {
    if (!connected) return;
    const send = () =>
      drive
        .upload()
        .catch(() => {})
        .finally(refresh);
    let timer = setTimeout(send, 30000);
    const interval = setInterval(send, 300000);
    const app = AppState.addEventListener("change", (v) => {
      if (v === "active") {
        refresh();
        send();
      }
    });
    let wasOffline = false;
    const net = NetInfo.addEventListener((v) => {
      if (v.isConnected && wasOffline) {
        clearTimeout(timer);
        timer = setTimeout(send, 1000);
      }
      wasOffline = !v.isConnected;
    });
    return () => {
      app.remove();
      net();
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [connected, rev, refresh]);
  const last = info?.time ? new Date(info.time).toLocaleString("en-IN") : "";
  const label = !connected
    ? t("Set up Google Drive backup", "Google Drive बैकअप जोड़ें")
    : status
      ? message(status, t)
      : info.saved === rev
        ? t("Backed up · ", "बैकअप हुआ · ") + last
        : t("Saved on phone · Backup pending", "फ़ोन पर सेव है · बैकअप बाकी है");
  return { label, info, refresh, connected, last };
}
type Props = {
  book: Book;
  commit: Commit;
  restored: () => void;
  cloud: ReturnType<typeof useBackup>;
};
export function Preferences({ book, commit, cloud, restored }: Props) {
  const t = useT();
  const [business, setName] = useState(book.business),
    [phone, setPhone] = useState(book.phone);
  const [list, preview] = useState<ReturnType<typeof readCustomers>>();
  const [legacy, previewLegacy] = useState<{ data: ReturnType<typeof readLegacy>; rev: number }>();
  const [copies, show] = useState<Remote[]>(),
    [busy, work] = useState(false);
  const [customerDataOpen, setCustomerDataOpen] = useState(false);
  const [billDetailsOpen, setBillDetailsOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    work(true);
    try {
      await fn();
    } catch (e) {
      warn(message(drive.reason(e), t));
    } finally {
      cloud.refresh();
      work(false);
    }
  }
  async function saveList(sample = false) {
    try {
      const name = sample
        ? "rewa-example.csv"
        : "rewa-customers-" + dayInIndia() + ".csv";
      const text = csv(
        sample
          ? {
              ...book,
              entries: [],
              people: [
                {
                  id: "demo",
                  name: "Example",
                  mobile: "9000000000",
                  address: "Rewa",
                  qty: 1,
                  rate: 4000,
                  opening: 0,
                  active: true,
                  schedule: "Daily",
                  days: [],
                  start: dayInIndia(),
                },
              ],
            }
          : book,
      );
      if (Platform.OS === "web") {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob([text], { type: "text/csv;charset=utf-8" }),
        );
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        return;
      }
      if (Platform.OS === "android") {
        const saf = FS.StorageAccessFramework,
          folder = await saf.requestDirectoryPermissionsAsync();
        if (!folder.granted) return;
        const file = await saf.createFileAsync(
          folder.directoryUri,
          name.replace(".csv", ""),
          "text/csv",
        );
        await FS.writeAsStringAsync(file, text);
        warn(t("File saved", "फ़ाइल सेव हुई"));
        return;
      }
      const file = FS.cacheDirectory + name;
      await FS.writeAsStringAsync(file, text);
      await Sharing.shareAsync(file, { mimeType: "text/csv" });
    } catch {
      warn(
        t(
          "Could not save the file. Try another folder.",
          "फ़ाइल सेव नहीं हुई। दूसरा फ़ोल्डर चुनें।",
        ),
      );
    }
  }
  async function importList() {
    try {
      const result = await Picker.getDocumentAsync({
        type: "*/*",
        copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const f = result.assets[0];
      if ((f.size ?? 0) > 2000000 || !f.name.toLowerCase().endsWith(".csv"))
        throw Error();
      const text = f.file
        ? await f.file.text()
        : await FS.readAsStringAsync(f.uri);
      preview(readCustomers(text, book.people));
    } catch {
      warn(
        t(
          "Choose a CSV under 2 MB with the same columns as the sample.",
          "नमूने जैसे कॉलम वाली 2 MB से छोटी CSV चुनें।",
        ),
      );
    }
  }
  async function importLegacy() {
    try {
      const result = await Picker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true });
      if (result.canceled) return;
      const f = result.assets[0];
      if ((f.size ?? 0) > 2000000 || !f.name.toLowerCase().endsWith(".csv"))
        throw Error("Choose the original CSV under 2 MB");
      const text = f.file ? await f.file.text() : await FS.readAsStringAsync(f.uri);
      const rev = register().rev();
      const data = readLegacy(text, register().load());
      previewLegacy({ data, rev });
    } catch (e) {
      warn(t("Legacy import stopped. No records changed. ", "पुराना डेटा नहीं जुड़ा। कोई रिकॉर्ड नहीं बदला। ") +
        (e instanceof Error && e.message === "duplicate"
          ? t("This export is already imported or a customer phone number conflicts with existing records.", "यह फ़ाइल पहले जुड़ी है या नंबर दोहराया गया है।")
          : e instanceof Error ? e.message : ""));
    }
  }
  function applyLegacy() {
    if (!legacy) return;
    confirmAction(
      t,
      t("Add all records to this phone? Existing records will stay. A recovery copy is saved before import.", "सभी रिकॉर्ड जोड़ें? पुराने रिकॉर्ड रहेंगे और रिकवरी कॉपी सेव होगी।"),
      t("Import legacy data", "पुराना डेटा जोड़ें"),
      () => {
        try {
          register().save(legacy.data.next, legacy.rev, true);
          previewLegacy(undefined);
          restored();
        } catch {
          previewLegacy(undefined);
          warn(t("Import stopped. Records may have changed; choose the file again.", "आयात रुका। फ़ाइल फिर चुनें।"));
        }
      },
    );
  }
  function apply() {
    if (!list) return;
    const additions = list.ready.map((p) => ({
      ...p,
      id: Crypto.randomUUID(),
      active: true,
      start: dayInIndia(),
      days: [],
      schedule: "Daily" as const,
    }));
    if (commit({ ...book, people: [...book.people, ...additions] }, true))
      preview(undefined);
  }
  const recovery = !!register().get("safety");
  const restoreCopy = (data: Book, head: string | null, rev: number) => {
    confirmAction(
      t,
      data.people.length +
        t(" customers · ", " ग्राहक · ") +
        data.entries.length +
        t(
          " entries. Replace records on this phone? A recovery copy will stay here.",
          " एंट्री। फ़ोन के रिकॉर्ड बदलें? पुरानी कॉपी फ़ोन पर रहेगी।",
        ),
      t("Restore", "वापस लाएँ"),
      () => {
        try {
          drive.restore(data, rev, head);
          restored();
        } catch (e) {
          warn(message(drive.reason(e), t));
        }
      },
    );
  };
  async function listDrive() {
    const files = await drive.versions();
    if (!files.length && book.people.length) {
      await drive.upload(true);
      show(undefined);
    } else show(files);
  }
  return (
    <ScrollView
      contentContainerStyle={s.page}
      keyboardShouldPersistTaps="handled"
    >
      <View style={s.card}>
        <View style={s.row}>
          <Languages color="#155ad6" />
          <Text style={s.bold}>{t("Language", "भाषा")}</Text>
        </View>
        <Tabs
          labels={["English", "हिन्दी"]}
          active={book.hi ? 1 : 0}
          select={(v) => commit({ ...book, hi: !!v })}
        />
      </View>
      <View style={s.card}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: customerDataOpen }}
          onPress={() => setCustomerDataOpen((v) => !v)}
          style={[s.row, { minHeight: 48 }]}
        >
          <Users color={colors.blue} size={20} />
          <Text style={[s.bold, s.flex]}>{t("Customer data", "ग्राहक डेटा")}</Text>
          {customerDataOpen ? <ChevronDown color={colors.gray} size={20} /> : <ChevronRight color={colors.gray} size={20} />}
        </Pressable>
        {customerDataOpen && (
          <>
        <Button
          label={t("Import customers", "फ़ाइल से ग्राहक जोड़ें")}
          icon={FileUp}
          tone="outline"
          onPress={importList}
        />
        <Button
          label={t("Import legacy data", "पुराना डेटा जोड़ें")}
          icon={History}
          tone="outline"
          onPress={importLegacy}
        />
        <Button
          label={t("Export customers", "ग्राहक सूची सेव करें")}
          icon={FileDown}
          tone="outline"
          onPress={() =>
            confirmAction(
              t,
              t(
                "Save active customers, phone numbers, prices and camper counts as a private CSV? Bills and payments are only in the full backup.",
                "नाम, नंबर, दाम और कैंपर की गिनती CSV में सेव करें? बिल और भुगतान पूरे बैकअप में मिलेंगे।",
              ),
              t("Save CSV", "CSV सेव करें"),
              () => saveList(),
            )
          }
        />
        <Button
          label={t("Download sample CSV", "नमूना CSV डाउनलोड करें")}
          icon={Download}
          tone="link"
          onPress={() => saveList(true)}
        />
          </>
        )}
      </View>
      <View style={s.card}>
        <View style={s.row}>
          <Cloud color="#155ad6" />
          <Text style={s.bold}>Google Drive</Text>
        </View>
        <Text style={s.sub}>{cloud.label}</Text>
        {cloud.connected ? (
          <>
            <Text style={s.body}>{cloud.info?.email}</Text>
            {!!cloud.last && !cloud.label.includes(cloud.last) && (
              <Text style={s.sub}>
                {t("Last backup · ", "पिछला बैकअप · ") + cloud.last}
              </Text>
            )}
            <Text style={s.sub}>
              {cloud.info?.background
                ? t("Automatic backup is on.", "बैकअप अपने आप होगा।")
                : t(
                    "Keep the app open to back up.",
                    "बैकअप लेने के लिए ऐप खुला रखें।",
                  )}
            </Text>
            <Button
              disabled={busy}
              label={t("Back up now", "अभी बैकअप लें")}
              icon={CloudUpload}
              onPress={() =>
                run(async () => {
                  await drive.upload(true);
                  show(undefined);
                })
              }
            />
            <Button
              disabled={busy}
              label={t("Restore backup", "बैकअप देखें")}
              icon={History}
              tone="outline"
              onPress={() => run(async () => show(await drive.versions()))}
            />
            {copies &&
              (!copies.length ? (
                <Text style={s.sub}>
                  {t("No earlier backups found.", "पुराना बैकअप नहीं है।")}
                </Text>
              ) : (
                <>
                  <Text style={s.bold}>
                    {t("Restore from Drive", "Drive से वापस लाएँ")}
                  </Text>
                  {copies.map((f) => (
                    <Button
                      disabled={busy}
                      tone="outline"
                      key={f.id}
                      label={
                        new Date(f.createdTime).toLocaleString("en-IN") +
                        " · " +
                        (f.appProperties?.customers || "?") +
                        t(" customers", " ग्राहक")
                      }
                      onPress={() =>
                        run(async () => {
                          const rev = register().rev();
                          const data = await drive.inspect(f.id);
                          restoreCopy(data, copies[0].id, rev);
                        })
                      }
                    />
                  ))}
                  {!!book.people.length &&
                    copies[0].id !== cloud.info?.head && (
                      <Button
                        label={t(
                          "Keep this phone’s records",
                          "इस फ़ोन का हिसाब रखें",
                        )}
                        disabled={busy}
                        onPress={() =>
                          confirmAction(
                            t,
                            t(
                              "Make this phone the latest backup?",
                              "इस फ़ोन का नया बैकअप बनाएँ?",
                            ),
                            t("Back up", "बैकअप लें"),
                            () =>
                              run(async () => {
                                await drive.upload(true, copies[0].id);
                                show(undefined);
                              }),
                          )
                        }
                      />
                    )}
                </>
              ))}
          </>
        ) : (
          <>
            <Text style={s.sub}>
              {t(
                "Save customers, deliveries and payments automatically. Use the same Google account on a new phone.",
                "ग्राहक, डिलीवरी और भुगतान अपने आप सेव होंगे। नए फ़ोन में यही Google खाता इस्तेमाल करें।",
              )}
            </Text>
            <Button
              label={t("Connect Google Drive", "Google Drive जोड़ें")}
              icon={Cloud}
              disabled={busy}
              onPress={() =>
                run(async () => {
                  if (await drive.connect()) await listDrive();
                })
              }
            />
          </>
        )}
        {busy && <Text style={s.sub}>{t("Please wait…", "थोड़ा रुकें…")}</Text>}
        {(cloud.connected || recovery) && (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: advancedOpen }}
            onPress={() => setAdvancedOpen((v) => !v)}
            style={[s.row, { minHeight: 48 }]}
          >
            <Text style={[s.body, s.flex]}>{t("Advanced backup options", "बैकअप के अन्य विकल्प")}</Text>
            {advancedOpen ? <ChevronDown color={colors.gray} size={20} /> : <ChevronRight color={colors.gray} size={20} />}
          </Pressable>
        )}
        {advancedOpen && cloud.connected && (
            <Button
              tone="red"
              label={t("Disconnect Drive", "Drive हटाएँ")}
              icon={CloudOff}
              disabled={busy}
              onPress={() =>
                confirmAction(
                  t,
                  t(
                    "Stop backups? Local records and previous backups will stay.",
                    "बैकअप रोकें? फ़ोन और पुराने बैकअप का हिसाब रहेगा।",
                  ),
                  t("Disconnect", "हटाएँ"),
                  () =>
                    run(async () => {
                      await drive.disconnect();
                      show(undefined);
                    }),
                )
              }
            />
        )}
        {advancedOpen && recovery && (
          <Button
            tone="outline"
            label={t(
              "Recover previous phone records",
              "फ़ोन का पुराना हिसाब लाएँ",
            )}
            onPress={() =>
              restoreCopy(
                register().recovery()!,
                cloud.info?.head ?? null,
                register().rev(),
              )
            }
          />
        )}
      </View>
      <View style={s.card}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: billDetailsOpen }}
          onPress={() => setBillDetailsOpen((v) => !v)}
          style={[s.row, { minHeight: 48 }]}
        >
          <Text style={[s.bold, s.flex]}>{t("Details on bills", "बिल पर जानकारी")}</Text>
          {billDetailsOpen ? <ChevronDown color={colors.gray} size={20} /> : <ChevronRight color={colors.gray} size={20} />}
        </Pressable>
        {billDetailsOpen && (
          <>
        <Field
          label={t("Business name", "दुकान का नाम")}
          value={business}
          onChangeText={setName}
          maxLength={120}
        />
        <Field
          label={t("Phone (optional)", "फ़ोन (ज़रूरी नहीं)")}
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          maxLength={10}
        />
        <Button
          label={t("Save", "सेव करें")}
          icon={Save}
          onPress={() => {
            if (phone && !/^\d{10}$/.test(phone))
              return warn(t("Enter 10 digits.", "10 अंक लिखें।"));
            commit({
              ...book,
              business: business.trim() || "Rewa Routes",
              phone,
            });
          }}
        />
          </>
        )}
      </View>
      {legacy && (
        <Sheet title={t("Review legacy import", "पुराना डेटा जाँचें")} close={() => previewLegacy(undefined)}>
          <Line label={t("Customers", "ग्राहक")} value={String(legacy.data.customers)} highlight />
          <Line label={t("Active / archived", "सक्रिय / पुराने")} value={legacy.data.active + " / " + (legacy.data.customers - legacy.data.active)} />
          <Line label={t("Deliveries", "डिलीवरी")} value={String(legacy.data.deliveries)} />
          <Line label={t("Delivered / returned campers", "दिए / वापस आए कैंपर")} value={legacy.data.delivered + " / " + legacy.data.returned} />
          <Line label={t("Paid legacy deliveries", "पुरानी चुकाई डिलीवरी")} value={legacy.data.paid + " · " + rs(legacy.data.settled)} />
          <Line label={t("Customers without phone", "बिना नंबर के ग्राहक")} value={String(legacy.data.missing)} />
          <Text style={s.sub}>{t(
            "Paid flags settle the recorded delivery charge; no payment amount or date is invented. Opening stock and earlier dues are unknown and start at zero. Verify balances before billing.",
            "चुकाए बिल की दर्ज राशि घटेगी। भुगतान की तारीख या रकम नहीं बनाई जाएगी। शुरुआती स्टॉक और बकाया शून्य हैं। बिल से पहले जाँचें।"
          )}</Text>
          {!!legacy.data.weekly && <Text style={s.sub}>{t("Weekly delivery start dates use the first recorded delivery. Review their schedules after import.", "साप्ताहिक डिलीवरी पहली दर्ज तारीख से शुरू होगी। बाद में दिन जाँचें।")}</Text>}
          <Button label={t("Import all records", "सभी रिकॉर्ड जोड़ें")} icon={FileUp} onPress={applyLegacy} />
        </Sheet>
      )}
      {list && (
        <Sheet
          title={t("Check customers", "ग्राहक जाँचें")}
          close={() => preview(undefined)}
        >
          <Line
            label={t("New customers", "नए ग्राहक")}
            value={String(list.ready.length)}
            highlight
          />
          <Line
            label={t("Repeated numbers skipped", "दोहराए नंबर छोड़े")}
            value={String(list.duplicates)}
          />
          {list.bad.length > 0 && (
            <Text style={s.sub}>
              {t(
                "Skipped rows. Check name, phone, price and counts. ",
                "इन पंक्तियों में नाम, नंबर, दाम और गिनती जाँचें। ",
              ) + list.bad.slice(0, 25).join(", ")}
            </Text>
          )}
          <Text style={s.sub}>
            {t(
              "Delivery starts today, every day. You can change this later.",
              "आज से रोज़ डिलीवरी। बाद में बदल सकते हैं।",
            )}
          </Text>
          <Button
            label={
              t("Add customers", "ग्राहक जोड़ें") + " (" + list.ready.length + ")"
            }
            disabled={!list.ready.length}
            icon={UserRoundPlus}
            onPress={apply}
          />
          {list.ready.map((p, i) => (
            <Line
              key={p.mobile || "no-phone-" + i}
              label={p.name + " · " + p.mobile}
              value={rs(p.rate)}
            />
          ))}
        </Sheet>
      )}
    </ScrollView>
  );
}
