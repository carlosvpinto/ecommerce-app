import crypto from "crypto";

export interface MercantilSearchInput {
  amount: number;
  trxDate: string; // YYYY-MM-DD
  reference: string; // últimos 6 dígitos (o hasta 12)
  originPhone: string; // 58414... o 0414...
}

export interface BankVerificationResult {
  approved: boolean;
  bankReference: string | null;
  message: string;
  raw?: unknown;
}

/**
 * Cifra un texto con AES-128-ECB usando los primeros 16 bytes del SHA-256 de la secret key
 * (estándar oficial de API MBU Banco Mercantil).
 */
function encryptMercantilField(plainText: string, secretKey: string): string {
  const keyHash = crypto.createHash("sha256").update(secretKey, "utf8").digest();
  const aesKey = keyHash.subarray(0, 16);
  const cipher = crypto.createCipheriv("aes-128-ecb", aesKey, null);
  cipher.setAutoPadding(true);
  let encrypted = cipher.update(plainText, "utf8", "base64");
  encrypted += cipher.final("base64");
  return encrypted;
}

function normalizePhoneVE(phone: string): string {
  const digits = phone.replace(/[^0-9]/g, "");
  if (digits.startsWith("58") && digits.length === 12) return digits;
  if (digits.startsWith("0") && digits.length === 11) return "58" + digits.slice(1);
  return digits;
}

export async function verifyMercantilPayment(
  input: MercantilSearchInput
): Promise<BankVerificationResult> {
  const apiUrl = process.env.MERCANTIL_API_URL;
  const merchantId = Number(process.env.MERCANTIL_MERCHANT_ID);
  const clientId = process.env.MERCANTIL_CLIENT_ID;
  const secretKey = process.env.MERCANTIL_SECRET_KEY;
  const integratorId = Number(process.env.MERCANTIL_INTEGRATOR_ID || "31");
  const terminalId = process.env.MERCANTIL_TERMINAL_ID || "abcde";
  const destPhoneRaw = process.env.MERCANTIL_PHONE_NUMBER || "";

  if (!apiUrl || !merchantId || !clientId || !secretKey || !destPhoneRaw) {
    return {
      approved: false,
      bankReference: null,
      message: "Faltan variables de entorno de Banco Mercantil en el servidor.",
    };
  }

  const originPhone = normalizePhoneVE(input.originPhone);
  const destPhone = normalizePhoneVE(destPhoneRaw);
  const formattedAmount = Number(input.amount.toFixed(2));
  const cleanRef = input.reference.replace(/[^0-9]/g, "");

  const payload = {
    merchant_identify: {
      integratorId,
      merchantId,
      terminalId,
    },
    client_identify: {
      ipaddress: "127.0.0.1",
      browser_agent: "Mozilla/5.0",
      mobile: {
        manufacturer: "Web",
      },
    },
    search_by: {
      amount: formattedAmount,
      currency: "ves",
      destination_mobile_number: encryptMercantilField(destPhone, secretKey),
      origin_mobile_number: encryptMercantilField(originPhone, secretKey),
      payment_reference: cleanRef,
      trx_date: input.trxDate,
    },
  };

        console.log("=== PAYLOAD MERCANTIL (SIN CIFRAR) ===", {
        amount: formattedAmount,
        trx_date: input.trxDate,
        payment_reference: cleanRef,
        originPhone,
        destPhone,
        });


  try {
    const response = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-IBM-Client-Id": clientId,
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();

      
    console.log("=== RESPUESTA MERCANTIL ===", JSON.stringify(data, null, 2));


    // La API de Mercantil devuelve transaction_list con los pagos encontrados
    const list = data?.transaction_list;
    if (response.ok && Array.isArray(list) && list.length > 0) {
      const matched = list[0];
      return {
        approved: true,
        bankReference: String(matched.payment_reference || cleanRef),
        message: "Pago móvil verificado exitosamente con Banco Mercantil.",
        raw: matched,
      };
    }

    const errorDetail =
      data?.error_list?.[0]?.description ||
      "El banco no encontró coincidencias con los datos suministrados.";

    return {
      approved: false,
      bankReference: null,
      message: errorDetail,
      raw: data,
    };
  } catch (error: unknown) {
    return {
      approved: false,
      bankReference: null,
      message:
        error instanceof Error
          ? error.message
          : "Error de comunicación con Banco Mercantil.",
    };
  }
}
