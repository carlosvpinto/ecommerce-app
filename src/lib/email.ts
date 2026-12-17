import nodemailer from "nodemailer";
import { formatUsd, formatVes } from "@/lib/format";

export interface OrderEmailItem {
  name: string;
  quantity: number;
  unitPrice: number;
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
}

const transporter = nodemailer.createTransport({
  host: process.env.EMAIL_HOST || "smtp.gmail.com",
  port: Number(process.env.EMAIL_PORT || 465),
  secure: Number(process.env.EMAIL_PORT || 465) === 465,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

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

export async function sendOrderConfirmationEmails(input: SendOrderEmailsInput) {
  const fromEmail = process.env.EMAIL_USER;
  const adminEmail = process.env.ADMIN_EMAIL || fromEmail;
  const storeName = process.env.STORE_NAME || "MiTienda";

  if (!fromEmail || !process.env.EMAIL_PASS) {
    console.warn("EMAIL_USER o EMAIL_PASS no configurados; se omite envío de correo.");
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

  const itemsHtml = buildItemsRows(input.items);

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
  `;

  const customerHtml = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#0f172a;">
      <h2 style="margin:0 0 8px;color:#059669;">¡Compra exitosa en ${storeName}!</h2>
      <p style="margin:0 0 16px;font-size:14px;color:#475569;">
        Hola ${input.customerName}, confirmamos que tu pago fue verificado correctamente. Aquí tienes el resumen de tu pedido:
      </p>
      ${commonDetails}
      <p style="margin-top:24px;font-size:12px;color:#64748b;">
        Puedes revisar el historial de tus pedidos en cualquier momento desde la sección "Mis Compras".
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
    transporter.sendMail({
      from: `"${storeName}" <${fromEmail}>`,
      to: input.customerEmail,
      subject: `Confirmación de compra #${shortId} - ${storeName}`,
      html: customerHtml,
    }),
    adminEmail
      ? transporter.sendMail({
          from: `"${storeName}" <${fromEmail}>`,
          to: adminEmail,
          subject: `[Nueva Venta] Orden #${shortId} - ${formatUsd(input.totalUsd)}`,
          html: adminHtml,
        })
      : Promise.resolve(),
  ]);
}
