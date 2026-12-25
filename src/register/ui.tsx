import React, { createContext, useContext, type ReactNode } from "react";
import {
  Alert,
  Modal,
  Pressable,
  TouchableOpacity,
  Text,
  View,
  ScrollView,
  StyleSheet,
  TextInput,
  Platform,
  KeyboardAvoidingView,
  type TextInputProps,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import {
  CalendarDays,
  Minus,
  Plus,
  X,
  type LucideIcon,
} from "lucide-react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  dayInIndia,
  rs,
  type Customer,
  type Book,
  type Entry,
  summary,
} from "./model";

export const colors = {
  ink: "#132941",
  blue: "#155ad6",
  green: "#087856",
  gray: "#51657c",
  line: "#dce5f0",
  bg: "#f3f7fc",
  danger: "#a93536",
};
export const s = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: "row", alignItems: "center", gap: 9 },
  between: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  page: { padding: 12, gap: 9, paddingBottom: 24 },
  card: {
    backgroundColor: "white",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.line,
    padding: 10,
    gap: 8,
  },
  body: { color: colors.ink, fontSize: 16 },
  bold: { fontWeight: "600", color: colors.ink, fontSize: 16 },
  head: {
    color: colors.ink,
    fontSize: 21,
    fontWeight: "700",
    letterSpacing: -0.4,
  },
  sub: { color: colors.gray, fontSize: 14, lineHeight: 19 },
  hero: {
    backgroundColor: colors.blue,
    padding: 18,
    overflow: "hidden",
    borderTopLeftRadius: 17,
    borderTopRightRadius: 17,
  },
  white: { color: "white" },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: "#cad6e6",
    borderRadius: 9,
    paddingHorizontal: 11,
    color: colors.ink,
    fontSize: 16,
    backgroundColor: "white",
  },
  button: {
    borderRadius: 9,
    minHeight: 48,
    minWidth: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
    gap: 6,
  },
  action: {
    backgroundColor: "#ebf3ff",
    borderColor: "#bfd6fa",
    borderWidth: 1,
  },
  tabs: {
    backgroundColor: "white",
    padding: 0,
    borderRadius: 8,
    flexDirection: "row",
    alignItems: "stretch",
  },
  balance: { backgroundColor: "#e5efff", borderRadius: 9, padding: 10 },
  overlay: {
    flex: 1,
    backgroundColor: "#122a4466",
    justifyContent: "flex-end",
  },
  rule: { borderTopColor: colors.line, borderTopWidth: 1, paddingTop: 12 },
  center: {
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
    paddingVertical: 24,
  },
});
export type Translate = (en: string, hi: string) => string;
export const Language = createContext<Translate>((en) => en);
export const useT = () => useContext(Language);
export type Commit = (next: Book, undo?: boolean) => boolean;
export function warn(message: string) {
  if (Platform.OS === "web") window.alert(message);
  else Alert.alert(message);
}
export function confirmAction(
  t: Translate,
  message: string,
  label: string,
  action: () => void,
) {
  if (Platform.OS === "web") {
    if (window.confirm(message)) action();
    return;
  }
  Alert.alert(message, undefined, [
    { text: t("Cancel", "रद्द करें"), style: "cancel" },
    { text: label, onPress: action },
  ]);
}
export function Button({
  label,
  accessibilityLabel = label,
  onPress,
  icon: Icon,
  tone = "main",
  grow = false,
  disabled = false,
  only = false,
}: {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  icon?: LucideIcon;
  tone?: "main" | "outline" | "link" | "red" | "green";
  grow?: boolean;
  disabled?: boolean;
  only?: boolean;
}) {
  const fill = tone === "main" || tone === "green";
  const color = fill ? "white" : tone === "red" ? colors.danger : colors.blue;
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      activeOpacity={0.68}
      disabled={disabled}
      onPress={onPress}
      style={[
        s.button,
        grow && s.flex,
        {
          opacity: disabled ? 0.45 : 1,
          paddingHorizontal: only ? 7 : 10,
          paddingVertical: 7,
          flexShrink: 1,
        },
        fill && {
          backgroundColor: tone === "green" ? colors.green : colors.blue,
        },
        tone === "outline" && {
          backgroundColor: "white",
          borderWidth: 1,
          borderColor: "#9dbce9",
        },
        tone === "red" && {
          backgroundColor: "#fff3f2",
          borderWidth: 1,
          borderColor: "#efc1bd",
        },
        only && { width: 48, flexShrink: 0 },
      ]}
    >
      {Icon && <Icon size={only ? 23 : 19} color={color} />}
      {!only && (
        <Text
          style={{
            color,
            fontSize: 15,
            fontWeight: "700",
            textAlign: "center",
            flexShrink: 1,
          }}
        >
          {label}
        </Text>
      )}
    </TouchableOpacity>
  );
}
export function Tabs({
  labels,
  active,
  select,
}: {
  labels: string[];
  active: number;
  select: (v: number) => void;
}) {
  return (
    <View style={s.tabs}>
      {labels.map((label, i) => (
        <Pressable
          key={label}
          accessibilityRole="tab"
          accessibilityState={{ selected: active === i }}
          style={[
            s.flex,
            {
              minHeight: 48,
              alignItems: "center",
              justifyContent: "center",
              borderBottomWidth: 2,
              borderBottomColor: i === active ? colors.blue : colors.line,
            },
          ]}
          onPress={() => select(i)}
        >
          <Text
            style={{
              fontWeight: i === active ? "600" : "500",
              fontSize: 14,
              textAlign: "center",
              color: i === active ? colors.blue : colors.gray,
            }}
          >
            {label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 4 }}>
      {!!label && <Text style={s.body}>{label}</Text>}
      <TextInput
        accessibilityLabel={label || props.placeholder}
        placeholderTextColor={colors.gray}
        style={s.input}
        {...props}
      />
    </View>
  );
}
export function Sheet({
  title,
  close,
  children,
  footer,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const t = useT();
  return (
    <Modal transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView
        style={s.overlay}
        behavior={Platform.OS === "web" ? undefined : "padding"}
      >
        <SafeAreaView
          edges={["bottom"]}
          style={{
            backgroundColor: "white",
            maxHeight: "95%",
            borderTopLeftRadius: 25,
            borderTopRightRadius: 25,
          }}
        >
          <View style={[s.between, { paddingHorizontal: 17, paddingTop: 10 }]}>
            <Text style={[s.head, s.flex]}>{title}</Text>
            <Button
              only
              icon={X}
              tone="link"
              onPress={close}
              label={t("Close", "बंद करें")}
            />
          </View>
          <ScrollView
            style={{ flexShrink: 1 }}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              s.page,
              footer ? { paddingBottom: 18 } : null,
            ]}
          >
            {children}
          </ScrollView>
          {footer && (
            <View
              style={[s.rule, { paddingHorizontal: 16, paddingBottom: 12 }]}
            >
              {footer}
            </View>
          )}
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
export function Counter({
  label,
  value,
  change,
  min = 0,
}: {
  label: string;
  value: number;
  change: (v: number) => void;
  min?: number;
}) {
  const t = useT();
  return (
    <View style={{ gap: 7 }}>
      <Text style={s.body}>{label}</Text>
      <View style={[s.between, s.input, { paddingHorizontal: 2 }]}>
        <Button
          only
          tone="link"
          icon={Minus}
          disabled={value <= min}
          label={t("Decrease ", "घटाएँ ") + label}
          onPress={() => change(value - 1)}
        />
        <Text style={s.head}>{value}</Text>
        <Button
          only
          tone="link"
          icon={Plus}
          label={t("Increase ", "बढ़ाएँ ") + label}
          onPress={() => change(value + 1)}
        />
      </View>
    </View>
  );
}
export const short = (day: string, hi = false) =>
  new Date(day + "T00:00:00Z").toLocaleDateString(hi ? "hi-IN" : "en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
export function DateField({
  value,
  set,
  max = dayInIndia(),
  label = "",
}: {
  value: string;
  set: (s: string) => void;
  max?: string;
  label?: string;
}) {
  const [open, toggle] = React.useState(false),
    t = useT();
  if (Platform.OS === "web")
    return (
      <View style={{ flex: 1, minHeight: 45, justifyContent: "center" }}>
        <input
          type="date"
          aria-label={label || "Date"}
          max={max}
          value={value}
          style={{
            width: "100%",
            fontSize: 15,
            padding: 9,
            border: "1px solid #c8d8ed",
            borderRadius: 12,
          }}
          onChange={(e) => {
            const v = e.currentTarget.value;
            if (v && v <= max) set(v);
          }}
        />
      </View>
    );
  return (
    <>
      <Button
        icon={CalendarDays}
        label={label + short(value, t("en", "hi") === "hi")}
        tone="link"
        onPress={() => toggle(true)}
      />
      {open && (
        <DateTimePicker
          mode="date"
          value={new Date(value + "T12:00:00")}
          maximumDate={new Date(max + "T23:59:59")}
          onChange={(_, d) => {
            toggle(false);
            if (d)
              set(
                [
                  d.getFullYear(),
                  String(d.getMonth() + 1).padStart(2, "0"),
                  String(d.getDate()).padStart(2, "0"),
                ].join("-"),
              );
          }}
        />
      )}
    </>
  );
}
export function Line({
  label,
  value,
  highlight,
  green,
}: {
  label: string;
  value: string;
  highlight?: boolean;
  green?: boolean;
}) {
  return (
    <View style={[s.between, highlight && s.balance]}>
      <Text style={[s.body, s.flex]}>{label}</Text>
      <Text
        style={[highlight ? s.head : s.bold, green && { color: colors.green }]}
      >
        {value}
      </Text>
    </View>
  );
}
export function Totals({ x }: { x: ReturnType<typeof summary> }) {
  const t = useT();
  return (
    <>
      <Line
        label={
          x.opening < 0
            ? t("Earlier credit", "पहले से जमा")
            : t("Earlier dues", "पिछला बकाया")
        }
        value={rs(x.opening)}
      />
      <Line
        label={x.qty + t(x.qty === 1 ? " camper" : " campers", " कैंपर")}
        value={rs(x.charge)}
      />
      <Line
        label={t("Paid so far", "अब तक मिले")}
        value={(x.paid ? "− " : "") + rs(x.paid)}
        green
      />
      {!!x.legacySettled && (
        <Line label={t("Legacy settled charges", "पुराने चुकाए बिल")} value={"− " + rs(x.legacySettled)} green />
      )}
      {x.legacyHistory && (
        <Text style={s.sub}>{t("Legacy balances are based on exported deliveries and paid flags; verify earlier balances and stock.", "पुराने बकाया और स्टॉक की पुष्टि करें।")}</Text>
      )}
      <Line
        highlight
        label={
          x.balance < 0 ? t("Extra paid", "अग्रिम") : t("Still due", "बाकी रकम")
        }
        value={rs(x.balance)}
      />
    </>
  );
}
export function Avatar({ person: p }: { person: Customer }) {
  const n = p.name.length % 3;
  return (
    <View
      style={{
        backgroundColor: ["#e0ecff", "#fcead8", "#dff5ea"][n],
        height: 36,
        width: 36,
        borderRadius: 18,
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      <Text style={[s.bold, { color: ["#1b53b0", "#a24b18", "#0d7051"][n] }]}>
        {p.name
          .split(/\s+/)
          .slice(0, 2)
          .map((v) => v[0])
          .join("")
          .toUpperCase()}
      </Text>
    </View>
  );
}
export type Form = {
  type: "customer" | "delivery" | "payment" | "return";
  person?: Customer;
  entry?: Entry;
  day: string;
};
