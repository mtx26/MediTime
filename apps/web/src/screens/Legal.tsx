import { type LegalBlock, type LegalName, legalTexts } from "@meditime/client";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Link, useParams } from "react-router-dom";
import { contactAddress } from "@/lib/contact";
import { useTakeOver } from "@/lib/page-meta";
import { PageHeader, Logo } from "@/shell/PageHeader";

export const Privacy = () => <Text name="privacy" sections={legalTexts.privacy} />;
export const Terms = () => <Text name="terms" sections={legalTexts.terms} />;

function Text({ name, sections }: { name: LegalName; sections: LegalBlock[][] }) {
  const { t } = useTranslation();
  const { lng } = useParams();
  useTakeOver();
  const show = (block: LegalBlock, at: string): ReactNode => {
    if (block === "contact") return <p><a className="font-semibold text-primary hover:underline" href={`mailto:${contactAddress}`}>{contactAddress}</a></p>;
    if ("title" in block) return <h3 className="mt-2 font-semibold text-foreground">{t(`${at}.${block.title}`)}</h3>;
    if ("text" in block) return <p className="whitespace-pre-line">{t(`${at}.${block.text}`)}</p>;
    return <ul className="list-disc space-y-1 pl-5">{block.list.map((item) => <li key={item}>{t(`${at}.${item}`)}</li>)}</ul>;
  };
  return (
    <div className="min-h-dvh">
      <header className="border-b bg-card"><div className="mx-auto flex h-16 max-w-4xl items-center px-4 sm:px-8"><Link to={`/${lng}/home`} className="rounded-md"><Logo /></Link></div></header>
      <main className="mx-auto flex max-w-4xl flex-col gap-5 px-4 py-6 sm:px-8 sm:py-8">
        <PageHeader title={t(`${name}.label`)} text={t(`${name}.last_update`)} back={{ to: `/${lng}/home`, label: t("home") }} />
        <div className="divide-y rounded-xl border bg-card px-5 shadow-xs">
          {sections.map((blocks, i) => (
            <details key={i} open={i === 0} className="group">
              <summary className="flex cursor-pointer list-none items-center gap-3 rounded py-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
                <h2 className="flex-1 font-bold">{t(`${name}.section${i + 1}.title`)}</h2><ChevronDown className="size-5 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              <div className="flex flex-col gap-3 pb-5 leading-relaxed text-muted-foreground">{blocks.map((block, n) => <div key={n}>{show(block, `${name}.section${i + 1}`)}</div>)}</div>
            </details>
          ))}
        </div>
      </main>
    </div>
  );
}
