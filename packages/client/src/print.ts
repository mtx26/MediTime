import { type Day } from "./days";
import type { Format, Translate } from "./format";
import { type Medicine, timesOfDay } from "./medicine";

/** Names are written by people: nothing of theirs is read as HTML. */
const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Medicines that are taken, and those that are not: these go last, when asked for. */
export function printedMedicines(medicines: Medicine[], format: Format) {
  const taken = (medicine: Medicine) => format.intakeLines(medicine.schedules, medicine.form).length > 0;
  return { taken: medicines.filter(taken), idle: medicines.filter((medicine) => !taken(medicine)) };
}

/** What a medicine's line says of its intakes: each moment, then one line for each schedule. */
export function printedIntakes(medicine: Medicine, format: Format) {
  return timesOfDay.flatMap((id) => {
    const lines = format.intakeLines(medicine.schedules.filter((schedule) => schedule.timeOfDay === id), medicine.form);
    return lines.length > 0 ? [{ id, lines }] : [];
  });
}

/**
 * The list of medicines as a page to turn into a PDF, where the system does it from HTML
 * (phones). It uses the fonts of the device, which has those of every language.
 */
export function medicinesDocument({ name, day, medicines, withIdle, language, t, format }: { name: string; day: Day; medicines: Medicine[]; withIdle: boolean; language: string; t: Translate; format: Format }) {
  const { taken, idle } = printedMedicines(medicines, format);
  const none = `<span class="muted">${escape(t("intakes.none"))}</span>`;
  const intakes = (medicine: Medicine) => {
    const moments = printedIntakes(medicine, format);
    if (moments.length === 0) return none;
    return moments.map(({ id, lines }) => `<div><strong>${escape(t(id))}</strong>${escape(t("intake_editor.colon") + lines[0])}${lines.slice(1).map((line) => `<div class="more">+ ${escape(line)}</div>`).join("")}</div>`).join("");
  };
  const table = (list: Medicine[]) => `<table><thead><tr><th style="width: 33%">${escape(t("medicine_list.medicine"))}</th><th style="width: 17%">${escape(t("medicine_form.dose"))}</th><th>${escape(t("medicine_list.intakes"))}</th></tr></thead><tbody>${
    list.map((medicine) => `<tr><td class="name">${escape(medicine.name)}</td><td>${escape(format.dose(medicine.doseMg))}</td><td>${intakes(medicine)}</td></tr>`).join("")
  }</tbody></table>`;
  return `<!DOCTYPE html><html lang="${escape(language)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(`${name} ${day}`)}</title><style>
@page { margin: 16mm; }
body { margin: 0; font: 11pt/1.4 -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif; color: #111; overflow-wrap: anywhere; }
h1 { margin: 0; font-size: 20pt; }
h2 { margin: 18pt 0 4pt; font-size: 13pt; }
.muted, .on, .notice { color: #555; }
.on { margin: 0 0 14pt; }
table { width: 100%; border-collapse: collapse; text-align: left; }
th { padding: 5pt 0; border-bottom: 1.5pt solid #111; font-size: 9pt; }
td { padding: 6pt 8pt 6pt 0; border-bottom: 0.5pt solid #999; vertical-align: top; }
tr { break-inside: avoid; }
.name { font-weight: 700; }
.more { padding-left: 12pt; }
.notice { margin-top: 18pt; padding-top: 6pt; border-top: 0.5pt solid #999; font-size: 9pt; }
</style></head><body><h1>${escape(name)}</h1><p class="on">${escape(t("print.on", { date: format.longDate(day) }))}</p>${
    taken.length > 0 ? table(taken) : `<p>${escape(t("intakes.none"))}</p>`
  }${withIdle && idle.length > 0 ? `<h2>${escape(t("print.idle"))}</h2>${table(idle)}` : ""}<p class="notice">${escape(t("print.notice"))}</p></body></html>`;
}
