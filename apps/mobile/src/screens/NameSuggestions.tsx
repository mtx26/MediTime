import { doseIn, type Form, formIn } from "@meditime/client";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { queries } from "../client";
import { useFormat } from "../i18n";
import { Group, Label, Row, Value } from "../ui/Group";

/** What the reference list knows of a medicine picked by its name. */
export type Known = { name: string; dose: string; fmdCode: string | null; form?: Form };

/**
 * Under the name of a medicine being typed: the medicines of the reference list that match.
 * Picking one fills what it knows, and nothing forces to pick.
 */
export function NameSuggestions({ name, onPick }: { name: string; onPick: (known: Known) => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  // Offered only once the person types: the name that was there, or was just picked, is not a question.
  const [settled, setSettled] = useState(name);
  const [asked, setAsked] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setAsked(name), 250);
    return () => clearTimeout(timer);
  }, [name]);
  const asking = name !== settled && name.trim().length >= 2;
  const catalog = useQuery({ ...queries.catalog(asked), enabled: asking && asked.trim().length >= 2 });
  const found = asking ? (catalog.data ?? []).slice(0, 5) : [];
  if (!found.length) return null;
  return (
    <>
      <Label>{t("medicine_form.catalog")}</Label>
      <Group>
        {found.map((item) => {
          const dose = doseIn(item.dose);
          const picked = item.name ?? name;
          return <Row key={item.id} title={picked} text={[dose ? format.dose(Number(dose)) : item.dose, item.packaging].filter(Boolean).join(" · ")} right={<Value />} onPress={() => { setSettled(picked); onPick({ name: picked, dose, fmdCode: item.fmdCode, form: formIn(item.pharmaceuticalForm) }); }} />;
        })}
      </Group>
    </>
  );
}
