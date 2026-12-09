import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BadgeCheck,
  BellRing,
  CalendarDays,
  Check,
  CircleDollarSign,
  Clock3,
  Eye,
  FileCheck2,
  RefreshCw,
  Trash2,
  WalletCards,
  X,
  XCircle,
} from 'lucide-react';
import {
  flexPayApi,
  getFlexPayBalance,
  getFlexPayTuitionCoverage,
  sendFlexPayDecisionEmail,
  sendFlexPayPaymentReminderEmail,
  parseProgramTuitionAmount,
  type FlexPayAdminResponse,
  type FlexPayApplication,
  type FlexPayPayment,
} from '../../lib/flexpay';
import type { Program } from '../../types';

type AdminView = 'pending' | 'approved' | 'rejected' | 'payments';

const money = (amount?: number) => `${Number(amount || 0).toLocaleString('fr-FR')} FCFA`;
const dateLabel = (date?: string) => date
  ? new Date(date).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })
  : '—';

const emptyData: FlexPayAdminResponse = { applications: [], payments: [], notifications: [] };

interface FlexPayManagementProps {
  programs: Program[];
}

function getCatalogPrice(application: FlexPayApplication, programs: Program[]) {
  const program = programs.find((item) => item.id === application.programId)
    || programs.find((item) => item.title.trim().toLowerCase() === application.programTitle.trim().toLowerCase());
  return application.programPriceText?.trim() || program?.price || '';
}

export default function FlexPayManagement({ programs }: FlexPayManagementProps) {
  const [data, setData] = useState<FlexPayAdminResponse>(emptyData);
  const [view, setView] = useState<AdminView>('pending');
  const [selected, setSelected] = useState<FlexPayApplication | null>(null);
  const [programTuitionAmount, setProgramTuitionAmount] = useState('');
  const [fundedAmount, setFundedAmount] = useState('');
  const [repaymentAmount, setRepaymentAmount] = useState('');
  const [repaymentAmountManuallyEdited, setRepaymentAmountManuallyEdited] = useState(false);
  const [repaymentStartDate, setRepaymentStartDate] = useState('');
  const [repaymentEndDate, setRepaymentEndDate] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [reminderMessage, setReminderMessage] = useState('');
  const [paymentNotes, setPaymentNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refresh = async () => {
    setError('');
    setLoading(true);
    try {
      const result = await flexPayApi.listAdminRecords();
      setData(result);
      setSelected((current) => current ? result.applications.find((item) => item.id === current.id) || null : null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Impossible de charger les dossiers FLEX-PAY.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const pendingApplications = useMemo(() => data.applications.filter((application) => application.status === 'pending'), [data]);
  const approvedApplications = useMemo(() => data.applications.filter((application) => application.status === 'approved'), [data]);
  const rejectedApplications = useMemo(() => data.applications.filter((application) => application.status === 'rejected'), [data]);
  const lists: Record<AdminView, FlexPayApplication[]> = {
    pending: pendingApplications,
    approved: approvedApplications,
    rejected: rejectedApplications,
    payments: [],
  };
  const displayedPayments = data.payments.filter((payment) => payment.status === 'pending');
  const selectedPayments = selected ? data.payments.filter((payment) => payment.applicationId === selected.id) : [];
  const selectedNotifications = selected ? data.notifications.filter((notification) => notification.applicationId === selected.id) : [];
  const selectedBalance = selected ? getFlexPayBalance(selected.repaymentAmount, selectedPayments) : null;
  const selectedCoverage = selected ? getFlexPayTuitionCoverage(selected.programTuitionAmount, selected.fundedAmount) : null;
  const proposedCoverage = getFlexPayTuitionCoverage(Number(programTuitionAmount), Number(fundedAmount));
  const selectedProgramPrice = selected ? getCatalogPrice(selected, programs) : '';
  const canSaveTerms = Number.isSafeInteger(Number(programTuitionAmount))
    && Number(programTuitionAmount) > 0
    && Number.isSafeInteger(Number(fundedAmount))
    && Number(fundedAmount) > 0
    && Number(fundedAmount) <= Number(programTuitionAmount)
    && Number.isSafeInteger(Number(repaymentAmount))
    && Number(repaymentAmount) > 0
    && Boolean(repaymentStartDate)
    && Boolean(repaymentEndDate)
    && repaymentEndDate >= repaymentStartDate;
  const approvedTermFields = [
    { label: 'Frais de scolarité (FCFA)', value: programTuitionAmount, setValue: setProgramTuitionAmount },
    { label: 'Montant financé (FCFA)', value: fundedAmount, setValue: updateFundedAmount },
    {
      label: 'Total à rembourser (FCFA)',
      value: repaymentAmount,
      setValue: (value: string) => {
        setRepaymentAmount(value);
        setRepaymentAmountManuallyEdited(true);
      },
    },
  ];

  function updateFundedAmount(value: string) {
    setFundedAmount(value);
    if (!repaymentAmountManuallyEdited) setRepaymentAmount(value);
  }

  const openApplication = (application: FlexPayApplication) => {
    setSelected(application);
    const catalogPrice = getCatalogPrice(application, programs);
    // Prefill only a clearly labeled FCFA tuition amount; admins still verify the catalog value before approval.
    const catalogTuition = parseProgramTuitionAmount(catalogPrice);
    const knownTuition = application.programTuitionAmount ?? catalogTuition;
    setProgramTuitionAmount(knownTuition != null ? String(knownTuition) : '');
    setFundedAmount(application.fundedAmount ? String(application.fundedAmount) : '');
    const knownRepayment = application.repaymentAmount ?? application.fundedAmount;
    setRepaymentAmount(knownRepayment != null ? String(knownRepayment) : '');
    setRepaymentAmountManuallyEdited(
      application.status === 'approved'
      && application.repaymentAmount != null
      && application.fundedAmount != null
      && application.repaymentAmount !== application.fundedAmount,
    );
    setRepaymentStartDate(application.repaymentStartDate || '');
    setRepaymentEndDate(application.repaymentEndDate || '');
    setAdminNotes(application.adminNotes || '');
    setReminderMessage('');
    setError('');
    setNotice('');
  };

  const decideApplication = async (status: 'approved' | 'rejected') => {
    if (!selected) return;
    setBusy(true);
    setError('');
    setNotice('');
    let emailDeliveryError = '';
    try {
      await flexPayApi.updateApplication({
        id: selected.id,
        status,
        ...(status === 'approved' ? {
          programTuitionAmount: Number(programTuitionAmount),
          fundedAmount: Number(fundedAmount),
          repaymentAmount: Number(repaymentAmount),
          repaymentStartDate,
          repaymentEndDate,
        } : {}),
        adminNotes: adminNotes.trim(),
      });
      const decisionRecord = {
        ...selected,
        status,
        programTuitionAmount: status === 'approved' ? Number(programTuitionAmount) : selected.programTuitionAmount,
        fundedAmount: status === 'approved' ? Number(fundedAmount) : selected.fundedAmount,
        repaymentAmount: status === 'approved' ? Number(repaymentAmount) : selected.repaymentAmount,
        repaymentStartDate: status === 'approved' ? repaymentStartDate : selected.repaymentStartDate,
        repaymentEndDate: status === 'approved' ? repaymentEndDate : selected.repaymentEndDate,
        adminNotes: adminNotes.trim(),
      } as FlexPayApplication;
      setNotice(status === 'approved'
        ? selected.status === 'approved' ? 'Modalités de financement actualisées.' : 'Dossier validé.'
        : 'Dossier rejeté.');
      try {
        await sendFlexPayDecisionEmail(decisionRecord, status);
        setNotice((current) => `${current} Le candidat a été informé par e-mail.`);
      } catch (mailError) {
        emailDeliveryError = `Le statut a été enregistré, mais l’e-mail n’a pas été envoyé : ${mailError instanceof Error ? mailError.message : 'erreur inconnue'}`;
      }
      await refresh();
      if (emailDeliveryError) setError(emailDeliveryError);
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Impossible de mettre à jour ce dossier.');
    } finally {
      setBusy(false);
    }
  };

  const deleteApplication = async (application: FlexPayApplication) => {
    if (!window.confirm(`Supprimer définitivement la demande FLEX-PAY de ${application.name} et son historique de versements ?`)) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await flexPayApi.deleteApplication(application.id);
      if (selected?.id === application.id) setSelected(null);
      setNotice('Le dossier et ses versements ont été supprimés.');
      await refresh();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Impossible de supprimer ce dossier.');
    } finally {
      setBusy(false);
    }
  };

  const reviewPayment = async (payment: FlexPayPayment, status: 'confirmed' | 'rejected') => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await flexPayApi.updatePayment({ id: payment.id, status, adminNote: (paymentNotes[payment.id] || '').trim() });
      setPaymentNotes((current) => ({ ...current, [payment.id]: '' }));
      setNotice(status === 'confirmed' ? 'Versement confirmé.' : 'Versement rejeté.');
      await refresh();
    } catch (reviewError) {
      setError(reviewError instanceof Error ? reviewError.message : 'Impossible de mettre à jour le versement.');
    } finally {
      setBusy(false);
    }
  };

  const sendPaymentReminder = async () => {
    if (!selected || selected.status !== 'approved') return;
    setBusy(true);
    setError('');
    setNotice('');
    let emailDeliveryError = '';
    try {
      // Persist the in-app reminder first so email delivery issues do not discard the student's dashboard message.
      const result = await flexPayApi.sendPaymentReminder({
        applicationId: selected.id,
        message: reminderMessage.trim() || undefined,
      });
      setReminderMessage('');
      try {
        await sendFlexPayPaymentReminderEmail(result.application, result.notification, result.remaining);
        setNotice('Rappel ajouté à l’espace étudiant et envoyé par e-mail.');
      } catch (mailError) {
        setNotice('Le rappel est visible dans l’espace étudiant, mais l’e-mail n’a pas pu être envoyé.');
        emailDeliveryError = mailError instanceof Error ? mailError.message : 'Erreur inconnue lors de l’envoi de l’e-mail.';
      }
      await refresh();
      if (emailDeliveryError) setError(emailDeliveryError);
    } catch (reminderError) {
      setError(reminderError instanceof Error ? reminderError.message : 'Impossible d’envoyer ce rappel.');
    } finally {
      setBusy(false);
    }
  };

  const tabs: { key: AdminView; label: string; count: number }[] = [
    { key: 'pending', label: 'Inscriptions', count: pendingApplications.length },
    { key: 'approved', label: 'Suivi des validés', count: approvedApplications.length },
    { key: 'rejected', label: 'Rejetés', count: rejectedApplications.length },
    { key: 'payments', label: 'Versements à vérifier', count: displayedPayments.length },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-col justify-between gap-4 rounded-2xl border border-border-primary bg-bg-secondary p-5 sm:flex-row sm:items-center sm:p-7">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-[0.16em] text-cyan-700 dark:text-cyan-300"><WalletCards className="h-4 w-4" /> Financement et suivi des dossiers</div>
          <h1 className="mt-2 text-2xl font-black text-text-primary sm:text-3xl">IDLA FLEX-PAY</h1>
          <p className="mt-1 text-sm text-text-secondary">Examinez les demandes, validez les modalités et vérifiez les versements étudiants.</p>
        </div>
        <button onClick={() => void refresh()} disabled={loading} className="inline-flex items-center justify-center gap-2 self-start rounded-xl border border-border-primary bg-bg-primary px-4 py-2.5 text-xs font-bold text-text-primary transition hover:border-cyan-500 disabled:opacity-50 sm:self-auto">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Actualiser
        </button>
      </header>

      {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-300/50 bg-rose-500/10 p-4 text-sm text-rose-700 dark:text-rose-300"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{error}</div>}
      {notice && <div role="status" className="flex items-start gap-2 rounded-xl border border-emerald-300/50 bg-emerald-500/10 p-4 text-sm text-emerald-700 dark:text-emerald-300"><Check className="mt-0.5 h-4 w-4 shrink-0" />{notice}</div>}

      <nav className="flex gap-2 overflow-x-auto rounded-2xl border border-border-primary bg-bg-secondary p-2">
        {tabs.map((tab) => (
          <button key={tab.key} onClick={() => { setView(tab.key); setSelected(null); setError(''); setNotice(''); }}
            className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold transition ${view === tab.key ? 'bg-slate-950 text-white shadow dark:bg-cyan-700' : 'text-text-secondary hover:bg-bg-primary hover:text-text-primary'}`}>
            {tab.label}<span className={`rounded-full px-2 py-0.5 text-[10px] ${view === tab.key ? 'bg-white/15' : 'bg-bg-primary'}`}>{tab.count}</span>
          </button>
        ))}
      </nav>

      {loading ? (
        <div className="rounded-2xl border border-border-primary bg-bg-secondary p-12 text-center text-sm text-text-secondary">Chargement des dossiers sécurisés…</div>
      ) : view === 'payments' ? (
        <section className="space-y-3">
          {displayedPayments.length === 0 && <div className="rounded-2xl border border-border-primary bg-bg-secondary p-10 text-center text-sm text-text-secondary">Aucun versement en attente de vérification.</div>}
          {displayedPayments.map((payment) => {
            const application = data.applications.find((item) => item.id === payment.applicationId);
            return (
              <article key={payment.id} className="rounded-2xl border border-border-primary bg-bg-secondary p-5 shadow-sm">
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-300"><CircleDollarSign className="h-5 w-5" /></span>
                    <div><h3 className="font-extrabold text-text-primary">{application?.name || payment.studentEmail}</h3><p className="mt-1 text-xs text-text-secondary">{payment.studentEmail} • {application?.programTitle || 'Programme non disponible'}</p><p className="mt-2 text-xs text-text-secondary">Versement de <strong className="text-text-primary">{money(payment.amount)}</strong> le {dateLabel(payment.paymentDate)}{payment.reference ? ` • ${payment.reference}` : ''}</p></div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input aria-label="Note de vérification" placeholder="Note facultative" value={paymentNotes[payment.id] || ''} onChange={(event) => setPaymentNotes((current) => ({ ...current, [payment.id]: event.target.value }))} className="min-w-[150px] rounded-lg border border-border-primary bg-bg-primary px-3 py-2 text-xs text-text-primary outline-none focus:border-cyan-500" />
                    <button disabled={busy} onClick={() => void reviewPayment(payment, 'confirmed')} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-50"><Check className="h-3.5 w-3.5" /> Confirmer</button>
                    <button disabled={busy} onClick={() => void reviewPayment(payment, 'rejected')} className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 px-3 py-2 text-xs font-bold text-rose-700 dark:text-rose-300 disabled:opacity-50"><X className="h-3.5 w-3.5" /> Rejeter</button>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      ) : (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(320px,0.8fr)]">
          <section className="space-y-3">
            {!lists[view].length && <div className="rounded-2xl border border-border-primary bg-bg-secondary p-10 text-center text-sm text-text-secondary">Aucun dossier dans cette catégorie.</div>}
            {lists[view].map((application) => {
              const tuitionCoverage = getFlexPayTuitionCoverage(application.programTuitionAmount, application.fundedAmount);
              const repaymentBalance = getFlexPayBalance(application.repaymentAmount, data.payments.filter((payment) => payment.applicationId === application.id));
              return (
              <article key={application.id} className={`rounded-2xl border bg-bg-secondary p-5 shadow-sm transition ${selected?.id === application.id ? 'border-cyan-500 ring-2 ring-cyan-500/10' : 'border-border-primary'}`}>
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-extrabold text-text-primary">{application.name}</h3>
                      <span className={`rounded-full px-2.5 py-1 text-[9px] font-black uppercase tracking-wider ${application.status === 'approved' ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300' : application.status === 'rejected' ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300' : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'}`}>
                        {application.status === 'approved' ? 'Validé' : application.status === 'rejected' ? 'Rejeté' : 'À examiner'}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-text-secondary">{application.email} • {application.phone}</p>
                    <p className="mt-2 text-sm font-bold text-text-primary">{application.programTitle}</p>
                    <p className="mt-1 text-xs text-text-secondary">{application.country} • {application.currentStudyLevel} • Demande du {dateLabel(application.createdAt)}</p>
                    {view === 'approved' && (
                      <div className="mt-4 grid gap-2 text-xs text-text-secondary sm:grid-cols-2">
                        <p className="rounded-lg bg-bg-primary p-2.5">Scolarité : <strong className="text-text-primary">{application.programTuitionAmount ? money(application.programTuitionAmount) : 'À renseigner'}</strong></p>
                        <p className="rounded-lg bg-bg-primary p-2.5">Demandé : <strong className="text-text-primary">{application.requestedAmount != null ? money(application.requestedAmount) : 'Non précisé'}</strong></p>
                        <p className="rounded-lg bg-bg-primary p-2.5">Accordé : <strong className="text-text-primary">{money(application.fundedAmount)}</strong></p>
                        <p className="rounded-lg bg-bg-primary p-2.5">Reste scolarité : <strong className="text-text-primary">{application.programTuitionAmount ? money(tuitionCoverage.uncoveredAmount) : 'À renseigner'}</strong></p>
                        <p className="rounded-lg bg-bg-primary p-2.5">Couverture : <strong className="text-text-primary">{application.programTuitionAmount ? `${tuitionCoverage.coveragePercent}%` : 'À renseigner'}</strong></p>
                        <p className="rounded-lg bg-bg-primary p-2.5">Reste remboursement : <strong className="text-text-primary">{money(repaymentBalance.remaining)}</strong></p>
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button onClick={() => openApplication(application)} className="inline-flex items-center gap-1.5 rounded-lg border border-border-primary px-3 py-2 text-xs font-bold text-text-primary transition hover:border-cyan-500"><Eye className="h-3.5 w-3.5" /> Voir</button>
                    <button disabled={busy} onClick={() => void deleteApplication(application)} title="Supprimer le dossier" className="inline-flex items-center justify-center rounded-lg border border-rose-300/50 px-3 py-2 text-rose-700 transition hover:bg-rose-500/10 disabled:opacity-50 dark:text-rose-300"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                </div>
              </article>
              );
            })}
          </section>

          <aside className="self-start rounded-2xl border border-border-primary bg-bg-secondary p-5 shadow-sm sm:p-6">
            {!selected ? (
              <div className="py-8 text-center">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-700 dark:text-cyan-300"><Eye className="h-5 w-5" /></span>
                <h3 className="mt-4 font-extrabold text-text-primary">Détails du dossier</h3>
                <p className="mt-1 text-xs leading-5 text-text-secondary">Choisissez une inscription pour consulter les informations et traiter la demande.</p>
              </div>
            ) : (
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div><p className="text-[10px] font-black uppercase tracking-[0.16em] text-cyan-700 dark:text-cyan-300">Dossier FLEX-PAY</p><h2 className="mt-1 text-xl font-black text-text-primary">{selected.name}</h2></div>
                  <button onClick={() => setSelected(null)} aria-label="Fermer les détails" className="rounded-lg p-2 text-text-secondary hover:bg-bg-primary"><X className="h-4 w-4" /></button>
                </div>
                <dl className="mt-5 grid grid-cols-2 gap-3 text-xs">
                  {[
                    ['E-mail', selected.email], ['Téléphone', selected.phone], ['Pays', selected.country],
                    ['Niveau', selected.currentStudyLevel], ['Programme', selected.programTitle], ['Année', selected.academicYear || 'Non précisée'],
                    ['Tarif indicatif du catalogue', selectedProgramPrice || 'Non renseigné'],
                    ['Adresse', selected.address], ['Montant souhaité', selected.requestedAmount != null ? money(selected.requestedAmount) : 'Non précisé'],
                  ].map(([label, value]) => <div key={label} className="rounded-xl bg-bg-primary p-3"><dt className="text-[9px] font-bold uppercase tracking-wider text-text-secondary">{label}</dt><dd className="mt-1 break-words font-semibold text-text-primary">{value}</dd></div>)}
                </dl>
                {selected.status === 'pending' && (
                  <div className="mt-6 space-y-3 border-t border-border-primary pt-5">
                    <h3 className="text-sm font-extrabold text-text-primary">Décision et modalités proposées</h3>
                    <p className="text-[10px] leading-5 text-text-secondary">Les frais sont préremplis depuis le tarif du catalogue lorsqu’il est non ambigu. Vérifiez le montant officiel applicable au dossier avant validation. Les dates doivent être renseignées si elles ne sont pas déjà définies.</p>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="space-y-1 text-[10px] font-bold text-text-secondary">Frais de scolarité du programme (FCFA)
                        <input type="number" min="1" step="1" value={programTuitionAmount} onChange={(event) => setProgramTuitionAmount(event.target.value)} className="w-full rounded-lg border border-border-primary bg-bg-primary px-3 py-2 text-xs text-text-primary outline-none focus:border-cyan-500" />
                      </label>
                      <label className="space-y-1 text-[10px] font-bold text-text-secondary">Montant financé (FCFA)
                        <input type="number" min="1" max={programTuitionAmount || undefined} value={fundedAmount} onChange={(event) => updateFundedAmount(event.target.value)} className="w-full rounded-lg border border-border-primary bg-bg-primary px-3 py-2 text-xs text-text-primary outline-none focus:border-cyan-500" />
                      </label>
                      <div className="col-span-2 flex items-center justify-between gap-3 rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2.5 text-xs">
                        <span className="font-bold text-text-secondary">Frais de scolarité restant à payer</span>
                        <strong className="text-right text-text-primary">
                          {Number(programTuitionAmount) > 0 && Number(fundedAmount) > 0
                            ? money(proposedCoverage.uncoveredAmount)
                            : 'À calculer'}
                        </strong>
                      </div>
                      <label className="space-y-1 text-[10px] font-bold text-text-secondary">Total à rembourser (FCFA)
                        <input type="number" min="1" value={repaymentAmount} onChange={(event) => { setRepaymentAmount(event.target.value); setRepaymentAmountManuallyEdited(true); }} className="w-full rounded-lg border border-border-primary bg-bg-primary px-3 py-2 text-xs text-text-primary outline-none focus:border-cyan-500" />
                        <span className="block font-medium">Par défaut égal au montant financé; modifiez-le uniquement si les modalités le prévoient.</span>
                      </label>
                      <label className="space-y-1 text-[10px] font-bold text-text-secondary">Début de période
                        <input type="date" required value={repaymentStartDate} onChange={(event) => setRepaymentStartDate(event.target.value)} className="w-full rounded-lg border border-border-primary bg-bg-primary px-3 py-2 text-xs text-text-primary outline-none focus:border-cyan-500" />
                      </label>
                      <label className="space-y-1 text-[10px] font-bold text-text-secondary">Fin de période
                        <input type="date" required value={repaymentEndDate} onChange={(event) => setRepaymentEndDate(event.target.value)} className="w-full rounded-lg border border-border-primary bg-bg-primary px-3 py-2 text-xs text-text-primary outline-none focus:border-cyan-500" />
                      </label>
                    </div>
                    <label className="block space-y-1 text-[10px] font-bold text-text-secondary">Note au candidat (facultative)
                      <textarea rows={3} value={adminNotes} onChange={(event) => setAdminNotes(event.target.value)} className="w-full resize-y rounded-lg border border-border-primary bg-bg-primary px-3 py-2 text-xs text-text-primary outline-none focus:border-cyan-500" />
                    </label>
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button disabled={busy || !canSaveTerms} onClick={() => void decideApplication('approved')} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2.5 text-xs font-extrabold text-white disabled:opacity-50"><BadgeCheck className="h-4 w-4" /> Valider</button>
                      <button disabled={busy} onClick={() => void decideApplication('rejected')} className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2.5 text-xs font-extrabold text-white disabled:opacity-50"><XCircle className="h-4 w-4" /> Rejeter</button>
                    </div>
                    <p className="text-[10px] leading-5 text-text-secondary">La validation exige de renseigner les montants et la période. La décision sera enregistrée et notifiée par e-mail.</p>
                  </div>
                )}
                {selected.status === 'rejected' && (
                  <div className="mt-5 space-y-2 rounded-xl bg-bg-primary p-4 text-xs">
                    <p className="flex items-center gap-2 font-bold text-text-primary"><FileCheck2 className="h-4 w-4 text-rose-600" />État : Rejeté</p>
                    {selected.adminNotes && <p className="mt-2 border-t border-border-primary pt-2 leading-5 text-text-secondary">{selected.adminNotes}</p>}
                  </div>
                )}
                {selected.status === 'approved' && selectedBalance && selectedCoverage && (
                  <div className="mt-5 space-y-4">
                    <section className="rounded-xl bg-bg-primary p-4 text-xs">
                      <p className="flex items-center gap-2 font-bold text-text-primary"><FileCheck2 className="h-4 w-4 text-emerald-600" />Modalités validées</p>
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        {[
                          ['Scolarité', selected.programTuitionAmount ? money(selectedCoverage.tuitionAmount) : 'À renseigner'],
                          ['Demandé', selected.requestedAmount != null ? money(selected.requestedAmount) : 'Non précisé'],
                          ['Accordé', money(selected.fundedAmount)],
                          ['Couverture', selected.programTuitionAmount ? `${selectedCoverage.coveragePercent}%` : 'À renseigner'],
                          ['À payer hors FLEX-PAY', selected.programTuitionAmount ? money(selectedCoverage.uncoveredAmount) : 'À renseigner'],
                          ['Reste à rembourser', money(selectedBalance.remaining)],
                        ].map(([label, value]) => <p key={label} className="rounded-lg border border-border-primary bg-bg-secondary p-2.5 text-text-secondary"><span className="block text-[9px] font-bold uppercase">{label}</span><strong className="mt-1 block text-text-primary">{value}</strong></p>)}
                      </div>
                      <p className="mt-3 flex items-center gap-2 text-text-secondary"><CalendarDays className="h-4 w-4" />{dateLabel(selected.repaymentStartDate)} — {dateLabel(selected.repaymentEndDate)}</p>
                      {selected.adminNotes && <p className="mt-3 border-t border-border-primary pt-3 leading-5 text-text-secondary">{selected.adminNotes}</p>}
                    </section>

                    <details className="rounded-xl border border-border-primary">
                      <summary className="cursor-pointer p-4 text-xs font-extrabold text-text-primary">Modifier les modalités financières</summary>
                      <div className="space-y-3 border-t border-border-primary p-4">
                        <p className="text-[10px] leading-5 text-text-secondary">Utile pour corriger les montants validés ou compléter les frais de scolarité des anciens dossiers. Toute modification est enregistrée et notifiée par e-mail.</p>
                        <div className="grid grid-cols-2 gap-3">
                          {approvedTermFields.map(({ label, value, setValue }) => (
                            <label key={label} className="space-y-1 text-[10px] font-bold text-text-secondary">{label}
                              <input type="number" min="1" step="1" value={value} onChange={(event) => setValue(event.target.value)} className="w-full rounded-lg border border-border-primary bg-bg-primary px-3 py-2 text-xs text-text-primary outline-none focus:border-cyan-500" />
                            </label>
                          ))}
                          <label className="space-y-1 text-[10px] font-bold text-text-secondary">Début de période
                            <input type="date" required value={repaymentStartDate} onChange={(event) => setRepaymentStartDate(event.target.value)} className="w-full rounded-lg border border-border-primary bg-bg-primary px-3 py-2 text-xs text-text-primary outline-none focus:border-cyan-500" />
                          </label>
                          <label className="space-y-1 text-[10px] font-bold text-text-secondary">Fin de période
                            <input type="date" required value={repaymentEndDate} onChange={(event) => setRepaymentEndDate(event.target.value)} className="w-full rounded-lg border border-border-primary bg-bg-primary px-3 py-2 text-xs text-text-primary outline-none focus:border-cyan-500" />
                          </label>
                        </div>
                        <label className="block space-y-1 text-[10px] font-bold text-text-secondary">Note au candidat
                          <textarea rows={2} value={adminNotes} onChange={(event) => setAdminNotes(event.target.value)} className="w-full resize-y rounded-lg border border-border-primary bg-bg-primary px-3 py-2 text-xs text-text-primary outline-none focus:border-cyan-500" />
                        </label>
                        <button disabled={busy || !canSaveTerms} onClick={() => void decideApplication('approved')} className="inline-flex items-center gap-2 rounded-lg bg-cyan-700 px-3 py-2 text-xs font-extrabold text-white disabled:opacity-50"><Check className="h-3.5 w-3.5" />Enregistrer et notifier</button>
                      </div>
                    </details>

                    <section className="rounded-xl border border-border-primary p-4">
                      <div className="flex items-center justify-between gap-2"><h3 className="font-extrabold text-text-primary">Suivi des remboursements</h3><span className="text-[10px] text-text-secondary">{money(selectedBalance.confirmedPaid)} confirmé</span></div>
                      {!selectedPayments.length ? (
                        <p className="mt-3 rounded-lg bg-bg-primary p-3 text-xs text-text-secondary">Aucun versement déclaré.</p>
                      ) : (
                        <div className="mt-3 space-y-3">
                          {selectedPayments.map((payment) => (
                            <article key={payment.id} className="rounded-lg bg-bg-primary p-3">
                              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                                <div><p className="font-bold text-text-primary">{money(payment.amount)} · {dateLabel(payment.paymentDate)}</p><p className="mt-1 text-[10px] text-text-secondary">{payment.reference || 'Sans référence'} · {payment.status === 'confirmed' ? 'Confirmé' : payment.status === 'rejected' ? 'Rejeté' : 'À vérifier'}</p>{payment.adminNote && <p className="mt-1 text-[10px] text-text-secondary">Note : {payment.adminNote}</p>}</div>
                                {payment.status === 'pending' && (
                                  <div className="flex flex-wrap gap-1.5">
                                    <input aria-label="Note de vérification du versement" placeholder="Note facultative" value={paymentNotes[payment.id] || ''} onChange={(event) => setPaymentNotes((current) => ({ ...current, [payment.id]: event.target.value }))} className="min-w-[120px] rounded-lg border border-border-primary bg-bg-secondary px-2 py-1.5 text-[10px] text-text-primary outline-none focus:border-cyan-500" />
                                    <button disabled={busy} onClick={() => void reviewPayment(payment, 'confirmed')} className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[10px] font-bold text-white disabled:opacity-50">Confirmer</button>
                                    <button disabled={busy} onClick={() => void reviewPayment(payment, 'rejected')} className="rounded-lg border border-rose-300 px-2.5 py-1.5 text-[10px] font-bold text-rose-700 disabled:opacity-50 dark:text-rose-300">Rejeter</button>
                                  </div>
                                )}
                              </div>
                            </article>
                          ))}
                        </div>
                      )}
                    </section>

                    <section className="rounded-xl border border-cyan-300/50 bg-cyan-500/5 p-4">
                      <div className="flex items-center gap-2 text-cyan-800 dark:text-cyan-200"><BellRing className="h-4 w-4" /><h3 className="text-sm font-extrabold">Rappel de paiement</h3></div>
                      <p className="mt-2 text-[11px] leading-5 text-text-secondary">Envoie un message dans l’espace étudiant et un e-mail contenant le solde de remboursement calculé à partir des versements confirmés.</p>
                      <textarea rows={2} maxLength={1000} value={reminderMessage} onChange={(event) => setReminderMessage(event.target.value)} placeholder="Message complémentaire facultatif" className="mt-3 w-full resize-y rounded-lg border border-border-primary bg-bg-primary px-3 py-2 text-xs text-text-primary outline-none focus:border-cyan-500" />
                      <button disabled={busy || selectedBalance.remaining <= 0} onClick={() => void sendPaymentReminder()} className="mt-2 inline-flex items-center gap-2 rounded-lg bg-cyan-700 px-3 py-2 text-xs font-extrabold text-white transition hover:bg-cyan-600 disabled:cursor-not-allowed disabled:opacity-50"><BellRing className="h-3.5 w-3.5" />{selectedBalance.remaining <= 0 ? 'Solde remboursé' : 'Envoyer le rappel'}</button>
                    </section>

                    {selectedNotifications.length > 0 && (
                      <section className="rounded-xl border border-border-primary p-4">
                        <h3 className="text-sm font-extrabold text-text-primary">Messages envoyés à l’étudiant</h3>
                        <div className="mt-3 space-y-2">
                          {[...selectedNotifications].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((notification) => (
                            <article key={notification.id} className="rounded-lg bg-bg-primary p-3">
                              <p className="flex items-center justify-between gap-2 text-xs font-bold text-text-primary"><span>{notification.title}</span><time className="shrink-0 text-[10px] font-normal text-text-secondary">{dateLabel(notification.createdAt)}</time></p>
                              <p className="mt-1 whitespace-pre-line text-[11px] leading-5 text-text-secondary">{notification.message}</p>
                            </article>
                          ))}
                        </div>
                      </section>
                    )}
                  </div>
                )}
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
