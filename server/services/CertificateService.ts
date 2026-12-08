// The certificate PDF: A4 landscape, drawn with pdf-lib.
import { PDFDocument, PDFFont, PDFPage, PDFString, RGB, rgb, StandardFonts } from "pdf-lib";
import path from "path";
import fs from "fs";
import { certificateDate } from "../utils/certificateCode.js";

export interface CertificateDetails {
  learnerName: string;
  courseTitle: string;
  instructorName: string;
  issuedAt: string;
  code: string;
  verifyUrl: string;
}

const WIDTH = 842;
const HEIGHT = 595;
const NAVY = rgb(0.059, 0.173, 0.286);
const SKY = rgb(0.357, 0.769, 0.898);
const GREEN = rgb(0.102, 0.549, 0.271);
const GOLD = rgb(0.76, 0.6, 0.22);
const GREY = rgb(0.36, 0.41, 0.49);
const LINE = rgb(0.84, 0.87, 0.9);
const WHITE = rgb(1, 1, 1);

// Left panel, and the text column beside it
const PANEL = 236;
const LEFT = PANEL + 54;
const COLUMN = WIDTH - LEFT - 54;

// The standard PDF fonts cover Latin letters only
const printable = (text: string) =>
  text.normalize("NFC").replace(/[^\x20-\x7E\xA0-\xFF–—‘’“”]/g, "").trim();

const fit = (text: string, font: PDFFont, size: number, width: number) =>
  Math.min(size, (size * width) / font.widthOfTextAtSize(text, size));

function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (last && font.widthOfTextAtSize(`${last} ${word}`, size) <= width) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

// Small capitals with open spacing
function spaced(page: PDFPage, text: string, x: number, y: number, size: number, font: PDFFont, color: RGB, gap: number) {
  for (const letter of text) {
    page.drawText(letter, { x, y, size, font, color });
    x += font.widthOfTextAtSize(letter, size) + gap;
  }
}

// Peaks drawn from the bottom of the left panel. Points are measured from the page's lower left.
function peak(page: PDFPage, points: [number, number][], color: RGB) {
  const shape = points.map(([x, y], i) => `${i ? "L" : "M"} ${x} ${-y}`).join(" ");
  page.drawSvgPath(`${shape} Z`, { x: 0, y: 0, color, borderWidth: 0 });
}

export async function generateCertificatePDF(details: CertificateDetails): Promise<Buffer> {
  const name = printable(details.learnerName) || details.code;
  const title = printable(details.courseTitle);
  const instructor = printable(details.instructorName);
  const issued = certificateDate(details.issuedAt);

  const pdf = await PDFDocument.create();
  pdf.setTitle(`Certificate of completion: ${title}`);
  pdf.setAuthor("Mountech Academy");
  pdf.setSubject(`Certificate code ${details.code}`);
  const page = pdf.addPage([WIDTH, HEIGHT]);
  const sans = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const serif = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const italic = await pdf.embedFont(StandardFonts.TimesRomanItalic);

  // Left panel
  page.drawRectangle({ x: 0, y: 0, width: PANEL, height: HEIGHT, color: NAVY });
  page.drawRectangle({ x: PANEL, y: 0, width: 5, height: HEIGHT, color: GOLD });
  peak(page, [[0, 0], [0, 118], [58, 176], [90, 142], [140, 214], [236, 104], [236, 0]], rgb(0.1, 0.26, 0.4));
  peak(page, [[140, 214], [164, 186], [148, 190], [138, 176], [128, 188], [117, 181]], SKY);
  peak(page, [[0, 0], [0, 62], [46, 112], [104, 54], [162, 126], [236, 48], [236, 0]], rgb(0.09, 0.4, 0.31));

  // Logo on a white card
  page.drawRectangle({ x: 38, y: 430, width: 160, height: 120, color: WHITE });
  try {
    const bytes = fs.readFileSync(path.join(process.cwd(), "src", "assets", "images", "mountech_solution_logo.png"));
    const logo = await pdf.embedPng(bytes);
    const size = logo.scaleToFit(136, 96);
    page.drawImage(logo, { x: 118 - size.width / 2, y: 490 - size.height / 2, ...size });
  } catch (err) {
    console.warn("Certificate logo could not be read:", err);
  }
  page.drawText("Mountech Academy", { x: 38, y: 392, size: 17, font: bold, color: WHITE });
  page.drawText("Learn by building.", { x: 38, y: 368, size: 12, font: italic, color: SKY });
  page.drawText("Climb without limits.", { x: 38, y: 353, size: 12, font: italic, color: SKY });

  // Body
  spaced(page, "CERTIFICATE", LEFT, 495, 34, serif, NAVY, 3);
  spaced(page, "OF COMPLETION", LEFT, 470, 12, bold, GOLD, 4);
  page.drawText("This is to certify that", { x: LEFT, y: 416, size: 14, font: italic, color: GREY });
  const nameSize = fit(name, serif, 40, COLUMN);
  page.drawText(name, { x: LEFT, y: 370, size: nameSize, font: serif, color: NAVY });
  page.drawLine({ start: { x: LEFT, y: 354 }, end: { x: LEFT + COLUMN, y: 354 }, thickness: 1, color: GOLD });
  page.drawText("has successfully completed", { x: LEFT, y: 326, size: 14, font: italic, color: GREY });

  let titleSize = 23;
  while (titleSize > 14 && wrap(title, bold, titleSize, COLUMN).length > 2) titleSize -= 1;
  wrap(title, bold, titleSize, COLUMN).forEach((line, i) => {
    page.drawText(line, { x: LEFT, y: 292 - i * (titleSize + 7), size: fit(line, bold, titleSize, COLUMN), font: bold, color: GREEN });
  });

  // Facts along the bottom
  const fact = (label: string, value: string, x: number, width: number) => {
    page.drawLine({ start: { x, y: 168 }, end: { x: x + width, y: 168 }, thickness: 0.75, color: LINE });
    page.drawText(value, { x, y: 148, size: fit(value, bold, 12.5, width), font: bold, color: NAVY });
    spaced(page, label, x, 132, 7.5, sans, GREY, 1.2);
  };
  const third = (COLUMN - 32) / 3;
  fact("DATE ISSUED", issued, LEFT, third);
  if (instructor) fact("INSTRUCTOR", instructor, LEFT + third + 16, third);
  fact("CERTIFICATE CODE", details.code, LEFT + 2 * (third + 16), third);

  // How to check it, as a clickable link
  const url = details.verifyUrl;
  const urlSize = fit(url, bold, 10, COLUMN);
  page.drawText("Check that this certificate is genuine:", { x: LEFT, y: 82, size: 9.5, font: sans, color: GREY });
  page.drawText(url, { x: LEFT, y: 67, size: urlSize, font: bold, color: NAVY });
  page.node.addAnnot(
    pdf.context.register(
      pdf.context.obj({
        Type: "Annot",
        Subtype: "Link",
        Rect: [LEFT, 63, LEFT + bold.widthOfTextAtSize(url, urlSize), 78],
        Border: [0, 0, 0],
        A: { Type: "Action", S: "URI", URI: PDFString.of(url) },
      })
    )
  );
  page.drawText("A training platform of MounTech Solution  ·  aimldsn@gmail.com", { x: LEFT, y: 36, size: 8.5, font: sans, color: GREY });

  return Buffer.from(await pdf.save());
}
