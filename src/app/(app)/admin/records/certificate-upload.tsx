"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { isStaleDeploymentError, promptRefresh } from "@/components/stale-page";
import { FileUp, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";
import { attachCertificate } from "@/app/actions/records";
import type { TrainingRecord } from "@/lib/types";

const MAX = 5 * 1024 * 1024;

/**
 * Uploads the PDF straight from the browser to the private bucket (HR-only storage policy),
 * which avoids the hosting request-size limit; the server then checks the file and links it.
 */
export function CertificateUpload({ record, who }: { record: TrainingRecord; who: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, start] = useTransition();
  const [uploading, setUploading] = useState(false);
  const router = useRouter();

  const onFile = async (file: File | undefined) => {
    if (input.current) input.current.value = "";
    if (!file) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) return toast.error("Choose a PDF file.");
    if (file.size > MAX) return toast.error("The PDF must be 5 MB or smaller.");
    setUploading(true);
    try {
      const rand = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join("");
      const path = `${record.employee_id}/${record.id}-${rand}.pdf`;
      const supabase = createClient();
      const { error } = await supabase.storage.from("certificates").upload(path, file, { contentType: "application/pdf", upsert: false });
      if (error) {
        toast.error(`Upload failed: ${error.message}`);
        return;
      }
      start(async () => {
        try {
          const r = await attachCertificate(record.id, path);
          if (r.ok) {
            toast.success(r.message ?? "Certificate uploaded.");
            router.refresh();
          } else toast.error(r.error);
        } catch (e) {
          if (isStaleDeploymentError(e)) promptRefresh("stale");
          else toast.error("Saving the certificate failed. Check your connection and try again.");
        }
      });
    } catch (e) {
      if (isStaleDeploymentError(e)) promptRefresh("stale");
      else toast.error("Upload failed. Check your connection and try again.");
    } finally {
      setUploading(false);
    }
  };

  const pending = uploading || busy;
  return (
    <>
      <input ref={input} type="file" accept="application/pdf,.pdf" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => onFile(e.target.files?.[0])} />
      <Button size="icon-sm" variant="ghost" disabled={pending} aria-label={`${record.certificate_path ? "Replace" : "Upload"} certificate PDF for ${who}`} title={record.certificate_path ? "Replace certificate PDF" : "Upload certificate PDF"} onClick={() => input.current?.click()}>
        {pending ? <Loader2 className="animate-spin" /> : <FileUp />}
      </Button>
    </>
  );
}
