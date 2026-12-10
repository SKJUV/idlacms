import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  BellRing,
  CalendarDays,
  CheckCircle2,
  Clock3,
  CreditCard,
  GraduationCap,
  Percent,
  RefreshCw,
  WalletCards,
} from 'lucide-react';
import {
  flexPayApi,
  getFlexPayBalance,
  getFlexPayTuitionCoverage,
  type FlexPayApplication,
  type FlexPayNotification,
  type FlexPayPayment,
} from '../../lib/flexpay';

interface StudentFlexPayProps {
  setActiveTab?: (tab: any) => void;
}

const money = (amount?: number) => `${Number(amount || 0).toLocaleString('fr-FR')} FCFA`;
const dateLabel = (date?: string) => date
  ? new Date(date).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })
  : 'À définir';

export default function StudentFlexPay({ setActiveTab }: StudentFlexPayProps) {
  const [application, setApplication] = useState<FlexPayApplication | null>(null);
  const [payments, setPayments] = useState<FlexPayPayment[]>([]);
  const [notifications, setNotifications] = useState<FlexPayNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [reference, setReference] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const refresh = async () => {
    setError('');
    setLoading(true);
    try {
      const result = await flexPayApi.getStudentRecord();
      setApplication(result.application);
      setPayments(result.payments);
      setNotifications(result.notifications || []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Impossible de charger votre dossier FLEX-PAY.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const balance = useMemo(() => getFlexPayBalance(application?.repaymentAmount, payments), [application, payments]);
  const tuitionCoverage = useMemo(
    () => getFlexPayTuitionCoverage(application?.programTuitionAmount, application?.fundedAmount),
    [application],
  );
  const progress = application?.repaymentAmount
    ? Math.min(100, Math.round((balance.confirmedPaid / application.repaymentAmount) * 100))
    : 0;
  const pendingTotal = payments
    .filter((payment) => payment.status === 'pending')
    .reduce((sum, payment) => sum + payment.amount, 0);
  // The API reserves pending declarations, so keep the form's maximum in sync with what it will accept.
  const amountAvailableToSubmit = Math.max(0, balance.remaining - pendingTotal);

  const submitPayment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!application) return;
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      await flexPayApi.submitPayment({
        applicationId: application.id,
        amount: Number(amount),
        paymentDate,
        reference: reference.trim() || undefined,
      });
      setAmount('');
      setReference('');
      setSuccess('Votre versement a été enregistré et transmis à IDLA pour vérification.');
      await refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Impossible d’enregistrer ce versement.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-bg-primary px-4 py-8 text-text-primary sm:px-6 lg:px-10">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.18em] text-cyan-700 dark:text-cyan-300">
              <WalletCards className="h-4 w-4" /> IDLA FLEX-PAY
            </p>
            <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Mon accompagnement financier</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-text-secondary">Consultez la décision, les modalités validées et l’avancement de vos versements.</p>
          </div>
          <button onClick={() => void refresh()} disabled={loading} className="inline-flex items-center justify-center gap-2 self-start rounded-xl border border-border-primary bg-bg-secondary px-4 py-2.5 text-xs font-bold text-text-primary transition hover:border-cyan-300 hover:text-cyan-800 disabled:opacity-50 sm:self-auto">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Actualiser
          </button>
        </div>

        {error && <div role="alert" className="mt-6 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}
        {success && <div role="status" className="mt-6 flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />{success}</div>}

        {loading ? (
          <div className="mt-10 rounded-2xl border border-border-primary bg-bg-secondary p-12 text-center text-sm text-text-secondary">Chargement sécurisé de votre dossier…</div>
        ) : !application ? (
          <div className="mt-8 rounded-3xl border border-border-primary bg-bg-secondary p-8 text-center shadow-sm sm:p-14">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-cyan-500/10 text-cyan-700 dark:text-cyan-300"><WalletCards className="h-8 w-8" /></div>
            <h2 className="mt-5 text-2xl font-black text-text-primary">Aucune demande FLEX-PAY liée à ce compte</h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-text-secondary">Si vous avez déposé une demande avec une autre adresse e-mail, connectez-vous au compte correspondant. Sinon, découvrez le programme et envoyez une demande.</p>
            <button onClick={() => setActiveTab?.('flexpay')} className="mt-6 inline-flex items-center gap-2 rounded-xl bg-slate-950 px-5 py-3 text-sm font-bold text-white transition hover:bg-cyan-700 dark:bg-cyan-700">Découvrir FLEX-PAY <ArrowRight className="h-4 w-4" /></button>
          </div>
        ) : (
          <>
            <section className="mt-8 overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-cyan-950 p-6 text-white shadow-xl sm:p-9">
              <div className="flex flex-col justify-between gap-5 md:flex-row md:items-start">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] font-black uppercase tracking-[0.15em]">
                    {application.status === 'approved' ? <BadgeCheck className="h-3.5 w-3.5 text-emerald-300" /> : <Clock3 className="h-3.5 w-3.5 text-amber-300" />}
                    {application.status === 'approved' ? 'Demande validée' : application.status === 'rejected' ? 'Demande rejetée' : 'En attente de validation'}
                  </span>
                  <h2 className="mt-4 text-2xl font-black">{application.programTitle}</h2>
                  <p className="mt-1 text-sm text-slate-300">Niveau déclaré : {application.currentStudyLevel} {application.academicYear ? `• ${application.academicYear}` : ''}</p>
                </div>
                <div className="text-sm text-slate-300">Demande déposée le <span className="font-bold text-white">{dateLabel(application.createdAt)}</span></div>
              </div>
              {application.status === 'pending' && <p className="mt-6 max-w-3xl rounded-xl border border-amber-300/15 bg-amber-300/[0.08] p-4 text-xs leading-6 text-amber-100">Votre demande est en cours d’examen. Les montants, la période et un éventuel échéancier seront définis uniquement après décision formelle d’IDLA. Aucune admission ou aide financière n’est automatique.</p>}
              {application.status === 'rejected' && <p className="mt-6 max-w-3xl rounded-xl border border-rose-300/15 bg-rose-300/[0.08] p-4 text-xs leading-6 text-rose-100">{application.adminNotes || 'Votre demande n’a pas été retenue. Contactez IDLA pour toute précision.'}</p>}
            </section>

            {notifications.length > 0 && (
              <section className="mt-5 rounded-2xl border border-cyan-200 bg-cyan-50 p-5 dark:border-cyan-900 dark:bg-cyan-950/40 sm:p-6">
                <div className="flex items-center gap-2 text-cyan-800 dark:text-cyan-200"><BellRing className="h-5 w-5" /><h3 className="font-black">Messages FLEX-PAY</h3></div>
                <div className="mt-4 space-y-3">
                  {[...notifications].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((notification) => (
                    <article key={notification.id} className="rounded-xl border border-cyan-200/70 bg-bg-secondary p-4 dark:border-cyan-900">
                      <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-center"><h4 className="text-sm font-extrabold text-text-primary">{notification.title}</h4><time className="text-[11px] text-text-secondary">{dateLabel(notification.createdAt)}</time></div>
                      <p className="mt-2 whitespace-pre-line text-sm leading-6 text-text-secondary">{notification.message}</p>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {application.status === 'approved' && (
              <>
                <section className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {[
                    { label: 'Frais de scolarité du programme', value: application.programTuitionAmount ? money(application.programTuitionAmount) : 'À confirmer avec IDLA', icon: GraduationCap, color: 'text-violet-700 bg-violet-500/10 dark:text-violet-300' },
                    { label: 'Montant demandé', value: application.requestedAmount != null ? money(application.requestedAmount) : 'Non précisé', icon: WalletCards, color: 'text-cyan-700 bg-cyan-500/10 dark:text-cyan-300' },
                    { label: 'Financement accordé', value: money(application.fundedAmount), icon: CheckCircle2, color: 'text-emerald-700 bg-emerald-500/10 dark:text-emerald-300' },
                    { label: 'Couverture des frais', value: application.programTuitionAmount ? `${tuitionCoverage.coveragePercent}%` : 'À confirmer', icon: Percent, color: 'text-blue-700 bg-blue-500/10 dark:text-blue-300' },
                    { label: 'Reste des frais de scolarité à payer', value: application.programTuitionAmount ? money(tuitionCoverage.uncoveredAmount) : 'À confirmer avec IDLA', icon: CreditCard, color: 'text-amber-700 bg-amber-500/10 dark:text-amber-300' },
                    { label: 'Reste à rembourser à FLEX-PAY', value: money(balance.remaining), icon: Clock3, color: 'text-rose-700 bg-rose-500/10 dark:text-rose-300' },
                  ].map(({ label, value, icon: Icon, color }) => (
                    <article key={label} className="rounded-2xl border border-border-primary bg-bg-secondary p-5 shadow-sm">
                      <div className="flex items-center justify-between gap-3"><span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${color}`}><Icon className="h-5 w-5" /></span><span className="text-right text-[10px] font-bold uppercase tracking-wider text-text-secondary">{label}</span></div>
                      <p className="mt-4 text-xl font-black text-text-primary">{value}</p>
                    </article>
                  ))}
                </section>

                <section className="mt-5 rounded-2xl border border-border-primary bg-bg-secondary p-6 shadow-sm sm:p-7">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div><h3 className="text-lg font-black">Répartition des frais de scolarité</h3><p className="mt-1 text-xs leading-5 text-text-secondary">La couverture compare le financement FLEX-PAY accordé aux frais confirmés par IDLA pour ce programme.</p></div>
                    <span className="rounded-full bg-cyan-500/10 px-3 py-1.5 text-sm font-black text-cyan-800 dark:text-cyan-200">{application.programTuitionAmount ? `${tuitionCoverage.coveragePercent}% couvert` : 'Frais à confirmer'}</span>
                  </div>
                  <div className="mt-5 h-3 overflow-hidden rounded-full bg-bg-primary">
                    <div className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-500 transition-all" style={{ width: `${tuitionCoverage.coveragePercent}%` }} />
                  </div>
                  <div className="mt-4 grid gap-3 text-xs sm:grid-cols-3">
                    <p className="rounded-xl bg-bg-primary p-3 text-text-secondary"><span className="block font-bold text-text-primary">Frais confirmés</span>{application.programTuitionAmount ? money(tuitionCoverage.tuitionAmount) : 'À confirmer avec IDLA'}</p>
                    <p className="rounded-xl bg-bg-primary p-3 text-text-secondary"><span className="block font-bold text-text-primary">Financement affecté</span>{money(tuitionCoverage.coverageAmount)}</p>
                    <p className="rounded-xl bg-bg-primary p-3 text-text-secondary"><span className="block font-bold text-text-primary">À votre charge hors remboursement</span>{application.programTuitionAmount ? money(tuitionCoverage.uncoveredAmount) : 'À confirmer avec IDLA'}</p>
                  </div>
                </section>

                <section className="mt-5 grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
                  <article className="rounded-2xl border border-border-primary bg-bg-secondary p-6 shadow-sm sm:p-7">
                    <div className="flex items-center justify-between gap-4">
                      <div><h3 className="text-lg font-black">Progression des remboursements</h3><p className="mt-1 text-xs text-text-secondary">Seuls les versements confirmés sont déduits du solde.</p></div>
                      <span className="text-2xl font-black text-cyan-700 dark:text-cyan-300">{progress}%</span>
                    </div>
                    <div className="mt-5 h-3 overflow-hidden rounded-full bg-bg-primary"><div className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-500 transition-all" style={{ width: `${progress}%` }} /></div>
                    <div className="mt-5 grid gap-4 sm:grid-cols-2">
                      <div className="rounded-xl bg-bg-primary p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-text-secondary">Début prévu</p><p className="mt-1 text-sm font-extrabold">{dateLabel(application.repaymentStartDate)}</p></div>
                      <div className="rounded-xl bg-bg-primary p-4"><p className="text-[10px] font-bold uppercase tracking-wider text-text-secondary">Fin prévue</p><p className="mt-1 text-sm font-extrabold">{dateLabel(application.repaymentEndDate)}</p></div>
                    </div>
                  </article>
                  <form onSubmit={submitPayment} className="space-y-4 rounded-2xl border border-border-primary bg-bg-secondary p-6 shadow-sm sm:p-7">
                    <div><h3 className="text-lg font-black">Déclarer un remboursement</h3><p className="mt-1 text-xs leading-5 text-text-secondary">Chaque remboursement à FLEX-PAY est vérifié par IDLA avant d’être comptabilisé.</p></div>
                    <label className="block space-y-1.5 text-xs font-bold text-text-secondary">Montant remboursé (FCFA)
                      <input className="w-full rounded-xl border border-border-primary bg-bg-primary px-3.5 py-2.5 text-sm text-text-primary outline-none focus:border-cyan-500 focus:ring-4 focus:ring-cyan-500/10" type="number" min="1" step="1" max={amountAvailableToSubmit} value={amount} onChange={(event) => setAmount(event.target.value)} required />
                    </label>
                    <label className="block space-y-1.5 text-xs font-bold text-text-secondary">Date du versement
                      <input className="w-full rounded-xl border border-border-primary bg-bg-primary px-3.5 py-2.5 text-sm text-text-primary outline-none focus:border-cyan-500 focus:ring-4 focus:ring-cyan-500/10" type="date" value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} required />
                    </label>
                    <label className="block space-y-1.5 text-xs font-bold text-text-secondary">Référence ou précision (facultatif)
                      <input className="w-full rounded-xl border border-border-primary bg-bg-primary px-3.5 py-2.5 text-sm text-text-primary outline-none focus:border-cyan-500 focus:ring-4 focus:ring-cyan-500/10" value={reference} onChange={(event) => setReference(event.target.value)} maxLength={255} />
                    </label>
                    <button disabled={submitting || amountAvailableToSubmit <= 0} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-3 text-sm font-extrabold text-white transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-cyan-700 dark:hover:bg-cyan-600">
                      {submitting ? 'Enregistrement…' : amountAvailableToSubmit <= 0 ? 'Versements en vérification' : 'Transmettre mon versement'} <ArrowRight className="h-4 w-4" />
                    </button>
                    {pendingTotal > 0 && <p className="text-center text-[11px] text-amber-700 dark:text-amber-300">{money(pendingTotal)} en attente de vérification.</p>}
                  </form>
                </section>

                <section className="mt-5 rounded-2xl border border-border-primary bg-bg-secondary p-6 shadow-sm sm:p-7">
                  <div className="flex items-center gap-2"><CalendarDays className="h-5 w-5 text-cyan-700 dark:text-cyan-300" /><h3 className="text-lg font-black">Historique des versements</h3></div>
                  {!payments.length ? (
                    <p className="mt-5 rounded-xl bg-bg-primary p-5 text-sm text-text-secondary">Aucun versement déclaré pour le moment.</p>
                  ) : (
                    <div className="mt-5 divide-y divide-border-primary">
                      {payments.map((payment) => (
                        <div key={payment.id} className="flex flex-col justify-between gap-3 py-4 sm:flex-row sm:items-center">
                          <div><p className="text-sm font-extrabold">{money(payment.amount)}</p><p className="mt-1 text-xs text-text-secondary">{dateLabel(payment.paymentDate)}{payment.reference ? ` • ${payment.reference}` : ''}</p></div>
                          <span className={`inline-flex w-fit items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider ${payment.status === 'confirmed' ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : payment.status === 'rejected' ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300' : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'}`}>
                            {payment.status === 'confirmed' ? 'Confirmé' : payment.status === 'rejected' ? 'Non retenu' : 'À vérifier'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
