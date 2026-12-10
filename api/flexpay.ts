import { Account, Client, Databases, ID, Query } from 'node-appwrite';

const DATABASE_ID = process.env.VITE_APPWRITE_DATABASE_ID || 'idla_cms';
const APPLICATIONS_COLLECTION = process.env.VITE_APPWRITE_COLLECTION_FLEXPAY_APPLICATIONS || 'flexpay_applications';
const PAYMENTS_COLLECTION = process.env.VITE_APPWRITE_COLLECTION_FLEXPAY_PAYMENTS || 'flexpay_payments';
const NOTIFICATIONS_COLLECTION = process.env.VITE_APPWRITE_COLLECTION_FLEXPAY_NOTIFICATIONS || 'flexpay_notifications';
const CMS_USERS_COLLECTION = process.env.VITE_APPWRITE_COLLECTION_CMS_USERS || 'cms_users';

type AuthContext = { email: string; isAdmin: boolean };

function getServiceClient() {
  const endpoint = process.env.VITE_APPWRITE_ENDPOINT;
  const projectId = process.env.VITE_APPWRITE_PROJECT_ID;
  const apiKey = process.env.APPWRITE_API_KEY;
  if (!endpoint || !projectId || !apiKey) {
    throw new Error('Appwrite server configuration is incomplete. Set VITE_APPWRITE_ENDPOINT, VITE_APPWRITE_PROJECT_ID and APPWRITE_API_KEY.');
  }
  return new Client().setEndpoint(endpoint).setProject(projectId).setKey(apiKey);
}

async function getAuthContext(req: any, databases: Databases): Promise<AuthContext> {
  // Use the caller's Appwrite JWT for identity; server-only API credentials never establish user roles.
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!token) throw Object.assign(new Error('Authentication required.'), { status: 401 });

  const jwtClient = new Client()
    .setEndpoint(process.env.VITE_APPWRITE_ENDPOINT || '')
    .setProject(process.env.VITE_APPWRITE_PROJECT_ID || '')
    .setJWT(token);
  const user = await new Account(jwtClient).get();
  const email = user.email.toLowerCase().trim();
  const hasAdminLabel = (user.labels || []).some((label: string) => ['admin', 'super admin'].includes(label.toLowerCase()));
  if (hasAdminLabel) return { email, isAdmin: true };

  const cmsUsers = await databases.listDocuments(DATABASE_ID, CMS_USERS_COLLECTION, [
    Query.equal('email', email),
    Query.limit(10),
  ]);
  const role = String(cmsUsers.documents[0]?.role || '').toLowerCase();
  return {
    email,
    isAdmin: ['admin', 'super admin', 'writer', 'marketer', 'oc'].includes(role),
  };
}

function normalizeApplication(input: any) {
  // Public intake captures requested details only; approved financial terms are written by admins later.
  const requiredFields = ['name', 'email', 'phone', 'address', 'country', 'programTitle', 'currentStudyLevel'];
  for (const field of requiredFields) {
    if (typeof input?.[field] !== 'string' || !input[field].trim()) {
      throw Object.assign(new Error(`Le champ "${field}" est obligatoire.`), { status: 400 });
    }
  }
  const email = String(input.email).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw Object.assign(new Error('Adresse e-mail invalide.'), { status: 400 });
  }
  const clean = (value: unknown, maxLength: number) => String(value || '').trim().slice(0, maxLength);
  const application = {
    name: clean(input.name, 255),
    email,
    phone: clean(input.phone, 80),
    address: clean(input.address, 1000),
    country: clean(input.country, 120),
    programId: clean(input.programId, 128),
    programTitle: clean(input.programTitle, 255),
    currentStudyLevel: clean(input.currentStudyLevel, 128),
    academicYear: clean(input.academicYear, 32),
    programPriceText: clean(input.programPriceText, 500),
    status: 'pending',
    adminNotes: '',
    repaymentStartDate: '',
    repaymentEndDate: '',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const requestedAmount = Number(input.requestedAmount);
  if (input.requestedAmount !== undefined && input.requestedAmount !== '' &&
      (!Number.isSafeInteger(requestedAmount) || requestedAmount <= 0)) {
    throw Object.assign(new Error('Le montant souhaité doit être un nombre entier positif.'), { status: 400 });
  }
  return input.requestedAmount !== undefined && input.requestedAmount !== ''
    ? { ...application, requestedAmount }
    : application;
}

function toApplication(document: any) {
  return { ...document, id: document.$id };
}

function toPayment(document: any) {
  return { ...document, id: document.$id };
}

function toNotification(document: any) {
  return { ...document, id: document.$id };
}

function dateIsValid(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export default async function handler(req: any, res: any) {
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.status(200).end();

  try {
    const serviceClient = getServiceClient();
    const databases = new Databases(serviceClient);
    const { action } = req.body || {};
    const requestUrl = new URL(req.url || '/', 'http://localhost');

    if (req.method === 'POST' && !action) {
      const application = normalizeApplication(req.body);
      const created = await databases.createDocument(
        DATABASE_ID,
        APPLICATIONS_COLLECTION,
        ID.unique(),
        application,
      );
      return res.status(201).json({ id: created.$id, status: created.status });
    }

    const auth = await getAuthContext(req, databases);
    if (req.method === 'GET') {
      if (requestUrl.searchParams.get('scope') === 'admin') {
        if (!auth.isAdmin) return res.status(403).json({ error: 'Accès administrateur requis.' });
        const [applications, payments, notifications] = await Promise.all([
          databases.listDocuments(DATABASE_ID, APPLICATIONS_COLLECTION, [Query.limit(5000)]),
          databases.listDocuments(DATABASE_ID, PAYMENTS_COLLECTION, [Query.limit(5000)]),
          databases.listDocuments(DATABASE_ID, NOTIFICATIONS_COLLECTION, [Query.limit(5000)]),
        ]);
        return res.status(200).json({
          applications: applications.documents.map(toApplication),
          payments: payments.documents.map(toPayment),
          notifications: notifications.documents.map(toNotification),
        });
      }

      const records = await databases.listDocuments(DATABASE_ID, APPLICATIONS_COLLECTION, [
        Query.equal('email', auth.email),
        Query.limit(5000),
      ]);
      const application = records.documents.sort((a: any, b: any) =>
        String(b.createdAt || '').localeCompare(String(a.createdAt || '')),
      )[0];
      if (!application) return res.status(200).json({ application: null, payments: [], notifications: [] });
      const payments = await databases.listDocuments(DATABASE_ID, PAYMENTS_COLLECTION, [
        Query.equal('applicationId', application.$id),
        Query.limit(5000),
      ]);
      const notifications = await databases.listDocuments(DATABASE_ID, NOTIFICATIONS_COLLECTION, [
        Query.equal('applicationId', application.$id),
        Query.limit(5000),
      ]);
      return res.status(200).json({
        application: toApplication(application),
        payments: payments.documents.map(toPayment),
        notifications: notifications.documents.map(toNotification),
      });
    }

    if (req.method === 'POST' && action === 'reminder') {
      if (!auth.isAdmin) return res.status(403).json({ error: 'Accès administrateur requis.' });
      const applicationId = String(req.body.applicationId || '').trim();
      if (!applicationId) return res.status(400).json({ error: 'Identifiant de dossier manquant.' });

      const application = await databases.getDocument(DATABASE_ID, APPLICATIONS_COLLECTION, applicationId);
      if (application.status !== 'approved') {
        return res.status(409).json({ error: 'Un rappel ne peut être envoyé que pour un dossier validé.' });
      }

      const paymentRecords = await databases.listDocuments(DATABASE_ID, PAYMENTS_COLLECTION, [
        Query.equal('applicationId', applicationId),
        Query.limit(5000),
      ]);
      const confirmedPaid = paymentRecords.documents
        .filter((payment: any) => payment.status === 'confirmed')
        .reduce((sum: number, payment: any) => sum + Number(payment.amount || 0), 0);
      // Exclude declared-but-unverified payments so reminders do not ask students to pay the same amount twice.
      const pendingAmount = paymentRecords.documents
        .filter((payment: any) => payment.status === 'pending')
        .reduce((sum: number, payment: any) => sum + Number(payment.amount || 0), 0);
      const remaining = Math.max(0, Number(application.repaymentAmount || 0) - confirmedPaid - pendingAmount);
      if (remaining <= 0) {
        return res.status(409).json({ error: 'Aucun solde FLEX-PAY restant à rappeler.' });
      }

      const adminMessage = typeof req.body.message === 'string' ? req.body.message.trim().slice(0, 1000) : '';
      // Save the dashboard notification first; the admin client sends email separately and reports delivery failures.
      const notification = await databases.createDocument(
        DATABASE_ID,
        NOTIFICATIONS_COLLECTION,
        ID.unique(),
        {
          applicationId,
          studentEmail: application.email,
          title: 'Rappel de paiement FLEX-PAY',
          message: [
            `Solde restant à rembourser : ${remaining.toLocaleString('fr-FR')} FCFA.`,
            pendingAmount > 0 ? `Versements en cours de vérification : ${pendingAmount.toLocaleString('fr-FR')} FCFA.` : '',
            application.repaymentEndDate ? `Date limite prévue : ${application.repaymentEndDate}.` : '',
            adminMessage,
          ].filter(Boolean).join('\n'),
          type: 'payment_reminder',
          createdAt: new Date().toISOString(),
          createdBy: auth.email,
        },
      );
      return res.status(201).json({
        notification: toNotification(notification),
        remaining,
        confirmedPaid,
        pendingAmount,
        application: toApplication(application),
      });
    }

    if (req.method === 'POST' && action === 'payment') {
      const applicationId = String(req.body.applicationId || '').trim();
      const amount = Number(req.body.amount);
      const paymentDate = String(req.body.paymentDate || '');
      if (!applicationId || !Number.isSafeInteger(amount) || amount <= 0 || !dateIsValid(paymentDate)) {
        return res.status(400).json({ error: 'Application, montant positif et date de versement valide requis.' });
      }
      const application = await databases.getDocument(DATABASE_ID, APPLICATIONS_COLLECTION, applicationId);
      if (application.email !== auth.email) return res.status(403).json({ error: 'Ce dossier FLEX-PAY ne vous appartient pas.' });
      if (application.status !== 'approved') return res.status(409).json({ error: 'Les versements sont disponibles après validation de votre dossier.' });

      const existing = await databases.listDocuments(DATABASE_ID, PAYMENTS_COLLECTION, [
        Query.equal('applicationId', applicationId),
        Query.limit(5000),
      ]);
      const reserved = existing.documents
        .filter((payment: any) => payment.status !== 'rejected')
        .reduce((sum: number, payment: any) => sum + Number(payment.amount || 0), 0);
      const due = Number(application.repaymentAmount || 0);
      if (due > 0 && reserved + amount > due) {
        return res.status(400).json({ error: 'Le versement dépasse le solde restant du plan validé.' });
      }
      const payment = await databases.createDocument(DATABASE_ID, PAYMENTS_COLLECTION, ID.unique(), {
        applicationId,
        studentEmail: auth.email,
        amount,
        paymentDate: new Date(`${paymentDate}T00:00:00.000Z`).toISOString(),
        reference: String(req.body.reference || '').trim().slice(0, 255),
        status: 'pending',
        adminNote: '',
        createdAt: new Date().toISOString(),
        reviewedAt: '',
      });
      return res.status(201).json({ payment: toPayment(payment) });
    }

    if (req.method === 'PATCH') {
      if (!auth.isAdmin) return res.status(403).json({ error: 'Accès administrateur requis.' });
      if (action === 'application') {
        const { id, status } = req.body;
        if (!id || !['approved', 'rejected'].includes(status)) {
          return res.status(400).json({ error: 'Identifiant et décision valides requis.' });
        }
        const updates: Record<string, unknown> = {
          status,
          adminNotes: String(req.body.adminNotes || '').trim().slice(0, 2000),
          updatedAt: new Date().toISOString(),
        };
        if (status === 'approved') {
          const programTuitionAmount = Number(req.body.programTuitionAmount);
          const fundedAmount = Number(req.body.fundedAmount);
          const repaymentAmount = Number(req.body.repaymentAmount);
          const startDate = String(req.body.repaymentStartDate || '');
          const endDate = String(req.body.repaymentEndDate || '');
          if (!Number.isSafeInteger(programTuitionAmount) || programTuitionAmount <= 0 ||
              !Number.isSafeInteger(fundedAmount) || fundedAmount <= 0 ||
              fundedAmount > programTuitionAmount ||
              !Number.isSafeInteger(repaymentAmount) || repaymentAmount <= 0 ||
              !dateIsValid(startDate) || !dateIsValid(endDate) || endDate < startDate) {
            return res.status(400).json({ error: 'Pour valider, indiquez des frais de scolarité, un financement inférieur ou égal à ces frais, un montant à rembourser et une période valide.' });
          }
          Object.assign(updates, {
            programTuitionAmount,
            fundedAmount,
            repaymentAmount,
            repaymentStartDate: startDate,
            repaymentEndDate: endDate,
          });
        }
        await databases.updateDocument(DATABASE_ID, APPLICATIONS_COLLECTION, id, updates);
        return res.status(200).json({ success: true });
      }
      if (action === 'payment') {
        const { id, status } = req.body;
        if (!id || !['confirmed', 'rejected'].includes(status)) {
          return res.status(400).json({ error: 'Identifiant et statut de versement valides requis.' });
        }
        await databases.updateDocument(DATABASE_ID, PAYMENTS_COLLECTION, id, {
          status,
          adminNote: String(req.body.adminNote || '').trim().slice(0, 1000),
          reviewedAt: new Date().toISOString(),
        });
        return res.status(200).json({ success: true });
      }
      return res.status(400).json({ error: 'Action FLEX-PAY inconnue.' });
    }

    if (req.method === 'DELETE') {
      if (!auth.isAdmin) return res.status(403).json({ error: 'Accès administrateur requis.' });
      const id = String(req.body.id || '').trim();
      if (!id) return res.status(400).json({ error: 'Identifiant de dossier manquant.' });
      const payments = await databases.listDocuments(DATABASE_ID, PAYMENTS_COLLECTION, [
        Query.equal('applicationId', id),
        Query.limit(5000),
      ]);
      const notifications = await databases.listDocuments(DATABASE_ID, NOTIFICATIONS_COLLECTION, [
        Query.equal('applicationId', id),
        Query.limit(5000),
      ]);
      await Promise.all(payments.documents.map((payment) =>
        databases.deleteDocument(DATABASE_ID, PAYMENTS_COLLECTION, payment.$id),
      ));
      await Promise.all(notifications.documents.map((notification) =>
        databases.deleteDocument(DATABASE_ID, NOTIFICATIONS_COLLECTION, notification.$id),
      ));
      await databases.deleteDocument(DATABASE_ID, APPLICATIONS_COLLECTION, id);
      return res.status(200).json({ success: true });
    }

    res.setHeader('Allow', ['GET', 'POST', 'PATCH', 'DELETE']);
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error: any) {
    const status = error.status || error.code || 500;
    if (status >= 500) console.error('[FlexPay API]', error);
    return res.status(status >= 400 && status < 600 ? status : 500).json({
      error: status === 401 ? error.message : (error.message || 'Erreur interne du service FLEX-PAY.'),
    });
  }
}
