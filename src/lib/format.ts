/**
 * Formatea un monto en Bolívares con formato venezolano:
 * punto para miles y coma para decimales (ej. Bs. 75.193,60)
 */
export function formatVes(amount: number): string {
  return `Bs. ${new Intl.NumberFormat("es-VE", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)}`;
}

/**
 * Formatea un monto en Dólares (ej. $1,250.00 o $80.00)
 */
export function formatUsd(amount: number): string {
  return `$${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)}`;
}
