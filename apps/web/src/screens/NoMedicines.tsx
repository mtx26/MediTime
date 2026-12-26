import { Camera, Pencil, Pill, ScanLine } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Notice } from "@/shell/states";

/**
 * A calendar without any medicine: the three ways to add the first ones, for those who may.
 * `boxes` is the address of the list of medicines from the page shown; that list passes
 * `onAdd` instead, since it opens its own form.
 */
export function NoMedicines({ canEdit, boxes, onAdd }: { canEdit: boolean; boxes: string; onAdd?: (how: "new" | "scan") => void }) {
  const { t } = useTranslation();
  const add = (how: "new" | "scan", content: ReactNode, variant: "outline" | "secondary") => (onAdd
    ? <Button variant={variant} data-tour={how === "new" ? "add" : how} onClick={() => onAdd(how)}>{content}</Button>
    : <Button variant={variant} asChild><Link to={`${boxes}?add=${how}`}>{content}</Link></Button>);
  return (
    <Notice icon={Pill} title={t("medicine_list.empty_title")} actions={canEdit && <>
      {add("new", <><Pencil />{t("prescription.by_hand")}</>, "outline")}
      {add("scan", <><ScanLine />{t("scan.title")}</>, "secondary")}
      <Button asChild data-tour={onAdd && "prescription"}><Link to={`${boxes}/../prescription`} relative="path"><Camera />{t("prescription.import")}</Link></Button>
    </>}>
      {canEdit && t("prescription.start")}
    </Notice>
  );
}
