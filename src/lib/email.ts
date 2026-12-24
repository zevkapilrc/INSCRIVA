export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export interface EmailSendResult {
  status: 'SENT' | 'FAILED' | 'SKIPPED';
  providerId?: string;
  error?: string;
}

/**
 * Email delivery adapter using Resend API.
 * Never fabricates success: returns SKIPPED when unconfigured, FAILED on provider error.
 */
export async function sendEmail(payload: EmailPayload): Promise<EmailSendResult> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM || 'INSCRIVA Admissions <noreply@inscriva.edu>';

  if (!apiKey) {
    return {
      status: 'SKIPPED',
      error: 'Email provider not configured (missing RESEND_API_KEY).',
    };
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: payload.to,
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      const errText = await res.text();
      return { status: 'FAILED', error: `Resend HTTP ${res.status}: ${errText.slice(0, 300)}` };
    }
    const data = (await res.json()) as { id?: string };
    return { status: 'SENT', providerId: data.id };
  } catch (err) {
    return {
      status: 'FAILED',
      error: err instanceof Error ? err.message : 'Unknown email delivery error',
    };
  }
}
