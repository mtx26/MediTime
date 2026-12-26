import { useQueryClient } from "@tanstack/react-query";
import { ImageUp, Search, SwitchCamera } from "lucide-react";
import { type ChangeEvent, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import { queries, useErrorText } from "@/lib/client";

export type CatalogItem = { id: number; name: string | null; dose: string | null; pharmaceuticalForm: string | null; fmdCode: string | null };
type State = { kind: "starting" | "looking" | "no_camera" | "nothing" } | { kind: "searching" | "unknown"; code: string } | { kind: "failed"; code: string; text: string };

/** The sizes asked of a camera, from the sharpest: the last one leaves the choice to the browser. */
const sizes = [{ width: { ideal: 1920 }, height: { ideal: 1080 } }, { width: { ideal: 1280 }, height: { ideal: 720 } }, {}];

/** Whether the whole picture is pink or purple: red and blue without their green, everywhere. */
function pinkAllOver(screen: HTMLVideoElement) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 24;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(screen, 0, 0, 24, 24);
  const { data } = context.getImageData(0, 0, 24, 24);
  let pink = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i] + data[i + 2] > 60 && data[i + 1] < 0.8 * Math.min(data[i], data[i + 2])) pink++;
  return pink > 0.9 * (data.length / 4);
}

/** Finds a medicine by the square code of its box, through the camera or on a photo. */
export function BoxScanner({ onFound, onSearch, onByHand }: { onFound: (item: CatalogItem) => void; onSearch: () => void; onByHand: (code: string) => void }) {
  const { t } = useTranslation();
  const errorText = useErrorText();
  const client = useQueryClient();
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<State>({ kind: "starting" });
  const [attempt, setAttempt] = useState(0);
  // A tablet may have several cameras at its back, and the one the browser gives first is not always the good one
  // (a depth or infrared one films in purple): the person can change, and the choice is kept on the device.
  const [camera, setCamera] = useState(() => localStorage.getItem("camera") ?? undefined);
  const [cameras, setCameras] = useState<string[]>([]);
  const current = useRef<string>(undefined);
  // Some browsers turn the colours of a camera wrong at one size and right at another: the picture comes out pink
  // all over. The scanner then asks for the next size by itself, and keeps for this device the one that worked.
  const [size, setSize] = useState(() => Math.min(sizes.length - 1, Number(localStorage.getItem("cameraSize")) || 0));

  const search = async (code: string) => {
    setState({ kind: "searching", code });
    try {
      const item = (await client.fetchQuery(queries.catalog(code))).find((found) => found.fmdCode === code);
      if (item) onFound(item);
      else setState({ kind: "unknown", code });
    } catch (error) { setState({ kind: "failed", code, text: errorText(error) }); }
  };
  const latest = useRef(search);
  useEffect(() => { latest.current = search; });

  useEffect(() => {
    let stream: MediaStream | undefined, stopped = false;
    const stop = () => { stopped = true; stream?.getTracks().forEach((track) => track.stop()); };
    const start = async () => {
      // Loaded here only: it weighs more than the rest of this screen.
      const [{ readBoxCode }] = await Promise.all([import("@/lib/box-code"), (async () => {
        const back = { video: { facingMode: { ideal: "environment" }, ...sizes[size] }, audio: false };
        // The chosen camera may be gone (another browser profile, a webcam unplugged): the usual one then.
        stream = await (camera ? navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: camera }, ...sizes[size] }, audio: false }).catch(() => navigator.mediaDevices.getUserMedia(back)) : navigator.mediaDevices.getUserMedia(back));
      })()]);
      current.current = stream!.getVideoTracks()[0]?.getSettings().deviceId;
      // Their names are only told once one of them is allowed.
      void navigator.mediaDevices.enumerateDevices().then((all) => { if (!stopped) setCameras(all.filter((device) => device.kind === "videoinput" && device.deviceId).map((device) => device.deviceId)); }, () => undefined);
      const screen = video.current;
      if (stopped || !screen) return stop();
      screen.srcObject = stream!;
      await screen.play();
      setState({ kind: "looking" });
      const canvas = document.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true })!;
      let pink = 0;
      while (!stopped) {
        // Half a second of a picture pink all over is not a pink room.
        if (size < sizes.length - 1 && pink >= 0 && screen.videoWidth > 0) {
          pink = pinkAllOver(screen) ? pink + 1 : -1;
          if (pink >= 4) { stop(); localStorage.setItem("cameraSize", String(size + 1)); setState({ kind: "starting" }); return setSize(size + 1); }
        }
        // Only what the frame shows, so that a neighbouring box is not read instead.
        const side = Math.round(Math.min(screen.videoWidth, screen.videoHeight) * 0.75);
        if (side > 0) {
          canvas.width = canvas.height = side;
          context.drawImage(screen, (screen.videoWidth - side) / 2, (screen.videoHeight - side) / 2, side, side, 0, 0, side, side);
          const code = await readBoxCode(context.getImageData(0, 0, side, side));
          if (code && !stopped) { stop(); return void latest.current(code); }
        }
        await new Promise((resolve) => setTimeout(resolve, 120));
      }
    };
    start().catch(() => { if (!stopped) { stop(); setState({ kind: "no_camera" }); } });
    return stop;
  }, [attempt, camera, size]);

  const fromPhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const code = await import("@/lib/box-code").then((m) => m.readBoxCode(file)).catch(() => null);
    if (code) void search(code);
    else setState({ kind: "nothing" });
  };
  const again = () => { setState({ kind: "starting" }); setAttempt(attempt + 1); };
  const other = () => {
    const next = cameras[(cameras.indexOf(current.current ?? "") + 1) % cameras.length];
    localStorage.setItem("camera", next);
    setState({ kind: "starting" });
    setCamera(next);
  };
  const filming = state.kind === "starting" || state.kind === "looking";
  return (
    <div className="flex flex-col gap-4">
      <DialogHeader><DialogTitle>{t("scan.title")}</DialogTitle></DialogHeader>
      {filming ? (
        <div className="relative aspect-square max-h-[55dvh] w-full overflow-hidden rounded-xl bg-neutral-950 sm:aspect-video">
          <video ref={video} muted playsInline className="size-full object-cover" />
          <div aria-hidden className="absolute inset-0 m-auto aspect-square h-[75%] rounded-2xl border-4 border-white/90 shadow-[0_0_0_999px_rgb(0_0_0/0.45)]" />
          {state.kind === "starting" && <Spinner className="absolute inset-0 m-auto size-7 text-white" />}
          {/* On the picture, where camera applications put it: it is the picture that it changes. */}
          {cameras.length > 1 && (
            <button type="button" onClick={other} aria-label={t("scan.other_camera")} title={t("scan.other_camera")} className="absolute right-3 bottom-3 grid size-12 place-items-center rounded-full bg-black/55 text-white backdrop-blur-sm outline-none transition-[background-color,transform] hover:bg-black/70 focus-visible:ring-[3px] focus-visible:ring-white/80 active:scale-95">
              <SwitchCamera className="size-6" aria-hidden />
            </button>
          )}
        </div>
      ) : (
        <div role="status" className="flex min-h-40 flex-col items-center justify-center gap-3 rounded-xl bg-slot px-5 py-8 text-center">
          {state.kind === "searching" ? <Spinner className="size-7 text-primary" /> : <p className="max-w-md leading-relaxed">{state.kind === "failed" ? state.text : t(`scan.${state.kind}`)}</p>}
          {state.kind === "unknown" && <Button onClick={() => onByHand(state.code)}>{t("scan.by_hand")}</Button>}
          {state.kind === "failed" && <Button onClick={() => void search(state.code)}>{t("retry")}</Button>}
          {(state.kind === "unknown" || state.kind === "nothing") && <Button variant="outline" onClick={again}>{t("scan.again")}</Button>}
        </div>
      )}
      <p className="text-center text-sm text-muted-foreground">{t("scan.where")}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button variant="secondary" onClick={onSearch}><Search />{t("scan.by_name")}</Button>
        <Button variant="outline" asChild>
          <label className="cursor-pointer focus-within:ring-[3px] focus-within:ring-ring/50"><ImageUp />{t("scan.photo")}<input type="file" accept="image/*" className="sr-only" onChange={(event) => void fromPhoto(event)} /></label>
        </Button>
      </div>
    </div>
  );
}
