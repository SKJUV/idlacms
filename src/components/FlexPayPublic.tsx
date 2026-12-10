import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  GraduationCap,
  HandCoins,
  ShieldCheck,
  WalletCards,
} from 'lucide-react';
import type { Program } from '../types';
import { flexPayApi, sendFlexPayRegistrationEmail } from '../lib/flexpay';
import { useLanguage } from '../context/LanguageContext';
import PublicFooter from './PublicFooter';

interface FlexPayPublicProps {
  mode: 'details' | 'register';
  programs: Program[];
  setActiveTab: (tab: any) => void;
}

const services = [
  {
    number: '01',
    icon: BookOpenCheck,
    title: 'Continuité des études',
    titleEn: 'Continue your studies',
    description: 'Un accompagnement structuré pour préparer et financer votre parcours IDLA, selon votre situation et les critères applicables.',
    descriptionEn: 'Structured guidance to prepare and finance your IDLA academic pathway, according to your circumstances and applicable criteria.',
  },
  {
    number: '02',
    icon: HandCoins,
    title: 'Recherche de financement',
    titleEn: 'Funding search',
    description: 'Un appui pour identifier des bourses, aides et programmes de soutien adaptés à votre projet académique.',
    descriptionEn: 'Support in identifying scholarships, grants and assistance programs suited to your academic plans.',
  },
  {
    number: '03',
    icon: CalendarDays,
    title: 'Paiement échelonné',
    titleEn: 'Installment payments',
    description: 'Lorsque votre demande est acceptée, les modalités de règlement peuvent être organisées selon un échéancier validé avec IDLA.',
    descriptionEn: 'If your request is approved, payments may be arranged through a schedule agreed with IDLA.',
  },
  {
    number: '04',
    icon: ClipboardCheck,
    title: 'Démarches d’admission',
    titleEn: 'Admission guidance',
    description: 'Un accompagnement administratif préparatoire. L’admission reste soumise à l’étude et à la validation de votre dossier.',
    descriptionEn: 'Preparatory administrative support. Admission remains subject to review and approval of your application.',
  },
  {
    number: '05',
    icon: WalletCards,
    title: 'Solutions de financement',
    titleEn: 'Funding solutions',
    description: 'Étude des solutions pouvant couvrir tout ou partie des frais de formation, sous réserve d’éligibilité et des dispositifs disponibles.',
    descriptionEn: 'Explore options that may cover some or all training costs, subject to eligibility and available programs.',
  },
];

const inputClass = 'w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-cyan-500 focus:ring-4 focus:ring-cyan-500/10';

export default function FlexPayPublic({ mode, programs, setActiveTab }: FlexPayPublicProps) {
  const { language } = useLanguage();
  const isEnglish = language === 'en';
  const copy = isEnglish ? {
    back: 'Back to FLEX-PAY',
    start: 'Start your request',
    intro: 'Share the information we need to review your plans. The IDLA team will contact you after reviewing your application.',
    bullets: ['Each request is reviewed individually', 'Terms are provided after approval', 'Track your request in your student account'],
    disclaimer: 'A FLEX-PAY request is not an admission offer or a guarantee of funding. All decisions are subject to eligibility and IDLA approval.',
    submitted: 'Request received',
    confirmation: 'Your request is awaiting IDLA review.',
    emailSent: 'A confirmation email was sent to',
    emailNotSent: 'Your application was saved, but we could not send a confirmation email. Please contact IDLA.',
    home: 'Back to home',
    registration: 'FLEX-PAY application',
    yourInfo: 'Your information',
    required: 'Fields marked with an asterisk are required.',
    fullName: 'Full name',
    email: 'Email address',
    phone: 'Phone number',
    address: 'Full address',
    country: 'Country of residence',
    program: 'Program of interest',
    programFee: 'Program tuition shown in the IDLA catalog',
    programFeeUnavailable: 'No fee is listed. IDLA will confirm the amount during review.',
    chooseProgram: 'Select a program',
    noPrograms: 'No programs are currently available',
    noProgramsHelp: 'Program choices will appear here when the IDLA catalog is available. Please try again later.',
    selectProgramError: 'Select an available IDLA program before submitting your request.',
    studyLevel: 'Current study level',
    levelPlaceholder: 'e.g. Bachelor’s year 3, Master’s year 1…',
    academicYear: 'Intended academic year',
    academicYearPlaceholder: 'e.g. 2026–2027',
    fundingAmount: 'Requested funding amount (optional, FCFA)',
    sending: 'Submitting…',
    submit: 'Submit my request',
    heroTitle: <>Make your studies possible. <span className="text-cyan-600 dark:text-cyan-300">Plan your payments.</span></>,
    heroText: 'Administrative and financial guidance to help you prepare your academic pathway and explore options suited to your situation.',
    apply: 'Apply for FLEX-PAY',
    return: 'Back to IDLA',
    studentImageAlt: 'University students studying together around a laptop',
    studentImageTitle: 'Explore your options before pausing your studies',
    studentImageCaption: 'FLEX-PAY requests are reviewed individually. Funding is not guaranteed.',
    noGuarantee: 'All financial assistance and payment schedules are subject to eligibility, application review and formal IDLA approval. Admission or funding is not automatic.',
    journey: 'Your journey',
    threeSteps: 'Guidance in 3 steps',
    steps: [
      ['01', 'Submit a request', 'Share your contact details and study plans.'],
      ['02', 'IDLA reviews your application', 'Your eligibility and available options are assessed.'],
      ['03', 'Follow the approved terms', 'If approved, check your status and payment history in your student account.'],
    ],
    terms: 'Funding amounts and repayment dates are set only after review and formal approval.',
    services: 'Our services',
    serviceTitle: 'Options for your academic journey',
    serviceIntro: 'FLEX-PAY supports you in reviewing and organizing the options available to you.',
    transparency: 'Transparent tracking',
    clearFrame: 'A clear plan, agreed with IDLA',
    trackingText: 'If your request is approved, your student account will show the approved amount, outstanding balance, repayment period and submitted and confirmed payments.',
  } : {
    back: 'Retour à FLEX-PAY',
    start: 'Démarrez votre demande',
    intro: 'Partagez les informations nécessaires à l’étude de votre projet. L’équipe IDLA vous contactera après examen de votre dossier.',
    bullets: ['Une demande étudiée individuellement', 'Des modalités précisées après validation', 'Un suivi consultable dans votre espace étudiant'],
    disclaimer: 'Une demande FLEX-PAY n’est ni une admission, ni une garantie de financement. Toute décision dépend de l’éligibilité et de la validation IDLA.',
    submitted: 'Demande enregistrée',
    confirmation: 'Votre demande est en attente d’examen par IDLA.',
    emailSent: 'Un e-mail de confirmation a été envoyé à',
    emailNotSent: "Votre demande est enregistrée, mais l'e-mail de confirmation n'a pas pu être envoyé. Veuillez contacter IDLA.",
    home: 'Retour à l’accueil',
    registration: 'Inscription FLEX-PAY',
    yourInfo: 'Vos informations',
    required: 'Les champs marqués d’un astérisque sont obligatoires.',
    fullName: 'Nom complet',
    email: 'Adresse e-mail',
    phone: 'Téléphone',
    address: 'Adresse complète',
    country: 'Pays de résidence',
    program: 'Programme souhaité',
    programFee: 'Frais de scolarité affichés dans le catalogue IDLA',
    programFeeUnavailable: 'Aucun tarif indiqué. IDLA confirmera le montant lors de l’examen.',
    chooseProgram: 'Sélectionner un programme',
    noPrograms: 'Aucun programme n’est disponible pour le moment',
    noProgramsHelp: 'Les choix apparaîtront ici dès que le catalogue IDLA sera disponible. Veuillez réessayer plus tard.',
    selectProgramError: 'Sélectionnez un programme IDLA disponible avant d’envoyer votre demande.',
    studyLevel: 'Niveau d’études actuel',
    levelPlaceholder: 'Ex. Licence 3, Master 1…',
    academicYear: 'Année académique envisagée',
    academicYearPlaceholder: 'Ex. 2026–2027',
    fundingAmount: 'Montant de financement souhaité (facultatif, FCFA)',
    sending: 'Envoi en cours…',
    submit: 'Envoyer ma demande',
    heroTitle: <>Faciliter vos études. <span className="text-cyan-600 dark:text-cyan-300">Organiser vos paiements.</span></>,
    heroText: 'Un accompagnement administratif et financier pour vous aider à préparer votre parcours académique et à étudier les solutions adaptées à votre situation.',
    apply: 'S’inscrire à FLEX-PAY',
    return: 'Retour à IDLA',
    studentImageAlt: 'Des étudiants universitaires étudient ensemble autour d’un ordinateur',
    studentImageTitle: 'Explorez vos options avant de mettre vos études en pause',
    studentImageCaption: 'Chaque demande FLEX-PAY est étudiée individuellement. Le financement n’est pas garanti.',
    noGuarantee: 'Toute aide financière et tout échéancier sont soumis à l’éligibilité, à l’examen du dossier et à une validation formelle d’IDLA. Aucune admission ou aide financière n’est automatique.',
    journey: 'Votre parcours',
    threeSteps: 'Un accompagnement en 3 étapes',
    steps: [
      ['01', 'Vous déposez une demande', 'Complétez vos coordonnées et votre projet de formation.'],
      ['02', 'IDLA étudie votre dossier', 'Votre éligibilité et les options disponibles sont examinées.'],
      ['03', 'Vous suivez les modalités validées', 'Si la demande est acceptée, consultez votre situation et vos versements dans votre espace étudiant.'],
    ],
    terms: 'Les montants financés et les échéances sont définis après examen et accord formel.',
    services: 'Nos services',
    serviceTitle: 'Des solutions pour votre projet académique',
    serviceIntro: 'FLEX-PAY vous accompagne dans l’étude et l’organisation des options disponibles.',
    transparency: 'Transparence et suivi',
    clearFrame: 'Un cadre clair, défini avec IDLA',
    trackingText: 'Si votre dossier est accepté, votre espace étudiant affichera le montant validé, le solde à régler, la période prévue et l’historique des versements soumis et confirmés.',
  };
  const [form, setForm] = useState({
    name: '',
    address: '',
    country: '',
    email: '',
    phone: '',
    programId: '',
    currentStudyLevel: '',
    academicYear: '',
    requestedAmount: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [emailWarning, setEmailWarning] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const selectedProgramForDisplay = programs.find((program) => program.id === form.programId);

  const updateField = (field: keyof typeof form, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const submitApplication = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setEmailWarning('');
    const selectedProgram = programs.find((program) => program.id === form.programId);
    if (!selectedProgram) {
      setError(copy.selectProgramError);
      return;
    }
    setIsSubmitting(true);
    try {
      await flexPayApi.submitApplication({
        name: form.name.trim(),
        address: form.address.trim(),
        country: form.country.trim(),
        email: form.email.trim().toLowerCase(),
        phone: form.phone.trim(),
        programId: selectedProgram.id,
        programTitle: selectedProgram.title,
        // Keep the catalog label for admin context; verified tuition is entered during review.
        programPriceText: selectedProgram.price,
        currentStudyLevel: form.currentStudyLevel.trim(),
        academicYear: form.academicYear.trim() || undefined,
        requestedAmount: form.requestedAmount ? Number(form.requestedAmount) : undefined,
      });
      try {
        await sendFlexPayRegistrationEmail(form.name.trim(), form.email.trim().toLowerCase());
      } catch (mailError) {
        setEmailWarning(mailError instanceof Error ? mailError.message : "Votre demande est enregistrée, mais l'e-mail de confirmation n'a pas pu être envoyé.");
      }
      setSubmitted(true);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Impossible d'enregistrer votre demande FLEX-PAY.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (mode === 'register') {
    return (
      <div className="min-h-screen bg-slate-50 px-4 py-10 text-slate-900 dark:bg-bg-primary dark:text-text-primary sm:px-6 lg:px-8">
        <div className="mx-auto max-w-5xl">
          <button onClick={() => setActiveTab('flexpay')} className="mb-6 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 transition hover:text-cyan-700 dark:text-slate-300 dark:hover:text-cyan-300">
            <ArrowLeft className="h-4 w-4" /> {copy.back}
          </button>
          <div className="grid overflow-hidden rounded-[2rem] bg-white shadow-xl shadow-slate-900/5 dark:bg-bg-secondary lg:grid-cols-[0.85fr_1.15fr]">
            <aside className="relative overflow-hidden bg-slate-950 p-8 text-white sm:p-10">
              <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-cyan-500/20 blur-3xl" />
              <div className="relative">
                <span className="inline-flex items-center gap-2 rounded-full border border-cyan-300/20 bg-cyan-300/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-cyan-200">
                  <WalletCards className="h-3.5 w-3.5" /> IDLA FLEX-PAY
                </span>
                <h1 className="mt-7 text-3xl font-black leading-tight sm:text-4xl">{copy.start}</h1>
                <p className="mt-4 text-sm leading-7 text-slate-300">
                  {copy.intro}
                </p>
                <div className="mt-9 space-y-4">
                  {copy.bullets.map((text) => (
                    <div key={text} className="flex items-start gap-3 text-sm text-slate-200">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" /> {text}
                    </div>
                  ))}
                </div>
                <div className="mt-10 rounded-2xl border border-white/10 bg-white/5 p-4 text-xs leading-6 text-slate-300">
                  {copy.disclaimer}
                </div>
              </div>
            </aside>
            <section className="p-6 sm:p-10">
              {submitted ? (
                <div className="flex min-h-[480px] flex-col items-center justify-center text-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                    <BadgeCheck className="h-8 w-8" />
                  </div>
                  <h2 className="mt-5 text-2xl font-black text-slate-900 dark:text-text-primary">{copy.submitted}</h2>
                  <p className="mt-3 max-w-md text-sm leading-7 text-slate-600 dark:text-text-secondary">
                    {copy.confirmation}{' '}
                    {!emailWarning && <><span>{copy.emailSent} </span><strong>{form.email}</strong>.</>}
                  </p>
                  {emailWarning && <p role="alert" className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-left text-xs leading-5 text-amber-800">{copy.emailNotSent} {emailWarning}</p>}
                  <button onClick={() => setActiveTab('home')} className="mt-7 rounded-xl bg-slate-950 px-5 py-3 text-sm font-bold text-white transition hover:bg-cyan-700">
                    {copy.home}
                  </button>
                </div>
              ) : (
                <>
                  <p className="text-xs font-bold uppercase tracking-[0.18em] text-cyan-700">{copy.registration}</p>
                  <h2 className="mt-2 text-2xl font-black text-slate-900 dark:text-text-primary">{copy.yourInfo}</h2>
                  <p className="mt-2 text-sm text-slate-500 dark:text-text-secondary">{copy.required}</p>
                  {error && <div role="alert" className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}
                  <form onSubmit={submitApplication} className="mt-7 grid gap-4 sm:grid-cols-2">
                    <label className="space-y-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 sm:col-span-2">
                      {copy.fullName} *
                      <input className={inputClass} autoComplete="name" value={form.name} onChange={(event) => updateField('name', event.target.value)} required maxLength={255} />
                    </label>
                    <label className="space-y-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                      {copy.email} *
                      <input className={inputClass} type="email" autoComplete="email" value={form.email} onChange={(event) => updateField('email', event.target.value)} required maxLength={255} />
                    </label>
                    <label className="space-y-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                      {copy.phone} *
                      <input className={inputClass} type="tel" autoComplete="tel" value={form.phone} onChange={(event) => updateField('phone', event.target.value)} required maxLength={80} />
                    </label>
                    <label className="space-y-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 sm:col-span-2">
                      {copy.address} *
                      <input className={inputClass} autoComplete="street-address" value={form.address} onChange={(event) => updateField('address', event.target.value)} required maxLength={1000} />
                    </label>
                    <label className="space-y-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                      {copy.country} *
                      <input className={inputClass} autoComplete="country-name" value={form.country} onChange={(event) => updateField('country', event.target.value)} required maxLength={120} />
                    </label>
                    <label className="space-y-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                      {copy.program} *
                      <select className={inputClass} value={form.programId} onChange={(event) => updateField('programId', event.target.value)} required disabled={!programs.length}>
                        <option value="">{programs.length ? copy.chooseProgram : copy.noPrograms}</option>
                        {programs.map((program) => <option key={program.id} value={program.id}>{program.title}</option>)}
                      </select>
                      {form.programId && (
                        <div role="status" className="mt-2 rounded-xl border border-cyan-200 bg-cyan-50 p-3 text-xs dark:border-cyan-900 dark:bg-cyan-950/40">
                          <span className="block text-[10px] font-extrabold uppercase tracking-wide text-cyan-800 dark:text-cyan-200">{copy.programFee}</span>
                          <span className="mt-1 block break-words font-semibold text-slate-800 dark:text-text-primary">{selectedProgramForDisplay?.price || copy.programFeeUnavailable}</span>
                        </div>
                      )}
                      {!programs.length && <span className="block text-[11px] font-medium text-amber-700 dark:text-amber-300">{copy.noProgramsHelp}</span>}
                    </label>
                    <label className="space-y-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                      {copy.studyLevel} *
                      <input className={inputClass} placeholder={copy.levelPlaceholder} value={form.currentStudyLevel} onChange={(event) => updateField('currentStudyLevel', event.target.value)} required maxLength={128} />
                    </label>
                    <label className="space-y-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                      {copy.academicYear}
                      <input className={inputClass} placeholder={copy.academicYearPlaceholder} value={form.academicYear} onChange={(event) => updateField('academicYear', event.target.value)} maxLength={32} />
                    </label>
                    <label className="space-y-1.5 text-xs font-bold text-slate-700 dark:text-slate-300 sm:col-span-2">
                      {copy.fundingAmount}
                      <input className={inputClass} type="number" min="1" step="1" value={form.requestedAmount} onChange={(event) => updateField('requestedAmount', event.target.value)} />
                    </label>
                    <button type="submit" disabled={isSubmitting || !programs.length} className="mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-700 px-5 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-cyan-900/15 transition hover:-translate-y-0.5 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-60 sm:col-span-2">
                      {isSubmitting ? copy.sending : !programs.length ? copy.noPrograms : copy.submit} <ArrowRight className="h-4 w-4" />
                    </button>
                  </form>
                </>
              )}
            </section>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-bg-primary dark:text-text-primary">
      <section className="relative overflow-hidden bg-gradient-to-br from-slate-50 via-white to-cyan-50 px-6 py-20 text-slate-900 dark:from-slate-950 dark:via-slate-950 dark:to-cyan-950 dark:text-white sm:px-10 lg:py-28">
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: "url('/flexpay-diploma.jpeg')" }}
        />
        <div className="absolute inset-0 bg-white/75 dark:bg-slate-950/75" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_75%_20%,rgba(6,182,212,0.22),transparent_38%),radial-gradient(ellipse_at_15%_85%,rgba(37,99,235,0.18),transparent_35%)]" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-cyan-200 bg-cyan-100/80 px-4 py-2 text-xs font-bold uppercase tracking-[0.18em] text-cyan-800 dark:border-cyan-300/20 dark:bg-cyan-300/10 dark:text-cyan-200">
              <WalletCards className="h-4 w-4" /> IDLA FLEX-PAY
            </span>
            <h1 className="mt-7 max-w-3xl text-4xl font-black leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
              {copy.heroTitle}
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-8 text-slate-600 dark:text-slate-300 sm:text-lg">
              {copy.heroText}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <button onClick={() => setActiveTab('flexpay-register')} className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-6 py-3.5 text-sm font-extrabold text-slate-950 transition hover:bg-cyan-300">
                {copy.apply} <ArrowRight className="h-4 w-4" />
              </button>
              <button onClick={() => setActiveTab('home')} className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-6 py-3.5 text-sm font-bold text-slate-700 transition hover:bg-slate-100 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10">
                <ArrowLeft className="h-4 w-4" /> {copy.return}
              </button>
            </div>
            <p className="mt-5 max-w-xl text-xs leading-6 text-slate-600 dark:text-slate-400">
              {copy.noGuarantee}
            </p>
          </div>
          <div className="relative">
            <div className="absolute -inset-5 rounded-[2rem] bg-cyan-400/10 blur-2xl" />
            <div className="relative rounded-[2rem] border border-slate-200 bg-white/85 p-6 text-slate-900 shadow-2xl backdrop-blur-xl dark:border-white/10 dark:bg-white/[0.06] dark:text-white sm:p-8">
              <div className="relative mb-6 h-44 overflow-hidden rounded-2xl sm:h-52">
                <img
                  src="https://images.unsplash.com/photo-1523240795612-9a054b0db644?auto=format&fit=crop&w=1200&q=85"
                  alt={copy.studentImageAlt}
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
                  <p className="max-w-md text-base font-extrabold leading-snug text-white sm:text-lg">{copy.studentImageTitle}</p>
                  <p className="mt-1.5 max-w-md text-[11px] leading-5 text-slate-200">{copy.studentImageCaption}</p>
                </div>
              </div>
              <div className="flex items-center justify-between border-b border-slate-200 pb-5 dark:border-white/10">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-cyan-700 dark:text-cyan-200">{copy.journey}</p>
                  <p className="mt-1 text-lg font-bold">{copy.threeSteps}</p>
                </div>
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-cyan-100 text-cyan-700 dark:bg-cyan-400/15 dark:text-cyan-200"><GraduationCap className="h-6 w-6" /></div>
              </div>
              <div className="mt-6 space-y-5">
                {copy.steps.map(([number, title, description]) => (
                  <div key={number} className="flex gap-4">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-100 text-xs font-black text-cyan-800 dark:bg-cyan-400/15 dark:text-cyan-200">{number}</span>
                    <div><h3 className="text-sm font-bold">{title}</h3><p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">{description}</p></div>
                  </div>
                ))}
              </div>
              <div className="mt-7 flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-900 dark:border-amber-300/15 dark:bg-amber-300/[0.07] dark:text-amber-100/90">
                <ShieldCheck className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-300" />
                <span>{copy.terms}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="px-6 py-16 sm:px-10 lg:py-20">
        <div className="mx-auto max-w-7xl">
          <div className="mx-auto max-w-3xl text-center">
            <span className="text-xs font-extrabold uppercase tracking-[0.2em] text-cyan-700">{copy.services}</span>
            <h2 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">{copy.serviceTitle}</h2>
            <p className="mt-4 text-sm leading-7 text-slate-600">{copy.serviceIntro}</p>
          </div>
          <div className="mt-11 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {services.map(({ number, icon: Icon, title, titleEn, description, descriptionEn }) => (
              <article key={number} className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition hover:-translate-y-1 hover:border-cyan-200 hover:shadow-xl hover:shadow-cyan-950/5 dark:border-border-primary dark:bg-bg-secondary">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black tracking-[0.16em] text-cyan-700">{number}</span>
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-50 text-cyan-700 transition group-hover:bg-cyan-600 group-hover:text-white"><Icon className="h-5 w-5" /></span>
                </div>
                <h3 className="mt-5 text-lg font-extrabold text-slate-900 dark:text-text-primary">{isEnglish ? titleEn : title}</h3>
                <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-text-secondary">{isEnglish ? descriptionEn : description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="border-y border-slate-200 bg-white px-6 py-14 dark:border-border-primary dark:bg-bg-secondary sm:px-10">
        <div className="mx-auto grid max-w-7xl items-center gap-8 md:grid-cols-[1fr_auto]">
          <div>
            <div className="flex items-center gap-2 text-cyan-700"><Clock3 className="h-5 w-5" /><span className="text-xs font-extrabold uppercase tracking-[0.16em]">{copy.transparency}</span></div>
            <h2 className="mt-3 text-2xl font-black">{copy.clearFrame}</h2>
            <p className="mt-3 max-w-3xl text-sm leading-7 text-slate-600 dark:text-text-secondary">{copy.trackingText}</p>
          </div>
          <button onClick={() => setActiveTab('flexpay-register')} className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-950 px-6 py-3.5 text-sm font-extrabold text-white transition hover:bg-cyan-700">
            {copy.apply} <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      <PublicFooter setActiveTab={setActiveTab} />
    </div>
  );
}
