import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  FlatList,
  Pressable,
  Text,
  View,
  TextInput,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSelector } from "react-redux";
import * as Crypto from "expo-crypto";
import {
  ArrowLeft,
  Banknote,
  History,
  Pencil,
  UserRoundPlus,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Milk,
  ReceiptText,
  Search,
  Settings,
  SlidersHorizontal,
  Undo2,
  Users,
} from "lucide-react-native";
import { reload, store, type RootState } from "../src/store";
import {
  dayInIndia,
  first,
  shift,
  summary,
  scheduled,
  rs,
  type Customer,
  type Entry,
  type Book,
} from "../src/register/model";
import { register, initialize } from "../src/register/db";
import {
  Avatar,
  Button,
  colors,
  DateField,
  type Form,
  Language,
  s,
  Tabs,
  warn,
  type Translate,
} from "../src/register/ui";
import { Editor } from "../src/register/Forms";
import { Account, Period } from "../src/register/Account";
import { Preferences, useBackup } from "../src/register/Preferences";
import { TruckArt } from "../src/register/TruckArt";

type Page =
  "today" | "customers" | "bills" | "held" | "history" | "bill" | "settings";
type Screen = { page: Page; id?: string };
export default function Index() {
  const { width, fontScale } = useWindowDimensions();
  const narrow = width / fontScale < 380;
  const book = useSelector((x: RootState) => x.book);
  const revision = useSelector((x: RootState) => x.revision);
  const [stack, nav] = useState<Screen[]>([{ page: "today" }]);
  const { page, id } = stack[stack.length - 1];
  const [today, setToday] = useState(dayInIndia),
    [day, setDay] = useState(today);
  const [range, period] = useState<[string, string]>([first(today), today]);
  const [query, search] = useState(""),
    [filter, select] = useState(0),
    [form, edit] = useState<Form>();
  const [toast, notify] = useState<{ previous?: Book; message: string }>(),
    [error, failed] = useState(false);
  const t: Translate = useCallback((en, h) => (book.hi ? h : en), [book.hi]);
  const cloud = useBackup(revision, t);
  const start = async () => {
    try {
      await initialize();
      reload();
      failed(false);
    } catch (e) {
      if (__DEV__) console.log("Register init", String(e));
      failed(true);
    }
  };
  useEffect(() => {
    start();
  }, []);
  useEffect(() => {
    const refresh = () => {
      const now = dayInIndia();
      if (now !== today) {
        setToday(now);
        if (day === today) setDay(now);
        if (range[1] === today) period([first(now), now]);
      }
    };
    const interval = setInterval(refresh, 60000);
    const listener = AppState.addEventListener("change", (status) => {
      if (status === "active") refresh();
    });
    return () => {
      clearInterval(interval);
      listener.remove();
    };
  }, [today, day, range]);
  useEffect(() => {
    if (!toast) return;
    const h = setTimeout(
      () => notify(undefined),
      toast.previous ? 10000 : 2300,
    );
    return () => clearTimeout(h);
  }, [toast]);
  function go(next: Page, c?: Customer) {
    const root = ["today", "customers", "bills"].includes(next);
    const screen = { page: next, id: c?.id };
    nav(root ? [screen] : [...stack, screen]);
    select(0);
    search("");
    if (root || next === "history") period([first(today), today]);
    if (next === "today") setDay(today);
  }
  const back = useCallback(() => {
    if (stack.length === 1 && page === "today") return false;
    nav(stack.length > 1 ? stack.slice(0, -1) : [{ page: "today" }]);
    select(0);
    search("");
    return true;
  }, [stack, page]);
  useEffect(() => {
    const h = BackHandler.addEventListener("hardwareBackPress", back);
    return () => h.remove();
  }, [back]);
  function commit(next: Book, undo = false) {
    if (store.getState().revision !== revision) return false;
    try {
      register().save(next, revision);
      reload();
      if (form?.type === "customer" && !form.person) {
        search("");
        select(0);
        if (route) setDay(today);
      }
      edit(undefined);
      notify({
        message: t("Saved", "सेव हुआ"),
        previous: undo ? book : undefined,
      });
      return true;
    } catch (err) {
      warn(
        err instanceof Error && err.message === "returns"
          ? t(
              "Too many returns. Check this and later dates.",
              "वापसी ज़्यादा है। इस दिन और बाद की तारीखें जाँचें।",
            )
          : err instanceof Error && err.message === "duplicate"
            ? t(
                "Already delivered. Edit the entry in Done.",
                "पहले से दिया है। पूरे में जाकर बदलें।",
              )
            : t(
                "Could not save. Check the details and try again.",
                "सेव नहीं हुआ। जानकारी जाँचें और फिर कोशिश करें।",
              ),
      );
      return false;
    }
  }
  const route = page === "today",
    bills = page === "bills",
    held = page === "held";
  const all = useMemo(() => {
    const groups = new Map<string, Entry[]>();
    for (const e of book.entries) {
      if (!groups.has(e.customer)) groups.set(e.customer, []);
      groups.get(e.customer)!.push(e);
    }
    return book.people
      .map((p) => {
        const rows = groups.get(p.id) || [];
        const drop = rows.find((e) => e.kind === "delivery" && e.day === day);
        const x = summary(
          p,
          rows,
          bills ? range[0] : first(day),
          bills ? range[1] : route ? day : today,
        );
        return { p, drop, x, planned: scheduled(p, day) };
      })
      .sort((a, b) =>
        held ? b.x.held - a.x.held : a.p.name.localeCompare(b.p.name),
      );
  }, [book, day, today, bills, range, route, held]);
  const done = all.filter((a) => a.drop).length,
    left = all.filter((a) => a.planned && !a.drop).length;
  const amount = all.reduce(
    (n, a) => n + (bills ? Math.max(0, a.x.balance) : a.x.held),
    0,
  );
  const data = all.filter(({ p, x, drop, planned }) => {
    if (
      query &&
      ![p.name, p.address, p.mobile]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase())
    )
      return false;
    return held
      ? x.held > 0
      : route
        ? [planned && !drop, !!drop, p.active][filter]
        : bills
          ? [x.balance > 0, !x.balance, x.balance < 0][filter]
          : filter
            ? !p.active
            : p.active;
  });
  const active = book.people.find((p) => p.id === id);
  function deliver(p: Customer) {
    const entry: Entry = {
      customer: p.id,
      id: Crypto.randomUUID(),
      day,
      kind: "delivery",
      qty: p.qty,
      returned: 0,
      amount: 0,
      rate: p.rate,
    };
    commit({ ...book, entries: [...book.entries, entry] }, true);
  }
  const names = {
    today: t("Today", "आज"),
    customers: t("Customers", "ग्राहक"),
    bills: t("Bills", "बिल"),
    settings: t("Settings", "सेटिंग्स"),
    history: t("Customer history", "ग्राहक का खाता"),
    held: t("Campers out", "ग्राहकों के पास"),
    bill: t("Bill preview", "बिल देखें"),
  };
  const add = () => edit({ type: "customer", day: today });
  if (error)
    return (
      <SafeAreaView style={s.page}>
        <Text>Could not open your register. Your data has not been reset.</Text>
        <Button label="Retry" onPress={start} />
      </SafeAreaView>
    );
  if (revision < 0) return <ActivityIndicator style={s.flex} />;
  function card({ item }: { item: (typeof all)[number] }) {
    const { p, drop, x } = item;
    const history = () => go("history", p);
    const open = (type: Form["type"]) =>
      edit({
        person: p,
        day: route ? day : today,
        type,
        entry: type === "delivery" ? drop : undefined,
      });
    return (
      <View style={s.card}>
        <View style={s.between}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={p.name + " · " + names.history}
            onPress={history}
            style={[s.row, s.flex]}
          >
            <Avatar person={p} />
            <View style={s.flex}>
              <Text
                style={[
                  s.bold,
                  { color: colors.blue, textDecorationLine: "underline" },
                ]}
              >
                {p.name}
              </Text>
              <Text style={s.sub}>{p.address || p.mobile}</Text>
            </View>
          </Pressable>
          {route ? (
            <Button
              label={t("History", "खाता")}
              icon={History}
              only={narrow}
              tone="link"
              onPress={history}
            />
          ) : held || bills ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={names.history + " · " + p.name}
              onPress={history}
              style={[
                s.row,
                s.action,
                {
                  paddingHorizontal: 8,
                  minHeight: 48,
                  borderRadius: 12,
                  gap: 3,
                },
              ]}
            >
              <Text style={[s.bold, { color: colors.blue }]}>
                {held ? x.held : rs(x.balance)}
              </Text>
              <ChevronRight color={colors.blue} size={18} />
            </Pressable>
          ) : (
            <Button
              icon={ChevronRight}
              only
              tone="link"
              label={names.history}
              onPress={history}
            />
          )}
        </View>
        {route && (
          <View
            style={[
              s.between,
              { backgroundColor: colors.bg, padding: 10, borderRadius: 10 },
            ]}
          >
            <Text style={s.body}>
              {drop
                ? drop.qty + t(" delivered", " पहुँचाए")
                : p.qty + t(" to deliver", " देने हैं")}
            </Text>
            <Text style={s.body}>
              {x.held + t(" with customer", " ग्राहक के पास")}
            </Text>
          </View>
        )}
        {(route || held || bills) && (
          <View style={s.row}>
            {route && (
              <Button
                grow
                icon={drop ? Pencil : Check}
                label={drop ? t("Edit", "बदलें") : t("Delivered", "पहुँचाया")}
                onPress={() => (drop ? open("delivery") : deliver(p))}
              />
            )}
            {bills ? (
              <>
                <Button
                  grow
                  icon={ReceiptText}
                  label={t("Make bill", "बिल बनाएँ")}
                  onPress={() => go("bill", p)}
                />
                <Button
                  grow
                  icon={Banknote}
                  label={t("Got paid", "पैसे मिले")}
                  tone="outline"
                  onPress={() => open("payment")}
                />
              </>
            ) : (
              <Button
                grow
                icon={Undo2}
                tone="outline"
                label={t("Return", "वापसी")}
                onPress={() => open("return")}
              />
            )}
            {route && !drop && (
              <Button
                only
                icon={SlidersHorizontal}
                label={t("Change quantities", "संख्या बदलें")}
                tone="outline"
                onPress={() => open("delivery")}
              />
            )}
          </View>
        )}
      </View>
    );
  }
  const listHeader = (
    <View style={{ gap: 12 }}>
      {route && (
        <>
          <View style={[s.between, { paddingHorizontal: 3 }]}>
            <Button
              only
              icon={ChevronLeft}
              tone="link"
              label={t("Previous day", "पिछला दिन")}
              onPress={() => setDay(shift(day, -1))}
            />
            <DateField value={day} set={setDay} />
            {day < today ? (
              <Button
                tone="outline"
                label={names.today}
                onPress={() => setDay(today)}
              />
            ) : (
              <View style={{ width: 48 }} />
            )}
          </View>
          <View style={[s.card, { padding: 0, gap: 0, overflow: "hidden" }]}>
            <View style={s.hero}>
              <TruckArt />
              <Text style={[s.head, s.white, { fontSize: 25 }]}>
                {left + t(" remaining", " बाकी")}
              </Text>
              <Text style={[s.body, s.white, { marginVertical: 6 }]}>
                {done +
                  t(" of ", " / ") +
                  (done + left) +
                  t(" delivered", " पहुँचाए")}
              </Text>
              <View
                style={{
                  backgroundColor: "#5796f4",
                  borderRadius: 5,
                  height: 7,
                  width: "48%",
                  marginTop: 5,
                }}
              >
                <View
                  style={{
                    backgroundColor: "#88f4dc",
                    height: 7,
                    borderRadius: 5,
                    width: `${(100 * done) / (done + left || 1)}%`,
                  }}
                />
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => go("held")}
              style={[
                s.row,
                {
                  minHeight: 54,
                  paddingHorizontal: 13,
                  backgroundColor: "#e9f2ff",
                },
              ]}
            >
              <Milk color={colors.blue} />
              <Text
                style={[
                  s.body,
                  s.flex,
                  { color: colors.blue, fontWeight: "600" },
                ]}
              >
                {amount +
                  t(
                    amount === 1
                      ? " camper with customers"
                      : " campers with customers",
                    " कैंपर ग्राहकों के पास",
                  )}
              </Text>
              <ChevronRight color={colors.blue} />
            </Pressable>
          </View>
        </>
      )}
      {bills && <Period range={range} set={period} />}
      {(held || bills) && (
        <View style={s.card}>
          <Text style={s.sub}>
            {held
              ? t("Campers with customers", "ग्राहकों के पास कैंपर")
              : t("Total due", "कुल बकाया")}
          </Text>
          <Text style={s.head}>{bills ? rs(amount) : amount}</Text>
        </View>
      )}
      {!book.people.length ? (
        <View style={s.card}>
          <View style={s.row}>
            <Users color={colors.blue} size={26} />
            <Text style={[s.bold, s.flex]}>
              {t("No customers yet", "अभी कोई ग्राहक नहीं है")}
            </Text>
          </View>
          <Text style={s.sub}>
            {t(
              "Add your first customer to start deliveries.",
              "डिलीवरी के लिए पहला ग्राहक जोड़ें।",
            )}
          </Text>
          {!(route || page === "customers") && (
            <Button
              label={names.customers}
              icon={Users}
              onPress={() => go("customers")}
            />
          )}
        </View>
      ) : (
        <>
          <View style={[s.row, s.input]}>
            <Search size={20} color={colors.gray} />
            <TextInput
              style={[s.flex, s.body, { minHeight: 47 }]}
              placeholderTextColor={colors.gray}
              placeholder={t("Search customers", "ग्राहक खोजें")}
              value={query}
              onChangeText={search}
            />
          </View>
          {!held && (
            <Tabs
              active={filter}
              select={select}
              labels={
                route
                  ? [
                      t("Remaining", "बाकी") + " (" + left + ")",
                      t("Done", "पूरे") + " (" + done + ")",
                      t("All", "सभी"),
                    ]
                  : bills
                    ? [
                        t("Due", "बकाया"),
                        t("Paid", "चुकाया"),
                        t("Credit", "अग्रिम"),
                      ]
                    : [t("Active", "चालू"), t("Archived", "पुराने")]
              }
            />
          )}
        </>
      )}
    </View>
  );
  return (
    <Language.Provider value={t}>
      <SafeAreaView style={[s.flex, { backgroundColor: "white" }]}>
        <View
          style={[
            s.flex,
            {
              width: "100%",
              maxWidth: 650,
              alignSelf: "center",
              backgroundColor: colors.bg,
            },
          ]}
        >
          <View
            style={[
              s.between,
              {
                backgroundColor: "white",
                paddingHorizontal: 13,
                paddingVertical: 5,
              },
            ]}
          >
            {stack.length > 1 && (
              <Button
                tone="link"
                only
                label={t("Back", "पीछे")}
                icon={ArrowLeft}
                onPress={back}
              />
            )}
            <Text style={[s.head, s.flex]}>
              {route && day !== today
                ? t("Deliveries", "डिलीवरी")
                : names[page]}
            </Text>
            {(route || page === "customers") && (
              <Button
                icon={UserRoundPlus}
                label={
                  narrow ? t("Add", "जोड़ें") : t("Add customer", "ग्राहक जोड़ें")
                }
                accessibilityLabel={t("Add customer", "ग्राहक जोड़ें")}
                onPress={add}
              />
            )}
            {page !== "settings" && (
              <Button
                tone="link"
                only
                icon={Settings}
                label={names.settings}
                onPress={() => go("settings")}
              />
            )}
          </View>
          {page === "settings" ? (
            <Preferences
              book={book}
              cloud={cloud}
              commit={commit}
              restored={() => {
                notify(undefined);
                reload();
                go("today");
              }}
            />
          ) : active ? (
            <Account
              key={page + id}
              p={active}
              book={book}
              range={range}
              set={period}
              bill={page === "bill"}
              make={() => go("bill", active)}
              edit={edit}
            />
          ) : (
            <FlatList
              key={page}
              data={data}
              renderItem={card}
              contentContainerStyle={s.page}
              keyExtractor={(item) => item.p.id}
              ListHeaderComponent={listHeader}
              keyboardShouldPersistTaps="handled"
              ListEmptyComponent={
                book.people.length ? (
                  <Text style={s.sub}>
                    {route && !filter && !query
                      ? t(
                          "No deliveries left. Use All for an extra stop.",
                          "आज कुछ बाकी नहीं। सभी में ग्राहक देखें।",
                        )
                      : t("No matches", "कोई नतीजा नहीं")}
                  </Text>
                ) : null
              }
            />
          )}
          {toast && (
            <View
              style={[
                s.between,
                {
                  paddingHorizontal: 14,
                  minHeight: 48,
                  backgroundColor: colors.ink,
                },
              ]}
            >
              <Text style={s.white}>{toast.message}</Text>
              {toast.previous && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => commit(toast.previous!)}
                  style={s.button}
                >
                  <Undo2 size={19} color="#a5e9fc" />
                  <Text
                    style={[
                      s.bold,
                      { color: "#a5e9fc", textDecorationLine: "underline" },
                    ]}
                  >
                    {t("Undo", "वापस लें")}
                  </Text>
                </Pressable>
              )}
            </View>
          )}
          {route && (
            <Pressable
              accessibilityRole="button"
              style={[
                s.row,
                {
                  justifyContent: "center",
                  minHeight: 48,
                  paddingHorizontal: 12,
                  backgroundColor: "#e9f2ff",
                },
              ]}
              onPress={() => go("settings")}
            >
              <Cloud size={19} color={colors.blue} />
              <Text
                style={[
                  s.sub,
                  { color: colors.blue, fontWeight: "600", flexShrink: 1 },
                ]}
              >
                {cloud.label}
              </Text>
              <ChevronRight size={18} color={colors.blue} />
            </Pressable>
          )}
          {page !== "bill" && (
            <View
              style={[
                s.row,
                s.rule,
                { backgroundColor: "white", paddingTop: 3 },
              ]}
            >
              {(["today", "customers", "bills"] as const).map((key, i) => {
                const Icon = [CalendarDays, Users, ReceiptText][i],
                  color =
                    page === key ||
                    (page === "history" && i === 1) ||
                    (held && !i)
                      ? colors.blue
                      : colors.gray;
                return (
                  <Pressable
                    key={key}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: color === colors.blue }}
                    onPress={() => go(key)}
                    style={[
                      s.flex,
                      {
                        alignItems: "center",
                        gap: 3,
                        paddingVertical: 9,
                        borderRadius: 14,
                        backgroundColor:
                          color === colors.blue ? "#e9f2ff" : "transparent",
                      },
                    ]}
                  >
                    <Icon color={color} size={24} />
                    <Text style={{ color, fontWeight: "600" }}>
                      {names[key]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
        {form && (
          <Editor
            form={form}
            close={() => edit(undefined)}
            book={book}
            commit={commit}
          />
        )}
      </SafeAreaView>
    </Language.Provider>
  );
}
