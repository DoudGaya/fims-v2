import type { ExportDocument } from "./export-model";
import { exportDisplay, documentCsv } from "./export-model";

const INK = "#142E3D",
  TEAL = "#0F766E";
export async function renderXlsx(
  document: ExportDocument,
  logo?: Uint8Array,
): Promise<Uint8Array> {
  const excel = await import("exceljs");
  const book = new (excel.default?.Workbook || excel.Workbook)();
  book.creator = "CCSA FIMS";
  book.created = new Date(document.generatedAt);
  book.modified = new Date(document.generatedAt);
  for (const [index, table] of document.tables.entries()) {
    const title = table.title.replace(/[*?:\\/\[\]]/g, " ").slice(0, 25);
    const sheet = book.addWorksheet(`${index + 1} ${title}`.slice(0, 31));
    const count = Math.max(table.columns.length, 3);
    sheet.mergeCells(1, 1, 1, count);
    sheet.getCell(1, 1).value = "CCSA FIMS";
    sheet.getCell(1, 1).font = {
      name: "Calibri",
      size: 20,
      bold: true,
      color: { argb: "FF0F766E" },
    };
    sheet.getRow(1).height = 34;
    sheet.mergeCells(2, 1, 2, count);
    sheet.getCell(2, 1).value = document.title;
    sheet.getCell(2, 1).font = {
      name: "Calibri",
      size: 15,
      bold: true,
      color: { argb: "FF142E3D" },
    };
    sheet.getRow(2).height = 28;
    const info = [
      `Generated: ${new Date(document.generatedAt).toLocaleString("en-GB", { timeZone: "Africa/Lagos" })} WAT`,
      ...document.scope,
      table.title,
      ...(table.notes || []),
    ];
    let rowIndex = 3;
    for (const line of info) {
      sheet.mergeCells(rowIndex, 1, rowIndex, count);
      const cell = sheet.getCell(rowIndex, 1);
      cell.value = line;
      cell.font = { name: "Calibri", size: 11, color: { argb: "FF516774" } };
      cell.alignment = { wrapText: true, vertical: "middle" };
      sheet.getRow(rowIndex).height = Math.max(
        22,
        Math.ceil(line.length / Math.max(45, count * 18)) * 16,
      );
      rowIndex++;
    }
    const header = rowIndex + 1;
    table.columns.forEach((column, i) => {
      const cell = sheet.getCell(header, i + 1);
      cell.value = column.label;
      cell.font = {
        name: "Calibri",
        bold: true,
        color: { argb: "FFFFFFFF" },
        size: 11,
      };
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF0F766E" },
      };
      cell.alignment = { wrapText: true, vertical: "middle" };
      sheet.getColumn(i + 1).width =
        column.kind === "number" || column.kind === "percent"
          ? 21
          : column.key === "email"
            ? 35
            : column.key === "id"
              ? 32
              : 29;
    });
    sheet.getRow(header).height = 34;
    table.rows.forEach((row, index) => {
      const output = sheet.getRow(header + index + 1);
      table.columns.forEach((column, i) => {
        const cell = output.getCell(i + 1),
          value = row[column.key] ?? null;
        cell.value =
          value === null && column.kind === "percent"
            ? "Not applicable"
            : (column.kind === "date" || column.kind === "boolean") &&
                value !== null
              ? exportDisplay(value, column)
              : value;
        cell.font = { name: "Calibri", size: 11, color: { argb: "FF142E3D" } };
        cell.alignment = { vertical: "top", wrapText: true };
        cell.numFmt =
          column.kind === "percent"
            ? table.numberFormats?.[column.key]?.[index] || "0.00%"
            : column.kind === "number"
              ? "#,##0.####"
              : "@";
        if (index % 2 === 1)
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFF3F7F8" },
          };
      });
      const longest = Math.max(
        1,
        ...table.columns.map((column) =>
          Math.ceil(
            String(row[column.key] ?? "").length /
              (column.key === "email" ? 32 : 26),
          ),
        ),
      );
      output.height = Math.max(23, longest * 16);
    });
    sheet.views = [{ state: "frozen", ySplit: header }];
    if (table.rows.length)
      sheet.autoFilter = {
        from: { row: header, column: 1 },
        to: { row: header + table.rows.length, column: table.columns.length },
      };
    sheet.pageSetup = {
      orientation: table.columns.length > 5 ? "landscape" : "portrait",
      paperSize: 9,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      printTitlesRow: `${header}:${header}`,
    };
    sheet.headerFooter.oddFooter = "&LCCSA FIMS&C&A&RPage &P of &N";
    if (logo && index === 0) {
      let text = "";
      for (let i = 0; i < logo.length; i += 8192)
        text += String.fromCharCode(...logo.subarray(i, i + 8192));
      const id = book.addImage({
        base64: `data:image/png;base64,${btoa(text)}`,
        extension: "png",
      });
      sheet.addImage(id, {
        tl: { col: Math.max(2, count - 1), row: 0 },
        ext: { width: 90, height: 28 },
      });
    }
  }
  // ExcelJS declares its result as ArrayBuffer but Node returns a Buffer.
  const output = (await book.xlsx.writeBuffer()) as unknown as
    Uint8Array | ArrayBuffer;
  return output instanceof ArrayBuffer
    ? new Uint8Array(output)
    : Uint8Array.from(output);
}

export async function renderPdf(
  document: ExportDocument,
  logo?: Uint8Array,
): Promise<Uint8Array> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const wide = document.tables.some((table) => table.columns.length > 5);
  const pdf = new jsPDF({
    orientation: wide ? "landscape" : "portrait",
    unit: "pt",
    format: "a4",
    compress: true,
  });
  pdf.setProperties({
    title: `CCSA FIMS - ${document.title}`,
    author: "CCSA, Cosmopolitan University Abuja",
    subject: "FIMS reporting records and measures",
  });
  const margin = 38,
    width = pdf.internal.pageSize.getWidth(),
    height = pdf.internal.pageSize.getHeight();
  let y = 98;
  const paragraph = (text: string, size = 9, color = "#516774") => {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(size);
    pdf.setTextColor(color);
    const lines = pdf.splitTextToSize(text, width - margin * 2);
    for (const line of lines) {
      if (y > height - 58) {
        pdf.addPage();
        y = 98;
      }
      pdf.text(line, margin, y);
      y += size + 5;
    }
  };
  paragraph(document.title, 16, INK);
  y += 4;
  document.scope.forEach((line) => paragraph(line));
  paragraph(
    `Generated: ${new Date(document.generatedAt).toLocaleString("en-GB", { timeZone: "Africa/Lagos" })} WAT`,
  );
  y += 12;
  for (const table of document.tables) {
    if (y > height - 150) {
      pdf.addPage();
      y = 98;
    }
    paragraph(table.title, 12, TEAL);
    (table.notes || []).forEach((note) => paragraph(note));
    y += 5;
    if (!table.rows.length) {
      paragraph("No matching records.");
      y += 16;
      continue;
    }
    autoTable(pdf, {
      startY: y,
      head: [table.columns.map((column) => column.label)],
      body: table.rows.map((row, index) =>
        table.columns.map((column) =>
          exportDisplay(
            row[column.key] ?? null,
            column,
            table.numberFormats?.[column.key]?.[index],
          ),
        ),
      ),
      margin: { left: margin, right: margin, top: 98, bottom: 46 },
      styles: {
        font: "helvetica",
        fontSize: 9,
        cellPadding: 7,
        textColor: INK,
        overflow: "linebreak",
        minCellWidth: 70,
      },
      headStyles: { fillColor: TEAL, textColor: "#FFFFFF", fontStyle: "bold" },
      alternateRowStyles: { fillColor: "#F3F7F8" },
      showHead: "everyPage",
      rowPageBreak: "avoid",
      horizontalPageBreak: true,
      horizontalPageBreakRepeat: 0,
    });
    y =
      (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable
        .finalY + 24;
  }
  const pages = pdf.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    pdf.setFillColor("#FFFFFF");
    pdf.rect(0, 0, width, 78, "F");
    if (logo) pdf.addImage(logo, "PNG", margin, 24, 85, 28);
    const x = logo ? margin + 100 : margin;
    pdf.setTextColor(TEAL);
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(18);
    pdf.text("CCSA FIMS", x, 38);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.5);
    pdf.setTextColor("#516774");
    pdf.text("Centre for Climate-Smart Agriculture", x, 53);
    pdf.text("Cosmopolitan University Abuja", x, 65);
    pdf.setDrawColor("#D8E3E9");
    pdf.line(margin, 80, width - margin, 80);
    pdf.line(margin, height - 35, width - margin, height - 35);
    pdf.setFontSize(8);
    pdf.setTextColor("#516774");
    pdf.text("CCSA FIMS  |  Africa/Lagos (WAT)", margin, height - 21);
    pdf.text(`Page ${page} of ${pages}`, width - margin, height - 21, {
      align: "right",
    });
  }
  return new Uint8Array(pdf.output("arraybuffer"));
}
export type ExportFormat = "csv" | "xlsx" | "pdf";
export async function renderExport(
  document: ExportDocument,
  format: ExportFormat,
  logo?: Uint8Array,
  recordsOnly = false,
) {
  if (format === "csv")
    return {
      bytes: new TextEncoder().encode(documentCsv(document, recordsOnly)),
      type: "text/csv;charset=utf-8",
    };
  if (format === "xlsx")
    return {
      bytes: await renderXlsx(document, logo),
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    };
  return { bytes: await renderPdf(document, logo), type: "application/pdf" };
}
