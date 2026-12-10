import dns from 'dns';
import https from 'https';
import fs from 'fs';
import path from 'path';

try {
  dns.setDefaultResultOrder('ipv4first');
} catch (e) {}

function getResendApiKey(): string {
  if (process.env.RESEND_API_KEY) {
    return process.env.RESEND_API_KEY;
  }
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, 'utf8');
      const match = content.match(/^RESEND_API_KEY=["']?([^"'\r\n]+)["']?/m);
      if (match && match[1]) {
        return match[1].trim();
      }
    }
  } catch (e) {}
  return '';
}

function postToResend(apiKey: string, payload: any): Promise<{ ok: boolean; status: number; data: any }> {
  const jsonPayload = JSON.stringify(payload);

  return new Promise(async (resolve) => {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: jsonPayload,
      });
      const data = await res.json().catch(() => ({}));
      return resolve({ ok: res.ok, status: res.status, data });
    } catch (fetchErr) {
      const req = https.request('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
          'Content-Length': Buffer.byteLength(jsonPayload),
        },
      }, (res) => {
        let body = '';
        res.on('data', (chunk) => { body += chunk; });
        res.on('end', () => {
          let data: any = {};
          try { data = JSON.parse(body || '{}'); } catch { data = {}; }
          const ok = (res.statusCode || 500) >= 200 && (res.statusCode || 500) < 300;
          resolve({ ok, status: res.statusCode || 500, data });
        });
      });

      req.on('error', (reqErr: any) => {
        resolve({
          ok: false,
          status: 500,
          data: { error: `Erreur réseau: ${reqErr.message || 'Connexion à Resend impossible'}` }
        });
      });

      req.write(jsonPayload);
      req.end();
    }
  });
}

export default async function handler(req: any, res: any) {
  // CORS Headers stricts
  const allowedOrigins = [
    'https://idlaacademy.online',
    'https://www.idlaacademy.online',
    'http://localhost:3000',
    'http://localhost:5173',
    'http://127.0.0.1:3000'
  ];
  const origin = req.headers.origin;
  const isAllowed = !origin || allowedOrigins.includes(origin) || (origin && origin.endsWith('.vercel.app'));

  if (origin && isAllowed) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-idla-request');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (!isAllowed) {
    return res.status(403).json({ error: 'Accès non autorisé : origine interdite.' });
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', ['POST']);
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const resendApiKey = getResendApiKey();
  if (!resendApiKey) {
    return res.status(500).json({ 
      error: 'La clé RESEND_API_KEY n\'est pas configurée dans les variables d\'environnement.' 
    });
  }

  const { from, to, subject, text, html, attachments } = req.body || {};

  if (!to || !subject) {
    return res.status(400).json({ error: 'Champs "to" et "subject" obligatoires' });
  }

  // Contrôle strict des destinataires (anti-spam et anti-relais ouvert)
  const recipients: string[] = Array.isArray(to) ? to : [to];
  if (recipients.length === 0 || recipients.length > 5) {
    return res.status(400).json({ error: 'Nombre de destinataires invalide (maximum 5 par requête).' });
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  for (const r of recipients) {
    if (typeof r !== 'string' || !emailRegex.test(r.trim())) {
      return res.status(400).json({ error: `Adresse e-mail destinataire invalide : ${r}` });
    }
  }

  // Sécurisation de l'expéditeur (restreint obligatoirement au domaine officiel)
  let sender = 'IDLA Admissions <admissions@idlaacademy.online>';
  if (from && typeof from === 'string' && from.toLowerCase().includes('@idlaacademy.online')) {
    sender = from;
  }

  const { ok, status, data } = await postToResend(resendApiKey, {
    from: sender,
    to: recipients,
    subject,
    ...(text ? { text } : {}),
    ...(html ? { html } : {}),
    ...(attachments ? { attachments } : {}),
  });

  if (!ok) {
    return res.status(status).json({
      error: data.error || data.message || data.name || 'Échec de l\'envoi via l\'API Resend',
      details: data,
    });
  }

  return res.status(200).json(data);
}
