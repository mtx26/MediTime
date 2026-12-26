import { doseIn, type Known, knownOf } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { queries } from "../client";
import { useFormat } from "../i18n";
import { Group, Label, Row, Value } from "../ui/Group";

/**
 * Under the name and the dose of a medicine, while either is typed: the medicines of the reference list that match.
 * Picking one fills what it knows, and nothing forces to pick.
 */
export function NameSuggestions({ name, dose, onPick }: { name: string; dose: string; onPick: (known: Known) => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  // Offered only once the person types: the name that was there, or was just picked, is not a question.
  const [settled, setSettled] = useState({ name, dose });
  const [asked, setAsked] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setAsked(name), 250);
    return () => clearTimeout(timer);
  }, [name]);
  const asking = (name !== settled.name || dose !== settled.dose) && name.trim().length >= 2;
  // A dose being typed narrows the list; the one that was there says nothing of the name being typed.
  const typedDose = dose !== settled.dose ? dose.trim().replace(",", ".") : "";
  const catalog = useQuery({ ...queries.catalog(asked), enabled: asking && asked.trim().length >= 2 });
  const found = asking ? (catalog.data ?? []).filter((item) => !typedDose || doseIn(item.dose).startsWith(typedDose)).slice(0, 5) : [];
  if (!found.length) return null;
  return (
    <>
      <Label>{t("medicine_form.catalog")}</Label>
      <Group>
        {found.map((item) => {
          const itemDose = doseIn(item.dose);
          const picked = item.name ?? name;
          return <Row key={item.id} title={picked} text={[itemDose ? format.dose(Number(itemDose)) : item.dose, item.packaging].filter(Boolean).join(" · ")} right={<Value />} onPress={() => { setSettled({ name: picked, dose: itemDose || dose }); onPick(knownOf(item, name)); }} />;
        })}
      </Group>
    </>
  );
}
