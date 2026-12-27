import { useCallback, useEffect, useState, type ReactNode } from "react";
import { supabase } from "./supabase";
import type { Database } from "./supabase.types";

type Payment = Pick<
  Database["public"]["Tables"]["membership_payments"]["Row"],
  | "status"
  | "provider_payment_id"
  | "invoice_url"
  | "pay_currency"
  | "pay_amount"
  | "amount"
  | "currency"
  | "expires_at"
  | "created_at"
>;

type AccessResponse = {
  hasAccess: boolean;
  isAdmin: boolean;
  latestPayment: Payment | null;
};

function paymentLabel(status: string) {
  if (status === "finished") return "Paid";
  if (status === "review_required") return "Requires review";
  if (status === "creation_failed") return "Invoice creation failed";
  return status.replace(/_/g, " ");
}

export default function CopyTradingPaywall({
  go,
  children,
}: {
  go: (path: string) => void;
  children: ReactNode;
}) {
  const [access, setAccess] = useState<AccessResponse | null>(null);
  const [signedOut, setSignedOut] = useState(false);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [newInvoiceUrl, setNewInvoiceUrl] = useState("");

  const refreshAccess = useCallback(async () => {
    if (!supabase) {
      setError("Sign-in and payment services are not configured.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!data.session) {
        setSignedOut(true);
        setAccess(null);
        setLoading(false);
        return;
      }
      setSignedOut(false);
      const response = await fetch(
        `${import.meta.env.VITE_API_URL ?? ""}/api/payments/copy-trading/access`,
        { headers: { Authorization: `Bearer ${data.session.access_token}` } },
      );
      const payload = (await response.json().catch(() => null)) as
        | AccessResponse
        | { error?: string }
        | null;
      if (!response.ok) {
        throw new Error(
          payload && "error" in payload && payload.error
            ? payload.error
            : `Could not verify access (HTTP ${response.status}).`,
        );
      }
      if (
        !payload ||
        !("hasAccess" in payload) ||
        typeof payload.hasAccess !== "boolean" ||
        !("isAdmin" in payload) ||
        typeof payload.isAdmin !== "boolean" ||
        !("latestPayment" in payload)
      ) {
        throw new Error("The payment service returned an invalid access response.");
      }
      setAccess(payload);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Could not verify Copy Trading payment status.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAccess();
  }, [refreshAccess]);

  const createInvoice = async () => {
    if (!supabase) {
      setError("Sign-in and payment services are not configured.");
      return;
    }
    setCreating(true);
    setError("");
    try {
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (!data.session) {
        setSignedOut(true);
        throw new Error("Sign in before starting payment.");
      }
      const response = await fetch(
        `${import.meta.env.VITE_API_URL ?? ""}/api/payments/nowpayments/invoice`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${data.session.access_token}`,
            "Content-Type": "application/json",
          },
          body: "{}",
        },
      );
      const payload = (await response.json().catch(() => null)) as
        | { invoiceUrl?: string; error?: string }
        | null;
      if (!response.ok || !payload?.invoiceUrl) {
        throw new Error(
          payload?.error ?? `Could not create an invoice (HTTP ${response.status}).`,
        );
      }
      setNewInvoiceUrl(payload.invoiceUrl);
      await refreshAccess();
    } catch (createError) {
      setError(
        createError instanceof Error
          ? createError.message
          : "Could not create a NOWPayments invoice.",
      );
    } finally {
      setCreating(false);
    }
  };

  if (loading) {
    return <p role="status" className="muted">Checking Copy Trading access…</p>;
  }
  if (access?.hasAccess) return <>{children}</>;

  const latestPayment = access?.latestPayment ?? null;
  const invoiceUrl = newInvoiceUrl || latestPayment?.invoice_url || "";
  const needsReview = latestPayment?.status === "review_required";
  const canCreateInvoice =
    !latestPayment ||
    ["creation_failed", "expired", "failed", "partially_paid", "refunded", "review_required"].includes(
      latestPayment.status,
    ) ||
    (latestPayment.status === "waiting" &&
      latestPayment.expires_at !== null &&
      Date.parse(latestPayment.expires_at) <= Date.now());

  return (
    <section className="panel mx-auto grid max-w-2xl gap-4 p-5 sm:p-8">
      <div>
        <p className="eyebrow">Copy Trading access</p>
        <h1 className="display mt-2 text-4xl">Unlock Copy Trading</h1>
      </div>
      <p className="text-2xl text-gold">$199 USD · one-time</p>
      <p className="muted">
        Access is granted only after the signed NOWPayments notification confirms the full
        payment. Crypto transfers may be irreversible; verify the asset and network on the
        provider checkout page.
      </p>
      {signedOut && (
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-gold" type="button" onClick={() => go("auth/login")}>
            Sign in to continue
          </button>
          <button className="btn" type="button" onClick={() => go("auth/register")}>
            Create account
          </button>
        </div>
      )}
      {!signedOut && latestPayment && (
        <div className="grid gap-2 border-y border-line py-3">
          <p>
            Latest payment: <span className="badge">{paymentLabel(latestPayment.status)}</span>
          </p>
          {latestPayment.pay_amount !== null && latestPayment.pay_currency && (
            <p className="muted">
              Provider amount: {latestPayment.pay_amount} {latestPayment.pay_currency.toUpperCase()}
            </p>
          )}
          {latestPayment.expires_at && latestPayment.status === "waiting" && (
            <p className="muted">
              Invoice expires {new Date(latestPayment.expires_at).toLocaleString()}.
            </p>
          )}
          {latestPayment.provider_payment_id && (
            <p className="mono muted">Payment reference: {latestPayment.provider_payment_id}</p>
          )}
        </div>
      )}
      {error && <p role="alert" className="text-loss">{error}</p>}
      {!signedOut && invoiceUrl && !needsReview && (
        <a
          className="btn btn-gold justify-self-start"
          href={invoiceUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          Continue with NOWPayments ↗
        </a>
      )}
      {!signedOut && supabase && !needsReview && canCreateInvoice && (
        <button
          className="btn btn-gold justify-self-start"
          type="button"
          onClick={() => void createInvoice()}
          disabled={creating}
        >
          {creating ? "Preparing secure checkout…" : "Pay $199 with crypto"}
        </button>
      )}
      {!signedOut && !needsReview && latestPayment && (
        <button
          className="btn justify-self-start"
          type="button"
          onClick={() => void refreshAccess()}
          disabled={loading}
        >
          Refresh payment status
        </button>
      )}
      {needsReview && (
        <p role="status" className="muted">
          Payment details need administrator review. Copy Trading remains locked until the
          payment is verified.
        </p>
      )}
      <p className="muted text-sm">
        Payment status is checked by the server; returning from checkout alone does not unlock
        access.
      </p>
    </section>
  );
}
