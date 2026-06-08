// PhishGuard - Background service worker
// Handles Claude API calls (reads API key from storage)

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'ANALYSE_EMAIL') {
    analyseEmail(message.emailData)
      .then((result) => sendResponse({ success: true, result }))
      .catch((err) => sendResponse({ success: false, error: err.message }));
    return true; // async
  }
});

const VALID_LEVELS = ['LOW', 'MEDIUM', 'HIGH'];

function validateResult(raw) {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid response from Claude');
  }

  const riskLevel = VALID_LEVELS.includes(raw.riskLevel) ? raw.riskLevel : 'MEDIUM';

  let riskScore = Number(raw.riskScore);
  if (!Number.isFinite(riskScore)) riskScore = 0;
  riskScore = Math.min(100, Math.max(0, Math.round(riskScore)));

  const verdict = typeof raw.verdict === 'string' ? raw.verdict.trim() : 'No verdict provided.';
  const recommendation =
    typeof raw.recommendation === 'string' ? raw.recommendation.trim() : '';

  const signals = Array.isArray(raw.signals)
    ? raw.signals
        .filter((s) => s && typeof s.signal === 'string' && typeof s.detail === 'string')
        .map((s) => ({
          signal: s.signal.trim(),
          detail: s.detail.trim(),
          severity: VALID_LEVELS.includes(s.severity) ? s.severity : 'MEDIUM',
        }))
    : [];

  return { riskLevel, riskScore, verdict, signals, recommendation };
}

async function analyseEmail(emailData) {
  const { apiKey } = await chrome.storage.local.get(['apiKey']);
  if (!apiKey) {
    throw new Error('No API key found. Please add your Anthropic API key.');
  }

  const { subject, sender, senderEmail, replyTo, body, links } = emailData;

  const linksText =
    links.length > 0
      ? links
          .map((l) => `- Display: "${l.display}" → URL: ${l.href}`)
          .join('\n')
      : 'None found';

  const prompt = `You are an expert email security analyst specialising in phishing and social engineering detection. Analyse the following email and return a structured JSON risk assessment.

EMAIL DETAILS:
Subject: ${subject || 'Unknown'}
Sender Name: ${sender || 'Unknown'}
Sender Email: ${senderEmail || 'Unknown'}
Reply-To: ${replyTo || 'Same as sender'}
Body:
${body || 'No body content extracted'}

Links in email:
${linksText}

Analyse for these specific phishing signals:
1. Sender spoofing (display name vs actual email domain mismatch)
2. Brand impersonation (mimicking a known brand but from wrong domain)
3. Urgency or pressure language (account suspended, verify now, limited time)
4. Suspicious links (display text doesn't match destination, lookalike domains)
5. Payment or credential harvesting attempts
6. Reply-To mismatch (reply goes to different address than sender)
7. Grammar/tone inconsistencies unusual for the claimed sender

Return ONLY valid JSON in this exact structure, no markdown, no explanation outside the JSON:
{
  "riskLevel": "LOW" | "MEDIUM" | "HIGH",
  "riskScore": <integer 0-100>,
  "verdict": "<one sentence summary of overall assessment>",
  "signals": [
    {
      "signal": "<signal name>",
      "severity": "LOW" | "MEDIUM" | "HIGH",
      "detail": "<specific observation from this email, be concrete>"
    }
  ],
  "recommendation": "<one sentence action for the user>"
}

Only include signals that are actually present in this email. If the email looks legitimate, say so clearly in the verdict with a LOW risk level.`;

  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      // Required for Claude API calls from extensions
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: 'claude-haiku-4-5-20251001', // fast + cheap, ideal for this use case
      max_tokens: 1000,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error?.message || `API error ${response.status}`);
  }

  const data = await response.json();
  const text = data.content?.[0]?.text || '';

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    const match = text.match(/\{[\s\S]*\}/);
    if (match) parsed = JSON.parse(match[0]);
    else throw new Error('Failed to parse Claude response as JSON');
  }

  return validateResult(parsed);
}
