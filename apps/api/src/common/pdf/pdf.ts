/**
 * A small, dependency-free PDF 1.4 writer for invoices, receipts and credit notes.
 *
 * It uses the two standard PDF fonts (Helvetica and Helvetica-Bold), so nothing has to be embedded.
 * Those fonts cover Latin text (WinAnsi); any other character is printed as "?". Documents are issued
 * in English, which is the legal language of the invoices.
 *
 * Coordinates are in points on an A4 page, measured from the TOP-LEFT corner (y grows downwards).
 */
export const A4 = { width: 595.28, height: 841.89 };

type Rgb = [number, number, number];

export interface TextOptions {
  size?: number;
  bold?: boolean;
  color?: Rgb;
  /** Align inside [x, x + width]. */
  align?: 'left' | 'right' | 'center';
  width?: number;
}

/* Helvetica AFM widths for ASCII 32-126 (per 1000 em). */
const REGULAR = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556,
  1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556,
  333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584,
];
const BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611,
  975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556,
  333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584,
];

/** Keeps printable Latin-1 characters; anything else (e.g. Sinhala) becomes "?". */
export function pdfSafe(text: string): string {
  return text
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');
}

export function textWidth(text: string, size: number, bold = false): number {
  const table = bold ? BOLD : REGULAR;
  let w = 0;
  for (const ch of pdfSafe(text)) {
    const c = ch.charCodeAt(0);
    w += c >= 32 && c <= 126 ? table[c - 32] : 556;
  }
  return (w * size) / 1000;
}

/** Breaks text into lines that fit `width`. */
export function wrap(text: string, width: number, size: number, bold = false): string[] {
  const lines: string[] = [];
  for (const para of pdfSafe(text).split(/\n/)) {
    let line = '';
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (textWidth(next, size, bold) <= width || !line) line = next;
      else {
        lines.push(line);
        line = word;
      }
    }
    lines.push(line);
  }
  return lines;
}

function escape(text: string): string {
  return pdfSafe(text).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

const n = (v: number) => (Math.round(v * 100) / 100).toString();
const rgb = (c: Rgb) => c.map((x) => n(x)).join(' ');

export class PdfDocument {
  private pages: string[][] = [];
  private current: string[] = [];

  constructor(private readonly info: { title: string; author: string }) {
    this.addPage();
  }

  addPage(): void {
    this.current = [];
    this.pages.push(this.current);
  }

  get pageCount(): number {
    return this.pages.length;
  }

  text(x: number, y: number, value: string, o: TextOptions = {}): void {
    const size = o.size ?? 10;
    const bold = !!o.bold;
    let left = x;
    if (o.width !== undefined && o.align && o.align !== 'left') {
      const w = textWidth(value, size, bold);
      left = o.align === 'right' ? x + o.width - w : x + (o.width - w) / 2;
    }
    const baseline = A4.height - y - size * 0.8;
    this.current.push(`BT /${bold ? 'F2' : 'F1'} ${n(size)} Tf ${rgb(o.color ?? [0.1, 0.12, 0.18])} rg ${n(left)} ${n(baseline)} Td (${escape(value)}) Tj ET`);
  }

  textOnPage(pageIndex: number, x: number, y: number, value: string, o: TextOptions = {}): void {
    const page = this.pages[pageIndex];
    if (!page) return;
    const current = this.current;
    this.current = page;
    this.text(x, y, value, o);
    this.current = current;
  }

  rect(x: number, y: number, w: number, h: number, fill: Rgb): void {
    this.current.push(`${rgb(fill)} rg ${n(x)} ${n(A4.height - y - h)} ${n(w)} ${n(h)} re f`);
  }

  line(x1: number, y1: number, x2: number, y2: number, color: Rgb = [0.85, 0.87, 0.9], width = 0.6): void {
    this.current.push(`${rgb(color)} RG ${n(width)} w ${n(x1)} ${n(A4.height - y1)} m ${n(x2)} ${n(A4.height - y2)} l S`);
  }

  lineOnPage(pageIndex: number, x1: number, y1: number, x2: number, y2: number, color: Rgb = [0.85, 0.87, 0.9], width = 0.6): void {
    const page = this.pages[pageIndex];
    if (!page) return;
    const current = this.current;
    this.current = page;
    this.line(x1, y1, x2, y2, color, width);
    this.current = current;
  }

  /** The finished file. */
  toBuffer(): Buffer {
    const objects: string[] = [];
    const add = (body: string) => {
      objects.push(body);
      return objects.length;
    };
    const catalog = add('');
    const pagesId = add('');
    const regular = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const bold = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const kids: number[] = [];
    for (const ops of this.pages) {
      const stream = ops.join('\n');
      const content = add(`<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`);
      kids.push(
        add(
          `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${n(A4.width)} ${n(A4.height)}] /Resources << /Font << /F1 ${regular} 0 R /F2 ${bold} 0 R >> >> /Contents ${content} 0 R >>`,
        ),
      );
    }
    objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
    objects[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
    const infoId = add(`<< /Title (${escape(this.info.title)}) /Author (${escape(this.info.author)}) /Producer (BOSSONE.LK) >>`);

    let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
    const offsets: number[] = [];
    objects.forEach((body, i) => {
      offsets.push(Buffer.byteLength(out, 'latin1'));
      out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    });
    const xref = Buffer.byteLength(out, 'latin1');
    out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (const o of offsets) out += `${String(o).padStart(10, '0')} 00000 n \n`;
    out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /Info ${infoId} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return Buffer.from(out, 'latin1');
  }
}
