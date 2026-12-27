import { createHmac, timingSafeEqual } from "node:crypto";

export function sortForNowPaymentsSignature(value) {
  if (Array.isArray(value)) return value.map(sortForNowPaymentsSignature);
  if (value && typeof value === "object") {
    return Object.keys(value)
      .sort()
      .reduce((sorted, key) => {
        sorted[key] = sortForNowPaymentsSignature(value[key]);
        return sorted;
      }, Object.create(null));
  }
  return value;
}

export function verifyNowPaymentsSignature(payload, signature, secret) {
  if (
    !payload ||
    typeof payload !== "object" ||
    Array.isArray(payload) ||
    typeof signature !== "string" ||
    !/^[a-f\d]{128}$/i.test(signature) ||
    !secret
  ) {
    return false;
  }

  const expected = createHmac("sha512", secret)
    .update(JSON.stringify(sortForNowPaymentsSignature(payload)))
    .digest();
  const received = Buffer.from(signature, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}

export function isCompletedCopyTradingPayment(payload, expectedPrice = 199) {
  const priceAmount = Number(payload?.price_amount);
  return (
    String(payload?.payment_status ?? "").toLowerCase() === "finished" &&
    Number.isFinite(priceAmount) &&
    Math.abs(priceAmount - expectedPrice) <= 0.001 &&
    String(payload?.price_currency ?? "").toUpperCase() === "USD" &&
    payload?.payment_id !== undefined &&
    payload?.payment_id !== null &&
    String(payload.payment_id).length > 0 &&
    (payload?.parent_payment_id === undefined || payload.parent_payment_id === null)
  );
}
