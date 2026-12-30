import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import {
  formatBirthDateEs,
  getLifePathNumber,
  getZodiacSignFromBirthDate,
  type ZodiacProfile,
} from "@/lib/zodiac/zodiac-data";

export interface GenerateZodiacPdfInput {
  recipientName: string;
  birthDate: string; // YYYY-MM-DD
  forecastYear?: number;
  productTitle?: string;
  storeName?: string;
}

export interface GeneratedZodiacPdfResult {
  buffer: Buffer;
  fileName: string;
  profile: ZodiacProfile;
  forecastYear: number;
}

/**
 * Garantiza caracteres 100% compatibles con WinAnsi (estándar PDF StandardFonts)
 * conservando acentos y eñes del español.
 */
function safeWinAnsi(input: string): string {
  return input
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[—–]/g, "-")
    .replace(/…/g, "...")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "");
}

function wrapText(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number
): string[] {
  const clean = safeWinAnsi(text).replace(/\s+/g, " ").trim();
  if (!clean) return [];

  const words = clean.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawCenteredText(
  page: PDFPage,
  text: string,
  y: number,
  font: PDFFont,
  size: number,
  color: ReturnType<typeof rgb>
) {
  const clean = safeWinAnsi(text);
  const { width } = page.getSize();
  const textWidth = font.widthOfTextAtSize(clean, size);
  page.drawText(clean, {
    x: (width - textWidth) / 2,
    y,
    size,
    font,
    color,
  });
}

function sanitizeFileSlug(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
}

const LIFE_PATH_DESCRIPTIONS: Record<number, string> = {
  1: "Energía de liderazgo, independencia y nuevos comienzos. Este año potencia tu iniciativa personal.",
  2: "Energía de cooperación, diplomacia y alianzas valiosas. Tu sensibilidad abre puertas estratégicas.",
  3: "Energía de expresión, creatividad y expansión social. Comunicar tus ideas te traerá grandes frutos.",
  4: "Energía de estructura, disciplina y logros tangibles. Cada esfuerzo constante construye estabilidad.",
  5: "Energía de movimiento, libertad y oportunidades inesperadas. Adaptarte con inteligencia te hará crecer.",
  6: "Energía de armonía, hogar y prosperidad compartida. Cuidar tus vínculos potencia tu bienestar.",
  7: "Energía de sabiduría, intuición y claridad profunda. Confiar en tu criterio te guía al éxito.",
  8: "Energía de abundancia, gestión y metas ambiciosas. Gran potencial para consolidar ingresos.",
  9: "Energía de cierre luminoso, generosidad y visión elevada. Soltar lo viejo abre un ciclo superior.",
};

export async function generatePersonalizedZodiacPdf(
  input: GenerateZodiacPdfInput
): Promise<GeneratedZodiacPdfResult> {
  const profile = getZodiacSignFromBirthDate(input.birthDate);
  if (!profile) {
    throw new Error("Fecha de nacimiento inválida. Usa formato YYYY-MM-DD.");
  }

  const recipientName = input.recipientName.trim();
  const firstName = recipientName.split(/\s+/)[0] || recipientName;
  const forecastYear = input.forecastYear || new Date().getFullYear();
  const storeName = input.storeName || process.env.STORE_NAME || "MiTienda";
  const lifePath = getLifePathNumber(input.birthDate);
  const formattedBirthDate = formatBirthDateEs(input.birthDate);

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(
    safeWinAnsi(`Pronóstico Zodiacal ${forecastYear} - ${profile.name} - ${recipientName}`)
  );
  pdfDoc.setAuthor(safeWinAnsi(storeName));
  pdfDoc.setSubject(
    safeWinAnsi(`Guía astrológica personalizada mes por mes para ${recipientName}`)
  );

  const fontSerifBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);
  const fontSerifItalic = await pdfDoc.embedFont(StandardFonts.TimesRomanItalic);
  const fontSans = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontSansBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  // Paleta celestial elegante
  const midnight = rgb(0.06, 0.08, 0.17);
  const indigoDeep = rgb(0.14, 0.17, 0.36);
  const indigoAccent = rgb(0.31, 0.27, 0.85);
  const gold = rgb(0.85, 0.68, 0.31);
  const goldSoft = rgb(0.96, 0.91, 0.78);
  const creamBg = rgb(0.985, 0.982, 0.972);
  const cardBg = rgb(1, 1, 1);
  const inkDark = rgb(0.09, 0.11, 0.18);
  const inkMuted = rgb(0.35, 0.39, 0.48);
  const lineLight = rgb(0.87, 0.89, 0.93);
  const white = rgb(1, 1, 1);

  const A4: [number, number] = [595.28, 841.89];
  const totalPages = 8; // 1 portada + 1 perfil + 6 páginas (2 meses por página)

  // =========================================================================
  // PÁGINA 1: PORTADA PERSONALIZADA
  // =========================================================================
  const cover = pdfDoc.addPage(A4);
  const { width, height } = cover.getSize();

  cover.drawRectangle({ x: 0, y: 0, width, height, color: midnight });

  // Marco dorado doble
  cover.drawRectangle({
    x: 28,
    y: 28,
    width: width - 56,
    height: height - 56,
    borderColor: gold,
    borderWidth: 1.2,
  });
  cover.drawRectangle({
    x: 36,
    y: 36,
    width: width - 72,
    height: height - 72,
    borderColor: rgb(0.38, 0.35, 0.56),
    borderWidth: 0.6,
  });

  // Emblema celestial geométrico en la parte superior
  const cx = width / 2;
  const cy = height - 210;
  cover.drawCircle({
    x: cx,
    y: cy,
    size: 76,
    borderColor: gold,
    borderWidth: 1.3,
    color: rgb(0.09, 0.12, 0.24),
  });
  cover.drawCircle({
    x: cx,
    y: cy,
    size: 62,
    borderColor: rgb(0.45, 0.42, 0.72),
    borderWidth: 0.7,
  });
  cover.drawCircle({
    x: cx,
    y: cy,
    size: 46,
    borderColor: gold,
    borderWidth: 0.6,
  });

  // Pequeños puntos estelares decorativos
  const starCoords = [
    [95, 740, 2.2],
    [130, 680, 1.4],
    [490, 745, 2.0],
    [460, 670, 1.5],
    [110, 520, 1.6],
    [485, 540, 1.8],
    [85, 190, 1.5],
    [510, 210, 2.0],
    [160, 760, 1.3],
    [435, 768, 1.3],
  ];
  for (const [sx, sy, sr] of starCoords) {
    cover.drawCircle({ x: sx, y: sy, size: sr, color: goldSoft });
  }

  drawCenteredText(
    cover,
    `${storeName.toUpperCase()}  ·  EDICIÓN PERSONALIZADA ${forecastYear}`,
    height - 84,
    fontSansBold,
    9.5,
    gold
  );

  drawCenteredText(
    cover,
    profile.name.toUpperCase(),
    cy - 6,
    fontSerifBold,
    18,
    goldSoft
  );
  drawCenteredText(
    cover,
    profile.element.toUpperCase(),
    cy - 22,
    fontSansBold,
    8.5,
    gold
  );

  drawCenteredText(
    cover,
    "Descubre lo que dice tu",
    height - 340,
    fontSerifItalic,
    20,
    goldSoft
  );
  drawCenteredText(
    cover,
    "Signo Zodiacal",
    height - 382,
    fontSerifBold,
    38,
    white
  );
  drawCenteredText(
    cover,
    `Pronóstico Mes por Mes · ${forecastYear}`,
    height - 414,
    fontSansBold,
    12.5,
    gold
  );

  // Tarjeta central con los datos del comprador
  const boxW = width - 120;
  const boxH = 168;
  const boxX = 60;
  const boxY = 215;

  cover.drawRectangle({
    x: boxX,
    y: boxY,
    width: boxW,
    height: boxH,
    color: rgb(0.1, 0.13, 0.27),
    borderColor: gold,
    borderWidth: 1,
  });

  drawCenteredText(
    cover,
    "PREPARADO EXCLUSIVAMENTE PARA",
    boxY + boxH - 30,
    fontSansBold,
    9,
    gold
  );

  const nameLines = wrapText(recipientName, fontSerifBold, 24, boxW - 40);
  let nameY = boxY + boxH - 64;
  for (const nl of nameLines.slice(0, 2)) {
    drawCenteredText(cover, nl, nameY, fontSerifBold, 24, white);
    nameY -= 26;
  }

  cover.drawLine({
    start: { x: boxX + 55, y: boxY + 74 },
    end: { x: boxX + boxW - 55, y: boxY + 74 },
    color: rgb(0.32, 0.36, 0.56),
    thickness: 0.8,
  });

  drawCenteredText(
    cover,
    `Signo: ${profile.name} (${profile.dateRange})`,
    boxY + 52,
    fontSansBold,
    11,
    goldSoft
  );
  drawCenteredText(
    cover,
    `Fecha de nacimiento: ${formattedBirthDate}`,
    boxY + 33,
    fontSans,
    10,
    rgb(0.82, 0.85, 0.93)
  );
  drawCenteredText(
    cover,
    `Elemento: ${profile.element}  ·  Regente: ${profile.ruler}  ·  Número Personal: ${lifePath}`,
    boxY + 16,
    fontSans,
    9.5,
    gold
  );

  // Mantra en pie de portada
  const mantraLines = wrapText(`"${profile.mantra}"`, fontSerifItalic, 12.5, width - 140);
  let mantraY = 148;
  for (const ml of mantraLines) {
    drawCenteredText(cover, ml, mantraY, fontSerifItalic, 12.5, goldSoft);
    mantraY -= 18;
  }

  drawCenteredText(
    cover,
    `Guía anual completa de Enero a Diciembre ${forecastYear}`,
    64,
    fontSans,
    9,
    rgb(0.65, 0.69, 0.82)
  );

  // Helper de encabezado/pie para páginas interiores
  const drawInteriorChrome = (page: PDFPage, subtitle: string, pageNum: number) => {
    const pSize = page.getSize();
    page.drawRectangle({ x: 0, y: 0, width: pSize.width, height: pSize.height, color: creamBg });

    // Barra superior
    page.drawRectangle({
      x: 0,
      y: pSize.height - 54,
      width: pSize.width,
      height: 54,
      color: midnight,
    });
    page.drawLine({
      start: { x: 0, y: pSize.height - 54 },
      end: { x: pSize.width, y: pSize.height - 54 },
      color: gold,
      thickness: 2,
    });

    page.drawText(safeWinAnsi(`${profile.name.toUpperCase()}  ·  ${forecastYear}`), {
      x: 42,
      y: pSize.height - 34,
      size: 11,
      font: fontSansBold,
      color: gold,
    });
    const subClean = safeWinAnsi(subtitle);
    const subW = fontSans.widthOfTextAtSize(subClean, 9.5);
    page.drawText(subClean, {
      x: pSize.width - 42 - subW,
      y: pSize.height - 33,
      size: 9.5,
      font: fontSans,
      color: goldSoft,
    });

    // Pie de página
    page.drawLine({
      start: { x: 42, y: 42 },
      end: { x: pSize.width - 42, y: 42 },
      color: lineLight,
      thickness: 0.8,
    });
    page.drawText(
      safeWinAnsi(`Preparado para ${recipientName}  ·  ${storeName}`),
      {
        x: 42,
        y: 26,
        size: 8.5,
        font: fontSans,
        color: inkMuted,
      }
    );
    const pageText = `Página ${pageNum} de ${totalPages}`;
    const pTextW = fontSansBold.widthOfTextAtSize(safeWinAnsi(pageText), 8.5);
    page.drawText(safeWinAnsi(pageText), {
      x: pSize.width - 42 - pTextW,
      y: 26,
      size: 8.5,
      font: fontSansBold,
      color: indigoDeep,
    });
  };

  // =========================================================================
  // PÁGINA 2: PERFIL ASTRAL PERSONALIZADO Y VISIÓN DEL AÑO
  // =========================================================================
  const profilePage = pdfDoc.addPage(A4);
  drawInteriorChrome(profilePage, "Perfil Astral y Visión Anual", 2);

  let y = height - 96;
  profilePage.drawText(safeWinAnsi(`Hola, ${firstName}`), {
    x: 42,
    y,
    size: 24,
    font: fontSerifBold,
    color: indigoDeep,
  });
  y -= 24;
  profilePage.drawText(
    safeWinAnsi(
      `Tu mapa astrológico personalizado para el año ${forecastYear} (${profile.name})`
    ),
    {
      x: 42,
      y,
      size: 11,
      font: fontSansBold,
      color: indigoAccent,
    }
  );
  y -= 28;

  const introText = `Naciste el ${formattedBirthDate}, bajo la influencia de ${profile.name} (${profile.dateRange}), un signo de ${profile.element} regido por ${profile.ruler}. Esta guía ha sido preparada exclusivamente para ti con el objetivo de acompañarte en cada mes de ${forecastYear}, dándote claridad en el amor, el trabajo, tus finanzas y tus decisiones más importantes.`;
  for (const line of wrapText(introText, fontSans, 10.5, width - 84)) {
    profilePage.drawText(line, { x: 42, y, size: 10.5, font: fontSans, color: inkDark });
    y -= 16;
  }

  y -= 14;
  // Cuadrícula de 4 tarjetas de identidad astral
  const gridGap = 14;
  const colW = (width - 84 - gridGap) / 2;
  const miniCardH = 74;
  const infoCards = [
    { label: "ELEMENTO Y REGENTE", value: `${profile.element} · Regido por ${profile.ruler}` },
    { label: "RASGOS DISTINTIVOS", value: profile.traits.join("  ·  ") },
    { label: "COLORES DE PODER", value: profile.luckyColors },
    { label: "NÚMEROS AFINES", value: `${profile.luckyNumbers}  (Personal: ${lifePath})` },
  ];

  infoCards.forEach((card, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 42 + col * (colW + gridGap);
    const cyCard = y - miniCardH - row * (miniCardH + 12);

    profilePage.drawRectangle({
      x,
      y: cyCard,
      width: colW,
      height: miniCardH,
      color: cardBg,
      borderColor: lineLight,
      borderWidth: 1,
    });
    profilePage.drawRectangle({
      x,
      y: cyCard + miniCardH - 4,
      width: colW,
      height: 4,
      color: col === 0 ? indigoAccent : gold,
    });

    profilePage.drawText(safeWinAnsi(card.label), {
      x: x + 14,
      y: cyCard + miniCardH - 24,
      size: 8.5,
      font: fontSansBold,
      color: inkMuted,
    });

    const valLines = wrapText(card.value, fontSansBold, 11, colW - 28);
    let vy = cyCard + miniCardH - 44;
    for (const vl of valLines.slice(0, 2)) {
      profilePage.drawText(vl, {
        x: x + 14,
        y: vy,
        size: 11,
        font: fontSansBold,
        color: inkDark,
      });
      vy -= 15;
    }
  });

  y -= miniCardH * 2 + 38;

  // Bloque Visión General del Año
  profilePage.drawRectangle({
    x: 42,
    y: y - 122,
    width: width - 84,
    height: 122,
    color: cardBg,
    borderColor: lineLight,
    borderWidth: 1,
  });
  profilePage.drawRectangle({
    x: 42,
    y: y - 122,
    width: 5,
    height: 122,
    color: indigoAccent,
  });

  profilePage.drawText(safeWinAnsi(`VISIÓN GENERAL DE ${forecastYear} PARA ${profile.name.toUpperCase()}`), {
    x: 58,
    y: y - 24,
    size: 10,
    font: fontSansBold,
    color: indigoAccent,
  });

  let oy = y - 46;
  for (const line of wrapText(profile.yearlyOverview, fontSans, 10.5, width - 116)) {
    profilePage.drawText(line, { x: 58, y: oy, size: 10.5, font: fontSans, color: inkDark });
    oy -= 16;
  }

  y -= 142;

  // Bloque Sendero Personal (Numerología de fecha de nacimiento)
  profilePage.drawRectangle({
    x: 42,
    y: y - 102,
    width: width - 84,
    height: 102,
    color: rgb(0.95, 0.96, 1),
    borderColor: rgb(0.81, 0.84, 0.97),
    borderWidth: 1,
  });
  profilePage.drawText(
    safeWinAnsi(`TU NÚMERO PERSONAL DE NACIMIENTO: ${lifePath}`),
    {
      x: 58,
      y: y - 24,
      size: 10,
      font: fontSansBold,
      color: indigoDeep,
    }
  );
  let ly = y - 45;
  const lpText = `${LIFE_PATH_DESCRIPTIONS[lifePath] || LIFE_PATH_DESCRIPTIONS[7]} Combinado con la esencia de ${profile.name}, te brinda una brújula única durante los 12 meses de ${forecastYear}.`;
  for (const line of wrapText(lpText, fontSans, 10, width - 116)) {
    profilePage.drawText(line, { x: 58, y: ly, size: 10, font: fontSans, color: inkDark });
    ly -= 15;
  }

  y -= 124;

  // Bloque Mantra del Año
  profilePage.drawRectangle({
    x: 42,
    y: y - 72,
    width: width - 84,
    height: 72,
    color: midnight,
    borderColor: gold,
    borderWidth: 1,
  });
  drawCenteredText(
    profilePage,
    `MANTRA PERSONAL PARA ${firstName.toUpperCase()}`,
    y - 22,
    fontSansBold,
    8.5,
    gold
  );
  const pMantraLines = wrapText(`"${profile.mantra}"`, fontSerifItalic, 12, width - 120);
  let pmy = y - 44;
  for (const line of pMantraLines.slice(0, 2)) {
    drawCenteredText(profilePage, line, pmy, fontSerifItalic, 12, white);
    pmy -= 15;
  }

  // =========================================================================
  // PÁGINAS 3 A 8: PRONÓSTICO MES POR MES (2 MESES POR PÁGINA)
  // =========================================================================
  for (let i = 0; i < 12; i += 2) {
    const pageNum = 3 + i / 2;
    const monthA = profile.months[i];
    const monthB = profile.months[i + 1];
    const page = pdfDoc.addPage(A4);

    drawInteriorChrome(
      page,
      `${monthA.month} y ${monthB.month} ${forecastYear}`,
      pageNum
    );

    const drawMonthCard = (
      monthData: ZodiacProfile["months"][number],
      monthIndex: number,
      topY: number
    ) => {
      const cardH = 336;
      const cardX = 42;
      const cardW = width - 84;
      const bottomY = topY - cardH;

      // Fondo tarjeta
      page.drawRectangle({
        x: cardX,
        y: bottomY,
        width: cardW,
        height: cardH,
        color: cardBg,
        borderColor: lineLight,
        borderWidth: 1,
      });

      // Cabecera del mes
      const headerH = 44;
      page.drawRectangle({
        x: cardX,
        y: topY - headerH,
        width: cardW,
        height: headerH,
        color: indigoDeep,
      });
      page.drawRectangle({
        x: cardX,
        y: topY - headerH,
        width: 6,
        height: headerH,
        color: gold,
      });

      page.drawText(
        safeWinAnsi(
          `${String(monthIndex + 1).padStart(2, "0")}  ·  ${monthData.month.toUpperCase()} ${forecastYear}`
        ),
        {
          x: cardX + 18,
          y: topY - 19,
          size: 11.5,
          font: fontSansBold,
          color: goldSoft,
        }
      );
      page.drawText(safeWinAnsi(monthData.focus), {
        x: cardX + 18,
        y: topY - 35,
        size: 9.5,
        font: fontSerifItalic,
        color: white,
      });

      let cursorY = topY - headerH - 22;
      const textMaxW = cardW - 36;

      const drawSection = (
        title: string,
        body: string,
        accentColor: ReturnType<typeof rgb>
      ) => {
        page.drawRectangle({
          x: cardX + 18,
          y: cursorY - 1,
          width: 3,
          height: 11,
          color: accentColor,
        });
        page.drawText(safeWinAnsi(title), {
          x: cardX + 27,
          y: cursorY,
          size: 9,
          font: fontSansBold,
          color: accentColor,
        });
        cursorY -= 15;

        const lines = wrapText(body, fontSans, 9.5, textMaxW);
        for (const line of lines.slice(0, 4)) {
          page.drawText(line, {
            x: cardX + 18,
            y: cursorY,
            size: 9.5,
            font: fontSans,
            color: inkDark,
          });
          cursorY -= 13.5;
        }
        cursorY -= 10;
      };

      drawSection("AMOR Y RELACIONES", monthData.love, rgb(0.75, 0.22, 0.45));
      drawSection("TRABAJO, DINERO Y PROYECTOS", monthData.work, indigoAccent);
      drawSection("ENERGÍA Y CONSEJO CLAVE", monthData.advice, rgb(0.05, 0.55, 0.42));
    };

    drawMonthCard(monthA, i, height - 74);
    drawMonthCard(monthB, i + 1, height - 428);
  }

  const pdfBytes = await pdfDoc.save();
  const buffer = Buffer.from(pdfBytes);

  const safeSign = sanitizeFileSlug(profile.name);
  const safePerson = sanitizeFileSlug(recipientName) || "Personalizado";
  const fileName = `Pronostico_${forecastYear}_${safeSign}_${safePerson}.pdf`;

  return {
    buffer,
    fileName,
    profile,
    forecastYear,
  };
}
