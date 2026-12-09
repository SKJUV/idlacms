import { account } from './appwrite';
import { BASE_URL, wrapInInstitutionalEmailTemplate } from './emailTemplates';

export type FlexPayStatus = 'pending' | 'approved' | 'rejected';
export type FlexPayPaymentStatus = 'pending' | 'confirmed' | 'rejected';

export interface FlexPayApplication {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  country: string;
  programId?: string;
  programTitle: string;
  programPriceText?: string;
  programTuitionAmount?: number;
  currentStudyLevel: string;
  academicYear?: string;
  requestedAmount?: number;
  status: FlexPayStatus;
  fundedAmount?: number;
  repaymentAmount?: number;
  repaymentStartDate?: string;
  repaymentEndDate?: string;
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FlexPayPayment {
  id: string;
  applicationId: string;
  studentEmail: string;
  amount: number;
  paymentDate: string;
  reference?: string;
  status: FlexPayPaymentStatus;
  adminNote?: string;
  createdAt: string;
  reviewedAt?: string;
}

export interface FlexPayNotification {
  id: string;
  applicationId: string;
  studentEmail: string;
  title: string;
  message: string;
  type: 'payment_reminder' | string;
  createdAt: string;
  createdBy?: string;
}

export interface FlexPayAdminResponse {
  applications: FlexPayApplication[];
  payments: FlexPayPayment[];
  notifications: FlexPayNotification[];
}

export interface FlexPayApplicationInput {
  name: string;
  email: string;
  phone: string;
  address: string;
  country: string;
  programId?: string;
  programTitle: string;
  programPriceText?: string;
  currentStudyLevel: string;
  academicYear?: string;
  requestedAmount?: number;
}

export function getFlexPayBalance(repaymentAmount: number | undefined, payments: FlexPayPayment[]) {
  // Pending declarations reduce the amount available for a new submission, not the official balance until confirmed.
  const confirmedPaid = payments
    .filter((payment) => payment.status === 'confirmed')
    .reduce((sum, payment) => sum + payment.amount, 0);
  return {
    confirmedPaid,
    remaining: Math.max(0, (repaymentAmount || 0) - confirmedPaid),
  };
}

export function getFlexPayTuitionCoverage(programTuitionAmount?: number, fundedAmount?: number) {
  const tuitionAmount = Math.max(0, Number(programTuitionAmount || 0));
  const funded = Math.max(0, Number(fundedAmount || 0));
  // Funding above tuition cannot represent additional fee coverage.
  const coverageAmount = Math.min(tuitionAmount, funded);
  return {
    tuitionAmount,
    coverageAmount,
    uncoveredAmount: Math.max(0, tuitionAmount - coverageAmount),
    coveragePercent: tuitionAmount ? Math.round((coverageAmount / tuitionAmount) * 100) : 0,
  };
}

export function parseProgramTuitionAmount(price?: string): number | undefined {
  if (!price) return undefined;

  const toAmount = (value: string) => {
    const amount = Number(value.replace(/\D/g, ''));
    return Number.isSafeInteger(amount) && amount > 0 ? amount : undefined;
  };
  // Prefer an explicit program total, then an annual fee; ambiguous catalog prices stay for admin review.
  const total = price.match(/\btotal\b[^0-9]*([\d][\d\s.,]*?)\s*(?:FCFA|CFA)\b/i);
  if (total) return toAmount(total[1]);

  if (/\b(?:USD|EUR|GBP|CAD)\b/i.test(price)) return undefined;

  const annual = price.match(/([\d][\d\s.,]*?)\s*(?:FCFA|CFA)\s*\/\s*(?:an|année|year)\b/i);
  if (annual) return toAmount(annual[1]);

  const amounts = [...price.matchAll(/([\d][\d\s.,]*?)\s*(?:FCFA|CFA)\b/gi)];
  return amounts.length === 1 ? toAmount(amounts[0][1]) : undefined;
}

async function request<T>(
  method: string,
  body?: object,
  authenticated = true,
  query = '',
): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (authenticated) {
    const jwt = await account.createJWT();
    headers.Authorization = `Bearer ${jwt.jwt}`;
  }

  const response = await fetch(`/api/flexpay${query}`, {
    method,
    headers,
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(result.error || `Flex-Pay request failed (${response.status})`);
  }
  return result as T;
}

export const flexPayApi = {
  submitApplication: (input: FlexPayApplicationInput) =>
    request<{ id: string; status: FlexPayStatus }>('POST', input, false),
  getStudentRecord: () =>
    request<{ application: FlexPayApplication | null; payments: FlexPayPayment[]; notifications: FlexPayNotification[] }>('GET'),
  listAdminRecords: () => request<FlexPayAdminResponse>('GET', undefined, true, '?scope=admin'),
  submitPayment: (input: { applicationId: string; amount: number; paymentDate: string; reference?: string }) =>
    request<{ payment: FlexPayPayment }>('POST', { action: 'payment', ...input }),
  updateApplication: (input: {
    id: string;
    status: 'approved' | 'rejected';
    programTuitionAmount?: number;
    fundedAmount?: number;
    repaymentAmount?: number;
    repaymentStartDate?: string;
    repaymentEndDate?: string;
    adminNotes?: string;
  }) => request<{ success: true }>('PATCH', { action: 'application', ...input }),
  updatePayment: (input: { id: string; status: 'confirmed' | 'rejected'; adminNote?: string }) =>
    request<{ success: true }>('PATCH', { action: 'payment', ...input }),
  sendPaymentReminder: (input: { applicationId: string; message?: string }) =>
    request<{
      notification: FlexPayNotification;
      remaining: number;
      confirmedPaid: number;
      pendingAmount: number;
      application: FlexPayApplication;
    }>('POST', { action: 'reminder', ...input }),
  deleteApplication: (id: string) => request<{ success: true }>('DELETE', { id }),
};

function escapeEmailHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

async function sendEmail(to: string, subject: string, html: string) {
  const response = await fetch('/api/resend', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ to, subject, html }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(result.error || `Email delivery failed (${response.status})`);
  }
}

export async function sendFlexPayRegistrationEmail(name: string, email: string) {
  const safeName = escapeEmailHtml(name);
  const html = wrapInInstitutionalEmailTemplate({
    title: 'Demande IDLA FLEX-PAY reçue',
    greeting: `Bonjour ${safeName},`,
    paragraphs: [
      'Votre demande d’accompagnement FLEX-PAY a bien été enregistrée.',
      'Votre dossier est en attente d’examen par IDLA. Notre équipe vous communiquera sa décision et, le cas échéant, les modalités financières applicables. Cette demande ne vaut pas admission et ne garantit pas l’obtention d’un financement.',
    ],
    calloutTitle: 'Prochaine étape',
    calloutItems: [{ value: 'Le service compétent étudiera votre demande et vous contactera à l’adresse indiquée.' }],
  });
  await sendEmail(email, 'IDLA FLEX-PAY — Demande enregistrée', html);
}

export async function sendFlexPayDecisionEmail(
  application: FlexPayApplication,
  status: 'approved' | 'rejected',
) {
  const { subject, html } = buildFlexPayDecisionEmail(application, status);
  await sendEmail(application.email, subject, html);
}

export function buildFlexPayDecisionEmail(
  application: FlexPayApplication,
  status: 'approved' | 'rejected',
) {
  const safeName = escapeEmailHtml(application.name);
  const isApproved = status === 'approved';
  const tuitionCoverage = getFlexPayTuitionCoverage(application.programTuitionAmount, application.fundedAmount);
  const formatMoney = (amount?: number) => amount == null ? 'Non précisé' : `${amount.toLocaleString('fr-FR')} FCFA`;
  const formatDate = (date?: string) => {
    if (!date) return 'Non précisée';
    const parsedDate = new Date(`${date}T00:00:00`);
    return Number.isNaN(parsedDate.getTime()) ? escapeEmailHtml(date) : parsedDate.toLocaleDateString('fr-FR');
  };
  const subject = isApproved
    ? 'IDLA FLEX-PAY — Demande validée'
    : 'IDLA FLEX-PAY — Réponse à votre demande';
  const paragraphs = isApproved
    ? [
        `Après examen de votre dossier, IDLA a accepté votre demande FLEX-PAY pour le programme ${escapeEmailHtml(application.programTitle)}${application.academicYear ? ` (${escapeEmailHtml(application.academicYear)})` : ''}. Les montants et la période ci-dessous sont les modalités validées.`,
        `Important : le reste des frais de scolarité (${formatMoney(tuitionCoverage.uncoveredAmount)}) n’est pas couvert par FLEX-PAY et reste à régler auprès d’IDLA. Ce montant est distinct du remboursement FLEX-PAY. Si vous n’avez pas reçu les instructions ou le canal officiel de règlement, contactez IDLA avant d’effectuer un paiement.`,
        `Prochaines étapes : connectez-vous à votre espace étudiant avec l’adresse e-mail de votre demande, puis ouvrez la rubrique FLEX-PAY pour consulter votre dossier. Réglez les frais de scolarité non couverts selon les instructions officielles d’IDLA.`,
        `Pour rembourser le financement FLEX-PAY, effectuez vos versements pendant la période indiquée et déclarez chaque paiement dans votre espace étudiant en précisant le montant, la date et, si disponible, la référence. Chaque déclaration reste en attente jusqu’à vérification par IDLA; seuls les versements confirmés sont déduits du solde.`,
        ...(application.adminNotes ? [`Précision de l’équipe IDLA : ${escapeEmailHtml(application.adminNotes)}`] : []),
      ]
    : [
        'Après examen de votre dossier, IDLA ne peut pas donner une suite favorable à votre demande FLEX-PAY à ce stade.',
        application.adminNotes ? `Motif ou précision : ${escapeEmailHtml(application.adminNotes)}` : 'Pour toute précision, contactez le service des admissions.',
      ];
  const html = wrapInInstitutionalEmailTemplate({
    title: isApproved ? 'Décision FLEX-PAY — Demande validée' : 'Décision FLEX-PAY — Demande refusée',
    greeting: `Bonjour ${safeName},`,
    paragraphs,
    ...(isApproved ? {
      calloutTitle: 'Modalités FLEX-PAY validées',
      calloutItems: [
        { label: 'Programme', value: escapeEmailHtml(application.programTitle) },
        ...(application.academicYear ? [{ label: 'Année académique', value: escapeEmailHtml(application.academicYear) }] : []),
        { label: 'Frais de scolarité confirmés', value: formatMoney(application.programTuitionAmount) },
        { label: 'Montant demandé', value: formatMoney(application.requestedAmount) },
        { label: 'Montant financé par FLEX-PAY', value: formatMoney(application.fundedAmount) },
        { label: 'Couverture des frais', value: `${tuitionCoverage.coveragePercent}%` },
        { label: 'Frais de scolarité restant à payer', value: formatMoney(tuitionCoverage.uncoveredAmount) },
        { label: 'Total à rembourser à FLEX-PAY', value: formatMoney(application.repaymentAmount) },
        { label: 'Période de remboursement', value: `${formatDate(application.repaymentStartDate)} — ${formatDate(application.repaymentEndDate)}` },
      ],
      ctaButton: { text: 'Accéder à mon espace étudiant', url: BASE_URL },
    } : {}),
  });
  return { subject, html };
}

export async function sendFlexPayPaymentReminderEmail(
  application: FlexPayApplication,
  notification: FlexPayNotification,
  remaining: number,
) {
  const paragraphs = notification.message
    .split('\n')
    .filter(Boolean)
    .map(escapeEmailHtml);
  const html = wrapInInstitutionalEmailTemplate({
    title: 'Rappel de paiement IDLA FLEX-PAY',
    greeting: `Bonjour ${escapeEmailHtml(application.name)},`,
    paragraphs,
    calloutTitle: 'Votre échéance FLEX-PAY',
    calloutItems: [
      { label: 'Programme', value: escapeEmailHtml(application.programTitle) },
      { label: 'Solde restant à régler', value: `${remaining.toLocaleString('fr-FR')} FCFA` },
      { label: 'Fin prévue', value: escapeEmailHtml(application.repaymentEndDate || 'À confirmer avec IDLA') },
    ],
  });
  await sendEmail(application.email, 'IDLA FLEX-PAY — Rappel de paiement', html);
}

