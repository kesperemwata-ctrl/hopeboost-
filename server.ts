import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import net from 'net';
import path from 'path';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const PORT = 3000;
const UPLOAD_PROOFS_ROOT = path.resolve(process.cwd(), 'uploads', 'proofs');
const UPLOAD_SERVICES_ROOT = path.resolve(process.cwd(), 'uploads', 'services');
const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB

const ADMIN_EMAILS = new Set([
  'kesperemwata@gmail.com',
  'maestrohope243@gmail.com',
]);

for (const dir of [UPLOAD_PROOFS_ROOT, UPLOAD_SERVICES_ROOT]) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

interface FirebaseClientConfig {
  apiKey: string;
  projectId: string;
}

function loadFirebaseConfig(): FirebaseClientConfig | null {
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(configPath)) return null;
    const raw = fs.readFileSync(configPath, 'utf-8');
    return JSON.parse(raw) as FirebaseClientConfig;
  } catch {
    return null;
  }
}

const firebaseClientConfig = loadFirebaseConfig();

const ALLOWED_ORANGE_HOSTS = new Set([
  'api.orange.com',
  'apiw.orange.cd',
  'sandbox.api.orange.com',
]);

function getOrangeMoneyConfig() {
  const clientId = (process.env.ORANGE_MONEY_CLIENT_ID || '').trim();
  const clientSecret = (process.env.ORANGE_MONEY_CLIENT_SECRET || '').trim();
  const merchantKey = (process.env.ORANGE_MONEY_MERCHANT_KEY || '').trim();
  const rawBaseUrl = (
    process.env.ORANGE_MONEY_API_BASE_URL || 'https://api.orange.com'
  ).trim();
  const webhookSecret = (process.env.ORANGE_MONEY_WEBHOOK_SECRET || '').trim();

  let safeBaseUrl = '';
  try {
    const parsed = new URL(rawBaseUrl);
    if (
      parsed.protocol === 'https:' &&
      ALLOWED_ORANGE_HOSTS.has(parsed.hostname.toLowerCase())
    ) {
      safeBaseUrl = parsed.origin;
    }
  } catch {
    safeBaseUrl = '';
  }

  const configured = Boolean(
    clientId && clientSecret && merchantKey && safeBaseUrl
  );

  return {
    configured,
    clientId,
    clientSecret,
    merchantKey,
    baseUrl: safeBaseUrl,
    webhookSecret,
  };
}

function isDisallowedHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h.endsWith('.local') ||
    h.endsWith('.internal')
  ) {
    return true;
  }
  if (net.isIPv4(h)) {
    const parts = h.split('.').map(Number);
    if (parts[0] === 127 || parts[0] === 10 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  }
  if (net.isIPv6(h) && (h === '::1' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80'))) {
    return true;
  }
  return false;
}

function getProviderApiConfig() {
  const rawUrl = (process.env.PROVIDER_API_URL || '').trim();
  const apiKey = (process.env.PROVIDER_API_KEY || '').trim();

  let safeUrl = '';
  let host = '';
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === 'https:' && !isDisallowedHost(parsed.hostname)) {
        safeUrl = parsed.toString();
        host = parsed.hostname;
      }
    } catch {
      safeUrl = '';
    }
  }

  return {
    configured: Boolean(safeUrl && apiKey),
    apiUrl: safeUrl,
    apiKey,
    providerHost: host,
  };
}

interface VerifiedCaller {
  uid: string;
  email: string;
  emailVerified: boolean;
}

interface AuthenticatedRequest extends Request {
  caller?: VerifiedCaller;
}

async function verifyFirebaseCaller(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  const match = authHeader.match(/^Bearer\s+([A-Za-z0-9\-_.]+)$/);
  if (!match) {
    res.status(401).json({ error: 'Authentification requise.' });
    return;
  }

  if (!firebaseClientConfig?.apiKey) {
    res.status(500).json({ error: 'Configuration Firebase manquante sur le serveur.' });
    return;
  }

  try {
    const idToken = match[1];
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(
        firebaseClientConfig.apiKey
      )}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!lookupRes.ok) {
      res.status(401).json({ error: 'Session expirée ou invalide.' });
      return;
    }

    const data = (await lookupRes.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const user = data.users?.[0];
    if (!user?.localId) {
      res.status(403).json({ error: 'Compte introuvable.' });
      return;
    }

    req.caller = {
      uid: user.localId,
      email: user.email || '',
      emailVerified: Boolean(user.emailVerified),
    };
    next();
  } catch {
    res.status(401).json({ error: 'Impossible de vérifier la session.' });
  }
}

function verifyAdminCaller(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const caller = req.caller;
  if (!caller || !caller.emailVerified || !ADMIN_EMAILS.has(caller.email.toLowerCase())) {
    res.status(403).json({ error: 'Accès réservé à l’administrateur vérifié HOPE BOOST.' });
    return;
  }
  next();
}

function detectImageExtension(buffer: Buffer, mimeType: string): 'png' | 'jpg' | 'webp' | null {
  if (buffer.length < 12) return null;
  if (
    mimeType === 'image/png' &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'png';
  }
  if (
    (mimeType === 'image/jpeg' || mimeType === 'image/jpg') &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return 'jpg';
  }
  if (
    mimeType === 'image/webp' &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  return null;
}

function handleSecureImageUpload(
  targetDir: string,
  publicPrefix: string,
  req: Request,
  res: Response
): void {
  const body = req.body as {
    fileName?: unknown;
    mimeType?: unknown;
    base64Data?: unknown;
  };

  const mimeType =
    typeof body.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
  const rawBase64 =
    typeof body.base64Data === 'string' ? body.base64Data.trim() : '';
  const rawName =
    typeof body.fileName === 'string' ? body.fileName.trim() : 'image';

  if (!rawBase64) {
    res.status(400).json({ error: 'Aucun fichier image fourni.' });
    return;
  }

  const cleanedBase64 = rawBase64.replace(/^data:image\/[a-zA-Z0-9+]+;base64,/, '');
  const buffer = Buffer.from(cleanedBase64, 'base64');

  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
    res.status(400).json({
      error: 'L’image doit être un fichier valide de moins de 4 Mo.',
    });
    return;
  }

  const ext = detectImageExtension(buffer, mimeType);
  if (!ext) {
    res.status(400).json({
      error: 'Format non pris en charge. Utilisez PNG, JPG ou WEBP.',
    });
    return;
  }

  const uuid = crypto.randomUUID();
  const storedFilename = `${uuid}.${ext}`;
  const resolvedPath = path.resolve(targetDir, storedFilename);

  if (!resolvedPath.startsWith(targetDir + path.sep)) {
    res.status(400).json({ error: 'Chemin de fichier invalide.' });
    return;
  }

  fs.writeFileSync(resolvedPath, buffer);
  const safeDisplayName =
    rawName.replace(/[^a-zA-Z0-9._\- ]/g, '').slice(0, 100) || storedFilename;

  res.json({
    url: `${publicPrefix}/${storedFilename}`,
    proofImageUrl: `${publicPrefix}/${storedFilename}`,
    fileName: safeDisplayName,
  });
}

function serveSecureUploadedImage(
  sourceDir: string,
  cacheControl: string,
  req: Request,
  res: Response
): void {
  const filename = String(req.params.filename || '');
  if (!/^[0-9a-f\-]{36}\.(png|jpg|webp)$/.test(filename)) {
    res.status(404).json({ error: 'Image introuvable.' });
    return;
  }

  const resolvedPath = path.resolve(sourceDir, filename);
  if (!resolvedPath.startsWith(sourceDir + path.sep) || !fs.existsSync(resolvedPath)) {
    res.status(404).json({ error: 'Image introuvable.' });
    return;
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', cacheControl);
  res.sendFile(resolvedPath);
}

interface WebhookConfirmation {
  orderNumber: string;
  txnid: string;
  status: string;
  amount: string;
  receivedAt: string;
}

const verifiedWebhooks = new Map<string, WebhookConfirmation>();

async function fetchOrangeMoneyAccessToken(
  baseUrl: string,
  clientId: string,
  clientSecret: string
): Promise<string> {
  const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const res = await fetch(`${baseUrl}/oauth/v3/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
    },
    body: 'grant_type=client_credentials',
  });
  if (!res.ok) {
    throw new Error(`Orange Money OAuth error (${res.status})`);
  }
  const payload = (await res.json()) as { access_token?: string };
  if (!payload.access_token) {
    throw new Error('Orange Money OAuth response missing access_token');
  }
  return payload.access_token;
}

function resolvePublicOrigin(req: Request): string {
  const envUrl = (process.env.APP_URL || '').trim();
  if (envUrl && envUrl !== 'MY_APP_URL') {
    try {
      return new URL(envUrl).origin;
    } catch {
      // fall back to request host
    }
  }
  const proto = req.headers['x-forwarded-proto'] === 'https' ? 'https' : req.protocol;
  const host = String(req.get('host') || `localhost:${PORT}`).replace(/[^a-zA-Z0-9.:\-]/g, '');
  return `${proto}://${host}`;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '6mb' }));

  // Health & SEO endpoints
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'HOPE BOOST',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/robots.txt', (req: Request, res: Response) => {
    const origin = resolvePublicOrigin(req);
    res.type('text/plain').send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /api/',
        `Sitemap: ${origin}/sitemap.xml`,
      ].join('\n')
    );
  });

  app.get('/sitemap.xml', (req: Request, res: Response) => {
    const origin = resolvePublicOrigin(req);
    const today = new Date().toISOString().split('T')[0];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${origin}/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${origin}/#reseaux</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>${origin}/#services</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>${origin}/#contact</loc>
    <lastmod>${today}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>
</urlset>`;
    res.type('application/xml').send(xml);
  });

  // 1. Official Orange Money RDC API Readiness Check
  app.get('/api/payments/orange-money/status', (_req: Request, res: Response) => {
    const om = getOrangeMoneyConfig();
    res.json({
      apiConfigured: om.configured,
      operator: 'ORANGE MONEY',
      merchantNumber: '0892716298',
      accountHolder: 'MVUEZOLO NLANDU HOPE',
      mode: om.configured ? 'api_and_manual' : 'manual_verified',
    });
  });

  // 2. Initiate Official Orange Money RDC WebPayment (No simulation fallback)
  app.post(
    '/api/payments/orange-money/initiate',
    verifyFirebaseCaller,
    async (req: AuthenticatedRequest, res: Response) => {
      const om = getOrangeMoneyConfig();
      if (!om.configured) {
        res.status(503).json({
          apiConfigured: false,
          fallbackRequired: true,
          message:
            "L'API officielle Orange Money RDC n'est pas encore activée sur ce serveur. Veuillez utiliser le paiement manuel certifié.",
        });
        return;
      }

      const body = req.body as {
        orderNumber?: unknown;
        amount?: unknown;
        currency?: unknown;
      };

      const orderNumber =
        typeof body.orderNumber === 'string' ? body.orderNumber.trim() : '';
      const amount = Number(body.amount);
      const currency = body.currency === 'CDF' ? 'CDF' : body.currency === 'USD' ? 'USD' : '';

      if (!/^HB-[A-Z0-9\-]+$/.test(orderNumber) || !Number.isFinite(amount) || amount <= 0 || !currency) {
        res.status(400).json({ error: 'Paramètres de paiement invalides.' });
        return;
      }

      try {
        const accessToken = await fetchOrangeMoneyAccessToken(
          om.baseUrl,
          om.clientId,
          om.clientSecret
        );
        const appUrl = resolvePublicOrigin(req);

        const omRes = await fetch(
          `${om.baseUrl}/orange-money-webpay/cd/v1/webpayment`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({
              merchant_key: om.merchantKey,
              currency,
              order_id: orderNumber,
              amount: Math.round(amount * 100) / 100,
              return_url: `${appUrl}/?payment_return=${encodeURIComponent(orderNumber)}`,
              cancel_url: `${appUrl}/?payment_cancel=${encodeURIComponent(orderNumber)}`,
              notif_url: `${appUrl}/api/payments/orange-money/webhook`,
              lang: 'fr',
              reference: 'HOPE BOOST',
            }),
          }
        );

        const omJson = (await omRes.json()) as {
          pay_token?: string;
          payment_url?: string;
          notif_token?: string;
          message?: string;
        };

        if (!omRes.ok || !omJson.payment_url || !omJson.pay_token) {
          res.status(502).json({
            error:
              omJson.message ||
              'Erreur retournée par la passerelle Orange Money RDC.',
          });
          return;
        }

        res.json({
          apiConfigured: true,
          payToken: omJson.pay_token,
          paymentUrl: omJson.payment_url,
          notifToken: omJson.notif_token || '',
        });
      } catch (error) {
        res.status(502).json({
          error:
            error instanceof Error
              ? error.message
              : 'Impossible de joindre la passerelle Orange Money RDC.',
        });
      }
    }
  );

  // 3. Official Orange Money RDC Transaction Verification
  app.post(
    '/api/payments/orange-money/verify',
    verifyFirebaseCaller,
    async (req: AuthenticatedRequest, res: Response) => {
      const body = req.body as {
        orderNumber?: unknown;
        amount?: unknown;
        payToken?: unknown;
      };

      const orderNumber =
        typeof body.orderNumber === 'string' ? body.orderNumber.trim() : '';
      const amount = Number(body.amount);
      const payToken =
        typeof body.payToken === 'string' ? body.payToken.trim() : '';

      if (!/^HB-[A-Z0-9\-]+$/.test(orderNumber)) {
        res.status(400).json({ error: 'Référence de commande invalide.' });
        return;
      }

      const webhookMatch = verifiedWebhooks.get(orderNumber);
      if (webhookMatch && webhookMatch.status === 'SUCCESS') {
        res.json({
          verified: true,
          providerStatus: 'SUCCESS',
          txnid: webhookMatch.txnid,
          source: 'webhook',
        });
        return;
      }

      const om = getOrangeMoneyConfig();
      if (!om.configured) {
        res.status(503).json({
          apiConfigured: false,
          verified: false,
          message:
            "La vérification automatique API Orange Money RDC n'est pas encore activée. La confirmation est effectuée manuellement par l'administrateur.",
        });
        return;
      }

      if (!payToken || !Number.isFinite(amount) || amount <= 0) {
        res.status(400).json({
          verified: false,
          error: 'Jeton payToken et montant requis pour vérifier auprès d’Orange Money.',
        });
        return;
      }

      try {
        const accessToken = await fetchOrangeMoneyAccessToken(
          om.baseUrl,
          om.clientId,
          om.clientSecret
        );

        const statusRes = await fetch(
          `${om.baseUrl}/orange-money-webpay/cd/v1/transactionstatus`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify({
              order_id: orderNumber,
              amount: Math.round(amount * 100) / 100,
              pay_token: payToken,
            }),
          }
        );

        const statusJson = (await statusRes.json()) as {
          status?: string;
          txnid?: string;
        };

        if (!statusRes.ok) {
          res.status(502).json({
            verified: false,
            error: 'Impossible de vérifier le statut auprès d’Orange Money.',
          });
          return;
        }

        const providerStatus = String(statusJson.status || 'PENDING').toUpperCase();
        res.json({
          apiConfigured: true,
          verified: providerStatus === 'SUCCESS',
          providerStatus,
          txnid: statusJson.txnid || '',
          source: 'api_poll',
        });
      } catch (error) {
        res.status(502).json({
          verified: false,
          error:
            error instanceof Error
              ? error.message
              : 'Erreur lors de la vérification Orange Money.',
        });
      }
    }
  );

  // 4. Official Orange Money RDC Webhook Endpoint
  app.post('/api/payments/orange-money/webhook', (req: Request, res: Response) => {
    const om = getOrangeMoneyConfig();
    if (!om.webhookSecret) {
      res.status(503).json({ error: 'Webhook non configuré.' });
      return;
    }

    const body = req.body as {
      status?: unknown;
      notif_token?: unknown;
      txnid?: unknown;
      order_id?: unknown;
      amount?: unknown;
    };

    const providedToken =
      typeof body.notif_token === 'string' ? body.notif_token : '';
    const headerSecret =
      typeof req.headers['x-orange-signature'] === 'string'
        ? req.headers['x-orange-signature']
        : providedToken;

    const expectedBuf = Buffer.from(om.webhookSecret);
    const actualBuf = Buffer.from(headerSecret);

    if (
      expectedBuf.length !== actualBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, actualBuf)
    ) {
      res.status(401).json({ error: 'Signature webhook invalide.' });
      return;
    }

    const orderNumber =
      typeof body.order_id === 'string' ? body.order_id.trim() : '';
    if (!/^HB-[A-Z0-9\-]+$/.test(orderNumber)) {
      res.status(400).json({ error: 'order_id invalide.' });
      return;
    }

    verifiedWebhooks.set(orderNumber, {
      orderNumber,
      txnid: typeof body.txnid === 'string' ? body.txnid : '',
      status: String(body.status || '').toUpperCase(),
      amount: String(body.amount || ''),
      receivedAt: new Date().toISOString(),
    });

    res.json({ received: true });
  });

  // 5. Secure Screenshot Upload & Serving for Manual Orange Money Payment Proof
  app.post(
    '/api/uploads/payment-proof',
    verifyFirebaseCaller,
    (req: AuthenticatedRequest, res: Response) => {
      handleSecureImageUpload(
        UPLOAD_PROOFS_ROOT,
        '/api/uploads/payment-proof',
        req,
        res
      );
    }
  );

  app.get('/api/uploads/payment-proof/:filename', (req: Request, res: Response) => {
    serveSecureUploadedImage(
      UPLOAD_PROOFS_ROOT,
      'private, max-age=86400',
      req,
      res
    );
  });

  // 6. Secure Admin Upload & Serving for Service Catalog Images
  app.post(
    '/api/uploads/service-image',
    verifyFirebaseCaller,
    verifyAdminCaller,
    (req: AuthenticatedRequest, res: Response) => {
      handleSecureImageUpload(
        UPLOAD_SERVICES_ROOT,
        '/api/uploads/service-image',
        req,
        res
      );
    }
  );

  app.get('/api/uploads/service-image/:filename', (req: Request, res: Response) => {
    serveSecureUploadedImage(
      UPLOAD_SERVICES_ROOT,
      'public, max-age=86400',
      req,
      res
    );
  });

  // 7. Supplier / SMM Provider API Automation Routes (Honest manual fallback if unconfigured)
  app.get(
    '/api/providers/status',
    verifyFirebaseCaller,
    verifyAdminCaller,
    (_req: AuthenticatedRequest, res: Response) => {
      const cfg = getProviderApiConfig();
      res.json({
        apiConfigured: cfg.configured,
        providerHost: cfg.providerHost,
        mode: cfg.configured ? 'provider_api_ready' : 'manual_only',
      });
    }
  );

  app.post(
    '/api/providers/dispatch',
    verifyFirebaseCaller,
    verifyAdminCaller,
    async (req: AuthenticatedRequest, res: Response) => {
      const cfg = getProviderApiConfig();
      if (!cfg.configured) {
        res.status(503).json({
          apiConfigured: false,
          fallbackManual: true,
          message:
            "Aucune API fournisseur n'est configurée (variables serveur PROVIDER_API_URL et PROVIDER_API_KEY absentes). Veuillez traiter la commande manuellement.",
        });
        return;
      }

      const body = req.body as {
        orderNumber?: unknown;
        providerServiceId?: unknown;
        targetLink?: unknown;
        quantity?: unknown;
      };

      const orderNumber = typeof body.orderNumber === 'string' ? body.orderNumber.trim() : '';
      const providerServiceId =
        typeof body.providerServiceId === 'string' ? body.providerServiceId.trim() : '';
      const targetLink = typeof body.targetLink === 'string' ? body.targetLink.trim() : '';
      const quantity = Number(body.quantity);

      if (
        !/^HB-[A-Z0-9\-]+$/.test(orderNumber) ||
        !providerServiceId ||
        targetLink.length < 3 ||
        !Number.isFinite(quantity) ||
        quantity < 1
      ) {
        res.status(400).json({
          error:
            'Paramètres incomplets : vérifiez l’ID service fournisseur configuré sur ce service, le lien et la quantité.',
        });
        return;
      }

      try {
        const params = new URLSearchParams({
          key: cfg.apiKey,
          action: 'add',
          service: providerServiceId,
          link: targetLink,
          quantity: String(Math.round(quantity)),
        });

        const providerRes = await fetch(cfg.apiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Accept: 'application/json',
          },
          body: params.toString(),
        });

        const json = (await providerRes.json()) as {
          order?: string | number;
          error?: string;
        };

        if (!providerRes.ok || json.error || !json.order) {
          res.status(502).json({
            error:
              json.error ||
              `Le fournisseur a refusé la requête (HTTP ${providerRes.status}).`,
          });
          return;
        }

        res.json({
          dispatched: true,
          providerOrderId: String(json.order),
          orderNumber,
        });
      } catch (err) {
        res.status(502).json({
          error:
            err instanceof Error
              ? err.message
              : 'Impossible de contacter l’API du fournisseur.',
        });
      }
    }
  );

  app.post(
    '/api/providers/check-status',
    verifyFirebaseCaller,
    verifyAdminCaller,
    async (req: AuthenticatedRequest, res: Response) => {
      const cfg = getProviderApiConfig();
      if (!cfg.configured) {
        res.status(503).json({
          apiConfigured: false,
          fallbackManual: true,
          message: "Aucune API fournisseur configurée sur ce serveur.",
        });
        return;
      }

      const body = req.body as { providerOrderId?: unknown };
      const providerOrderId =
        typeof body.providerOrderId === 'string' ? body.providerOrderId.trim() : '';

      if (!providerOrderId) {
        res.status(400).json({ error: 'providerOrderId requis.' });
        return;
      }

      try {
        const params = new URLSearchParams({
          key: cfg.apiKey,
          action: 'status',
          order: providerOrderId,
        });

        const providerRes = await fetch(cfg.apiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Accept: 'application/json',
          },
          body: params.toString(),
        });

        const json = (await providerRes.json()) as {
          status?: string;
          remains?: string | number;
          start_count?: string | number;
          error?: string;
        };

        if (!providerRes.ok || json.error) {
          res.status(502).json({
            error: json.error || 'Impossible de récupérer le statut fournisseur.',
          });
          return;
        }

        res.json({
          providerOrderId,
          providerStatus: String(json.status || 'Inconnu'),
          remains: json.remains ?? '',
          startCount: json.start_count ?? '',
        });
      } catch (err) {
        res.status(502).json({
          error:
            err instanceof Error
              ? err.message
              : 'Erreur lors de la vérification du statut fournisseur.',
        });
      }
    }
  );

  // Frontend middleware / static production serving
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`HOPE BOOST server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start HOPE BOOST server:', err);
  process.exit(1);
});
