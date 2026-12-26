"use client";

import { Download } from "lucide-react";

import { Button } from "@/components/ui/button";

function csvCell(value: string | number) {
  const text = String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Downloads rows as a CSV file (opens in Excel / Google Sheets). The first row is the header. */
export function DownloadCsvButton({
  filename,
  rows,
  label = "Download CSV",
}: {
  filename: string;
  rows: (string | number)[][];
  label?: string;
}) {
  function download() {
    const csv = rows.map((row) => row.map(csvCell).join(",")).join("\n");
    // The BOM makes Excel read the file as UTF-8 (customer names, Khmer text).
    const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Button type="button" variant="outline" size="sm" onClick={download}>
      <Download className="h-4 w-4" aria-hidden="true" /> {label}
    </Button>
  );
}
