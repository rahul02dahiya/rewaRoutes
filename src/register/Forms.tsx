import { useState } from "react";
import { Pressable, Text, View, Switch } from "react-native";
import {
  Archive,
  Banknote,
  Check,
  CircleCheck,
  ChevronDown,
  ChevronRight,
  RotateCcw,
  Trash2,
  UserRoundCheck,
} from "lucide-react-native";
import * as Crypto from "expo-crypto";
import {
  type Book,
  type Entry,
  type Customer,
  paise,
  rs,
  summary,
  dayInIndia,
} from "./model";
import {
  Button,
  Sheet,
  Field,
  Line,
  DateField,
  Counter,
  colors,
  s,
  useT,
  confirmAction,
  warn,
  type Form,
  type Commit,
} from "./ui";
import { requestPermissions, addContact } from "../services/contactService";

type Props = { form: Form; book: Book; commit: Commit; close: () => void };
export function Editor(props: Props) {
  return props.form.type === "customer" ? (
    <CustomerEditor {...props} />
  ) : (
    <Movement {...props} />
  );
}
function CustomerEditor({ form, book, commit, close }: Props) {
  const t = useT(),
    p = form.person;
  const [name, setName] = useState(p?.name || ""),
    [mobile, setMobile] = useState(p?.mobile || ""),
    [address, setAddress] = useState(p?.address || ""),
    [rate, setRate] = useState(p ? String(p.rate / 100) : "");
  const [qty, setQty] = useState(p?.qty || 1),
    [opening, setOpening] = useState(String(p?.opening || 0)),
    [start, setStart] = useState(p?.start || dayInIndia());
  const [schedule, setSchedule] = useState<Customer["schedule"]>(
      p?.schedule || "Daily",
    ),
    [days, setDays] = useState(p?.days || []),
    [contacts, setContacts] = useState(false);
  const [more, setMore] = useState(!!p);
  const options = ["Daily", "Alternate", "Weekly", "Custom"] as const;
  function save() {
    let price: number;
    try {
      price = paise(rate);
    } catch {
      return warn(
        t("Enter a price per camper, like 40.", "एक कैंपर का दाम लिखें, जैसे 40।"),
      );
    }
    const phone = mobile.replace(/[\s-]/g, "").replace(/^\+91/, "");
    if (!name.trim() || (phone && !/^\d{10}$/.test(phone)))
      return warn(
        t(
          "Enter a name and, if available, a 10-digit phone number.",
          "नाम और, उपलब्ध हो तो, 10 अंकों का नंबर लिखें।",
        ),
      );
    if (phone && book.people.some((x) => x.mobile === phone && x.id !== p?.id))
      return warn(
        t(
          "This number is already in Customers. Check archived customers too.",
          "यह नंबर पहले से है। पुराने ग्राहक भी देखें।",
        ),
      );
    if (!/^\d{1,5}$/.test(opening) || (schedule === "Custom" && !days.length))
      return warn(
        t(
          "Check the opening count and delivery days.",
          "पहले से रखे कैंपर और दिन जाँचें।",
        ),
      );
    const customer: Customer = {
      id: p?.id || Crypto.randomUUID(),
      name: name.trim(),
      mobile: phone,
      address: address.trim(),
      active: p?.active ?? true,
      opening: +opening,
      rate: price,
      qty,
      start,
      schedule,
      days,
    };
    const people = p
      ? book.people.map((c) => (c.id === p.id ? customer : c))
      : [...book.people, customer];
    if (commit({ ...book, people }) && contacts && phone) {
      const fail = () =>
        warn(
          t(
            "Customer saved. Could not add to phone contacts.",
            "ग्राहक सेव है। फ़ोन में नंबर सेव नहीं हुआ।",
          ),
        );
      requestPermissions()
        .then(async (ok) => {
          if (!ok || !(await addContact(customer.name, phone))) fail();
        })
        .catch(fail);
    }
  }
  return (
    <Sheet
      title={
        p ? t("Edit customer", "ग्राहक बदलें") : t("Add customer", "ग्राहक जोड़ें")
      }
      close={close}
      footer={
        <Button
          icon={UserRoundCheck}
          label={t("Save customer", "ग्राहक सेव करें")}
          onPress={save}
        />
      }
    >
      <Text style={s.bold}>{t("Customer details", "ग्राहक की जानकारी")}</Text>
      <Field
        label={t("Name", "नाम")}
        value={name}
        onChangeText={setName}
        maxLength={120}
      />
      <Field
        label={t("Phone number (optional)", "फ़ोन नंबर (वैकल्पिक)")}
        value={mobile}
        onChangeText={setMobile}
        keyboardType="phone-pad"
        maxLength={16}
      />
      <Field
        label={t("Address", "पता")}
        value={address}
        onChangeText={setAddress}
        maxLength={300}
      />
      <Text style={s.bold}>{t("Delivery details", "डिलीवरी की जानकारी")}</Text>
      <Field
        label={t("Price per camper (₹)", "एक कैंपर का दाम (₹)")}
        value={rate}
        onChangeText={setRate}
        keyboardType="decimal-pad"
      />
      <Counter
        label={t("Campers per delivery", "हर बार कितने कैंपर")}
        min={1}
        value={qty}
        change={setQty}
      />
      <Text style={s.bold}>{t("Delivery days", "डिलीवरी के दिन")}</Text>
      <View style={[s.row, { flexWrap: "wrap" }]}>
        {options.map((o, i) => (
          <Button
            key={o}
            label={
              [
                t("Daily", "रोज़"),
                t("Every other day", "एक दिन छोड़कर"),
                t("Weekly", "हर हफ़्ते"),
                t("Pick days", "दिन चुनें"),
              ][i]
            }
            tone={o === schedule ? "main" : "outline"}
            onPress={() => setSchedule(o)}
          />
        ))}
      </View>
      {schedule === "Custom" && (
        <View style={[s.row, { flexWrap: "wrap" }]}>
          {t("Sun Mon Tue Wed Thu Fri Sat", "रवि सोम मंगल बुध गुरु शुक्र शनि")
            .split(" ")
            .map((d, i) => (
              <Button
                key={d}
                label={d}
                tone={days.includes(i) ? "main" : "outline"}
                onPress={() =>
                  setDays(
                    days.includes(i)
                      ? days.filter((x) => x !== i)
                      : [...days, i],
                  )
                }
              />
            ))}
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: more }}
        onPress={() => setMore((v) => !v)}
        style={[s.row, { minHeight: 48 }]}
      >
        <Text style={[s.bold, s.flex]}>{t("More options", "अन्य विकल्प")}</Text>
        {more ? <ChevronDown color={colors.gray} size={20} /> : <ChevronRight color={colors.gray} size={20} />}
      </Pressable>
      {more && (
        <>
          <Field
            label={t(
              "Opening stock (campers with customer)",
              "शुरुआत में उनके पास रखे कैंपर",
            )}
            value={opening}
            onChangeText={setOpening}
            keyboardType="number-pad"
          />
          <View style={s.between}>
            <Text style={s.body}>{t("Start date", "शुरू होने की तारीख")}</Text>
            <DateField value={start} set={setStart} max="2099-12-31" />
          </View>
          <View style={s.between}>
            <Text style={[s.body, s.flex]}>
              {t("Also save to phone contacts", "फ़ोन में नंबर भी सेव करें")}
            </Text>
            <Switch value={contacts && !!mobile.trim()} disabled={!mobile.trim()} onValueChange={setContacts} />
          </View>
        </>
      )}
      {p && (
        <Button
          icon={p.active ? Archive : RotateCcw}
          tone={p.active ? "red" : "outline"}
          label={
            p.active
              ? t("Archive customer", "ग्राहक हटाएँ")
              : t("Bring back customer", "ग्राहक वापस लाएँ")
          }
          onPress={() =>
            confirmAction(
              t,
              p.active
                ? t(
                    "Remove from deliveries? History and dues will stay.",
                    "डिलीवरी से हटाएँ? हिसाब और बकाया रहेगा।",
                  )
                : t("Add to deliveries again?", "डिलीवरी में वापस लाएँ?"),
              t("Yes", "हाँ"),
              () =>
                commit({
                  ...book,
                  people: book.people.map((c) =>
                    c.id === p.id ? { ...c, active: !c.active } : c,
                  ),
                }),
            )
          }
        />
      )}
    </Sheet>
  );
}
function Movement({ form, book, commit, close }: Props) {
  const t = useT(),
    p = form.person!,
    old = form.entry,
    isDrop = form.type === "delivery",
    pay = form.type === "payment";
  const [day, setDay] = useState(old?.day || form.day),
    [qty, setQty] = useState(old?.qty || p.qty),
    [back, setBack] = useState(old?.returned ?? (isDrop ? 0 : 1)),
    [amount, setAmount] = useState(
      pay ? (old ? String(old.amount / 100) : "") : "0",
    ),
    [price, setPrice] = useState(String((old?.rate ?? p.rate) / 100));
  const rows = book.entries.filter((x) => x.id !== old?.id);
  const x = summary(p, rows, day, day),
    held = x.held + (isDrop ? qty : 0) - back;
  let rate = 0,
    money = 0,
    valid = true;
  try {
    if (isDrop) rate = paise(price);
    if (pay || isDrop) money = paise(amount || "0");
  } catch {
    valid = false;
  }
  const balance = x.balance + (isDrop && old?.legacyPayment !== "paid" ? qty * rate : 0) - money;
  function save() {
    if (!valid || (pay && !money))
      return warn(t("Check the amount in rupees.", "रकम जाँचें।"));
    if (!pay && ((!isDrop && !back) || held < 0))
      return warn(t("Check how many campers came back.", "वापस मिले कैंपर जाँचें।"));
    const base = {
      id: old?.id || Crypto.randomUUID(),
      customer: p.id,
      day,
      corrected: !!old,
    };
    const next: Entry[] = [...rows];
    if (!pay)
      next.push({
        ...base,
        kind: isDrop ? "delivery" : "return",
        qty: isDrop ? qty : 0,
        returned: back,
        amount: 0,
        rate,
        ...(isDrop && old?.legacyPayment ? { legacyPayment: old.legacyPayment } : {}),
      });
    if (money)
      next.push({
        ...base,
        id: pay ? base.id : Crypto.randomUUID(),
        kind: "payment",
        amount: money,
        returned: 0,
        qty: 0,
        rate: 0,
      });
    const run = () => commit({ ...book, entries: next }, true);
    if (money && balance < 0)
      confirmAction(
        t,
        t("Extra paid. Keep as credit? ", "अतिरिक्त रकम जमा रखें? ") + rs(balance),
        t("Keep credit", "जमा रखें"),
        run,
      );
    else run();
  }
  return (
    <Sheet
      close={close}
      footer={
        <Button
          icon={pay ? Banknote : Check}
          label={pay ? t("Save payment", "रकम सेव करें") : t("Save", "सेव करें")}
          onPress={save}
        />
      }
      title={
        pay
          ? t("Got paid", "पैसे मिले")
          : isDrop
            ? t("Delivery", "डिलीवरी")
            : t("Empty campers back", "खाली कैंपर वापस")
      }
    >
      <Text style={s.bold}>{p.name}</Text>
      <DateField value={day} set={setDay} />
      {isDrop && (
        <>
          <Counter
            label={t("How many did you deliver?", "कितने कैंपर दिए?")}
            min={1}
            value={qty}
            change={setQty}
          />
          <Field
            label={t("Price per camper (₹)", "एक कैंपर का दाम (₹)")}
            value={price}
            onChangeText={setPrice}
            keyboardType="decimal-pad"
          />
        </>
      )}
      {!pay && (
        <>
          <Counter
            label={t("How many came back?", "कितने वापस मिले?")}
            value={back}
            change={setBack}
          />
          <Line
            highlight
            label={t("Left with customer", "ग्राहक के पास बचेंगे")}
            value={String(held)}
          />
        </>
      )}
      {(pay || (isDrop && !old)) && (
        <Field
          label={t("How much did they pay? (₹)", "कितने पैसे मिले? (₹)")}
          value={amount}
          placeholder="0"
          onChangeText={setAmount}
          keyboardType="decimal-pad"
        />
      )}
      {pay && x.balance > 0 && (
        <Button
          tone="link"
          icon={CircleCheck}
          label={t("Paid in full · ", "पूरे पैसे मिले · ") + rs(x.balance)}
          onPress={() => setAmount(String(x.balance / 100))}
        />
      )}
      {(pay || isDrop) && valid && (
        <Line
          highlight
          label={
            balance < 0
              ? t("Extra paid", "ज़्यादा मिले")
              : t("Still due", "बाकी रकम")
          }
          value={rs(balance)}
        />
      )}
      {old && (
        <Button
          tone="red"
          icon={Trash2}
          label={t("Delete this entry", "यह एंट्री हटाएँ")}
          onPress={() =>
            confirmAction(
              t,
              t(
                "Delete this entry only? Separate payments and returns will stay.",
                "सिर्फ़ यह एंट्री हटाएँ? अलग से दर्ज किए पैसे और वापसी रहेंगे।",
              ),
              t("Delete", "हटाएँ"),
              () => commit({ ...book, entries: rows }, true),
            )
          }
        />
      )}
    </Sheet>
  );
}
