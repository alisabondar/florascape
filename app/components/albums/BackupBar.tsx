"use client";

import { useRef, useState } from "react";
import { Download, Upload } from "lucide-react";
import { backupFileName, createBackup, isBackupKey, parseBackup } from "../../../lib/backup";
import { PROGRESS_EVENT } from "../progress/store";
import { ALBUMS_EVENT } from "./store";
import "./albums.css";

function savedKeys(): string[] {
  const keys: string[] = [];
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (key && isBackupKey(key)) keys.push(key);
  }
  return keys;
}

/** Download everything saved on this device to a file, or load it back (e.g. on a new phone). */
export default function BackupBar() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  function download() {
    const entries: Record<string, string> = {};
    for (const key of savedKeys()) {
      entries[key] = window.localStorage.getItem(key) ?? "null";
    }
    const backup = createBackup(entries);
    if (!Object.keys(backup.data).length) {
      setStatus({ tone: "error", text: "Nothing is saved on this device yet. Plan a garden first." });
      return;
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = backupFileName();
    link.click();
    URL.revokeObjectURL(url);
    setStatus({ tone: "ok", text: "Backup downloaded. Open it here on any device to bring your albums along." });
  }

  async function restore(file: File) {
    const parsed = parseBackup(await file.text());
    if (!parsed.ok) {
      setStatus({ tone: "error", text: parsed.error });
      return;
    }
    const existing = savedKeys();
    if (
      existing.length &&
      !window.confirm("Restoring replaces the albums, levels, and stamps saved on this device with the ones in the backup. Continue?")
    ) {
      return;
    }
    try {
      existing.forEach((key) => window.localStorage.removeItem(key));
      Object.entries(parsed.entries).forEach(([key, value]) => window.localStorage.setItem(key, value));
    } catch {
      setStatus({ tone: "error", text: "This browser wouldn't save the backup (storage may be full or turned off)." });
      return;
    }
    window.dispatchEvent(new Event(ALBUMS_EVENT));
    window.dispatchEvent(new Event(PROGRESS_EVENT));
    setStatus({ tone: "ok", text: "Backup restored. Your albums and levels are back." });
  }

  return (
    <div className="backup-bar no-print">
      <p>Albums and levels live in this browser only. Keep a backup or move them to another device.</p>
      <div className="backup-bar-actions">
        <button type="button" onClick={download}>
          <Download size={16} aria-hidden="true" /> Download backup
        </button>
        <button type="button" onClick={() => fileInput.current?.click()}>
          <Upload size={16} aria-hidden="true" /> Restore from file
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          hidden
          aria-label="Backup file to restore"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void restore(file);
          }}
        />
      </div>
      <p className={`backup-bar-status ${status?.tone ?? ""}`} role="status">
        {status?.text}
      </p>
    </div>
  );
}
