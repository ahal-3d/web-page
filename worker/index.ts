export interface Env {
  ASSETS: { fetch: (req: Request) => Promise<Response> };
  RAZORPAY_KEY_ID: string;
  RAZORPAY_KEY_SECRET: string;
}

function jsonRes(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === '/api/create-order' && request.method === 'POST') {
      try {
        const { amount, currency = 'INR', receipt } = (await request.json()) as {
          amount?: number;
          currency?: string;
          receipt?: string;
        };

        if (!amount || typeof amount !== 'number' || amount < 100) {
          return jsonRes({ error: 'Amount must be at least 100 paise (₹1).' }, 400);
        }
        if (!env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET) {
          return jsonRes({ error: 'RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET not set in Worker.' }, 500);
        }

        const auth = btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`);
        const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: `Basic ${auth}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: Math.round(amount),
            currency,
            receipt: receipt || `rcpt_${Date.now()}`,
          }),
        });

        const data = (await rzpRes.json()) as any;
        if (!rzpRes.ok) {
          return jsonRes({ error: data?.error?.description || 'Razorpay order creation failed' }, rzpRes.status);
        }
        return jsonRes({ order_id: data.id, amount: data.amount, currency: data.currency }, 200);
      } catch (err: any) {
        return jsonRes({ error: err?.message || 'Server error' }, 500);
      }
    }

    if (url.pathname === '/api/verify-payment' && request.method === 'POST') {
      try {
        const { razorpay_order_id, razorpay_payment_id, razorpay_signature } =
          (await request.json()) as {
            razorpay_order_id?: string;
            razorpay_payment_id?: string;
            razorpay_signature?: string;
          };

        if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
          return jsonRes({ error: 'Missing payment verification fields.' }, 400);
        }
        if (!env.RAZORPAY_KEY_SECRET) {
          return jsonRes({ error: 'RAZORPAY_KEY_SECRET not set in Worker.' }, 500);
        }

        const encoder = new TextEncoder();
        const key = await crypto.subtle.importKey(
          'raw',
          encoder.encode(env.RAZORPAY_KEY_SECRET),
          { name: 'HMAC', hash: 'SHA-256' },
          false,
          ['sign']
        );
        const sigBuffer = await crypto.subtle.sign(
          'HMAC',
          key,
          encoder.encode(`${razorpay_order_id}|${razorpay_payment_id}`)
        );
        const expected = Array.from(new Uint8Array(sigBuffer))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');

        if (expected !== razorpay_signature) {
          return jsonRes({ ok: false, error: 'Invalid payment signature.' }, 400);
        }
        return jsonRes({ ok: true }, 200);
      } catch (err: any) {
        return jsonRes({ error: err?.message || 'Verification error' }, 500);
      }
    }

    return env.ASSETS.fetch(request);
  },
};
