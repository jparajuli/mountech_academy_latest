import { PDFDocument, rgb, StandardFonts } from "pdf-lib";
import path from "path";
import fs from "fs";

export interface CertificateDetails {
  learnerName: string;
  courseTitle: string;
  instructorName: string;
  issuedAt: string;
  code: string;
  verifyUrl: string;
}

export async function generateCertificatePDF(details: CertificateDetails): Promise<Buffer> {
  // The standard PDF fonts cover Latin letters only
  const printable = (text: string) => text.normalize("NFC").replace(/[^\x20-\x7E\xA0-\xFF\u2013\u2014\u2018\u2019\u201C\u201D]/g, "").trim();
  const cleanName = printable(details.learnerName) || details.code;
  const cleanTitle = printable(details.courseTitle);
  const instructor = printable(details.instructorName);
  const dateStr = new Date(details.issuedAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });

  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([842, 595]);

  const fontHelveticaBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontHelvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontTimesRomanItalic = await pdfDoc.embedFont(StandardFonts.TimesRomanItalic);

  const drawCenteredText = (text: string, size: number, y: number, font: any, color = rgb(0.06, 0.12, 0.22)) => {
    const textWidth = font.widthOfTextAtSize(text, size);
    page.drawText(text, {
      x: (842 - textWidth) / 2,
      y: y,
      size: size,
      font: font,
      color: color
    });
  };

  // Outer border
  page.drawRectangle({
    x: 20,
    y: 20,
    width: 802,
    height: 555,
    borderColor: rgb(0.06, 0.09, 0.16),
    borderWidth: 2,
  });

  // Inner border
  page.drawRectangle({
    x: 26,
    y: 26,
    width: 790,
    height: 543,
    borderColor: rgb(0.79, 0.64, 0.25),
    borderWidth: 1,
  });

  // Corner geometric ornament brackets
  const outerLimits = [
    { x: 26, y: 26, dx: 15, dy: 15 },
    { x: 26, y: 569, dx: 15, dy: -15 },
    { x: 816, y: 26, dx: -15, dy: 15 },
    { x: 816, y: 569, dx: -15, dy: -15 }
  ];
  for (const box of outerLimits) {
    page.drawLine({
      start: { x: box.x, y: box.y },
      end: { x: box.x + box.dx, y: box.y },
      color: rgb(0.79, 0.64, 0.25),
      thickness: 1.5
    });
    page.drawLine({
      start: { x: box.x, y: box.y },
      end: { x: box.x, y: box.y + box.dy },
      color: rgb(0.79, 0.64, 0.25),
      thickness: 1.5
    });
  }

  // Logo embedment
  try {
    const logoPath = path.join(process.cwd(), "src", "assets", "images", "mountech_solution_logo.png");
    if (fs.existsSync(logoPath)) {
      const logoBytes = fs.readFileSync(logoPath);
      const logoImage = await pdfDoc.embedPng(logoBytes);
      const logoDims = logoImage.scaleToFit(140, 52);
      
      page.drawImage(logoImage, {
        x: (842 - logoDims.width) / 2,
        y: 495,
        width: logoDims.width,
        height: logoDims.height,
      });
    }
  } catch (logoErr) {
    console.warn("Could not embed image logo, falling back to typography header.", logoErr);
  }

  drawCenteredText("MOUNTECH ACADEMY", 15, 460, fontHelveticaBold, rgb(0.06, 0.09, 0.16));
  drawCenteredText("A TRAINING PLATFORM OF MOUNTECH SOLUTION", 8.5, 442, fontHelvetica, rgb(0.4, 0.45, 0.55));

  page.drawLine({
    start: { x: 340, y: 425 },
    end: { x: 502, y: 425 },
    color: rgb(0.79, 0.64, 0.25),
    thickness: 1
  });

  drawCenteredText("CERTIFICATE OF COMPLETION", 21, 385, fontHelveticaBold, rgb(0.74, 0.58, 0.20));
  drawCenteredText("This is presented to", 12, 345, fontTimesRomanItalic, rgb(0.35, 0.38, 0.45));

  const nameToDraw = cleanName.toUpperCase();
  drawCenteredText(nameToDraw, 26, 302, fontHelveticaBold, rgb(0.06, 0.09, 0.16));

  const nameWidth = fontHelveticaBold.widthOfTextAtSize(nameToDraw, 26);
  const underlinePadding = 25;
  page.drawLine({
    start: { x: (842 - nameWidth) / 2 - underlinePadding, y: 290 },
    end: { x: (842 + nameWidth) / 2 + underlinePadding, y: 290 },
    color: rgb(0.79, 0.64, 0.25),
    thickness: 1.5
  });

  drawCenteredText("for completing the course", 11.5, 258, fontTimesRomanItalic, rgb(0.35, 0.38, 0.45));
  drawCenteredText(cleanTitle, Math.min(16.5, (16.5 * 740) / fontHelveticaBold.widthOfTextAtSize(cleanTitle, 16.5)), 222, fontHelveticaBold, rgb(0.0, 0.44, 0.85));

  if (instructor) drawCenteredText(`Instructor: ${instructor}`, 10.5, 196, fontHelvetica, rgb(0.35, 0.38, 0.45));
  drawCenteredText(`Issued: ${dateStr}  |  Certificate code: ${details.code}`, 10, 175, fontHelvetica, rgb(0.40, 0.45, 0.55));

  // Seal badge
  const centerSealX = 421;
  const centerSealY = 118;
  page.drawRectangle({
    x: centerSealX - 16,
    y: centerSealY - 48,
    width: 12,
    height: 48,
    color: rgb(0.65, 0.10, 0.15),
  });
  page.drawRectangle({
    x: centerSealX + 4,
    y: centerSealY - 48,
    width: 12,
    height: 48,
    color: rgb(0.65, 0.10, 0.15),
  });
  page.drawCircle({
    x: centerSealX,
    y: centerSealY,
    size: 28,
    color: rgb(0.85, 0.67, 0.12),
  });
  page.drawCircle({
    x: centerSealX,
    y: centerSealY,
    size: 24,
    color: rgb(0.06, 0.09, 0.16),
  });
  page.drawCircle({
    x: centerSealX,
    y: centerSealY,
    size: 22,
    color: rgb(0.92, 0.76, 0.20),
  });
  const monogram = "M";
  page.drawText(monogram, {
    x: centerSealX - fontHelveticaBold.widthOfTextAtSize(monogram, 15) / 2,
    y: centerSealY - 5,
    size: 15,
    font: fontHelveticaBold,
    color: rgb(0.06, 0.09, 0.16)
  });
  drawCenteredText(`Check this certificate: ${details.verifyUrl}`, 9, 62, fontHelvetica, rgb(0.06, 0.09, 0.16));
  const authenticityText = "Questions about this certificate: aimldsn@gmail.com";
  drawCenteredText(authenticityText, 8, 48, fontHelvetica, rgb(0.45, 0.50, 0.60));

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}
