import { useEffect, useState, type ReactNode } from "react";
import { Keyboard, Pressable, StyleSheet, TextInput, View, useWindowDimensions, type TextInputProps } from "react-native";
import { DateField } from "@/components/native/DateField";
import { AdLocationField, type AdLocation } from "./AdLocationField";
import { type AdKind, type Draft, offerTypes, radiusOptions } from "./adPayload";
import { groupQuestions, isVehicleCategory } from "./groupQuestions";
import { useMarket } from "./Market";
import { similarGroups } from "./listings";
import { openListing } from "./navigation";
import { colors, Icon, money, Text } from "./ui";

type Props = {
  stage: string;
  kind: AdKind;
  categories: string[];
  draft: Draft;
  edit: (change: Partial<Draft>) => void;
  location: AdLocation;
  setLocation: (value: AdLocation) => void;
  photo: ReactNode;
  editing?: { locked: boolean };
};

function Field({ label, ...props }: TextInputProps & { label: string }) {
  const [focused, setFocused] = useState(false);
  return <View style={s.field}>
    <Text weight="bold" style={s.label}>{label}</Text>
    <TextInput accessibilityLabel={label} placeholderTextColor={colors.muted} selectionColor={colors.blue}
      maxLength={180} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      style={[s.input, s.box, props.multiline && s.long, focused && s.focus]} {...props} />
  </View>;
}

function Select({ label, value, options, change }: {
  label: string; value: string; options: string[]; change: (option: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return <View style={s.field}>
    <Text weight="bold" style={s.label}>{label}</Text>
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityValue={{ text: value }}
      accessibilityState={{ expanded: open }} style={[s.box, s.row, open && s.focus]}
      onPress={() => { Keyboard.dismiss(); setOpen(!open); }}>
      <Text weight="medium" style={s.flex}>{value}</Text>
      <Icon name={open ? "expand_less" : "expand_more"} color={colors.muted} size={20} />
    </Pressable>
    {open && <View style={s.panel}>
      {options.map(option => <Pressable key={option} accessibilityRole="button" accessibilityLabel={option}
        accessibilityState={{ selected: value === option }} style={[s.row, s.option]}
        onPress={() => { change(option); setOpen(false); }}>
        <Text weight="medium" style={s.flex}>{option}</Text>
        {value === option && <Icon name="check" color={colors.blue} size={18} />}
      </Pressable>)}
    </View>}
  </View>;
}

function Review({ kind, draft: d, location, photo }: Props) {
  const { items, cursors } = useMarket();
  const [nearby, setNearby] = useState<Awaited<ReturnType<typeof similarGroups>>>();
  useEffect(() => {
    setNearby(undefined);
    if (kind === "offer" || !cursors.group) return;
    const controller = new AbortController();
    void similarGroups(location.city, d.category, d.title, controller.signal).then(rows => {
      if (!controller.signal.aborted) setNearby(rows);
    }).catch(() => { /* Retain the offline suggestions. */ });
    return () => controller.abort();
  }, [cursors, kind, location.city, d.category, d.title]);
  const offer = kind === "offer";
  const q = groupQuestions(d.category);
  const date = d.date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  const pairs = [
    ["Category", d.category], ["Brand", d.brand], ["Location", location.area + ", " + location.city],
    ...(offer ? [
      ["Store", d.store], ["Preferred meeting area", d.meetingArea], ["Offer type", d.offerType],
      ["Original price", money(+d.original)], ["Price per piece", money(+d.split)],
      ["Your pieces", d.owner], ["Pieces for other buyers", String(+d.quantity - +d.owner)],
      ["Savings per piece", money(+d.original - +d.split)], ["Expiry", date],
    ] : [
      ["Target buyers", d.buyers], [q.variantLabel, d.variant], [q.specLabel, d.spec],
      ["Preferred colour", q.colour ? d.color : ""],
      ["Fuel / power", isVehicleCategory(d.category) ? d.fuel : ""],
      ["Transmission", d.category === "Cars" ? d.transmission : ""],
      ["Condition", isVehicleCategory(d.category) ? d.condition : ""],
      ["Budget", money(+d.budget)], ["Target discount", money(+d.discount)],
      ["Expected purchase", date], ["Search radius", d.radius + " km"], ["Buying preferences", d.flexible],
    ]),
  ];
  const matches = offer ? [] : nearby ?? items.filter(item => item.type === "group" && item.city === location.city
    && item.category === d.category && item.title.trim().toLowerCase() === d.title.trim().toLowerCase()
    && ["Recruiting", "Ready for Quotations"].includes(item.status)).slice(0, 3);
  return <>
    {photo}
    <View style={s.field}>
      <Text weight="heading" style={s.name}>{d.title.trim()}</Text>
      <Text style={s.body}>{d.description.trim()}</Text>
    </View>
    <View style={s.panel}>
      {pairs.map(([label, value]) => value.trim() && <View key={label} style={[s.row, s.fact]}>
        <Text style={[s.caption, s.flex]}>{label}</Text>
        <Text weight="bold" style={[s.value, s.flex]}>{value}</Text>
      </View>)}
    </View>
    {matches.length > 0 && <View style={s.info}>
      <Text weight="bold">Similar groups nearby</Text>
      <Text style={s.body}>Review an existing group before publishing your own.</Text>
      {matches.map(item => item.type === "group" && <Pressable key={item.id} accessibilityRole="button" style={[s.row, s.option]}
        onPress={() => openListing(item)}>
        <Text weight="bold" style={[s.flex, s.blue]}>{item.title} · {item.joined}/{item.capacity} interested</Text>
        <Icon name="arrow_forward" color={colors.blue} size={18} />
      </Pressable>)}
    </View>}
  </>;
}

export function AdSteps(props: Props) {
  const { stage, kind, categories, draft: d, edit, location, setLocation, photo, editing } = props;
  const { width, fontScale } = useWindowDimensions();
  const singleColumn = Math.min(width, 680) < 344 * fontScale;
  const offer = kind === "offer";
  const q = groupQuestions(d.category);
  const car = d.category === "Cars";
  const vehicle = isVehicleCategory(d.category);
  type Name = Exclude<keyof Draft, "date" | "extraImages">;
  const field = (key: Name, label: string, options: TextInputProps = {}) => (
    <Field key={key} label={label} value={d[key]} onChangeText={value => edit({ [key]: value })} {...options} />
  );
  const select = (key: Name, label: string, options: string[]) => (
    <Select key={key} label={label} value={d[key]} options={options} change={value => edit({ [key]: value })} />
  );
  const price = (key: Name, label: string) => field(key, label + " (₹)", { keyboardType: "decimal-pad", placeholder: "0.00", maxLength: 15 });
  const count = (key: Name, label: string) => field(key, label, { keyboardType: "number-pad", maxLength: 4, selectTextOnFocus: true });
  const description = field("description", offer ? "Offer description" : "Group description", {
    multiline: true, maxLength: 2000, placeholder: offer ? "What is included, and what should buyers know?"
      : "Which product are you planning to buy? Share any important preferences.",
  });
  const date = <DateField label={offer ? "Offer expiry" : "Expected purchase date"} value={d.date} onChange={date => edit({ date })} />;

  switch (stage) {
    case "Category":
      return <>
        <Text weight="bold" style={s.question}>What are you buying?</Text>
        <View style={s.categories}>
          {categories.map(category => {
            const selected = d.category === category;
            return <Pressable accessibilityRole="button" accessibilityLabel={category} accessibilityState={{ selected }}
              key={category} style={[s.category, singleColumn && s.fullWidth, selected && s.chosen]}
              onPress={() => {
                if (!selected) edit({ category, variant: "", color: "", spec: "", fuel: "Petrol", transmission: "Automatic", condition: "New" });
              }}>
              <Icon name={selected ? "radio_button_checked" : "radio_button_unchecked"} size={19} color={selected ? colors.blue : colors.muted} />
              <Text weight={selected ? "bold" : "medium"} style={[s.flex, s.label, selected && s.blue]}>{category}</Text>
            </Pressable>;
          })}
        </View>
      </>;
    case "Product":
      return <>
        {editing && select("category", "Category", categories)}
        {field("title", offer ? "Product name" : "Product or model name", { placeholder: "e.g. " + (offer ? "Everyday running shoes" : q.productExample) })}
        {field("brand", "Brand", { placeholder: "Optional" })}
        {photo}
        {offer ? description : <>
          {field("variant", q.variantLabel, { placeholder: q.variantExample })}
          {price("budget", "Budget per buyer")}
          {vehicle && select("fuel", "Fuel / power", car ? ["Petrol", "Diesel", "Electric", "Hybrid", "CNG"] : ["Petrol", "Electric"])}
          {car && select("transmission", "Transmission", ["Automatic", "Manual", "Either"])}
          {q.colour && field("color", "Preferred colour", { placeholder: "Optional" })}
          {vehicle && select("condition", "Condition", ["New", "Used", "Either"])}
          {field("spec", q.specLabel, { placeholder: q.specExample })}
        </>}
      </>;
    case "Offer terms":
      return <>
        {!editing && field("store", "Store name", { placeholder: "Enter now or use the map next" })}
        {select("offerType", "Offer type", offerTypes)}
        {price("original", "Original price per unit")}
        {price("split", "Price for one piece after split")}
        {editing?.locked ? <View style={s.info}>
          <Text weight="bold">{d.quantity} pieces · {d.owner} for you</Text>
          <Text style={s.body}>Other buyers have reserved pieces, so the quantities are locked.</Text>
        </View> : <>
          {count("quantity", "Total pieces in the offer")}
          {count("owner", "How many pieces do you need?")}
        </>}
        {date}
        {!editing?.locked && <View style={s.info}>
          <Text weight="medium" style={s.blue}>{Math.max(0, (+d.quantity - +d.owner) || 0)} pieces available for other buyers · Your share {money(+d.split * +d.owner || 0)}</Text>
        </View>}
      </>;
    case "Location":
      return <>
        <AdLocationField value={location} onChange={setLocation} areaLabel={offer ? "Store locality" : "Preferred seller locality"}
          store={d.store} meetingArea={d.meetingArea} onStoreChange={offer ? edit : undefined} />
        {offer && field("store", "Store name", { placeholder: "Shop, mall or outlet" })}
        {offer ? field("meetingArea", "Preferred meeting area", { placeholder: "Optional" }) : select("radius", "Search radius (km)", radiusOptions)}
      </>;
    case "Buying preferences":
      return <>
        {date}
        {count("buyers", "Target buyers")}
        {price("discount", "Target discount per buyer")}
        {select("flexible", "Buying preferences", ["Flexible", "Strict"])}
      </>;
    case "Description": return description;
    case "Review": return <Review {...props} />;
  }
}

const s = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  row: { flexDirection: "row", alignItems: "center", gap: 10 },
  field: { gap: 6 },
  label: { fontSize: 14 },
  box: { borderWidth: 1, borderColor: colors.line, borderRadius: 13, backgroundColor: colors.bg,
    minHeight: 48, paddingHorizontal: 13, paddingVertical: 10 },
  focus: { backgroundColor: colors.white, borderColor: colors.blue },
  input: { fontFamily: "medium", fontSize: 16, color: colors.ink, outlineWidth: 0 },
  long: { minHeight: 110, textAlignVertical: "top", lineHeight: 22 },
  question: { fontSize: 16 },
  categories: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  fullWidth: { flexBasis: "100%" },
  category: { flexDirection: "row", alignItems: "center", flexGrow: 1, flexBasis: "45%", minHeight: 57, borderRadius: 14,
    borderWidth: 1, borderColor: colors.line, gap: 8, paddingHorizontal: 10, paddingVertical: 9 },
  chosen: { borderColor: colors.blue, backgroundColor: colors.soft },
  blue: { color: colors.blue },
  panel: { borderRadius: 15, borderWidth: 1, borderColor: colors.line, paddingHorizontal: 13, paddingVertical: 4 },
  option: { minHeight: 46 },
  info: { borderRadius: 13, backgroundColor: colors.soft, padding: 14, gap: 7 },
  name: { fontSize: 19, letterSpacing: -0.5 },
  body: { fontSize: 15, lineHeight: 22 },
  fact: { paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  caption: { fontSize: 13, color: colors.muted },
  value: { fontSize: 14, textAlign: "right" },
});
