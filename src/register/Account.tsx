import { useEffect, useMemo, useState } from "react";
import {
  View,
  ScrollView,
  Text,
  Pressable,
  Linking,
  Platform,
} from "react-native";
import {
  Phone,
  Banknote,
  MessageCircle,
  ReceiptText,
  Share2,
  Download,
  Milk,
  Pencil,
} from "lucide-react-native";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import * as FS from "expo-file-system/legacy";
import { BillHtml } from "./BillHtml";
import {
  summary,
  dayInIndia,
  rs,
  first,
  shift,
  type Customer,
  type Book,
} from "./model";
import {
  Button,
  colors,
  Avatar,
  DateField,
  Line,
  s,
  short,
  Tabs,
  Totals,
  useT,
  warn,
  type Form,
} from "./ui";
import { statement } from "./statement";

type PeriodProps = {
  range: [string, string];
  set: (range: [string, string]) => void;
};
export function Period({ range: [from, to], set }: PeriodProps) {
  const t = useT(),
    now = dayInIndia(),
    last = shift(first(now), -1);
  const [custom, toggle] = useState(from !== first(now) || to !== now);
  const selected = custom ? 2 : from === first(now) ? 0 : 1;
  const labels = [
    t("This month", "इस महीने"),
    t("Last month", "पिछले महीने"),
    t("Pick dates", "तारीख चुनें"),
  ];
  return (
    <View style={{ gap: 6 }}>
      <Tabs
        active={selected}
        labels={labels}
        select={(i) => {
          toggle(i === 2);
          if (i < 2) set(i ? [first(last), last] : [first(now), now]);
        }}
      />
      {custom && (
        <View style={s.row}>
          <DateField value={from} set={(d) => set([d, d > to ? d : to])} />
          <Text>–</Text>
          <DateField value={to} set={(d) => set([d < from ? d : from, d])} />
        </View>
      )}
    </View>
  );
}
export function Account({
  p,
  book,
  range,
  set,
  bill,
  make,
  edit,
}: PeriodProps & {
  p: Customer;
  book: Book;
  bill: boolean;
  make: () => void;
  edit: (f: Form) => void;
}) {
  const t = useT(),
    [from, to] = range,
    today = dayInIndia();
  const x = summary(p, book.entries, from, to),
    current = summary(p, book.entries, first(today), today);
  const html = useMemo(
    () => (bill ? statement(book, p, from, to) : ""),
    [bill, book, p, from, to],
  );
  const [pdf, file] = useState<{ uri: string; html: string }>(),
    [failed, fail] = useState(false),
    [attempt, retry] = useState(0),
    [saving, setSaving] = useState(false);
  const uri = pdf?.html === html ? pdf.uri : "";
  useEffect(() => {
    if (!bill || Platform.OS === "web") return;
    let mounted = true;
    fail(false);
    file(undefined);
    Print.printToFileAsync({ html })
      .then((r) => {
        if (mounted) file({ uri: r.uri, html });
      })
      .catch(() => {
        if (mounted) fail(true);
      });
    return () => {
      mounted = false;
    };
  }, [html, bill, attempt]);
  async function share() {
    try {
      if (Platform.OS === "web") {
        const w = window.open("", "_blank");
        if (!w) throw Error();
        w.document.write(html);
        w.document.close();
        w.print();
        return;
      }
      await Sharing.shareAsync(uri, {
        mimeType: "application/pdf",
        dialogTitle: t("Share bill", "बिल भेजें"),
      });
    } catch {
      warn(
        t("Could not share. Please try again.", "नहीं भेज पाए। फिर कोशिश करें।"),
      );
    }
  }
  async function download() {
    if (saving) return;
    if (Platform.OS !== "android") {
      // iOS offers Save to Files in the share dialog; web offers Save as PDF.
      await share();
      return;
    }
    if (!uri) return;
    setSaving(true);
    try {
      const saf = FS.StorageAccessFramework;
      const folder = await saf.requestDirectoryPermissionsAsync();
      if (!folder.granted) return;
      const name = p.name.trim().replace(/[^\p{L}\p{N}_-]+/gu, "-").slice(0, 70).replace(/^-+|-+$/g, "") || "customer";
      const bytes = await FS.readAsStringAsync(uri, { encoding: FS.EncodingType.Base64 });
      const destination = await saf.createFileAsync(folder.directoryUri, "RewaRoutes-" + name + "-" + from + "-" + to, "application/pdf");
      await FS.writeAsStringAsync(destination, bytes, { encoding: FS.EncodingType.Base64 });
      warn(t("PDF saved to selected folder.", "PDF चुने हुए फ़ोल्डर में सेव हुआ।"));
    } catch {
      warn(t("Could not save PDF. Please try again.", "PDF सेव नहीं हुआ। फिर कोशिश करें।"));
    } finally {
      setSaving(false);
    }
  }
  const contact = (url: string) =>
    Linking.openURL(url).catch(() =>
      warn(t("Could not open the app.", "ऐप नहीं खुला।")),
    );
  if (bill) {
    const ready = !!uri || Platform.OS === "web";
    return (
      <View style={{ flex: 1 }}>
        <BillHtml html={html} />
        <View style={s.card}>
          {failed ? (
            <Button label={t("PDF failed. Try again", "PDF नहीं बना। फिर कोशिश करें")} onPress={() => retry(attempt + 1)} />
          ) : (
            <>
              {!ready && <Text style={s.sub}>{t("Making PDF…", "बिल बन रहा है…")}</Text>}
              <View style={s.row}>
                <Button label={t("Download PDF", "PDF डाउनलोड करें")} icon={Download} grow tone="outline" disabled={!ready || saving} onPress={download} />
                <Button label={t("Share PDF", "PDF भेजें")} icon={Share2} grow tone="green" disabled={!ready || saving} onPress={share} />
              </View>
            </>
          )}
        </View>
      </View>
    );
  }
  return (
    <>
      <ScrollView contentContainerStyle={s.page}>
        {bill && (
          <View>
            <Text style={[s.head, { color: colors.blue }]}>
              {book.business}
            </Text>
            {!!book.phone && <Text style={s.body}>{book.phone}</Text>}
          </View>
        )}
        <View style={s.row}>
          <Avatar person={p} />
          <View style={s.flex}>
            <Text style={s.head}>{p.name}</Text>
            {!!p.mobile && <Text style={s.sub}>{p.mobile}</Text>}
            {!!p.address && <Text style={s.sub}>{p.address}</Text>}
          </View>
          {!bill && !!p.mobile && (
            <>
              <Button
                label={t("Call", "फ़ोन करें")}
                icon={Phone}
                only
                tone="outline"
                onPress={() => contact("tel:" + p.mobile)}
              />
              <Button
                label="WhatsApp"
                icon={MessageCircle}
                only
                tone="green"
                onPress={() => contact("https://wa.me/91" + p.mobile)}
              />
            </>
          )}
        </View>
        {!bill && <Period range={range} set={set} />}
        <View style={s.card}>
          <Text style={s.sub}>
            {short(from, book.hi)} – {short(to, book.hi)}
          </Text>
          <Totals x={x} />
          {bill && (
            <Line
              label={t("Campers with customer", "ग्राहक के पास कैंपर")}
              value={String(x.held)}
            />
          )}
        </View>
        {!bill && (
          <>
            <View style={s.row}>
              <Button
                label={t("View and Share", "बिल देखें और भेजें")}
                grow
                icon={ReceiptText}
                onPress={make}
              />
              <Button
                label={t("Record payment", "पैसे दर्ज करें")}
                icon={Banknote}
                tone="outline"
                grow
                onPress={() => edit({ person: p, day: today, type: "payment" })}
              />
            </View>
            <View style={s.between}>
              <Text style={[s.body, s.flex]}>
                {current.held + t(" with customer", " ग्राहक के पास")}
              </Text>
              <Button
                icon={Milk}
                tone="link"
                label={t("Return", "वापसी")}
                onPress={() => edit({ type: "return", person: p, day: today })}
              />
            </View>
            <Button
              label={t("Edit customer", "ग्राहक बदलें")}
              icon={Pencil}
              tone="outline"
              onPress={() => edit({ type: "customer", person: p, day: today })}
            />
          </>
        )}
        <Text style={s.bold}>{t("History", "लेनदेन")}</Text>
        {!x.rows.length && (
          <Text style={s.sub}>
            {t("No entries for these dates.", "इन तारीखों पर कोई लेनदेन नहीं।")}
          </Text>
        )}
        {!!x.rows.length && (
          <View style={s.card}>
            {(bill ? x.rows : x.rows.slice().reverse()).map((e) => (
              <Pressable
                key={e.id}
                accessibilityRole={bill ? undefined : "button"}
                style={[
                  s.between,
                  { minHeight: 54 },
                  !bill && {
                    backgroundColor: colors.bg,
                    padding: 10,
                    borderRadius: 12,
                  },
                ]}
                disabled={bill}
                onPress={() =>
                  edit({ person: p, entry: e, day: e.day, type: e.kind })
                }
              >
                <View style={s.flex}>
                  <Text style={s.body}>
                    {e.amount
                      ? t("Money received", "पैसे मिले")
                      : e.qty
                        ? e.qty + " × " + rs(e.rate)
                        : t("Return", "वापसी")}
                  </Text>
                  <Text style={s.sub}>
                    {short(e.day, book.hi)}
                    {e.returned
                      ? " · " + e.returned + t(" returned", " वापस")
                      : ""}
                    {e.legacyPayment === "paid" ? t(" · Already paid", " · पहले से भुगतान") : ""}
                    {e.corrected ? t(" · Edited", " · बदला") : ""}
                  </Text>
                </View>
                <Text
                  style={[s.bold, e.amount ? { color: colors.green } : null]}
                >
                  {e.amount
                    ? "− " + rs(e.amount)
                    : e.qty
                      ? rs(e.qty * e.rate)
                      : "–"}
                </Text>
                {!bill && <Pencil size={19} color={colors.blue} />}
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>

    </>
  );
}
