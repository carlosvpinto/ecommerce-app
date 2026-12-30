import nodemailer from "nodemailer";
import { formatUsd, formatVes } from "@/lib/format";

export interface OrderEmailItem {
  name: string;
  quantity: number;
  unitPrice: number;
  isDigital?: boolean;
  digitalFileUrl?: string | null;
  digitalFileName?: string | null;
}

export interface ShippingAddressSnapshot {
  name?: string | null;
  phone?: string | null;
  state?: string | null;
  city?: string | null;
  address?: string | null;
  notes?: string | null;
}

export interface SendOrderEmailsInput {
  orderId: string;
  customerName: string;
  customerEmail: string;
  paymentMethod: "MERCANTIL_PM" | "STRIPE";
  reference: string;
  totalUsd: number;
  totalVes?: number | null;
  exchangeRate?: number | null;
  items: OrderEmailItem[];
  shipping?: ShippingAddressSnapshot;
}

export interface SendOrderActivityEmailInput {
  orderId: string;
  customerName: string;
  customerEmail: string;
  orderStatus: string;
  shippingStatus: string;
  carrier?: string | null;
  trackingNumber?: string | null;
  activityNote?: string | null;
  shipping?: ShippingAddressSnapshot;
  items: { name: string; quantity: number }[];
}

const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST || "smtp.gmail.com",
  port: Number(process.env.EMAIL_PORT || 465),
  secure: Number(process.env.EMAIL_PORT || 465) === 465,
  connectionTimeout: 8000,
  greetingTimeout: 8000,
  socketTimeout: 15000,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

interface MailAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
}

function isEmailConfigured(): boolean {
  if (process.env.BREVO_API_KEY) return true;
  if (process.env.RESEND_API_KEY) return true;
  return Boolean(process.env.EMAIL_USER && process.env.EMAIL_PASS);
}

async function deliverEmail(params: {
  to: string;
  subject: string;
  html: string;
  attachments?: MailAttachment[];
}): Promise<void> {
  const storeName = process.env.STORE_NAME || "MiTienda";
  const brevoApiKey = process.env.BREVO_API_KEY?.trim();

  // 1. Brevo HTTP API (puerto 443 - funciona en Render Free sin necesitar dominio propio)
  if (brevoApiKey) {
    const senderEmail =
      process.env.BREVO_SENDER_EMAIL?.trim() ||
      process.env.EMAIL_USER?.trim() ||
      "";
    if (!senderEmail) {
      throw new Error(
        "Falta BREVO_SENDER_EMAIL o EMAIL_USER para enviar con Brevo."
      );
    }

    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": brevoApiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        sender: { name: storeName, email: senderEmail },
        to: [{ email: params.to }],
        subject: params.subject,
        htmlContent: params.html,
        ...(params.attachments && params.attachments.length > 0
          ? {
              attachment: params.attachments.map((att) => ({
                name: att.filename,
                content: att.content.toString("base64"),
              })),
            }
          : {}),
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`Brevo HTTP ${res.status}: ${errBody}`);
    }
    return;
  }

  // 2. Resend HTTP API (puerto 443 - funciona en Render Free)
  const resendApiKey = process.env.RESEND_API_KEY?.trim();

  if (resendApiKey) {
    const fromAddr =
      process.env.RESEND_FROM_EMAIL?.trim() || "onboarding@resend.dev";
    const fromHeader = fromAddr.includes("<")
      ? fromAddr
      : `${storeName} <${fromAddr}>`;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromHeader,
        to: [params.to],
        subject: params.subject,
        html: params.html,
        ...(params.attachments && params.attachments.length > 0
          ? {
              attachments: params.attachments.map((att) => ({
                filename: att.filename,
                content: att.content.toString("base64"),
              })),
            }
          : {}),
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => "");
      throw new Error(`Resend HTTP ${res.status}: ${errBody}`);
    }
    return;
  }

  const fromEmail = process.env.EMAIL_USER;
  if (!fromEmail || !process.env.EMAIL_PASS) {
    throw new Error("Configuración de correo incompleta (RESEND_API_KEY o EMAIL_USER/EMAIL_PASS).");
  }

  await transporter.sendMail({
    from: `"${storeName}" <${fromEmail}>`,
    to: params.to,
    subject: params.subject,
    html: params.html,
    attachments: params.attachments,
  });
}

const SHIPPING_STATUS_COPY: Record<
  string,
  { title: string; badge: string; color: string; description: string }
> = {
  PENDING: {
    title: "Tu pedido está en cola para despacho",
    badge: "Por preparar",
    color: "#d97706",
    description: "Hemos registrado tu pedido y pronto comenzaremos a prepararlo.",
  },
  PREPARING: {
    title: "¡Estamos preparando tu pedido!",
    badge: "Preparando paquete",
    color: "#4f46e5",
    description: "Nuestro equipo está empacando tus productos para el despacho.",
  },
  SHIPPED: {
    title: "¡Tu pedido va en camino!",
    badge: "Enviado",
    color: "#2563eb",
    description: "Tu paquete ya fue despachado hacia la dirección indicada.",
  },
  DELIVERED: {
    title: "¡Tu pedido fue entregado!",
    badge: "Entregado",
    color: "#059669",
    description: "Confirmamos que tu orden ha sido entregada. ¡Gracias por tu compra!",
  },
  CANCELLED: {
    title: "Actualización sobre el envío de tu pedido",
    badge: "Cancelado",
    color: "#dc2626",
    description: "El envío de esta orden ha sido cancelado.",
  },
};

function buildItemsRows(items: OrderEmailItem[]) {
  return items
    .map(
      (item) => `
      <tr>
        <td style="padding:8px 0;border-bottom:1px solid #e2e8f0;color:#0f172a;">
          ${item.name}
        </td>
        <td style="padding:8px 0;border-bottom:1px solid #e2e8f0;text-align:center;color:#475569;">
          ${item.quantity}
        </td>
        <td style="padding:8px 0;border-bottom:1px solid #e2e8f0;text-align:right;color:#0f172a;font-weight:600;">
          ${formatUsd(item.unitPrice * item.quantity)}
        </td>
      </tr>`
    )
    .join("");
}

function buildShippingBlock(shipping?: ShippingAddressSnapshot) {
  if (!shipping?.address) return "";
  return `
    <div style="margin-top:16px;padding:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;color:#334155;">
      <p style="margin:0 0 6px;font-weight:700;color:#0f172a;">Datos de envío:</p>
      ${shipping.name ? `<p style="margin:2px 0;"><strong>Recibe:</strong> ${shipping.name}</p>` : ""}
      ${shipping.phone ? `<p style="margin:2px 0;"><strong>Teléfono:</strong> ${shipping.phone}</p>` : ""}
      <p style="margin:2px 0;"><strong>Destino:</strong> ${[shipping.city, shipping.state].filter(Boolean).join(", ")}</p>
      <p style="margin:2px 0;"><strong>Dirección:</strong> ${shipping.address}</p>
      ${shipping.notes ? `<p style="margin:2px 0;"><strong>Referencia:</strong> ${shipping.notes}</p>` : ""}
    </div>
  `;
}

function sanitizeAttachmentName(
  rawName: string | null | undefined,
  fallbackName: string
): string {
  const base = (rawName || fallbackName || "producto-digital")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._ -]/g, "_")
    .trim();
  const ensured = base.length > 0 ? base : "producto-digital";
  return ensured.toLowerCase().endsWith(".pdf") ? ensured : `${ensured}.pdf`;
}

async function fetchPdfAttachments(items: OrderEmailItem[]) {
  const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024; // 20 MB (límite seguro para SMTP)
  const seenUrls = new Set<string>();
  const attachments: {
    filename: string;
    content: Buffer;
    contentType: string;
  }[] = [];

  for (const item of items) {
    if (!item.isDigital || !item.digitalFileUrl) continue;
    if (seenUrls.has(item.digitalFileUrl)) continue;
    seenUrls.add(item.digitalFileUrl);

    try {
      const res = await fetch(item.digitalFileUrl, { cache: "no-store" });
      if (!res.ok) {
        console.warn(`No se pudo descargar PDF para adjuntar (${item.name}): HTTP ${res.status}`);
        continue;
      }
      const arrayBuffer = await res.arrayBuffer();
      if (arrayBuffer.byteLength > MAX_ATTACHMENT_BYTES) {
        console.warn(`PDF demasiado grande para adjuntar por correo (${item.name})`);
        continue;
      }
      attachments.push({
        filename: sanitizeAttachmentName(item.digitalFileName, item.name),
        content: Buffer.from(arrayBuffer),
        contentType: "application/pdf",
      });
    } catch (err) {
      console.error(`Error descargando PDF para adjunto (${item.name}):`, err);
    }
  }

  return attachments;
}

export async function sendOrderConfirmationEmails(input: SendOrderEmailsInput) {
  const fromEmail = process.env.EMAIL_USER;
  const adminEmail = process.env.ADMIN_EMAIL || fromEmail;
  const storeName = process.env.STORE_NAME || "MiTienda";

  if (!isEmailConfigured()) {
    console.warn("Correo no configurado (RESEND_API_KEY o EMAIL_USER/EMAIL_PASS); se omite envío.");
    return;
  }

  const shortId = input.orderId.slice(-8).toUpperCase();
  const methodLabel =
    input.paymentMethod === "MERCANTIL_PM"
      ? "Pago Móvil (Banco Mercantil)"
      : "Tarjeta (Stripe)";

  const vesLine =
    input.totalVes != null
      ? `<p style="margin:4px 0 0;font-size:13px;color:#475569;">
           Equivalente pagado: <strong>${formatVes(input.totalVes)}</strong>
           ${input.exchangeRate ? `(Tasa: ${input.exchangeRate.toFixed(2)})` : ""}
         </p>`
      : "";

  const digitalItems = input.items.filter((i) => i.isDigital && i.digitalFileUrl);
  const allDigital =
    input.items.length > 0 && input.items.every((i) => Boolean(i.isDigital));
  const pdfAttachments = await fetchPdfAttachments(digitalItems);

  const digitalBlockHtml =
    digitalItems.length > 0
      ? `
    <div style="margin-top:20px;padding:14px;background:#eef2ff;border:1px solid #c7d2fe;border-radius:10px;font-size:13px;color:#1e1b4b;">
      <p style="margin:0 0 6px;font-weight:700;color:#312e81;">Tus productos digitales (PDF) están listos:</p>
      <ul style="margin:0;padding-left:18px;">
        ${digitalItems
          .map(
            (d) =>
              `<li style="margin:3px 0;"><strong>${d.name}</strong> (${sanitizeAttachmentName(
                d.digitalFileName,
                d.name
              )})</li>`
          )
          .join("")}
      </ul>
      <p style="margin:8px 0 0;font-size:12px;color:#4338ca;">
        ${
          pdfAttachments.length > 0
            ? "Hemos adjuntado tu archivo PDF directamente en este correo. También puedes descargarlo en cualquier momento desde la sección \"Mis Compras\"."
            : "Puedes descargar tu archivo PDF en cualquier momento desde la sección \"Mis Compras\" en la tienda."
        }
      </p>
    </div>
  `
      : "";

  const itemsHtml = buildItemsRows(input.items);
  const shippingHtml = buildShippingBlock(input.shipping);

  const commonDetails = `
    <table style="width:100%;border-collapse:collapse;margin-top:16px;font-size:14px;">
      <thead>
        <tr>
          <th style="text-align:left;padding-bottom:8px;border-bottom:2px solid #cbd5e1;color:#475569;">Producto</th>
          <th style="text-align:center;padding-bottom:8px;border-bottom:2px solid #cbd5e1;color:#475569;">Cant.</th>
          <th style="text-align:right;padding-bottom:8px;border-bottom:2px solid #cbd5e1;color:#475569;">Subtotal</th>
        </tr>
      </thead>
      <tbody>${itemsHtml}</tbody>
    </table>
    <div style="margin-top:16px;padding-top:12px;border-top:2px solid #0f172a;text-align:right;">
      <p style="margin:0;font-size:18px;color:#0f172a;">
        <strong>Total: ${formatUsd(input.totalUsd)}</strong>
      </p>
      ${vesLine}
    </div>
    <div style="margin-top:20px;padding:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;color:#334155;">
      <p style="margin:2px 0;"><strong>N.° de Orden:</strong> #${shortId}</p>
      <p style="margin:2px 0;"><strong>Método de pago:</strong> ${methodLabel}</p>
      <p style="margin:2px 0;"><strong>Referencia:</strong> ${input.reference}</p>
    </div>
    ${shippingHtml}
  `;

  const customerHtml = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a;">
      <h2 style="margin:0 0 8px;color:#059669;">¡Compra exitosa en ${storeName}!</h2>
      <p style="margin:0 0 16px;font-size:14px;color:#475569;">
        Hola ${input.customerName}, confirmamos que tu pago fue verificado correctamente. Aquí tienes el resumen de tu pedido:
      </p>
      ${digitalBlockHtml}
      ${commonDetails}
      <p style="margin-top:24px;font-size:12px;color:#64748b;">
        ${
          allDigital
            ? `Gracias por tu compra en ${storeName}. Tus archivos digitales quedan disponibles de forma permanente en tu cuenta.`
            : "Te avisaremos por correo cada vez que haya una actualización en el envío de tu pedido."
        }
      </p>
    </div>
  `;

  const adminHtml = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a;">
      <h2 style="margin:0 0 8px;color:#0f172a;">Nueva venta confirmada (#${shortId})</h2>
      <p style="margin:0 0 12px;font-size:14px;color:#475569;">
        <strong>Cliente:</strong> ${input.customerName} (${input.customerEmail})
      </p>
      ${commonDetails}
    </div>
  `;

  await Promise.all([
    deliverEmail({
      to: input.customerEmail,
      subject:
        digitalItems.length > 0
          ? `Tu descarga PDF y confirmación #${shortId} - ${storeName}`
          : `Confirmación de compra #${shortId} - ${storeName}`,
      html: customerHtml,
      attachments: pdfAttachments,
    }),
    adminEmail
      ? deliverEmail({
          to: adminEmail,
          subject: `[Nueva Venta] Orden #${shortId} - ${formatUsd(input.totalUsd)}`,
          html: adminHtml,
        })
      : Promise.resolve(),
  ]);
}

export async function sendOrderActivityEmail(
  input: SendOrderActivityEmailInput
): Promise<boolean> {
  const storeName = process.env.STORE_NAME || "MiTienda";

  if (!isEmailConfigured() || !input.customerEmail) {
    console.warn("Falta configuración de correo o correo destino; se omite notificación.");
    return false;
  }

  const shortId = input.orderId.slice(-8).toUpperCase();
  const statusInfo = SHIPPING_STATUS_COPY[input.shippingStatus] || {
    title: `Actualización en tu pedido #${shortId}`,
    badge: input.shippingStatus,
    color: "#0f172a",
    description: "El estado de tu orden ha sido actualizado.",
  };

  const trackingBlock =
    input.carrier || input.trackingNumber
      ? `
      <div style="margin-top:16px;padding:14px;background:#eef2ff;border:1px solid #c7d2fe;border-radius:8px;font-size:13px;color:#1e1b4b;">
        <p style="margin:0 0 4px;font-weight:700;">Información de rastreo</p>
        ${input.carrier ? `<p style="margin:2px 0;"><strong>Empresa / Courier:</strong> ${input.carrier}</p>` : ""}
        ${input.trackingNumber ? `<p style="margin:2px 0;"><strong>N.° de Guía / Tracking:</strong> <span style="font-family:monospace;font-weight:700;">${input.trackingNumber}</span></p>` : ""}
      </div>`
      : "";

  const noteBlock = input.activityNote
    ? `
      <div style="margin-top:16px;padding:12px;background:#f0fdf4;border-left:4px solid #10b981;border-radius:6px;font-size:13px;color:#065f46;">
        <strong>Nota de la tienda:</strong> ${input.activityNote}
      </div>`
    : "";

  const itemsList = input.items
    .map((i) => `<li style="margin:4px 0;">${i.quantity}× ${i.name}</li>`)
    .join("");

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a;">
      <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:${statusInfo.color};color:#ffffff;font-size:12px;font-weight:700;">
        ${statusInfo.badge}
      </span>
      <h2 style="margin:12px 0 6px;color:#0f172a;">${statusInfo.title}</h2>
      <p style="margin:0 0 16px;font-size:14px;color:#475569;">
        Hola ${input.customerName}, ${statusInfo.description}
      </p>

      <div style="padding:12px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:13px;color:#334155;">
        <p style="margin:2px 0;"><strong>Orden:</strong> #${shortId}</p>
        <p style="margin:2px 0;"><strong>Estado de orden:</strong> ${input.orderStatus}</p>
        <p style="margin:2px 0;"><strong>Estado de envío:</strong> ${statusInfo.badge}</p>
      </div>

      ${trackingBlock}
      ${noteBlock}
      ${buildShippingBlock(input.shipping)}

      <div style="margin-top:16px;font-size:13px;color:#334155;">
        <p style="margin:0 0 4px;font-weight:700;">Artículos en tu pedido:</p>
        <ul style="margin:0;padding-left:18px;">${itemsList}</ul>
      </div>

      <p style="margin-top:24px;font-size:12px;color:#64748b;">
        Puedes hacer seguimiento en cualquier momento desde la sección "Mis Compras" en ${storeName}.
      </p>
    </div>
  `;

  await deliverEmail({
    to: input.customerEmail,
    subject: `[${statusInfo.badge}] Pedido #${shortId} - ${storeName}`,
    html,
  });

  return true;
}

export interface SendPromotionalEmailInput {
  toEmail: string;
  customerName: string;
  subject: string;
  headline?: string | null;
  message: string;
  ctaLabel?: string | null;
  ctaUrl?: string | null;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function sendPromotionalEmail(
  input: SendPromotionalEmailInput
): Promise<boolean> {
  const storeName = process.env.STORE_NAME || "MiTienda";

  if (!isEmailConfigured() || !input.toEmail) {
    throw new Error("Configuración de correo incompleta (RESEND_API_KEY o EMAIL_USER/EMAIL_PASS).");
  }

  const safeName = escapeHtml(input.customerName || "Cliente");
  const safeHeadline = escapeHtml(input.headline?.trim() || input.subject);
  const safeParagraphs = input.message
    .trim()
    .split(/\n{2,}/)
    .map(
      (p) =>
        `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#334155;">${escapeHtml(
          p
        ).replace(/\n/g, "<br/>")}</p>`
    )
    .join("");

  const ctaBlock =
    input.ctaUrl && input.ctaLabel
      ? `
      <div style="margin:24px 0 8px;text-align:center;">
        <a href="${escapeHtml(input.ctaUrl)}" style="display:inline-block;padding:12px 26px;background:#4f46e5;color:#ffffff;text-decoration:none;border-radius:10px;font-size:14px;font-weight:700;">
          ${escapeHtml(input.ctaLabel)}
        </a>
      </div>`
      : "";

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#f8fafc;">
      <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
        <div style="background:linear-gradient(135deg,#0f172a,#312e81);padding:24px;color:#ffffff;">
          <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:rgba(255,255,255,0.14);font-size:11px;font-weight:700;letter-spacing:0.05em;text-transform:uppercase;">
            Promoción · ${escapeHtml(storeName)}
          </span>
          <h2 style="margin:12px 0 0;font-size:22px;line-height:1.3;color:#ffffff;">
            ${safeHeadline}
          </h2>
        </div>
        <div style="padding:24px;">
          <p style="margin:0 0 14px;font-size:15px;color:#0f172a;">
            Hola <strong>${safeName}</strong>,
          </p>
          ${safeParagraphs}
          ${ctaBlock}
        </div>
      </div>
      <p style="margin:16px 0 0;text-align:center;font-size:11px;color:#64748b;">
        Recibes este correo porque estás registrado en ${escapeHtml(storeName)}. Si no deseas recibir más promociones, responde a este correo solicitando la baja.
      </p>
    </div>
  `;

  await deliverEmail({
    to: input.toEmail,
    subject: input.subject,
    html,
  });

  return true;
}

export interface SendPersonalizedZodiacPdfEmailInput {
  orderId: string;
  toEmail: string;
  recipientName: string;
  birthDate: string;
  zodiacName: string;
  zodiacElement: string;
  forecastYear: number;
  productName: string;
  pdfBuffer: Buffer;
  pdfFileName: string;
}

export async function sendPersonalizedZodiacPdfEmail(
  input: SendPersonalizedZodiacPdfEmailInput
): Promise<boolean> {
  const storeName = process.env.STORE_NAME || "MiTienda";

  if (!isEmailConfigured() || !input.toEmail) {
    console.warn("Correo no configurado; se omite envío del PDF zodiacal.");
    return false;
  }

  const shortId = input.orderId.slice(-8).toUpperCase();
  const safeName = escapeHtml(input.recipientName);
  const safeSign = escapeHtml(input.zodiacName);
  const safeElement = escapeHtml(input.zodiacElement);
  const safeProduct = escapeHtml(input.productName);
  const safeStore = escapeHtml(storeName);

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;background:#f8fafc;">
      <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
        <div style="background:linear-gradient(135deg,#0f172a,#312e81);padding:26px;color:#ffffff;text-align:center;">
          <span style="display:inline-block;padding:4px 12px;border-radius:999px;background:rgba(255,255,255,0.14);color:#fde68a;font-size:11px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;">
            Edición Personalizada ${input.forecastYear} · ${safeSign}
          </span>
          <h2 style="margin:14px 0 6px;font-size:22px;line-height:1.3;color:#ffffff;">
            ¡Tu Guía Zodiacal está lista, ${safeName}!
          </h2>
          <p style="margin:0;font-size:13px;color:#cbd5e1;">
            ${safeProduct}
          </p>
        </div>

        <div style="padding:24px;color:#0f172a;">
          <p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:#334155;">
            Hola <strong>${safeName}</strong>, hemos generado tu pronóstico astrológico mes por mes (Enero a Diciembre ${input.forecastYear}) especialmente para tu signo <strong>${safeSign}</strong>.
          </p>

          <div style="margin:18px 0;padding:14px 16px;background:#eef2ff;border:1px solid #c7d2fe;border-radius:12px;font-size:13px;color:#1e1b4b;">
            <p style="margin:3px 0;"><strong>Signo zodiacal:</strong> ${safeSign} (Elemento ${safeElement})</p>
            <p style="margin:3px 0;"><strong>Fecha de nacimiento:</strong> ${escapeHtml(input.birthDate)}</p>
            <p style="margin:3px 0;"><strong>Archivo adjunto:</strong> ${escapeHtml(input.pdfFileName)}</p>
            <p style="margin:3px 0;"><strong>Orden:</strong> #${shortId}</p>
          </div>

          <p style="margin:0;font-size:13px;line-height:1.6;color:#475569;">
            Encontrarás tu <strong>PDF personalizado adjunto en este correo</strong>. También podrás volver a descargarlo en cualquier momento desde la sección <strong>"Mis Compras"</strong> en ${safeStore}.
          </p>
        </div>
      </div>

      <p style="margin:16px 0 0;text-align:center;font-size:11px;color:#64748b;">
        Gracias por tu compra en ${safeStore}.
      </p>
    </div>
  `;

  await deliverEmail({
    to: input.toEmail,
    subject: `Tu Pronóstico Zodiacal ${input.forecastYear} (${input.zodiacName}) - ${storeName}`,
    html,
    attachments: [
      {
        filename: input.pdfFileName,
        content: input.pdfBuffer,
        contentType: "application/pdf",
      },
    ],
  });

  return true;
}