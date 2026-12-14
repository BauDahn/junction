/**
 * Favorites report for demo profiles, written in the browser from the fictional sample data.
 * A minimal PDF writer: A4 pages, the built-in Helvetica fonts, no dependencies.
 */
import { activeDemoProfile, demoEntity } from './index';

type Line = { text: string; size: number; bold?: boolean; blue?: boolean; gap?: number };

const PAGE = { width: 595, height: 842, margin: 56 };

/** PDF standard fonts use one byte per character (WinAnsi); map the few characters outside Latin-1. */
const toWinAnsi = (text: string) => text
  .replace(/€/g, '\x80').replace(/–/g, '\x96').replace(/—/g, '\x97').replace(/…/g, '\x85')
  .replace(/[^\x00-\xff]/g, '?');
const escape = (text: string) => toWinAnsi(text).replace(/[\\()]/g, '\\$&');

function wrap(text: string, size: number): string[] {
  const limit = Math.floor((PAGE.width - 2 * PAGE.margin) / (size * 0.52));
  const lines = [''];
  for (const word of text.split(' ')) {
    const current = lines[lines.length - 1];
    if (current && current.length + word.length + 1 > limit) lines.push(word);
    else lines[lines.length - 1] = current ? `${current} ${word}` : word;
  }
  return lines;
}

/** One page stream per company, continuing on a new page when the text does not fit. */
function layout(sections: Line[][]): string[] {
  const pages: string[] = [];
  for (const section of sections) {
    let body = '';
    let y = PAGE.height - PAGE.margin;
    for (const line of section) {
      y -= line.gap ?? 0;
      for (const text of wrap(line.text, line.size)) {
        if (y < PAGE.margin + 30) { pages.push(body); body = ''; y = PAGE.height - PAGE.margin; }
        y -= line.size * 1.45;
        body += `BT /F${line.bold ? 2 : 1} ${line.size} Tf ${line.blue ? '0 0.42 1' : '0.04 0.11 0.19'} rg ${PAGE.margin} ${y.toFixed(1)} Td (${escape(text)}) Tj ET\n`;
      }
    }
    pages.push(body);
  }
  return pages.map((body, index) => `${body}BT /F1 8 Tf 0.35 0.39 0.45 rg ${PAGE.margin} 30 Td (${escape(`calado · Demo con datos inventados, no son de Cala · Página ${index + 1} de ${pages.length}`)}) Tj ET`);
}

function write(pages: string[]): Uint8Array<ArrayBuffer> {
  // Objects 1-4 are the catalog, the page tree and the two fonts; then a page and its stream per page.
  const font = (name: string) => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] >>`,
    font('Helvetica'),
    font('Helvetica-Bold'),
    ...pages.flatMap((stream, i) => [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`,
      `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    ]),
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('')}`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Uint8Array.from(pdf, (char) => char.charCodeAt(0));
}

export function demoReportPdf(entityIds: string[]): Uint8Array<ArrayBuffer> {
  const profile = activeDemoProfile();
  const entities = entityIds.slice(0, 10).map(demoEntity).filter((item) => item !== null);
  const cover: Line[] = [
    { text: 'Informe de favoritos', size: 24, bold: true },
    { text: `Perfil: ${profile?.company ?? 'Demo'} · ${new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}`, size: 10 },
    { text: 'Todas las empresas y cifras de este informe son inventadas, para enseñar cómo funciona calado.', size: 10, blue: true, gap: 6 },
    { text: 'Resumen', size: 14, bold: true, gap: 18 },
    ...entities.map((item) => ({ text: `${item.name}${item.score !== undefined ? ` · afinidad ${item.score}` : ''}`, size: 11, gap: 4 })),
    { text: 'La afinidad pondera sector (30 %), etapa (20 %), región (15 %) y ticket (15 %). La actividad reciente y la cercanía en la red no existen en la demo.', size: 9, gap: 14 },
  ];
  const sheets = entities.map((item): Line[] => [
    { text: item.name, size: 20, bold: true },
    { text: `${item.type === 'investor' ? 'Inversor' : 'Startup'}${item.score !== undefined ? ` · Afinidad ${item.score} de 100` : ''}`, size: 10, blue: true },
    { text: item.description ?? '', size: 11, gap: 8 },
    { text: 'Datos clave', size: 13, bold: true, gap: 14 },
    ...item.facts.map((fact) => ({ text: `${fact.label}: ${fact.value}`, size: 10 })),
    ...(item.why_match.length ? [{ text: 'Por qué encaja', size: 13, bold: true, gap: 14 }, ...item.why_match.map((why) => ({ text: `· ${why.text}`, size: 10 }))] : []),
    ...(item.portfolio.length ? [{ text: 'Portafolio', size: 13, bold: true, gap: 14 }, ...item.portfolio.map((company) => ({ text: `· ${company.name}`, size: 10 }))] : []),
    { text: 'Próximos pasos (ejemplo, no generado por IA)', size: 13, bold: true, gap: 14 },
    { text: `1. Pide una reunión de 20 minutos con ${item.name} antes del evento.`, size: 10 },
    { text: `2. Lleva preparado cómo encajas en ${item.facts[0]?.value ?? 'su tesis'}.`, size: 10 },
    { text: '3. Después de la reunión, envía un resumen y la siguiente fecha.', size: 10 },
  ]);
  return write(layout([cover, ...sheets]));
}
