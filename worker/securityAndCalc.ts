export interface WorkerEnv {
  GOOGLE_CLIENT_ID?: string;
  ADMIN_EMAILS?: string;
  SESSION_SECRET?: string;
  APPS_SCRIPT_URL?: string;
  APPS_SCRIPT_SECRET?: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
}

export function withSecurityHeaders(res: Response, isAdmin = false): Response {
  const headers = new Headers(res.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (isAdmin) {
    headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    headers.set('Cache-Control', 'no-store');
  }
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

/**
 * Phase 2 Auth Hook: Validates HMAC-signed HttpOnly admin session cookie.
 * In Phase 1 (before GOOGLE_CLIENT_ID is configured), returns { ok: true, mode: 'phase1-local' }
 * so local testing works; once GOOGLE_CLIENT_ID + SESSION_SECRET are set, strictly enforces auth.
 */
export async function verifyAdminSession(
  request: Request,
  env: WorkerEnv
): Promise<{ ok: boolean; email?: string }> {
  if (!env.GOOGLE_CLIENT_ID || !env.SESSION_SECRET) {
    return { ok: true, email: 'local-admin' };
  }
  const cookie = request.headers.get('Cookie') || '';
  const match = cookie.match(/ahal_admin_session=([^;]+)/);
  if (!match) return { ok: false };

  const [payloadB64, sigHex] = match[1].split('.');
  if (!payloadB64 || !sigHex) return { ok: false };

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(env.SESSION_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64));
  const expectedHex = [...new Uint8Array(sigBuf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  if (expectedHex !== sigHex) return { ok: false };

  const payload = JSON.parse(atob(payloadB64));
  if (!payload.exp || Date.now() > payload.exp) return { ok: false };
  return { ok: true, email: payload.email };
}

/**
 * Proxies custom-height vase pricing to Hugging Face Space calculator with graceful fallback.
 */
export async function handleCalculatePrice(request: Request): Promise<Response> {
  try {
    const body = (await request.json()) as {
      calculatorUrl?: string;
      heightMm?: number;
      estimatedGrams?: number;
      estimatedMinutes?: number;
    };

    const heightMm = Math.max(60, Math.min(250, Number(body.heightMm) || 150));
    // Fallback heuristic if HF Space is sleeping or cold-starting
    const fallbackGrams = body.estimatedGrams ?? Math.round(heightMm * 0.65);
    const fallbackPrice = Math.max(299, Math.round((fallbackGrams * 4.5 + 149) / 10) * 10);

    const calcUrl = (body.calculatorUrl || 'https://ahalassociates-3d-calc.hf.space').replace(/\/$/, '');

    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 6000);
      const res = await fetch(`${calcUrl}/api/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: [heightMm, fallbackGrams] }),
        signal: controller.signal,
      });
      clearTimeout(t);

      if (res.ok) {
        const json: any = await res.json();
        const parsed = Number(json?.data?.[0]);
        if (Number.isFinite(parsed) && parsed > 0) {
          return Response.json({
            ok: true,
            estimatedPrice: Math.round(parsed),
            source: 'hf-calculator',
            isEstimate: true,
          });
        }
      }
    } catch {
      // Fall through to local estimate if HF Space is asleep
    }

    return Response.json({
      ok: true,
      estimatedPrice: fallbackPrice,
      source: 'fallback-estimate',
      isEstimate: true,
    });
  } catch (err: any) {
    return Response.json({ ok: false, error: err?.message || 'Invalid request' }, { status: 400 });
  }
}

/**
 * POST /api/create-order — Creates a Razorpay order (amount in paise >= 100).
 */
export async function handleCreateRazorpayOrder(
  request: Request,
  env: WorkerEnv
): Promise<Response> {
  try {
    const keyId = env.RAZORPAY_KEY_ID;
    const keySecret = env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) {
      return Response.json({ error: 'Razorpay credentials not configured' }, { status: 401 });
    }

    const body = (await request.json()) as {
      amount?: number;
      currency?: string;
      receipt?: string;
    };
    const amount = Math.round(Number(body.amount));
    if (!Number.isFinite(amount) || amount < 100) {
      return Response.json({ error: 'Minimum amount is 100 paise' }, { status: 400 });
    }

    const authHeader = 'Basic ' + btoa(`${keyId}:${keySecret}`);
    const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount,
        currency: body.currency || 'INR',
        receipt: body.receipt || `rcpt_${Date.now()}`,
      }),
    });

    if (rzpRes.status === 401) {
      return Response.json({ error: 'Razorpay authentication failed' }, { status: 401 });
    }
    if (!rzpRes.ok) {
      const errText = await rzpRes.text();
      return Response.json({ error: errText || 'Razorpay order creation failed' }, { status: 500 });
    }

    const data = (await rzpRes.json()) as { id: string; amount: number; currency: string };
    return Response.json({
      order_id: data.id,
      amount: data.amount,
      currency: data.currency,
    });
  } catch (err: any) {
    return Response.json({ error: err?.message || 'Create order failed' }, { status: 500 });
  }
}

/**
 * POST /api/verify-payment — Verifies Razorpay HMAC-SHA256 signature.
 */
export async function handleVerifyRazorpayPayment(
  request: Request,
  env: WorkerEnv
): Promise<Response> {
  try {
    const keySecret = env.RAZORPAY_KEY_SECRET;
    if (!keySecret) {
      return Response.json({ error: 'Razorpay secret not configured' }, { status: 401 });
    }

    const body = (await request.json()) as {
      razorpay_payment_id?: string;
      razorpay_order_id?: string;
      razorpay_signature?: string;
    };

    const { razorpay_payment_id, razorpay_order_id, razorpay_signature } = body;
    if (!razorpay_payment_id || !razorpay_order_id || !razorpay_signature) {
      return Response.json({ error: 'Missing required payment verification fields' }, { status: 400 });
    }

    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(keySecret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const sigBuf = await crypto.subtle.sign(
      'HMAC',
      key,
      new TextEncoder().encode(`${razorpay_order_id}|${razorpay_payment_id}`)
    );
    const expectedSig = [...new Uint8Array(sigBuf)]
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

    if (expectedSig !== razorpay_signature) {
      return Response.json({ ok: false, error: 'Invalid payment signature' }, { status: 400 });
    }

    return Response.json({ ok: true, payment_id: razorpay_payment_id });
  } catch (err: any) {
    return Response.json({ error: err?.message || 'Verification failed' }, { status: 500 });
  }
}
