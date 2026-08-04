/**
 * Razorpay Checkout helpers for the ordering site.
 * Secret key never touches the browser — only key_id + order_id from the backend.
 */

export type RazorpayPrefill = {
  name?: string;
  email?: string;
  contact?: string;
};

export type CreatePaymentResponse = {
  success: boolean;
  paymentSessionId: number;
  keyId: string;
  razorpayOrderId: string;
  amount: number; // paise
  amountInr: number;
  currency: string;
  purpose: string;
  name: string;
  description: string;
  prefill?: RazorpayPrefill;
  notes?: Record<string, string>;
  message?: string;
  errorType?: string;
  conflicts?: unknown[];
};

export type VerifyPaymentResponse = {
  success: boolean;
  type?: string;
  purpose?: string;
  status?: string;
  orderNumber?: string;
  displayOrderId?: string;
  newBalance?: number;
  message?: string;
  creditedAmount?: number;
  razorpayPaymentId?: string;
};

export type RazorpaySuccessResponse = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, handler: (response: unknown) => void) => void;
    };
  }
}

import { getApiBaseUrl } from './api';

const API_HOST = () => getApiBaseUrl();

export function authHeaders(): HeadersInit {
  const token = localStorage.getItem('token');
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

let razorpayScriptPromise: Promise<void> | null = null;

export function loadRazorpayScript(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[data-razorpay="true"]');
    if (existing) {
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('Failed to load Razorpay SDK')));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.dataset.razorpay = 'true';
    script.onload = () => resolve();
    script.onerror = () => {
      razorpayScriptPromise = null;
      reject(new Error('Failed to load Razorpay Checkout. Check your network connection.'));
    };
    document.body.appendChild(script);
  });

  return razorpayScriptPromise;
}

export async function createPayment(body: Record<string, unknown>): Promise<CreatePaymentResponse> {
  const response = await fetch(`${API_HOST()}/api/payments/create`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok && data.success !== false) {
    throw new Error(data.message || 'Failed to create payment');
  }
  return data;
}

export async function verifyPayment(payload: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): Promise<VerifyPaymentResponse> {
  const response = await fetch(`${API_HOST()}/api/payments/verify`, {
    method: 'POST',
    headers: authHeaders(),
    body: JSON.stringify(payload),
  });
  const data = await response.json();
  if (!response.ok || !data.success) {
    throw new Error(data.message || 'Payment verification failed');
  }
  return data;
}

/**
 * Opens Razorpay Checkout and resolves only after the user completes payment.
 * Does NOT place the order — caller must call verifyPayment next.
 */
export async function openRazorpayCheckout(
  checkout: CreatePaymentResponse
): Promise<RazorpaySuccessResponse> {
  await loadRazorpayScript();
  const RazorpayCtor = window.Razorpay;
  if (!RazorpayCtor) {
    throw new Error('Razorpay SDK is not available');
  }

  return new Promise((resolve, reject) => {
    const options: Record<string, unknown> = {
      key: checkout.keyId,
      amount: checkout.amount,
      currency: checkout.currency || 'INR',
      name: checkout.name || 'Tillo Canteen',
      description: checkout.description || 'Payment',
      order_id: checkout.razorpayOrderId,
      prefill: checkout.prefill || {},
      notes: checkout.notes || {},
      theme: { color: '#00B894' },
      modal: {
        ondismiss: () => {
          reject(new Error('Payment cancelled'));
        },
      },
      handler: (response: RazorpaySuccessResponse) => {
        resolve(response);
      },
    };

    const rzp = new RazorpayCtor(options);
    rzp.on('payment.failed', (resp: unknown) => {
      const err = resp as { error?: { description?: string; reason?: string } };
      reject(new Error(err?.error?.description || err?.error?.reason || 'Payment failed'));
    });
    rzp.open();
  });
}

/**
 * Full pay → verify flow used by checkout and wallet top-up.
 */
export async function payAndVerify(
  createBody: Record<string, unknown>
): Promise<VerifyPaymentResponse> {
  const created = await createPayment(createBody);
  if (!created.success) {
    const err = new Error(created.message || 'Could not start payment') as Error & {
      errorType?: string;
      conflicts?: unknown[];
    };
    err.errorType = created.errorType;
    err.conflicts = created.conflicts;
    throw err;
  }

  const payment = await openRazorpayCheckout(created);
  return verifyPayment({
    razorpayOrderId: payment.razorpay_order_id,
    razorpayPaymentId: payment.razorpay_payment_id,
    razorpaySignature: payment.razorpay_signature,
  });
}
