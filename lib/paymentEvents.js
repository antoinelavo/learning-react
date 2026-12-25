// Browser helper: records a payment step (/api/payment-events). Never throws
// and never delays the checkout.
import { authFetch } from '@/lib/authFetch';

export function logPaymentEvent(event, details = {}) {
  authFetch('/api/payment-events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event, ...details }),
    // Survive a redirect to the payment window.
    keepalive: true,
  }).catch((err) => console.error('payment event not sent:', event, err));
}
