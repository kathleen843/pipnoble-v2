import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import {
  isCompletedCopyTradingPayment,
  sortForNowPaymentsSignature,
  verifyNowPaymentsSignature,
} from "./nowpayments.js";

test("NOWPayments signatures use recursively sorted JSON", () => {
  const secret = "local-test-secret";
  const payload = {
    z: 1,
    details: { b: "two", a: "one" },
    a: [{ z: true, a: false }],
  };
  const signature = createHmac("sha512", secret)
    .update(JSON.stringify(sortForNowPaymentsSignature(payload)))
    .digest("hex");

  assert.equal(verifyNowPaymentsSignature(payload, signature, secret), true);
  assert.equal(
    verifyNowPaymentsSignature({ ...payload, z: 2 }, signature, secret),
    false,
  );
  assert.equal(verifyNowPaymentsSignature(payload, "invalid", secret), false);
});

test("only fully settled, exact-price, non-redeposit notifications qualify", () => {
  const payment = {
    payment_status: "finished",
    price_amount: "199",
    price_currency: "usd",
    payment_id: 12345,
    parent_payment_id: null,
  };

  assert.equal(isCompletedCopyTradingPayment(payment), true);
  assert.equal(
    isCompletedCopyTradingPayment({ ...payment, payment_status: "confirmed" }),
    false,
  );
  assert.equal(isCompletedCopyTradingPayment({ ...payment, price_amount: "198" }), false);
  assert.equal(
    isCompletedCopyTradingPayment({ ...payment, parent_payment_id: "98765" }),
    false,
  );
});
