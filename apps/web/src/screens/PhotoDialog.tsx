import { useEffect, useState } from "react";
import Cropper, { type Area } from "react-easy-crop";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import { mutations, useAction } from "@/lib/client";
import { base64, shrink } from "@/lib/document";

/** Side of the stored picture: it is never shown larger than a quarter of this. */
const side = 512;

/** Chooses which part of the picture is kept, before it is sent. */
export function PhotoDialog({ file, onClose, onSaved }: { file: File; onClose: () => void; onSaved: () => Promise<void> }) {
  const { t } = useTranslation();
  const [url, setUrl] = useState<string>();
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  const [saving, setSaving] = useState(false);
  const send = useAction(mutations.setPhoto());
  useEffect(() => {
    const created = URL.createObjectURL(file);
    setUrl(created);
    return () => URL.revokeObjectURL(created);
  }, [file]);
  const refuse = () => { toast.error(t("preferences.photo_unreadable"), { id: "photo" }); onClose(); };
  const save = async () => {
    setSaving(true);
    const data = await shrink(file, side, area!).then(base64).catch(() => null);
    if (!data) return refuse();
    try { await send.mutateAsync(data); await onSaved(); } catch { setSaving(false); /* Already told by useAction. */ }
  };
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent aria-describedby={undefined}>
        <DialogHeader><DialogTitle>{t("preferences.frame_photo")}</DialogTitle></DialogHeader>
        <div className="relative h-72 overflow-hidden rounded-xl bg-neutral-950">
          {url && <Cropper image={url} crop={crop} zoom={zoom} aspect={1} cropShape="round" showGrid={false} onCropChange={setCrop} onZoomChange={setZoom} onCropComplete={(_, pixels) => setArea(pixels)} mediaProps={{ onError: refuse }} />}
        </div>
        <Slider aria-label={t("preferences.zoom")} min={1} max={3} step={0.05} value={[zoom]} onValueChange={([value]) => setZoom(value)} />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("cancel")}</Button>
          <Button disabled={!area || saving} onClick={() => void save()}>{t("calendar_week.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
