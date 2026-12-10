import { useState, useMemo, useEffect, useRef, type FormEvent } from 'react';
import {
  SearchIcon as Search,
  ClockIcon as Clock,
  ArrowRightIcon as ArrowRight,
  ChevronRightIcon as ChevronRight,
  AlertTriangleIcon as AlertTriangle,
  ShieldAlertIcon as ShieldAlert,
  FlameIcon as Flame,
  CompassIcon as Compass,
  QuoteIcon as Quote,
  BookOpenIcon as BookOpen,
  XIcon as X,
  SendIcon as Send,
  HeartHandshakeIcon as HeartHandshake,
  CheckCircle2Icon as CheckCircle2,
  GraduationCapIcon,
  GlobeIcon,
  UploadCloudIcon,
  LockIcon,
  FileTextIcon,
  DownloadIcon,
  ShareIcon,
  CopyIcon,
  AwardIcon,
  MailIcon,
} from './Icons';
import { Program, NewsArticle, Testimonial, CustomForm, CustomFormResponse } from '../types';
import { databases, APPWRITE_CONFIG, isAppwriteDbConfigured, ID, Query, Permission, Role } from '../lib/appwrite';
import { generateFormPdfBase64 } from '../lib/pdfFormGenerator';
import ProgramFilterBar, { FilterState, INITIAL_FILTER_STATE, applyProgramFilters } from './ProgramFilterBar';
import { useLanguage } from '../context/LanguageContext';
import { downloadMScFEPolicyPdf } from '../lib/scholarshipPolicyPdf';
import { Gift, Share2, Users, Star, Shield, Sparkles, ExternalLink, Calendar, MapPin, WalletCards, HandCoins, CalendarDays, ShieldCheck } from 'lucide-react';
import { 
  MScFETopBarBanner,
  MScFEFloatingAdWidget, 
  MScFEAdModal 
} from './MScFEAdBanner';
import OfficialDocLinks from './OfficialDocLinks';
import PublicFooter from './PublicFooter';
import { AmbassadorFloatingAdWidget } from './AmbassadorAdBanner';
import { CCNAFloatingAdWidget } from './CCNAAdBanner';
import { getCapturedReferralCode, registerReferralCodeUsage } from '../lib/referral';
import { buildCampaignReferralPath, CCNA_PROGRAM_TITLE } from '../lib/referralPrograms';

interface PublicPortalProps {
  activeTab: 'home' | 'bourse' | 'programmes' | 'actualites' | 'temoignages';
  setActiveTab: (tab: any) => void;
  onApplyNow: (programTitle?: string) => void;
  programs: Program[];
  news: NewsArticle[];
  testimonials: Testimonial[];
  onSubmitTestimonial: (t: Omit<Testimonial, 'id' | 'image'>) => void;
  onSubmitDonation: (d: { donor: string; email: string; amount: number; message?: string }) => void;
}

export const EVENT_REGISTRATION_FORM: CustomForm = {
  id: 'system_event_registration',
  title: "Inscription à l'événement",
  description: "Veuillez remplir ce formulaire pour valider votre participation à cet événement.",
  createdAt: new Date().toISOString(),
  fields: [
    { id: 'nom', label: 'Nom', type: 'text', required: true },
    { id: 'prenom', label: 'Prénom', type: 'text', required: true },
    { id: 'email', label: 'Adresse e-mail', type: 'text', required: true },
    { id: 'telephone', label: 'Numéro de téléphone', type: 'text', required: true },
    { id: 'sexe', label: 'Sexe', type: 'radio', required: true, options: ['Homme', 'Femme', 'Préfère ne pas répondre'] },
    { id: 'date_naissance', label: 'Date de naissance', type: 'date', required: false, minAge: 10 },
    { id: 'statut', label: 'Statut', type: 'select', required: true, options: ['Étudiant', 'Jeune diplômé', 'Salarié', 'Entrepreneur', 'Demandeur d\'emploi', 'Autre'] },
    { id: 'etablissement', label: 'Établissement / Entreprise', type: 'text', required: false },
    { id: 'filiere', label: 'Filière ou domaine d\'activité', type: 'text', required: false },
    { id: 'niveau', label: 'Niveau d\'étude', type: 'select', required: true, options: ['Bac', 'Bac+1', 'Bac+2', 'Bac+3', 'Bac+4', 'Bac+5', 'Doctorat', 'Autre'] },
    { id: 'pourquoi', label: 'Pourquoi souhaitez-vous participer à cet événement ?', type: 'textarea', required: true },
    { id: 'comment', label: 'Comment avez-vous entendu parler de cet événement ?', type: 'checkbox', required: true, options: ['Facebook', 'LinkedIn', 'Instagram', 'WhatsApp', 'Site web', 'Ami / collègue', 'École / Université', 'Autre'] },
    { id: 'deja_participe', label: 'Avez-vous déjà participé à nos événements ?', type: 'radio', required: true, options: ['Oui', 'Non'] },
  ]
};

/**
 * Renders a raw text description with proper formatting:
 * - Detects ARTICLE / section headers (lines starting with ARTICLE, all-caps lines)
 * - Detects bullet points (•, -, ●, ▶)
 * - Detects separator lines (━, ═, ─, ──)
 * - Renders normal paragraphs with proper spacing
 */
/**
 * Utility to linkify raw URLs and emails in text strings
 */
function linkifyText(str: string): React.ReactNode[] {
  const regex = /(https?:\/\/[^\s]+|[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g;
  const parts = str.split(regex);
  return parts.map((part, i) => {
    if (/^https?:\/\//.test(part)) {
      return (
        <a
          key={i}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="text-brand-primary font-semibold hover:underline inline-flex items-center gap-1 break-all"
        >
          <span>{part}</span>
          <span className="text-[10px]">↗</span>
        </a>
      );
    }
    if (/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(part)) {
      return (
        <a
          key={i}
          href={`mailto:${part}`}
          className="text-brand-primary font-semibold hover:underline inline-flex items-center gap-1"
        >
          <MailIcon className="w-3.5 h-3.5 inline shrink-0" />
          <span>{part}</span>
        </a>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

/**
 * Extracts a clean, informative text summary for the news feed cards,
 * skipping institutional header banners, separators, and title lines.
 */
function getArticlePreview(text: string): string {
  if (!text) return '';
  const lines = text.split('\n').map(l => l.trim()).filter(l => l && !/^[━═─—–\-]{4,}$/.test(l));
  const meaningfulLine = lines.find(l => 
    !l.startsWith('INTERNATIONAL DISTANCE LEARNING') &&
    !l.startsWith('OFFICIAL SCHOLARSHIP') &&
    !l.startsWith('Academic Year') &&
    !l.startsWith('ARTICLE') &&
    l.length > 25
  );
  return meaningfulLine || lines[0] || '';
}

function normalizeMscfePolicyText(raw: string): string {
  if (!raw.includes('SCHOLARSHIP') && !/Tuition-Only|Official Registration Fee/i.test(raw)) {
    return raw;
  }

  let text = raw.replace(
    /structured as a Tuition-Only Excellence Award\.[^\n]*/i,
    "structured as an excellence award covering academic tuition and official enrollment. The 450,000 FCFA payable by the student covers application file fees and administrative fees only."
  );

  text = text.replace(
    /•\s*Official Registration Fee:\s*\n\s*NOT COVERED[^\n]*/i,
    '• Official Registration Fee:\n  100% COVERED\n  Responsible Party: IDLA - WQ / Scholarship Fund'
  );

  text = text.replace(
    /ARTICLE 2:[\s\S]*?(?=\nARTICLE\s+\d+:)/i,
    `ARTICLE 2: FRAIS DE DOSSIER ET FRAIS ADMINISTRATIFS

Les 450 000 FCFA (796,26 USD TTC) par année académique correspondent uniquement aux frais de dossier et aux frais administratifs. Ils sont distincts de la scolarité académique et des frais d'inscription officielle, tous deux couverts à 100 % par la bourse.

1. Frais de dossier:
Traitement du dossier de candidature, audit documentaire et vérification des diplômes.

2. Frais administratifs:
Onboarding administratif, maintien du statut IDLA et gestion administrative du programme.

TOTAL ANNUAL DEPOSIT DUE: 450 000 FCFA ($796.26 USD TTC / an)

`
  );

  return text;
}

/**
 * FormattedDescription:
 * Renders rich academic and event articles with structured typography,
 * detecting institutional headers, multi-article sections, coverage matrices,
 * financial highlights, and student commitment blocks.
 */
function FormattedDescription({ text: rawText, className = '' }: { text: string; className?: string }) {
  if (!rawText) return null;
  const text = normalizeMscfePolicyText(rawText);

  // ── Step 1: Parse raw text into structured semantic blocks ──
  interface Block {
    type: 'preamble' | 'article_header' | 'coverage_row' | 'numbered_item' | 'bullet' | 'total_highlight' | 'signature_block' | 'cta' | 'paragraph';
    lines?: string[];
    num?: string;
    title?: string;
    description?: string;
    category?: string;
    isCovered?: boolean;
    isTuition?: boolean;
    party?: string;
    detail?: string;
    text?: string;
    subLines?: string[];
  }

  const lines = text.split('\n');
  const rawBlocks: Block[] = [];
  let i = 0;

  // Detect official institutional header
  if (lines[0] && lines[0].includes('INTERNATIONAL DISTANCE LEARNING ACADEMY')) {
    const preambleLines: string[] = [];
    while (i < lines.length && !lines[i].includes('━━━━') && !lines[i].startsWith('ARTICLE')) {
      const t = lines[i].trim();
      if (t) preambleLines.push(t);
      i++;
    }
    rawBlocks.push({ type: 'preamble', lines: preambleLines });
  }

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed || /^[━═─—–\-]{4,}$/.test(trimmed)) {
      i++;
      continue;
    }

    // Article Header: ARTICLE 1: ...
    const artMatch = trimmed.match(/^ARTICLE\s+(\d+)[:\s–—]+(.*)/i);
    if (artMatch) {
      rawBlocks.push({ type: 'article_header', num: artMatch[1], title: artMatch[2].trim() });
      i++;
      continue;
    }

    // Total Highlight Card
    if (trimmed.startsWith('TOTAL ANNUAL DEPOSIT DUE:') || trimmed.startsWith('TOTAL :') || trimmed.startsWith('TOTAL ANNUEL')) {
      rawBlocks.push({ type: 'total_highlight', text: trimmed });
      i++;
      continue;
    }

    // CTA / Admissions Callout
    if (/^POUR CANDIDATER/i.test(trimmed)) {
      const ctaLines = [trimmed];
      i++;
      while (i < lines.length && lines[i].trim()) {
        ctaLines.push(lines[i].trim());
        i++;
      }
      rawBlocks.push({ type: 'cta', lines: ctaLines });
      continue;
    }

    // Student Signature / Acknowledgment Box
    if (trimmed.startsWith('Student Signature:') || trimmed.startsWith('Full Name:') || trimmed.startsWith('Date:')) {
      const sigLines = [trimmed];
      i++;
      while (i < lines.length && (lines[i].trim().startsWith('Student Signature:') || lines[i].trim().startsWith('Full Name:') || lines[i].trim().startsWith('Date:'))) {
        sigLines.push(lines[i].trim());
        i++;
      }
      rawBlocks.push({ type: 'signature_block', lines: sigLines });
      continue;
    }

    // Numbered item: 1. ... or 2. ...
    const numMatch = trimmed.match(/^(\d+)\.\s+([^:]+):?(.*)/);
    if (numMatch) {
      const num = numMatch[1];
      const title = numMatch[2].trim();
      const rest = numMatch[3].trim();
      i++;
      const descLines = rest ? [rest] : [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !lines[i].trim().startsWith('•') &&
        !lines[i].trim().startsWith('- ') &&
        !/^\d+\./.test(lines[i].trim()) &&
        !lines[i].includes('━━━━') &&
        !lines[i].startsWith('TOTAL') &&
        !lines[i].startsWith('ARTICLE') &&
        !lines[i].startsWith('Student Signature')
      ) {
        descLines.push(lines[i].trim());
        i++;
      }
      rawBlocks.push({ type: 'numbered_item', num, title, description: descLines.join(' ') });
      continue;
    }

    // Bullet point: • ...
    if (trimmed.startsWith('•') || trimmed.startsWith('- ') || trimmed.startsWith('● ')) {
      const bulletText = trimmed.replace(/^[•\-●]\s*/, '').trim();
      i++;
      const subLines: string[] = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !lines[i].trim().startsWith('•') &&
        !lines[i].trim().startsWith('- ') &&
        !lines[i].trim().startsWith('● ') &&
        !/^\d+\./.test(lines[i].trim()) &&
        !lines[i].includes('━━━━') &&
        !lines[i].startsWith('TOTAL') &&
        !lines[i].startsWith('ARTICLE') &&
        !lines[i].startsWith('Student Signature')
      ) {
        if (lines[i].startsWith('  ') || lines[i].startsWith('\t') || lines[i].includes('Responsible Party') || lines[i].includes('COVERED')) {
          subLines.push(lines[i].trim());
          i++;
        } else {
          break;
        }
      }

      // Check if this bullet belongs to a Scholarship Coverage Matrix
      const isCoverage = subLines.some(l => /COVERED|COUVERT/i.test(l)) || /COVERED|COUVERT/i.test(bulletText);
      if (isCoverage) {
        const category = bulletText.replace(/:$/, '').trim();
        const allText = [bulletText, ...subLines].join(' ');
        const isTuition = /tuition|scolarit/i.test(category);
        const isRegistration = /registration|enrollment|inscription/i.test(category);
        const explicitlyUncovered = /NOT\s*COVERED|NON\s*COUVERT|À la charge|COVERED BY THE STUDENT/i.test(allText);
        const explicitlyCovered = /100%\s*COVERED|100\s*%\s*couvert|\bCOUVERTS?\b/i.test(allText);
        const isCovered = isRegistration || isTuition || (explicitlyCovered && !explicitlyUncovered);
        const party = isCovered ? 'IDLA - WQ / Fonds de Bourse' : 'Étudiant / Candidat';
        const detail = isCovered
          ? (isTuition ? '100% Pris en charge (38 612 USD / an)' : '100% Pris en charge')
          : 'Non couvert';
        rawBlocks.push({ type: 'coverage_row', category, isCovered, isTuition, party, detail });
      } else {
        rawBlocks.push({ type: 'bullet', text: bulletText, subLines });
      }
      continue;
    }

    // Normal paragraph
    const pLines = [trimmed];
    i++;
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('•') &&
      !lines[i].trim().startsWith('- ') &&
      !lines[i].trim().startsWith('● ') &&
      !/^\d+\./.test(lines[i].trim()) &&
      !lines[i].includes('━━━━') &&
      !lines[i].startsWith('ARTICLE') &&
      !lines[i].startsWith('TOTAL') &&
      !lines[i].startsWith('POUR CANDIDATER') &&
      !lines[i].startsWith('Student Signature')
    ) {
      pLines.push(lines[i].trim());
      i++;
    }
    rawBlocks.push({ type: 'paragraph', text: pLines.join(' ') });
  }

  // ── Step 2: Render semantic blocks with cohesive styling ──
  const renderedElements: React.ReactNode[] = [];
  let k = 0;

  for (let idx = 0; idx < rawBlocks.length; idx++) {
    const block = rawBlocks[idx];

    // Preamble: Official IDLA Header Banner
    if (block.type === 'preamble') {
      renderedElements.push(
        <div
          key={`preamble-${k++}`}
          className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white rounded-2xl p-5 md:p-6 shadow-sm border border-slate-700/60 my-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5 mb-3.5">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-xl bg-brand-primary/25 border border-brand-primary/40 flex items-center justify-center font-black text-xs text-sky-400">
                IDLA
              </div>
              <div>
                <div className="text-[11px] font-extrabold tracking-widest text-sky-400 uppercase">
                  International Distance Learning Academy
                </div>
                <div className="text-[10px] text-slate-400 uppercase tracking-wider">
                  Document Officiel Académique
                </div>
              </div>
            </div>
            <span className="bg-white/10 text-white border border-white/15 text-[10.5px] font-bold px-3 py-1 rounded-full backdrop-blur-xs">
              Année Académique 2026 / 2027
            </span>
          </div>
          <h3 className="font-bold text-base md:text-lg text-white tracking-tight leading-snug">
            OFFICIAL SCHOLARSHIP COVERAGE & LOCAL CHARGES POLICY
          </h3>
          <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">
            Scolarité et inscription officielles couvertes par la bourse. Les 450 000 FCFA correspondent uniquement aux frais de dossier et aux frais administratifs.
          </p>
        </div>
      );
      continue;
    }

    // Article Section Header (ARTICLE 1, 2, 3, 4...)
    if (block.type === 'article_header') {
      renderedElements.push(
        <div key={`art-${k++}`} className="pt-5 pb-1 border-t border-border-primary/60 first:border-t-0 first:pt-0">
          <div className="flex flex-wrap items-center gap-2.5 mb-2">
            <span className="bg-brand-primary text-white text-[11px] font-black px-2.5 py-1 rounded-md uppercase tracking-wider shadow-xs">
              Article {block.num}
            </span>
            <h3 className="text-[15px] md:text-base font-bold text-text-primary tracking-tight">
              {block.title}
            </h3>
          </div>
        </div>
      );
      continue;
    }

    // Coverage Matrix Rows (group consecutive coverage rows into one table)
    if (block.type === 'coverage_row') {
      const matrixRows: Block[] = [block];
      while (idx + 1 < rawBlocks.length && rawBlocks[idx + 1].type === 'coverage_row') {
        idx++;
        matrixRows.push(rawBlocks[idx]);
      }

      renderedElements.push(
        <div
          key={`coverage-matrix-${k++}`}
          className="bg-bg-primary/50 dark:bg-slate-900/40 rounded-2xl border border-border-primary/80 overflow-hidden shadow-xs my-3 divide-y divide-border-primary/40"
        >
          <div className="bg-slate-100/90 dark:bg-slate-800/90 px-4 py-2.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-text-secondary">
            <span>Poste de Frais / Catégorie</span>
            <div className="flex items-center gap-6">
              <span>Statut Prise en Charge</span>
              <span className="hidden sm:inline">Partie Responsable</span>
            </div>
          </div>
          {matrixRows.map((r, rIdx) => (
            <div
              key={rIdx}
              className={`p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-colors ${
                r.isCovered ? 'bg-emerald-50/50 dark:bg-emerald-950/20' : 'hover:bg-bg-primary/80'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    r.isCovered ? 'bg-emerald-500 ring-4 ring-emerald-500/20' : 'bg-slate-400'
                  }`}
                />
                <span className="font-bold text-xs md:text-sm text-text-primary">
                  {r.category}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2 sm:self-auto self-start pl-4.5 sm:pl-0">
                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                    r.isCovered
                      ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                      : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {r.isCovered
                    ? (r.isTuition ? '✓ 100% Couvert ($38 612 USD/an)' : '✓ 100% Couvert')
                    : '✗ Non couvert'}
                </span>
                <span className="text-[11px] text-text-secondary font-medium hidden sm:inline">
                  • {r.party}
                </span>
              </div>
            </div>
          ))}
        </div>
      );
      continue;
    }

    // Numbered Item (e.g., "1. Administrative Fees ...")
    if (block.type === 'numbered_item') {
      // Check if title has a price tag e.g. "($265.42 USD TTC / 150,000 FCFA)"
      const priceMatch = block.title?.match(/\(([^)]+)\)/);
      const cleanTitle = block.title?.replace(/\s*\([^)]+\)/, '').trim() || block.title;
      const priceTag = priceMatch ? priceMatch[1] : null;

      renderedElements.push(
        <div
          key={`num-${k++}`}
          className="bg-bg-primary/60 dark:bg-slate-900/40 border border-border-primary/80 rounded-xl p-4 space-y-2 my-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-brand-primary/15 border border-brand-primary/30 text-brand-primary font-black text-xs flex items-center justify-center shrink-0">
                {block.num}
              </span>
              <span className="font-bold text-sm text-text-primary">
                {cleanTitle}
              </span>
            </div>
            {priceTag && (
              <span className="text-[11px] font-mono font-bold bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20 px-2.5 py-0.5 rounded-full">
                {priceTag}
              </span>
            )}
          </div>
          {block.description && (
            <p className="text-[13.5px] leading-relaxed text-text-secondary pl-8">
              {linkifyText(block.description)}
            </p>
          )}
        </div>
      );
      continue;
    }

    // Bullet Items (group consecutive bullets)
    if (block.type === 'bullet') {
      const bulletsList: Block[] = [block];
      while (idx + 1 < rawBlocks.length && rawBlocks[idx + 1].type === 'bullet') {
        idx++;
        bulletsList.push(rawBlocks[idx]);
      }

      renderedElements.push(
        <ul key={`bullets-${k++}`} className="space-y-2.5 my-2.5 pl-1">
          {bulletsList.map((b, bIdx) => {
            const rawB = b.text || '';
            const colonIdx = rawB.indexOf(':');
            const hasColon = colonIdx > 0 && colonIdx < 50;
            const label = hasColon ? rawB.slice(0, colonIdx).trim() : null;
            const content = hasColon ? rawB.slice(colonIdx + 1).trim() : rawB;

            return (
              <li key={bIdx} className="flex items-start gap-3 text-[13.5px] leading-[1.7] text-text-secondary">
                <span className="text-brand-primary mt-1 shrink-0">
                  <CheckCircle2 className="w-4 h-4 text-brand-primary" />
                </span>
                <div>
                  {label ? (
                    <>
                      <strong className="font-bold text-text-primary mr-1.5">{label} :</strong>
                      <span>{linkifyText(content)}</span>
                    </>
                  ) : (
                    <span>{linkifyText(rawB)}</span>
                  )}
                  {b.subLines && b.subLines.length > 0 && (
                    <div className="mt-1 space-y-1 text-xs text-text-secondary pl-2 border-l-2 border-border-primary">
                      {b.subLines.map((sub, sIdx) => (
                        <p key={sIdx}>{linkifyText(sub)}</p>
                      ))}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      );
      continue;
    }

    // Total Highlight Card
    if (block.type === 'total_highlight') {
      renderedElements.push(
        <div
          key={`total-${k++}`}
          className="bg-gradient-to-r from-amber-500/15 via-amber-500/10 to-transparent border-l-4 border-amber-500 rounded-r-2xl p-4 my-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
        >
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
              <AwardIcon className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Montant Total Annuel Exigible</span>
            </div>
            <p className="text-xs text-text-secondary mt-0.5">
              Frais de dossier et frais administratifs uniquement — hors scolarité et inscription, toutes deux couvertes
            </p>
          </div>
          <div className="sm:text-right">
            <div className="text-lg font-black text-amber-800 dark:text-amber-300">
              450 000 FCFA
            </div>
            <div className="text-[11px] font-semibold text-text-secondary">
              (ou 796,26 USD TTC / an)
            </div>
          </div>
        </div>
      );
      continue;
    }

    // Student Acknowledgment & Signature Box
    if (block.type === 'signature_block') {
      renderedElements.push(
        <div
          key={`sig-${k++}`}
          className="bg-slate-50 dark:bg-slate-900/50 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-4 md:p-5 my-4 space-y-3.5"
        >
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-text-primary">
            <FileTextIcon className="w-4 h-4 text-brand-primary" />
            <span>Cadre Officiel d'Engagement & Signature du Candidat</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white dark:bg-slate-800 p-3 rounded-xl border border-border-primary">
              <span className="text-[10px] font-bold text-text-secondary block uppercase tracking-wider">
                Nom complet légal
              </span>
              <span className="text-xs text-text-secondary italic">Conforme à la pièce d'identité</span>
            </div>
            <div className="bg-white dark:bg-slate-800 p-3 rounded-xl border border-border-primary">
              <span className="text-[10px] font-bold text-text-secondary block uppercase tracking-wider">
                Date d'engagement
              </span>
              <span className="text-xs text-text-secondary font-mono">____ / ____ / 2026</span>
            </div>
            <div className="bg-white dark:bg-slate-800 p-3 rounded-xl border border-border-primary">
              <span className="text-[10px] font-bold text-text-secondary block uppercase tracking-wider">
                Signature candidat
              </span>
              <span className="text-xs text-text-secondary italic">Mention manuscrite "Lu et approuvé"</span>
            </div>
          </div>
        </div>
      );
      continue;
    }

    // CTA / Admissions
    if (block.type === 'cta') {
      const ctaBody = block.lines?.slice(1).join(' ') || '';
      renderedElements.push(
        <div
          key={`cta-${k++}`}
          className="bg-brand-primary/10 border border-brand-primary/30 rounded-2xl p-4 md:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 mt-6"
        >
          <div className="space-y-1">
            <h4 className="font-bold text-sm text-brand-primary flex items-center gap-2">
              <GraduationCapIcon className="w-4 h-4" />
              <span>Candidature & Service des Admissions</span>
            </h4>
            <p className="text-xs text-text-secondary leading-relaxed">
              {ctaBody ? linkifyText(ctaBody) : "Déposez votre dossier en ligne ou contactez le pôle académique pour toute question d'éligibilité."}
            </p>
          </div>
          <a
            href="mailto:admissions@idlaacademy.online"
            className="inline-flex items-center justify-center gap-2 bg-brand-primary hover:bg-brand-hover text-white text-xs font-bold px-4 py-2.5 rounded-xl transition-all shadow-sm shrink-0"
          >
            <MailIcon className="w-3.5 h-3.5" />
            <span>admissions@idlaacademy.online</span>
          </a>
        </div>
      );
      continue;
    }

    // Default: Standard Paragraph
    if (block.type === 'paragraph') {
      renderedElements.push(
        <p
          key={`p-${k++}`}
          className="text-[13.5px] leading-[1.75] text-[#334155] dark:text-slate-300 font-normal"
          style={{ fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif" }}
        >
          {linkifyText(block.text || '')}
        </p>
      );
    }
  }

  return (
    <div className={`space-y-3.5 ${className}`} style={{ fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif" }}>
      {renderedElements}
    </div>
  );
}

export default function PublicPortal({ activeTab, setActiveTab, onApplyNow, programs, news, testimonials, onSubmitTestimonial, onSubmitDonation }: PublicPortalProps) {
  const { t, language } = useLanguage();

  // Newsletter Subscription States
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [subscribedNewsletter, setSubscribedNewsletter] = useState(false);

  // Modal article
  const [selectedArticle, setSelectedArticle] = useState<NewsArticle | null>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const [copySuccess, setCopySuccess] = useState(false);

  // Preserve initial URL article parameter across async news loading
  const initialArticleIdRef = useRef<string | null>(
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('article') : null
  );
  const hasInitializedArticleRef = useRef(false);

  // Sync article selection from URL when news is loaded
  useEffect(() => {
    const searchParams = new URLSearchParams(window.location.search);
    const articleId = searchParams.get('article') || initialArticleIdRef.current;
    
    if (articleId && news.length > 0 && !hasInitializedArticleRef.current) {
      const found = news.find((n) => n.id === articleId || n.id.endsWith(articleId));
      if (found) {
        hasInitializedArticleRef.current = true;
        if (activeTab !== 'actualites') {
          setActiveTab('actualites');
        }
        setSelectedArticle(found);
      }
    }
  }, [news, activeTab]);

  // Sync URL when article is selected / closed
  useEffect(() => {
    if (activeTab === 'actualites') {
      const url = new URL(window.location.href);
      if (selectedArticle) {
        url.searchParams.set('article', selectedArticle.id);
        window.history.replaceState({}, '', url.toString());
      } else if (hasInitializedArticleRef.current) {
        url.searchParams.delete('article');
        window.history.replaceState({}, '', url.toString());
      }
    }
  }, [selectedArticle, activeTab]);

  const handleShareArticle = (article: NewsArticle) => {
    const url = new URL(window.location.href);
    url.pathname = '/actualites';
    url.searchParams.set('article', article.id);
    navigator.clipboard.writeText(url.toString()).then(() => {
      setCopySuccess(true);
      setTimeout(() => setCopySuccess(false), 2000);
    });
  };

  // Public Form Modal state
  const [activeFormModal, setActiveFormModal] = useState<CustomForm | null>(null);
  const [activeFormValues, setActiveFormValues] = useState<Record<string, any>>({});
  const [formSubmittedSuccess, setFormSubmittedSuccess] = useState(false);
  const [modalPdfBase64, setModalPdfBase64] = useState<string>('');
  const [modalRefNum, setModalRefNum] = useState<string>('');

  const handleDownloadModalPdf = () => {
    if (!modalPdfBase64) return;
    const byteCharacters = atob(modalPdfBase64);
    const byteNumbers = new Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }
    const byteArray = new Uint8Array(byteNumbers);
    const blob = new Blob([byteArray], { type: 'application/pdf' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `Fiche_Inscription_IDLA_${modalRefNum || '2026'}.pdf`;
    link.click();
  };

  const handleOpenFormModal = async (formId: string) => {
    const ref = getCapturedReferralCode();
    const params = new URLSearchParams({ id: formId });
    if (ref) params.set('ref', ref);
    window.history.pushState({}, '', `/formulaire?${params.toString()}`);
    setActiveTab('formulaire' as any);
  };

  useEffect(() => {
    const hash = window.location.hash;
    if (hash && hash.startsWith('#form-')) {
      const formId = hash.replace('#form-', '');
      handleOpenFormModal(formId);
    }
  }, []);

  // ── MScFE SCHOLARSHIP STATES & HANDLERS ──
  const [showMScFEAdModal, setShowMScFEAdModal] = useState(false);
  const [dismissedMScFETopBanner, setDismissedMScFETopBanner] = useState(false);

  const handleGoToBourse = () => {
    setActiveTab('bourse');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleApplyMScFEScholarship = () => {
    setShowMScFEAdModal(false);
    handleOpenFormModal('form-mscfe-scholarship-2026');
  };

  const handleRegisterAmbassador = () => {
    setActiveTab('ambassadeur');
    window.scrollTo({ top: 0 });
  };

  const handleApplyCCNA = () => {
    const ref = getCapturedReferralCode();
    const next = buildCampaignReferralPath(ref, CCNA_PROGRAM_TITLE);
    window.history.pushState({ tab: 'formulaire' }, '', next);
    setActiveTab('formulaire' as any);
  };

  const renderTopAdBanner = () => {
    if (dismissedMScFETopBanner) return null;
    return (
      <MScFETopBarBanner
        onApply={handleApplyMScFEScholarship}
        onViewModal={() => setShowMScFEAdModal(true)}
        onDismiss={() => setDismissedMScFETopBanner(true)}
      />
    );
  };

  const renderFloatingAdWidget = () => {
    if (activeTab === 'bourse') return null;
    return (
      <MScFEFloatingAdWidget
        onGoToBourse={handleGoToBourse}
        onViewModal={() => setShowMScFEAdModal(true)}
        t={t}
      />
    );
  };

  const renderLeftFloatingStack = () => {
    return (
      <div className="fixed bottom-3 left-2 sm:bottom-5 sm:left-6 z-40 flex flex-col-reverse items-start gap-2">
        <AmbassadorFloatingAdWidget embedded onRegister={handleRegisterAmbassador} />
        <CCNAFloatingAdWidget embedded onApply={handleApplyCCNA} />
      </div>
    );
  };

  const renderMScFEAdModal = () => {
    return (
      <MScFEAdModal
        isOpen={showMScFEAdModal}
        onClose={() => setShowMScFEAdModal(false)}
        onApply={handleApplyMScFEScholarship}
      />
    );
  };


  const [formEmailError, setFormEmailError] = useState('');
  const [isSubmittingForm, setIsSubmittingForm] = useState(false);

  const handlePublicFormSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeFormModal) return;
    setFormEmailError('');

    // Validate age constraints on all date fields
    for (const f of activeFormModal.fields) {
      if (f.type === 'date' && (f.minAge != null || f.maxAge != null)) {
        const dateVal = activeFormValues[f.label];
        if (dateVal) {
          const today = new Date();
          const birth = new Date(dateVal);
          let age = today.getFullYear() - birth.getFullYear();
          const monthDiff = today.getMonth() - birth.getMonth();
          if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) age--;
          if (f.minAge != null && age < f.minAge) {
            setFormEmailError(`⚠️ Le champ « ${f.label} » exige un âge minimum de ${f.minAge} ans. L'âge calculé (${age} ans) est insuffisant.`);
            return;
          }
          if (f.maxAge != null && age > f.maxAge) {
            setFormEmailError(`⚠️ Le champ « ${f.label} » exige un âge maximum de ${f.maxAge} ans. L'âge calculé (${age} ans) dépasse la limite.`);
            return;
          }
        }
      }
    }

    const respondentName = 
      activeFormValues['1. Full Legal Name / Nom complet légal'] ||
      activeFormValues['Nom complet'] || 
      activeFormValues['Nom & Prénom'] || 
      activeFormValues['Nom'] || 
      activeFormValues['Nom de famille'] || 
      Object.entries(activeFormValues).find(([k]) => /name|nom/i.test(k) && !/university|institution/i.test(k))?.[1] ||
      'Candidat IDLA';
    
    // Détection stricte de l'adresse email
    const emailKey = Object.keys(activeFormValues).find(
      k => k.toLowerCase().includes('email') || k.toLowerCase().includes('e-mail') || k.toLowerCase().includes('courriel')
    );
    const respondentEmail = emailKey ? String(activeFormValues[emailKey]).trim() : '';

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!respondentEmail || !emailRegex.test(respondentEmail)) {
      setFormEmailError("⚠️ L'adresse e-mail saisie est invalide. Veuillez vérifier et saisir une adresse e-mail exacte (ex: nom@domaine.com) pour recevoir la copie PDF officielle de votre candidature.");
      return;
    }

    setIsSubmittingForm(true);
    const refNum = `REF-IDLA-${Math.floor(100000 + Math.random() * 900000)}`;

    const newResponseId = isAppwriteDbConfigured() && APPWRITE_CONFIG.collections.formResponses ? ID.unique() : `resp-${Date.now()}`;
    const newResponse: CustomFormResponse = {
      id: newResponseId,
      formId: activeFormModal.id,
      formTitle: activeFormModal.title,
      newsId: selectedArticle?.id,
      newsTitle: selectedArticle?.title,
      submittedAt: new Date().toLocaleDateString('fr-FR', {
        day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
      }),
      respondentName,
      respondentEmail,
      data: {
        ...activeFormValues,
        referralCode: getCapturedReferralCode() || undefined,
      }
    };

    if (isAppwriteDbConfigured() && APPWRITE_CONFIG.collections.formResponses) {
      try {
        await databases.createDocument(
          APPWRITE_CONFIG.databaseId,
          APPWRITE_CONFIG.collections.formResponses,
          newResponseId,
          {
            formId: newResponse.formId,
            formTitle: newResponse.formTitle,
            newsId: newResponse.newsId,
            newsTitle: newResponse.newsTitle,
            respondentName: newResponse.respondentName,
            respondentEmail: newResponse.respondentEmail,
            submittedAt: newResponse.submittedAt,
            data: JSON.stringify(newResponse.data)
          },
          [Permission.read(Role.any()), Permission.update(Role.any()), Permission.delete(Role.any())]
        );
      } catch (err) {
        console.error("Échec de l'enregistrement de la réponse sur Appwrite:", err);
      }
    } else {
      try {
        const existing: CustomFormResponse[] = JSON.parse(localStorage.getItem('idla_form_responses') || '[]');
        localStorage.setItem('idla_form_responses', JSON.stringify([newResponse, ...existing]));
      } catch (err) {}
    }

    const capturedRef = getCapturedReferralCode();
    if (capturedRef) {
      registerReferralCodeUsage(capturedRef).catch(() => {});
    }

    // Génération du PDF et envoi par email
    try {
      const pdfBase64 = generateFormPdfBase64(activeFormModal, activeFormValues, refNum);
      setModalPdfBase64(pdfBase64);
      setModalRefNum(refNum);

      const emailBodyHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; background-color: #ffffff;">
          <div style="background-color: #0284c7; color: white; padding: 24px; text-align: center;">
            <h2 style="margin: 0; font-size: 20px;">IDLA ACADEMY</h2>
            <p style="margin: 6px 0 0 0; font-size: 13px; opacity: 0.9;">Confirmation d'Inscription & Fiche Officielle</p>
          </div>
          <div style="padding: 24px; color: #1e293b; line-height: 1.6;">
            <p>Bonjour <strong>${respondentName}</strong>,</p>
            <p>Votre candidature pour le formulaire <strong>${activeFormModal.title}</strong> a bien été transmise et enregistrée.</p>
            <div style="background-color: #f1f5f9; padding: 12px 16px; border-radius: 8px; font-weight: bold; color: #0284c7; display: inline-block; margin: 10px 0;">
              Référence du dossier : ${refNum}
            </div>
            <p>Veuillez trouver <strong>ci-joint votre fiche d'inscription officielle en format PDF</strong> à conserver et à joindre à votre dossier.</p>
            <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
            <h4 style="color: #0284c7; margin-bottom: 8px;">Détails des informations soumises :</h4>
            <ul style="padding-left: 20px; font-size: 13px; color: #334155;">
              ${Object.entries(activeFormValues).map(([k, v]) => `<li><strong>${k} :</strong> ${Array.isArray(v) ? v.join(', ') : v}</li>`).join('')}
            </ul>
          </div>
          <div style="background-color: #f8fafc; text-align: center; padding: 16px; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0;">
            IDLA Academy — <a href="https://www.idlaacademy.online" style="color: #0284c7; font-weight: bold; text-decoration: none;">www.idlaacademy.online</a><br />
            Assistance admissions : <a href="mailto:admissions@idlaacademy.online" style="color: #0284c7;">admissions@idlaacademy.online</a>
          </div>
        </div>
      `;

      await fetch('/api/resend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: [respondentEmail, 'admissions@idlaacademy.online', 'idlaacademy@gmail.com'],
          subject: `[Fiche Inscription IDLA ${refNum}] Confirmation d'inscription - ${activeFormModal.title}`,
          html: emailBodyHtml,
          attachments: [
            {
              filename: `Fiche_Inscription_IDLA_${refNum}.pdf`,
              content: pdfBase64,
            }
          ]
        })
      });
    } catch (e) {
      console.error("Échec envoi mail PDF:", e);
    }

    setIsSubmittingForm(false);
    setFormSubmittedSuccess(true);

    // Auto-open official Concours PDF document hosted on Appwrite Storage
    try {
      const appwritePdfUrl = 'https://cloud.appwrite.io/v1/storage/buckets/documents/files/dossier_concours_idla_2026/view?project=6a44f36c002ed43aca9a';
      if (typeof window !== 'undefined') {
        window.open(appwritePdfUrl, '_blank');
      }
    } catch (e) {}
  };

  // Fermer la modal avec Echap
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { 
      if (e.key === 'Escape') {
        setSelectedArticle(null);
        setActiveFormModal(null);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // Bloquer le scroll du body quand la modal est ouverte
  useEffect(() => {
    document.body.style.overflow = (selectedArticle || activeFormModal) ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [selectedArticle, activeFormModal]);

  const handleNewsletterSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    
    const currentSubscribers = JSON.parse(localStorage.getItem('newsletter_subscribers') || '[]');
    if (!currentSubscribers.includes(newsletterEmail)) {
      currentSubscribers.push(newsletterEmail);
      localStorage.setItem('newsletter_subscribers', JSON.stringify(currentSubscribers));
    }
    
    setSubscribedNewsletter(true);
    setNewsletterEmail('');
  };

  // Programs View States & Universal Filters
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTER_STATE);

  // Formulaire public de témoignage
  const [showTestimonialModal, setShowTestimonialModal] = useState(false);
  const [testimonialSent, setTestimonialSent] = useState(false);
  const [tName, setTName] = useState('');
  const [tRole, setTRole] = useState('');
  const [tPromo, setTPromo] = useState('');
  const [tText, setTText] = useState('');

  // Formulaire public de don
  const [showDonationModal, setShowDonationModal] = useState(false);
  const [donationSent, setDonationSent] = useState(false);
  const [dDonor, setDDonor] = useState('');
  const [dEmail, setDEmail] = useState('');
  const [dAmount, setDAmount] = useState('');
  const [dMessage, setDMessage] = useState('');

  const submitTestimonial = (e: FormEvent) => {
    e.preventDefault();
    if (!tName || !tText) return;
    onSubmitTestimonial({ name: tName, role: tRole || 'Alumni IDLA', text: tText, promo: tPromo, category: 'Alumni' });
    setTestimonialSent(true);
    setTName(''); setTRole(''); setTText(''); setTPromo('');
  };

  const submitDonation = (e: FormEvent) => {
    e.preventDefault();
    const amount = Number(dAmount);
    if (!dDonor || !dEmail || !amount || amount <= 0) return;
    onSubmitDonation({ donor: dDonor, email: dEmail, amount, message: dMessage || undefined });
    setDonationSent(true);
    setDDonor(''); setDEmail(''); setDAmount(''); setDMessage('');
  };

  const closeTestimonialModal = () => { setShowTestimonialModal(false); setTestimonialSent(false); };
  const closeDonationModal = () => { setShowDonationModal(false); setDonationSent(false); };

  // News View States
  const [selectedNewsCategory, setSelectedNewsCategory] = useState<string>('Tous');

  // Testimonials View States
  const [selectedTestimonialType, setSelectedTestimonialType] = useState<string>('Tous');

  // Accounting & Bookkeeping Pricing Modal State
  const [showAccountingPricingModal, setShowAccountingPricingModal] = useState(false);

  // Active merged programs (combines props.programs with instant idla_local_programs cache)
  const activePrograms = useMemo(() => {
    let localProgs: Program[] = [];
    try {
      localProgs = JSON.parse(localStorage.getItem('idla_local_programs') || '[]');
    } catch (e) {}
    const combined = [...localProgs, ...(programs || [])];
    const uniqueMap = new Map<string, any>();
    combined.forEach((p) => {
      if (p && p.title) {
        const titleKey = p.title.toLowerCase().trim();
        if (!uniqueMap.has(titleKey)) {
          uniqueMap.set(titleKey, p);
        }
      }
    });
    return Array.from(uniqueMap.values()).sort((a, b) => a.title.localeCompare(b.title));
  }, [programs]);

  // FILTER PROGRAMS WITH UNIVERSAL FILTER BAR
  const filteredPrograms = useMemo(() => {
    return applyProgramFilters(activePrograms, filters);
  }, [activePrograms, filters]);

  // FILTER NEWS
  const filteredNews = useMemo(() => {
    return news
      .filter(n => {
        if (selectedNewsCategory === 'Tous') return true;
        return n.category === selectedNewsCategory;
      })
      .sort((a, b) => {
        if (a.isFeatured && !b.isFeatured) return -1;
        if (!a.isFeatured && b.isFeatured) return 1;
        return 0;
      });
  }, [news, selectedNewsCategory]);

  // FILTER TESTIMONIALS
  const filteredTestimonials = useMemo(() => {
    return testimonials.filter(t => {
      if (selectedTestimonialType === 'Tous') return true;
      if (selectedTestimonialType === 'Programmes Masters' && t.category === 'Master') return true;
      if (selectedTestimonialType === 'Executive Education' && t.category === 'Executive') return true;
      if (selectedTestimonialType === 'Alumni Stories' && t.category === 'Alumni') return true;
      return false;
    });
  }, [testimonials, selectedTestimonialType]);

  if (activeTab === 'home') {
    return (
      <div className="bg-bg-primary text-text-primary">
        {renderTopAdBanner()}

        {/* Hero Section */}
        <section className="relative min-h-[700px] flex items-center overflow-hidden border-b border-border-primary px-6 md:px-16 py-16">
          {/* Background Image */}
          <div className="absolute inset-0 z-0">
            <img 
              src="/hero-bg.jpg" 
              alt="Campus IDLA" 
              className="w-full h-full object-cover object-center"
            />
            {/* Minimal, highly visible overlay tint so the cover image is clearly visible */}
            <div className="absolute inset-0 bg-gradient-to-r from-slate-950/60 via-slate-950/25 to-slate-950/20 pointer-events-none"></div>
          </div>

          <div className="relative z-10 max-w-[1440px] mx-auto w-full">
            <div className="max-w-2xl space-y-6 bg-slate-950/35 backdrop-blur-[2px] p-8 md:p-10 rounded-3xl border border-sky-400/20 shadow-2xl animate-float">
              <div className="inline-flex items-center gap-2 bg-sky-500/15 border border-sky-400/30 px-4 py-1.5 rounded-full">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-400 animate-pulse"></span>
                <span className="text-sky-300 font-semibold text-xs uppercase tracking-wider">{t('hero_tag')}</span>
              </div>
              
              <h1 className="font-sans font-bold text-4xl md:text-5xl lg:text-6xl text-white leading-tight drop-shadow-sm">
                {t('hero_title')}
              </h1>
              
              <p className="font-sans text-lg text-slate-200 max-w-lg leading-relaxed font-medium">
                {t('hero_subtitle')}
              </p>
              
              <div className="flex flex-col sm:flex-row gap-4 pt-4">
                <button 
                  onClick={() => setActiveTab('programmes')}
                  className="group relative overflow-hidden bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white px-8 py-4 rounded-xl font-bold shadow-lg hover:shadow-[0_0_35px_rgba(2,132,199,0.5)] transition-all duration-300 flex items-center justify-center gap-3 transform hover:-translate-y-1 active:translate-y-0 cursor-pointer border border-sky-400/30"
                >
                  <span className="relative z-10 flex items-center gap-2">
                    {t('hero_btn_explore')}
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1.5 transition-transform duration-300" />
                  </span>
                  <div className="absolute inset-0 w-1/2 h-full bg-white/20 skew-x-12 -translate-x-full group-hover:translate-x-[300%] transition-transform duration-1000 ease-out"></div>
                </button>
                <button 
                  onClick={() => setActiveTab('programmes')}
                  className="group relative px-8 py-4 rounded-xl font-bold transition-all duration-300 text-center cursor-pointer bg-white/10 hover:bg-white/20 backdrop-blur-md text-white border-2 border-white/30 hover:border-white shadow-md hover:shadow-xl hover:-translate-y-1 flex items-center justify-center gap-2"
                >
                  <span>{t('hero_btn_apply')}</span>
                  <span className="w-2 h-2 rounded-full bg-sky-400 group-hover:animate-ping"></span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Stats Counter Bar */}
        <section className="py-12 bg-[#0284c7]">
          <div className="max-w-[1440px] mx-auto px-6 md:px-12 space-y-8">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
              <div>
                <div className="text-xs text-sky-200 uppercase font-bold tracking-widest mb-1">{t('stat_alumni')}</div>
                <div className="text-3xl font-bold text-white">5,000+</div>
              </div>
              <div>
                <div className="text-xs text-sky-200 uppercase font-bold tracking-widest mb-1">{t('stat_programs')}</div>
                <div className="text-3xl font-bold text-white">{programs.length || 64}</div>
              </div>
              <div>
                <div className="text-xs text-sky-200 uppercase font-bold tracking-widest mb-1">{t('stat_countries')}</div>
                <div className="text-3xl font-bold text-white">8</div>
              </div>
              <div>
                <div className="text-xs text-sky-200 uppercase font-bold tracking-widest mb-1">{t('stat_partners')}</div>
                <div className="text-3xl font-bold text-white">120+</div>
              </div>
            </div>
          </div>
        </section>

        {/* FLEX-PAY INTRODUCTION */}
        <section className="relative overflow-hidden border-b border-border-primary bg-gradient-to-br from-cyan-50 via-white to-blue-50 px-6 py-16 text-slate-900 dark:from-slate-950 dark:via-slate-950 dark:to-cyan-950 dark:text-white md:px-12">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_78%_10%,rgba(6,182,212,0.22),transparent_35%),radial-gradient(ellipse_at_10%_90%,rgba(37,99,235,0.16),transparent_38%)]" />
          <div className="relative mx-auto grid max-w-[1440px] items-center gap-10 lg:grid-cols-[1.05fr_0.95fr]">
            <div className="max-w-3xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-cyan-200 bg-cyan-100/80 px-3.5 py-1.5 text-[11px] font-black uppercase tracking-[0.16em] text-cyan-800 dark:border-cyan-300/20 dark:bg-cyan-300/10 dark:text-cyan-200">
              <WalletCards className="h-4 w-4" /> {t('flexpay_home_tag')}
              </span>
              <h2 className="mt-5 text-3xl font-black leading-tight tracking-tight md:text-5xl">
              {t('flexpay_home_title')}
              </h2>
              <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-600 dark:text-slate-300 md:text-base">
              {t('flexpay_home_description')}
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <button
                  onClick={() => setActiveTab('flexpay-register')}
                  className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-5 py-3 text-sm font-extrabold text-slate-950 shadow-lg shadow-cyan-950/20 transition hover:-translate-y-0.5 hover:bg-cyan-300"
                >
                  {t('flexpay_home_apply')} <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  onClick={() => setActiveTab('flexpay')}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-100 dark:border-white/15 dark:bg-white/5 dark:text-white dark:hover:bg-white/10"
                >
                  {t('flexpay_home_learn')}
                </button>
              </div>
              <p className="mt-4 max-w-2xl text-[11px] leading-5 text-slate-600 dark:text-slate-400">
                {t('flexpay_home_notice')}
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { icon: GraduationCapIcon, title: t('flexpay_home_continuity'), text: t('flexpay_home_continuity_text') },
                { icon: HandCoins, title: t('flexpay_home_funding'), text: t('flexpay_home_funding_text') },
                { icon: CalendarDays, title: t('flexpay_home_payment'), text: t('flexpay_home_payment_text') },
                { icon: ShieldCheck, title: t('flexpay_home_tracking'), text: t('flexpay_home_tracking_text') },
              ].map(({ icon: Icon, title, text }) => (
                <div key={title} className="rounded-2xl border border-slate-200 bg-white/85 p-4 backdrop-blur-sm dark:border-white/10 dark:bg-white/[0.06]">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-100 text-cyan-700 dark:bg-cyan-300/10 dark:text-cyan-200"><Icon className="h-4 w-4" /></div>
                  <h3 className="mt-3 text-sm font-extrabold">{title}</h3>
                  <p className="mt-1 text-xs leading-5 text-slate-600 dark:text-slate-400">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* GRAND FORMAT AD BANNER — BOURSE MSCFE 2027 */}
        <section className="campaign-panel py-14 px-6 md:px-12 border-y relative overflow-hidden">
          <div className="absolute top-0 right-1/4 w-96 h-96 bg-sky-500/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-0 left-1/4 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

          <div className="max-w-[1440px] mx-auto relative z-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
              
              {/* Left Column: Visual Presentation */}
              <div className="lg:col-span-5 flex flex-col items-center">
                <div 
                  onClick={handleGoToBourse}
                  className="relative group cursor-pointer max-w-sm rounded-3xl overflow-hidden border-2 border-sky-300/70 dark:border-sky-400/40 shadow-xl transition-all duration-500 transform hover:-translate-y-2"
                >
                  <img
                    src="/flyer_bourse_mscfe_2027.webp"
                    alt="Bourse d'Excellence MScFE 2027"
                    className="w-full h-auto object-cover"
                  />
                  <div className="absolute top-3 left-3 bg-amber-400 text-slate-950 font-black text-[10px] uppercase tracking-wider px-3 py-1 rounded-full shadow-lg flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-red-600 fill-red-600" />
                    <span>Bourse d'Excellence</span>
                  </div>
                  <div className="absolute inset-0 bg-slate-950/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center p-6 text-center gap-2">
                    <span className="text-xs font-black uppercase tracking-wider bg-white/20 backdrop-blur-md px-4 py-2 rounded-xl border border-white/30 text-white">
                      Découvrir la Bourse
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3 mt-4 text-xs font-bold text-brand-primary">
                  <button
                    onClick={handleGoToBourse}
                    className="inline-flex items-center gap-1.5 bg-emerald-500 hover:bg-emerald-400 text-white font-extrabold px-3.5 py-1.5 rounded-xl transition-all shadow cursor-pointer text-xs"
                  >
                    <span>Découvrir la Bourse</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <a
                    href="/Flyer_Bourse_MScFE_2027.pdf"
                    download="IDLA_Document_Bourse_MScFE_2027.pdf"
                    className="inline-flex items-center gap-1.5 hover:text-brand-hover transition-colors"
                  >
                    <DownloadIcon className="w-4 h-4" />
                    <span>Document PDF</span>
                  </a>
                </div>
              </div>

              {/* Right Column: High-Impact Pitch */}
              <div className="lg:col-span-7 space-y-6">
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-brand-light border border-brand-primary/25 text-brand-primary text-xs font-black uppercase tracking-wider">
                    <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                    <span>Campagne Officielle de Bourse 2026 / 2027</span>
                  </div>

                  <h2 className="text-3xl sm:text-4xl md:text-5xl font-black text-text-primary tracking-tight leading-tight">
                    Master of Science in Financial Engineering (MScFE)
                  </h2>

                  <p className="text-lg sm:text-xl font-extrabold campaign-accent flex items-center gap-2">
                    <span>Frais de scolarité 100% couverts ($38 612 USD / an)</span>
                  </p>
                </div>

                {/* Key Benefits Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                  <div className="campaign-card rounded-2xl p-4 flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <AwardIcon className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-xs font-black text-text-primary">Scolarité 100% Offerte</p>
                      <p className="text-[11px] text-text-secondary">Valeur de 38 612 USD/an intégralement couverte par le fonds de bourse.</p>
                    </div>
                  </div>

                  <div className="campaign-card rounded-2xl p-4 flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                      <GraduationCapIcon className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-xs font-black text-text-primary">Cohorte Janvier 2027</p>
                      <p className="text-[11px] text-text-secondary">Cursus intensif de 2 ans (9 modules + Capstone) en finance quantitative & IA.</p>
                    </div>
                  </div>

                  <div className="campaign-card rounded-2xl p-4 flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                      <Shield className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-xs font-black text-text-primary">Niveau Requis</p>
                      <p className="text-[11px] text-text-secondary">Licence ou Bachelor minimum (Maths, Info, Gestion, Économie, Ingénierie).</p>
                    </div>
                  </div>

                  <div className="campaign-card rounded-2xl p-4 flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                      <GlobeIcon className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-xs font-black text-text-primary">Campus IDLA Yaoundé, Cameroun</p>
                      <p className="text-[11px] text-text-secondary">24/7 énergie solaire, fibre dédiée, laboratoires Cisco et coaching académique.</p>
                    </div>
                  </div>
                </div>

                {/* Primary CTA Buttons */}
                <div className="flex flex-wrap items-center gap-3.5 pt-3">
                  <button
                    onClick={handleApplyMScFEScholarship}
                    className="group bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-600 hover:from-emerald-400 hover:to-sky-500 text-white font-black text-sm px-8 py-4 rounded-2xl transition-all shadow-xl shadow-emerald-500/25 hover:shadow-emerald-500/40 flex items-center gap-3 cursor-pointer hover:scale-105"
                  >
                    <FileTextIcon className="w-5 h-5" />
                    <span>{t('mscfe_ad_apply_now')}</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1.5 transition-transform" />
                  </button>

                  <a
                    href="/Flyer_Bourse_MScFE_2027.pdf"
                    download="IDLA_Flyer_Bourse_MScFE_2027.pdf"
                    className="bg-bg-secondary hover:bg-brand-light text-text-primary font-extrabold text-xs px-6 py-4 rounded-2xl border border-border-primary transition-all flex items-center gap-2 cursor-pointer shadow-sm hover:shadow"
                  >
                    <DownloadIcon className="w-4 h-4 text-brand-primary" />
                    <span>{t('mscfe_flyer_download')}</span>
                  </a>

                  <OfficialDocLinks variant="mscfe" compact />
                </div>

              </div>
            </div>
          </div>
        </section>

        {/* Featured programs snippet preview */}
        <section className="py-20 px-6 md:px-12 bg-bg-secondary border-t border-border-primary">
          <div className="max-w-[1440px] mx-auto space-y-12">
            <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6 pb-4 border-b border-border-primary/50">
              <div className="space-y-3 max-w-3xl">
                <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-brand-primary/10 border border-brand-primary/20 text-brand-primary text-xs font-bold uppercase tracking-wider">
                  <Flame className="w-3.5 h-3.5 text-amber-500 animate-bounce" />
                  Cursus Universitaires d'Élite
                </div>
                <h2 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-black text-text-primary tracking-tight leading-tight">
                  {t('featured_title')}
                </h2>
                <p className="text-base sm:text-lg text-text-secondary leading-relaxed">
                  {t('featured_subtitle')}
                </p>
              </div>
              <button 
                onClick={() => setActiveTab('programmes')}
                className="group relative inline-flex items-center gap-3 px-8 py-4 rounded-2xl bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white font-extrabold text-base tracking-wide transition-all duration-300 shadow-lg hover:shadow-[0_0_30px_rgba(2,132,199,0.5)] hover:-translate-y-1 cursor-pointer shrink-0 border border-sky-400/30"
              >
                <span>{t('featured_view_all')}</span>
                <span className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center transition-all duration-300 group-hover:translate-x-1.5">
                  <ArrowRight className="w-4 h-4 text-white" />
                </span>
              </button>
            </div>

            {/* Grand Grid of Featured Programs */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 md:gap-10">
              {activePrograms.filter(p => p.type !== 'Certification').slice(0, 3).map((p) => (
                <div 
                  key={p.id} 
                  className="relative bg-bg-secondary rounded-3xl border border-border-primary overflow-hidden flex flex-col transition-all duration-500 group shadow-lg hover:shadow-2xl hover:border-brand-primary/60 cursor-pointer transform hover:-translate-y-3 hover:scale-[1.01]"
                  onClick={() => setActiveTab('programmes')}
                >
                  <div className="relative w-full overflow-hidden h-64 sm:h-72 md:h-80 bg-slate-900">
                    <img 
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out" 
                      alt={p.title} 
                      src={p.image}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"></div>
                    <div className="absolute top-5 left-5 flex flex-wrap gap-2">
                      <div className="bg-black/60 backdrop-blur-md text-white text-xs font-bold px-4 py-1.5 rounded-full uppercase tracking-wider border border-white/20 flex items-center gap-1.5 shadow-md">
                        <BookOpen className="w-3.5 h-3.5 text-sky-400" />
                        {p.category}
                      </div>
                      <span className="bg-brand-primary/90 backdrop-blur-md text-white text-xs font-black px-3.5 py-1.5 rounded-full uppercase tracking-wider shadow-md">
                        {p.type}
                      </span>
                    </div>
                    {p.isNew && (
                      <span className="absolute top-5 right-5 bg-gradient-to-r from-amber-500 to-rose-500 text-white text-xs font-black px-3.5 py-1 rounded-full shadow-lg animate-pulse">
                        Nouveau
                      </span>
                    )}
                  </div>
                  
                  <div className="p-7 sm:p-8 md:p-9 flex flex-col flex-grow text-left space-y-4">
                    <h3 className="font-extrabold text-2xl sm:text-3xl text-text-primary group-hover:text-brand-primary transition-colors leading-tight">
                      {p.title}
                    </h3>
                    <p className="text-sm sm:text-base text-text-secondary leading-relaxed line-clamp-3 flex-grow">
                      {p.description}
                    </p>
                    
                    <div className="flex flex-col gap-4 pt-6 border-t border-border-primary/50 mt-auto">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-text-secondary text-sm font-bold flex items-center gap-2">
                          <Clock className="w-4 h-4 text-brand-primary" /> {p.duration || 'Cursus complet'}
                        </span>
                        <span className="text-xs font-bold text-sky-600 dark:text-sky-400 bg-sky-500/10 px-3 py-1 rounded-full border border-sky-500/20">
                          {t('featured_intake')} {new Date().getFullYear()}
                        </span>
                      </div>

                      {p.price && (
                        <div className="text-white text-xs sm:text-sm leading-tight font-black bg-gradient-to-r from-brand-primary to-emerald-600 px-4 py-2.5 rounded-xl shadow-md w-full text-center">
                          {p.price}
                        </div>
                      )}

                      <div className="flex items-center justify-between pt-2">
                        <span className="text-xs text-text-secondary font-medium">Diplôme d'État & International</span>
                        <span className="inline-flex items-center gap-2 text-brand-primary text-sm sm:text-base font-black group-hover:translate-x-1.5 transition-transform duration-300">
                          <span>{t('featured_view_details')}</span>
                          <ArrowRight className="w-4 h-4" />
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Galerie Campus (Défilement horizontal) */}
            <div className="mt-20 -mx-6 md:-mx-12 overflow-hidden relative group">
              <div className="absolute top-0 left-0 w-16 md:w-32 h-full bg-gradient-to-r from-bg-secondary to-transparent z-10 pointer-events-none"></div>
              <div className="absolute top-0 right-0 w-16 md:w-32 h-full bg-gradient-to-l from-bg-secondary to-transparent z-10 pointer-events-none"></div>
              <div className="animate-scroll-x gap-4 py-4">
                {[
                  "https://images.unsplash.com/photo-1541339907198-e08756dedf3f?q=80&w=400&h=300&auto=format&fit=crop",
                  "https://images.unsplash.com/photo-1523240795612-9a054b0db644?q=80&w=400&h=300&auto=format&fit=crop",
                  "https://images.unsplash.com/photo-1562774053-701939374585?q=80&w=400&h=300&auto=format&fit=crop",
                  "https://images.unsplash.com/photo-1531482615713-2afd69097998?q=80&w=400&h=300&auto=format&fit=crop",
                  "https://images.unsplash.com/photo-1498050108023-c5249f4df085?q=80&w=400&h=300&auto=format&fit=crop",
                  "https://images.unsplash.com/photo-1524178232363-1fb2b075b655?q=80&w=400&h=300&auto=format&fit=crop",
                  "https://images.unsplash.com/photo-1541339907198-e08756dedf3f?q=80&w=400&h=300&auto=format&fit=crop",
                  "https://images.unsplash.com/photo-1523240795612-9a054b0db644?q=80&w=400&h=300&auto=format&fit=crop",
                  "https://images.unsplash.com/photo-1562774053-701939374585?q=80&w=400&h=300&auto=format&fit=crop",
                  "https://images.unsplash.com/photo-1531482615713-2afd69097998?q=80&w=400&h=300&auto=format&fit=crop",
                  "https://images.unsplash.com/photo-1498050108023-c5249f4df085?q=80&w=400&h=300&auto=format&fit=crop",
                  "https://images.unsplash.com/photo-1524178232363-1fb2b075b655?q=80&w=400&h=300&auto=format&fit=crop"
                ].map((src, idx) => (
                  <img 
                    key={idx} 
                    src={src} 
                    alt={`Campus ${idx}`} 
                    className="h-48 md:h-64 w-auto rounded-2xl object-cover shadow-sm hover:shadow-lg transition-shadow duration-300" 
                  />
                ))}
              </div>
            </div>

            {/* Nos Certifications Internationales Section — Grand Affichage Identique aux Programmes */}
            <div className="mt-20 pt-16 border-t border-border-primary space-y-12">
              <div className="flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6 pb-4 border-b border-border-primary/50">
                <div className="space-y-3 max-w-3xl">
                  <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-bold uppercase tracking-wider">
                    <GraduationCapIcon className="w-4 h-4 text-emerald-500" />
                    Parcours Professionnels Certifiants en 9 Mois
                  </div>
                  <h3 className="text-3xl sm:text-4xl md:text-5xl font-black text-text-primary tracking-tight leading-tight flex items-center gap-3">
                    Nos Certifications Internationales
                  </h3>
                  <p className="text-base sm:text-lg text-text-secondary leading-relaxed">
                    Validez vos compétences avec des parcours professionnels d'élite en 9 mois, reconnus mondialement par les leaders de l'industrie technologique et managériale.
                  </p>
                </div>
                <button
                  onClick={() => { setFilters((p) => ({ ...p, type: 'Certification' })); setActiveTab('programmes'); }}
                  className="group relative inline-flex items-center gap-3 px-8 py-4 rounded-2xl bg-brand-primary hover:bg-brand-hover text-white font-extrabold text-base tracking-wide transition-all duration-300 shadow-lg hover:shadow-sky-500/30 hover:-translate-y-1 cursor-pointer shrink-0"
                >
                  <span>Voir toutes les certifications</span>
                  <span className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center transition-all duration-300 group-hover:translate-x-1.5">
                    <ArrowRight className="w-4 h-4 text-white" />
                  </span>
                </button>
              </div>

              {/* Grand Grid of Certification Cards matching Program Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 md:gap-8">
                {activePrograms.filter(p => p.type === 'Certification').slice(0, 4).map((p) => (
                  <div 
                    key={p.id}
                    onClick={() => { setFilters((f) => ({ ...f, type: 'Certification' })); setActiveTab('programmes'); }}
                    className="relative bg-bg-secondary rounded-3xl border border-border-primary overflow-hidden flex flex-col transition-all duration-500 group shadow-md hover:shadow-2xl hover:border-brand-primary/60 cursor-pointer transform hover:-translate-y-2 hover:scale-[1.01]"
                  >
                    <div className="relative w-full overflow-hidden h-56 sm:h-64 bg-slate-900">
                      <img 
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out" 
                        alt={p.title} 
                        src={p.image}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"></div>
                      <div className="absolute top-4 left-4 flex flex-wrap gap-2">
                        <div className="bg-black/60 backdrop-blur-md text-white text-[10px] sm:text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wider border border-white/20 flex items-center gap-1 shadow-md">
                          <BookOpen className="w-3 h-3 text-sky-400" />
                          {p.category}
                        </div>
                        <span className="bg-emerald-600/90 backdrop-blur-md text-white text-[10px] sm:text-xs font-black px-3 py-1 rounded-full uppercase tracking-wider shadow-md">
                          9 Mois
                        </span>
                      </div>
                      <div className="absolute bottom-3 left-4 right-4">
                        <span className="text-[11px] font-bold text-sky-200 bg-sky-950/80 px-2.5 py-1 rounded-md border border-sky-400/30 inline-block backdrop-blur-sm">
                          Rentrée : 1er Octobre 2026
                        </span>
                      </div>
                    </div>

                    <div className="p-6 flex flex-col flex-grow text-left space-y-3">
                      <h4 className="font-extrabold text-lg sm:text-xl text-text-primary group-hover:text-brand-primary transition-colors leading-tight line-clamp-2">
                        {p.title}
                      </h4>
                      <p className="text-xs sm:text-sm text-text-secondary leading-relaxed line-clamp-3 flex-grow">
                        {p.description}
                      </p>

                      <div className="flex flex-col gap-3 pt-4 border-t border-border-primary/50 mt-auto">
                        <div className="flex items-center justify-between text-xs text-text-secondary font-bold">
                          <span className="flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-brand-primary" /> {p.duration || '9 mois'}
                          </span>
                          <span className="text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                            Certifiante
                          </span>
                        </div>

                        {p.price && (
                          <div className="text-white text-[11px] font-black bg-gradient-to-r from-brand-primary to-emerald-600 px-3 py-2 rounded-lg shadow-sm text-center">
                            {p.price}
                          </div>
                        )}

                        <div className="flex items-center justify-between pt-1">
                          <span className="text-[11px] text-text-secondary">Validation par projet</span>
                          <span className="inline-flex items-center gap-1.5 text-brand-primary text-xs sm:text-sm font-bold group-hover:translate-x-1 transition-transform">
                            <span>Postuler</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Philanthropy CTA / Devenir Partenaire */}
        <section className="py-20 px-6 md:px-12 bg-bg-primary">
          <div className="max-w-[1440px] mx-auto bg-gradient-to-br from-slate-900 via-slate-950 to-sky-950 text-white rounded-3xl md:rounded-4xl overflow-hidden relative border border-sky-500/30 shadow-2xl">
            {/* Real Educational Philanthropy & Scholarships Image */}
            <div className="absolute inset-0 z-0">
              <img 
                className="object-cover object-center w-full h-full opacity-30 md:opacity-40" 
                alt="Philanthropie éducative et bourses d'études IDLA" 
                src="https://images.unsplash.com/photo-1523240795612-9a054b0db644?q=80&w=1600&auto=format&fit=crop"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-950/80 to-transparent"></div>
            </div>

            <div className="relative z-10 p-8 sm:p-12 md:p-16 lg:p-20 max-w-3xl space-y-6 text-left">
              <div className="inline-flex items-center gap-2 bg-sky-500/20 border border-sky-400/40 px-4 py-1.5 rounded-full backdrop-blur-md">
                <HeartHandshake className="w-4 h-4 text-sky-300 animate-pulse" />
                <span className="text-sky-200 font-bold text-xs uppercase tracking-wider">Philanthropie & Mécénat Éducatif</span>
              </div>

              <h2 className="text-3xl sm:text-4xl md:text-5xl font-black text-white leading-tight drop-shadow-md">
                Investissez dans le Capital Humain de l'Afrique
              </h2>

              <p className="text-slate-200 text-base sm:text-lg leading-relaxed font-medium">
                Votre soutien permet d'offrir des bourses d'excellence aux étudiants les plus méritants, de financer l'accès au numérique et de développer nos infrastructures de recherche et d'enseignement d'élite à travers tout le continent.
              </p>

              <div className="flex flex-col sm:flex-row flex-wrap gap-4 pt-4">
                <button
                  onClick={() => { setDonationSent(false); setShowDonationModal(true); }}
                  className="group relative overflow-hidden bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 text-white px-8 py-4 rounded-2xl text-base font-extrabold hover:shadow-[0_0_30px_rgba(56,189,248,0.6)] transition-all duration-300 flex items-center justify-center gap-3 transform hover:-translate-y-1 active:translate-y-0 cursor-pointer w-full sm:w-auto border border-sky-300/40 shadow-xl"
                >
                  <HeartHandshake className="w-5 h-5 group-hover:scale-125 transition-transform duration-300 text-rose-300" />
                  <span>Faire un don de soutien</span>
                  <div className="absolute inset-0 w-1/2 h-full bg-white/20 skew-x-12 -translate-x-full group-hover:translate-x-[300%] transition-transform duration-1000 ease-out"></div>
                </button>
                <button 
                  onClick={() => setActiveTab('temoignages')}
                  className="group px-8 py-4 rounded-2xl text-base font-bold transition-all duration-300 bg-white/10 hover:bg-white text-white hover:text-slate-950 border border-white/30 hover:border-transparent shadow-lg hover:shadow-2xl hover:-translate-y-1 flex items-center justify-center gap-3 cursor-pointer w-full sm:w-auto backdrop-blur-md"
                >
                  <span>Devenir Partenaire académique</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1.5 transition-transform" />
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Ambassador Program CTA */}
        <section className="py-16 px-6 md:px-12 bg-gradient-to-br from-brand-primary/5 via-bg-primary to-emerald-500/5 border-t border-border-primary">
          <div className="max-w-[1200px] mx-auto flex flex-col md:flex-row items-center gap-10">
            <div className="flex-1 space-y-5">
              <div className="inline-flex items-center gap-2 bg-brand-primary/10 border border-brand-primary/30 px-3.5 py-1.5 rounded-full">
                <Gift className="w-4 h-4 text-brand-primary" />
                <span className="text-brand-primary font-extrabold text-xs uppercase tracking-wider">
                  {language === 'en' ? 'Ambassador & Referral Program' : 'Programme Ambassadeur & Parrainage'}
                </span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-text-primary leading-tight">
                {language === 'en'
                  ? 'Become an Official IDLA Ambassador'
                  : 'Devenez Ambassadeur Officiel IDLA'}
              </h2>
              <p className="text-sm text-text-secondary leading-relaxed max-w-xl">
                {language === 'en'
                  ? 'Get your personalized referral link, recommend future students, and track your referrals in real time. Your network enrollees benefit from waived application fees.'
                  : 'Obtenez votre lien de parrainage personnalisé, recommandez de futurs étudiants et suivez vos filleuls en temps réel. Les candidats inscrits via votre lien bénéficient des frais de dossier offerts.'}
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  onClick={() => setActiveTab('ambassadeur')}
                  className="group bg-brand-primary hover:bg-brand-hover text-white px-7 py-3.5 rounded-2xl text-sm font-extrabold transition-all shadow-lg hover:shadow-xl flex items-center gap-2.5 cursor-pointer hover:-translate-y-0.5"
                >
                  <Gift className="w-4 h-4" />
                  {language === 'en' ? 'Register as Ambassador' : "S'inscrire comme Ambassadeur"}
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </button>
                <OfficialDocLinks variant="ambassador" />
              </div>
            </div>
            <div className="flex-shrink-0 grid grid-cols-2 gap-4 max-w-xs">
              <div className="bg-bg-secondary border border-border-primary rounded-2xl p-5 text-center space-y-1.5">
                <Share2 className="w-6 h-6 text-brand-primary mx-auto" />
                <p className="text-xs font-extrabold text-text-primary">{language === 'en' ? 'Unique Link' : 'Lien Unique'}</p>
                <p className="text-[10px] text-text-secondary">{language === 'en' ? 'Auto-generated' : 'Auto-généré'}</p>
              </div>
              <div className="bg-bg-secondary border border-border-primary rounded-2xl p-5 text-center space-y-1.5">
                <Users className="w-6 h-6 text-emerald-600 mx-auto" />
                <p className="text-xs font-extrabold text-text-primary">{language === 'en' ? 'Live Tracking' : 'Suivi en Direct'}</p>
                <p className="text-[10px] text-text-secondary">{language === 'en' ? 'Real-time stats' : 'Stats temps réel'}</p>
              </div>
              <div className="bg-bg-secondary border border-border-primary rounded-2xl p-5 text-center space-y-1.5">
                <Star className="w-6 h-6 text-amber-500 mx-auto" />
                <p className="text-xs font-extrabold text-text-primary">{language === 'en' ? 'Rewards' : 'Avantages'}</p>
                <p className="text-[10px] text-text-secondary">{language === 'en' ? 'For referrals' : 'Pour filleuls'}</p>
              </div>
              <div className="bg-bg-secondary border border-border-primary rounded-2xl p-5 text-center space-y-1.5">
                <Shield className="w-6 h-6 text-sky-500 mx-auto" />
                <p className="text-xs font-extrabold text-text-primary">{language === 'en' ? 'Official' : 'Officiel'}</p>
                <p className="text-[10px] text-text-secondary">{language === 'en' ? 'Verified status' : 'Statut vérifié'}</p>
              </div>
            </div>
          </div>
        </section>

        {/* Newsletter Subscription */}
        <section className="py-12 px-6 md:px-12 bg-bg-secondary border-t border-border-primary">
          <div className="max-w-[1200px] mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="space-y-2 max-w-lg">
              <h3 className="text-xl font-bold text-text-primary">Restez connecté avec l'IDLA</h3>
              <p className="text-sm text-text-secondary">
                Inscrivez-vous à notre newsletter d'élite pour recevoir en exclusivité les nouveaux programmes et actualités académiques.
              </p>
            </div>
            <form onSubmit={handleNewsletterSubmit} className="flex flex-col sm:flex-row w-full md:w-auto max-w-md gap-3 shrink-0">
              {subscribedNewsletter ? (
                <div className="bg-brand-light text-brand-primary text-xs font-bold px-6 py-3.5 rounded-xl flex items-center justify-center gap-1.5 border border-brand-primary/20 w-full text-center">
                  Inscription réussie ! Vous recevrez nos e-mails d'actualité.
                </div>
              ) : (
                <>
                  <input
                    type="email"
                    required
                    placeholder="Votre adresse email d'excellence"
                    value={newsletterEmail}
                    onChange={(e) => setNewsletterEmail(e.target.value)}
                    className="w-full sm:w-64 p-3.5 rounded-xl border border-border-primary bg-bg-primary text-text-primary outline-none focus:ring-2 focus:ring-brand-primary text-sm font-medium transition-all shadow-inner"
                  />
                  <button
                    type="submit"
                    className="group relative overflow-hidden bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-600 text-white px-6 sm:px-7 py-3.5 rounded-xl text-sm font-bold hover:shadow-[0_0_20px_rgba(2,132,199,0.4)] transition-all duration-300 cursor-pointer shrink-0 flex items-center justify-center gap-2 transform hover:-translate-y-0.5 w-full sm:w-auto"
                  >
                    <span>S'abonner</span>
                    <Send className="w-3.5 h-3.5 group-hover:translate-x-1 group-hover:-translate-y-0.5 transition-transform duration-300" />
                  </button>
                </>
              )}
            </form>
          </div>
        </section>

        <PublicFooter setActiveTab={setActiveTab} />

        {/* MODALE — Formulaire public de don */}
        {showDonationModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={closeDonationModal}>
            <div className="bg-bg-secondary text-text-primary w-full max-w-md rounded-2xl shadow-2xl overflow-hidden border border-border-primary" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between px-6 py-4 border-b border-border-primary/40 bg-bg-primary text-text-primary">
                <h3 className="font-bold text-base flex items-center gap-2"><HeartHandshake className="w-5 h-5 text-brand-primary" /> Faire un don</h3>
                <button onClick={closeDonationModal} className="text-text-secondary hover:text-text-primary cursor-pointer"><X className="w-5 h-5" /></button>
              </div>
              {donationSent ? (
                <div className="p-8 text-center space-y-3">
                  <CheckCircle2 className="w-12 h-12 text-brand-primary mx-auto" />
                  <h4 className="font-bold text-lg">Merci pour votre générosité !</h4>
                  <p className="text-sm text-[#45464e]">Votre don a bien été transmis à notre équipe. Nous vous recontacterons pour finaliser la contribution.</p>
                  <button onClick={closeDonationModal} className="mt-2 bg-brand-primary text-white px-6 py-2.5 rounded-lg text-sm font-bold hover:bg-brand-hover transition-all">Fermer</button>
                </div>
              ) : (
                <form onSubmit={submitDonation} className="p-6 space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-text-secondary uppercase">Votre nom / organisation *</label>
                    <input type="text" value={dDonor} onChange={(e) => setDDonor(e.target.value)} placeholder="ex: Fondation Total"
                      className="form-control w-full p-2.5 rounded-lg border border-border-primary focus:ring-2 focus:ring-brand-primary outline-none text-sm" required />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-text-secondary uppercase">Email *</label>
                    <input type="email" value={dEmail} onChange={(e) => setDEmail(e.target.value)} placeholder="ex: contact@exemple.com"
                      className="form-control w-full p-2.5 rounded-lg border border-border-primary focus:ring-2 focus:ring-brand-primary outline-none text-sm" required />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-text-secondary uppercase">Montant du don (FCFA) *</label>
                    <input type="number" min="1" value={dAmount} onChange={(e) => setDAmount(e.target.value)} placeholder="ex: 100000"
                      className="form-control w-full p-2.5 rounded-lg border border-border-primary focus:ring-2 focus:ring-brand-primary outline-none text-sm" required />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-text-secondary uppercase">Message (facultatif)</label>
                    <textarea value={dMessage} onChange={(e) => setDMessage(e.target.value)} rows={2} placeholder="Affectation souhaitée, mot d'encouragement…"
                      className="form-control w-full p-2.5 rounded-lg border border-border-primary focus:ring-2 focus:ring-brand-primary outline-none text-sm" />
                  </div>
                  <button type="submit" className="w-full bg-brand-primary text-white py-3 rounded-lg font-bold text-sm hover:bg-brand-hover transition-all flex items-center justify-center gap-2">
                    <Send className="w-4 h-4" /> Envoyer mon don
                  </button>
                </form>
              )}
            </div>
          </div>
        )}

        {renderFloatingAdWidget()}
        {renderMScFEAdModal()}
        {renderLeftFloatingStack()}
      </div>
    );
  }

  if (activeTab === 'bourse') {
    return (
      <div className="bg-bg-primary text-text-primary min-h-screen">
        {renderTopAdBanner()}

        {/* BREADCRUMB */}
        <div className="max-w-[1440px] mx-auto px-6 md:px-12 pt-6">
          <div className="flex items-center gap-2 text-xs font-bold text-text-secondary">
            <button onClick={() => setActiveTab('home')} className="hover:text-brand-primary cursor-pointer">{t('nav_home')}</button>
            <span>/</span>
            <span className="text-brand-primary">{t('nav_scholarships') || 'Bourses'}</span>
            <span>/</span>
            <span className="text-text-primary">Master of Science in Financial Engineering (MScFE)</span>
          </div>
        </div>

        {/* HERO AD SHOWCASE */}
        <section className="py-8 px-6 md:px-12">
          <div className="campaign-panel max-w-[1440px] mx-auto border rounded-3xl p-6 md:p-12 shadow-lg relative overflow-hidden">
            <div className="absolute top-0 right-1/4 w-96 h-96 bg-sky-500/10 rounded-full blur-3xl pointer-events-none" />
            <div className="absolute bottom-0 left-1/4 w-96 h-96 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center relative z-10">
              
              {/* Left Column: Visual Presentation */}
              <div className="lg:col-span-5 flex flex-col items-center">
                <div 
                  onClick={() => window.open('/Flyer_Bourse_MScFE_2027.pdf', '_blank')}
                  className="relative group cursor-pointer max-w-sm rounded-3xl overflow-hidden border-2 border-sky-300/70 dark:border-sky-400/40 shadow-xl transition-all duration-500 transform hover:-translate-y-2"
                  title="Consulter le document en plein écran"
                >
                  <img
                    src="/flyer_bourse_mscfe_2027.webp"
                    alt="Bourse d'Excellence MScFE 2027"
                    className="w-full h-auto object-cover"
                  />
                  <div className="absolute top-3 left-3 bg-amber-400 text-slate-950 font-black text-[10px] uppercase tracking-wider px-3 py-1 rounded-full shadow-lg flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-red-600 fill-red-600" />
                    <span>Bourse d'Excellence</span>
                  </div>
                  <div className="absolute inset-0 bg-slate-950/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center p-6 text-center gap-2">
                    <span className="text-xs font-black uppercase tracking-wider bg-white/20 backdrop-blur-md px-4 py-2 rounded-xl border border-white/30 text-white">
                      Consulter en Plein Écran (PDF)
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-3 mt-4 text-xs font-bold text-brand-primary">
                  <a
                    href="/Flyer_Bourse_MScFE_2027.pdf"
                    download="IDLA_Document_Bourse_MScFE_2027.pdf"
                    className="inline-flex items-center gap-1.5 bg-bg-secondary hover:bg-brand-light text-text-primary px-4 py-2 rounded-xl border border-border-primary transition-all shadow-sm"
                  >
                    <DownloadIcon className="w-4 h-4 text-brand-primary" />
                    <span>{t('mscfe_flyer_download')}</span>
                  </a>
                </div>
              </div>

              {/* Right Column: Content */}
              <div className="lg:col-span-7 space-y-6">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-amber-400 to-amber-500 text-slate-950 text-xs font-black uppercase tracking-wider shadow-md">
                      <Flame className="w-3.5 h-3.5 text-red-600 fill-red-600 animate-bounce" />
                      <span>Campagne Officielle 2026 / 2027</span>
                    </span>
                    <span className="px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                      Scolarité 100% Couverte
                    </span>
                  </div>

                  <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-text-primary tracking-tight leading-tight">
                    Master of Science in Financial Engineering (MScFE)
                  </h1>

                  <p className="text-lg sm:text-xl font-extrabold campaign-accent">
                    Bourse d'Excellence Internationale • $38 612 USD pris en charge
                  </p>
                </div>

                {/* 4 Cards Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                  <div className="campaign-card rounded-2xl p-4 flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <AwardIcon className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-xs font-black text-text-primary">Scolarité 100% Offerte</p>
                      <p className="text-[11px] text-text-secondary">38 612 USD/an entièrement financés par la fondation de bourse.</p>
                    </div>
                  </div>

                  <div className="campaign-card rounded-2xl p-4 flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                      <GraduationCapIcon className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-xs font-black text-text-primary">Cohorte Janvier 2027</p>
                      <p className="text-[11px] text-text-secondary">Programme intensif de 2 ans, 9 cours et projet Capstone professionnel.</p>
                    </div>
                  </div>

                  <div className="campaign-card rounded-2xl p-4 flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                      <Shield className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-xs font-black text-text-primary">Public Éligible</p>
                      <p className="text-[11px] text-text-secondary">Titulaire au minimum d'une Licence ou Bachelor (Sciences, Maths, Info, Éco, etc.).</p>
                    </div>
                  </div>

                  <div className="campaign-card rounded-2xl p-4 flex items-start gap-3">
                    <div className="w-10 h-10 rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                      <GlobeIcon className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-xs font-black text-text-primary">Campus IDLA Yaoundé, Cameroun</p>
                      <p className="text-[11px] text-text-secondary">24/7 énergie solaire, fibre dédiée, laboratoires Cisco et coaching académique.</p>
                    </div>
                  </div>
                </div>

                {/* Primary CTA Buttons */}
                <div className="flex flex-wrap items-center gap-3.5 pt-3">
                  <button
                    onClick={handleApplyMScFEScholarship}
                    className="group bg-gradient-to-r from-emerald-500 via-teal-500 to-sky-600 hover:from-emerald-400 hover:to-sky-500 text-white font-black text-sm px-8 py-4 rounded-2xl transition-all shadow-xl shadow-emerald-500/25 hover:shadow-emerald-500/40 flex items-center gap-3 cursor-pointer hover:scale-105"
                  >
                    <FileTextIcon className="w-5 h-5" />
                    <span>{t('mscfe_ad_apply_now')}</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1.5 transition-transform" />
                  </button>

                  <a
                    href="/Flyer_Bourse_MScFE_2027.pdf"
                    download="IDLA_Flyer_Bourse_MScFE_2027.pdf"
                    className="bg-bg-secondary hover:bg-brand-light text-text-primary font-extrabold text-xs px-6 py-4 rounded-2xl border border-border-primary transition-all flex items-center gap-2 cursor-pointer shadow-sm hover:shadow"
                  >
                    <DownloadIcon className="w-4 h-4 text-brand-primary" />
                    <span>{t('mscfe_flyer_download')}</span>
                  </a>

                  <OfficialDocLinks variant="mscfe" compact />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SCOPE & FINANCIAL COVERAGE TABLE */}
        <section className="py-12 px-6 md:px-12 bg-bg-secondary border-t border-border-primary">
          <div className="max-w-[1200px] mx-auto space-y-8">
            <div className="text-center max-w-3xl mx-auto space-y-2">
              <span className="inline-block px-3 py-1 bg-brand-light text-brand-primary text-xs font-bold rounded-full uppercase tracking-wider">
                Transparence Financière
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-text-primary">
                Grille de Prise en Charge Officielle 2026 / 2027
              </h2>
              <p className="text-xs sm:text-sm text-text-secondary">
                Détail certifié des frais couverts par la bourse d'excellence et des charges administratives locales.
              </p>
            </div>

            <div className="bg-bg-primary rounded-3xl border border-border-primary overflow-hidden shadow-lg">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-bg-secondary border-b border-border-primary text-text-primary uppercase text-[11px] font-black">
                    <tr>
                      <th className="py-4 px-6">Poste de Charge</th>
                      <th className="py-4 px-6">Montant Réel</th>
                      <th className="py-4 px-6">Statut de Prise en Charge</th>
                      <th className="py-4 px-6 text-right">Reste Étudiant</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-primary/60 font-medium">
                    <tr className="hover:bg-bg-secondary/40 transition-colors">
                      <td className="py-4 px-6 font-bold text-text-primary">Frais de Scolarité Académique (Tuition)</td>
                      <td className="py-4 px-6 text-text-secondary">$38 612 USD / an</td>
                      <td className="py-4 px-6"><span className="px-2.5 py-1 rounded-full text-xs font-black bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">100% Couvert (IDLA-WQ)</span></td>
                      <td className="py-4 px-6 text-right font-black text-emerald-600">0 FCFA</td>
                    </tr>
                    <tr className="hover:bg-bg-secondary/40 transition-colors">
                      <td className="py-4 px-6 font-bold text-text-primary">Frais d'Inscription Officielle au Programme</td>
                      <td className="py-4 px-6 text-text-secondary">Inclus</td>
                      <td className="py-4 px-6"><span className="px-2.5 py-1 rounded-full text-xs font-black bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">100% Couvert</span></td>
                      <td className="py-4 px-6 text-right font-black text-emerald-600">0 FCFA</td>
                    </tr>
                    <tr className="hover:bg-bg-secondary/40 transition-colors">
                      <td className="py-4 px-6 font-bold text-text-primary">Simulateurs & Laboratoires Cisco</td>
                      <td className="py-4 px-6 text-text-secondary">Inclus</td>
                      <td className="py-4 px-6"><span className="px-2.5 py-1 rounded-full text-xs font-black bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">100% Couvert</span></td>
                      <td className="py-4 px-6 text-right font-black text-emerald-600">0 FCFA</td>
                    </tr>
                    <tr className="bg-amber-500/5 hover:bg-amber-500/10 transition-colors">
                      <td className="py-4 px-6 font-bold text-text-primary">
                        Frais de dossier et frais administratifs
                        <span className="block text-[10px] text-text-secondary font-normal mt-0.5">Uniquement ces deux postes. La scolarité et l'inscription officielle restent 100 % couvertes.</span>
                      </td>
                      <td className="py-4 px-6 font-bold text-amber-700 dark:text-amber-300">450 000 FCFA</td>
                      <td className="py-4 px-6"><span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/30">À la charge de l'étudiant</span></td>
                      <td className="py-4 px-6 text-right font-black text-amber-700 dark:text-amber-300">450 000 FCFA <span className="block text-[10px] text-text-secondary font-semibold">($796.26 USD TTC / an)</span></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>

        {/* CURRICULUM SYLLABUS OVERVIEW */}
        <section className="py-16 px-6 md:px-12 bg-bg-primary">
          <div className="max-w-[1200px] mx-auto space-y-10">
            <div className="text-center max-w-3xl mx-auto space-y-2">
              <span className="inline-block px-3 py-1 bg-brand-light text-brand-primary text-xs font-bold rounded-full uppercase tracking-wider">
                Excellence Pédagogique
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-text-primary">
                Structure du Cursus MScFE (2 Ans)
              </h2>
              <p className="text-xs sm:text-sm text-text-secondary">
                9 cours intensifs et un projet Capstone préparant aux standards des places financières mondiales.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              <div className="bg-bg-secondary p-5 rounded-2xl border border-border-primary space-y-3">
                <span className="text-[10px] font-black uppercase text-brand-primary bg-brand-primary/10 px-2.5 py-1 rounded-md">Semestre 1</span>
                <h3 className="font-extrabold text-sm text-text-primary">Fondements Quantitatifs</h3>
                <ul className="text-xs text-text-secondary space-y-1.5 list-disc pl-4">
                  <li>Marchés Financiers & Produits Dérivés</li>
                  <li>Calcul Stochastique & Probabilités</li>
                  <li>Programmation Python pour la Finance</li>
                </ul>
              </div>

              <div className="bg-bg-secondary p-5 rounded-2xl border border-border-primary space-y-3">
                <span className="text-[10px] font-black uppercase text-brand-primary bg-brand-primary/10 px-2.5 py-1 rounded-md">Semestre 2</span>
                <h3 className="font-extrabold text-sm text-text-primary">Modélisation & Économétrie</h3>
                <ul className="text-xs text-text-secondary space-y-1.5 list-disc pl-4">
                  <li>Économétrie Financière & Séries Temporelles</li>
                  <li>Évaluation d'Actifs & Portefeuilles</li>
                  <li>Méthodes Numériques & Simulations</li>
                </ul>
              </div>

              <div className="bg-bg-secondary p-5 rounded-2xl border border-border-primary space-y-3">
                <span className="text-[10px] font-black uppercase text-brand-primary bg-brand-primary/10 px-2.5 py-1 rounded-md">Semestre 3</span>
                <h3 className="font-extrabold text-sm text-text-primary">IA & Machine Learning</h3>
                <ul className="text-xs text-text-secondary space-y-1.5 list-disc pl-4">
                  <li>Machine Learning Appliqué à la Finance</li>
                  <li>Deep Learning & NLP en Finance</li>
                  <li>Trading Algorithmique & Microstructure</li>
                </ul>
              </div>

              <div className="bg-bg-secondary p-5 rounded-2xl border border-border-primary space-y-3">
                <span className="text-[10px] font-black uppercase text-brand-primary bg-brand-primary/10 px-2.5 py-1 rounded-md">Semestre 4</span>
                <h3 className="font-extrabold text-sm text-text-primary">Gestion des Risques & Capstone</h3>
                <ul className="text-xs text-text-secondary space-y-1.5 list-disc pl-4">
                  <li>Gestion Avancée des Risques Financiers</li>
                  <li>Projet Capstone de Fin d'Études</li>
                  <li>Soutenance & Certification Internationale</li>
                </ul>
              </div>
            </div>

            {/* Bottom Final Call to Action */}
            <div className="bg-gradient-to-r from-sky-600 via-blue-600 to-indigo-600 rounded-3xl p-8 sm:p-12 text-center text-white space-y-5 shadow-xl">
              <h3 className="text-2xl sm:text-3xl font-black">
                Prêt(e) à Rejoindre l'Élite Financière Mondiale ?
              </h3>
              <p className="text-xs sm:text-sm text-sky-100 max-w-xl mx-auto">
                Les places pour la cohorte Janvier 2027 sont limitées et soumises à la sélection par le jury académique. Soumettez votre dossier dès aujourd'hui.
              </p>
              <div className="flex flex-wrap justify-center gap-4 pt-2">
                <button
                  onClick={handleApplyMScFEScholarship}
                  className="bg-white text-slate-900 hover:bg-slate-100 font-black text-sm px-8 py-4 rounded-2xl transition-all shadow-xl hover:scale-105 cursor-pointer flex items-center gap-2"
                >
                  <FileTextIcon className="w-5 h-5 text-brand-primary" />
                  <span>Accéder au Formulaire de Candidature</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <a
                  href="/Flyer_Bourse_MScFE_2027.pdf"
                  download="IDLA_Flyer_Bourse_MScFE_2027.pdf"
                  className="bg-white/15 hover:bg-white/25 text-white font-extrabold text-xs px-6 py-4 rounded-2xl border border-white/20 transition-all flex items-center gap-2 cursor-pointer"
                >
                  <DownloadIcon className="w-4 h-4" />
                  <span>Télécharger le Document Officiel (PDF)</span>
                </a>
              </div>
            </div>
          </div>
        </section>
        {renderMScFEAdModal()}
        {renderLeftFloatingStack()}
      </div>
    );
  }

  if (activeTab === 'programmes') {
    return (
      <div className="bg-bg-primary text-text-primary min-h-screen">
        {renderTopAdBanner()}
        <div className="max-w-[1440px] mx-auto space-y-8 py-10 px-6 md:px-12">
          {/* Header Title */}
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-border-primary/50 pb-6">
            <div>
              <h1 className="text-2xl md:text-3xl font-extrabold text-text-primary">Catalogue des Diplômes & Formations</h1>
              <p className="text-xs text-text-secondary mt-1">Explorez l'offre académique de l'IDLA par filières, niveaux et spécialités.</p>
            </div>
            <span className="text-xs font-bold text-brand-primary bg-brand-primary/10 border border-brand-primary/20 px-3.5 py-1.5 rounded-full shrink-0">
              {filteredPrograms.length} programme{filteredPrograms.length > 1 ? 's' : ''} disponible{filteredPrograms.length > 1 ? 's' : ''}
            </span>
          </div>

          {/* Sidebar & Content Layout (Style Hugging Face) */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Sidebar Left (Col 3) */}
              <div className="lg:col-span-3 shrink-0">
                <ProgramFilterBar
                  filters={filters}
                  onFilterChange={setFilters}
                  onReset={() => setFilters(INITIAL_FILTER_STATE)}
                  totalResults={filteredPrograms.length}
                  layout="sidebar"
                />
              </div>

              {/* Main Content Grid (Col 9) */}
              <div className="lg:col-span-9 space-y-6">
                {filteredPrograms.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                    {filteredPrograms.map((p) => (
                      <div key={p.id} className="bg-bg-secondary rounded-xl border border-border-primary overflow-hidden flex flex-col hover:-translate-y-1 transition-all duration-300 group shadow-sm">
                        <div className="h-48 w-full relative">
                          <img 
                            className="w-full h-full object-cover" 
                            alt={p.title} 
                            src={p.image}
                          />
                          {p.isNew && (
                            <span className="absolute top-4 right-4 bg-brand-primary text-white text-[10px] font-bold px-2 py-0.5 rounded">
                              Nouveau
                            </span>
                          )}
                        </div>
                        
                        <div className="p-6 flex flex-col flex-grow space-y-4">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-brand-primary font-bold text-xs">
                              <BookOpen className="w-3.5 h-3.5" />
                              <span>{p.category}</span>
                            </div>
                            <span className="bg-brand-primary/10 text-brand-primary text-[10px] font-bold px-2 py-0.5 rounded-full border border-brand-primary/20">
                              {p.type}
                            </span>
                          </div>

                          <h3 className="font-bold text-base text-text-primary line-clamp-2">{p.title}</h3>
                          
                          <p className="text-xs text-text-secondary leading-relaxed flex-grow line-clamp-3">
                            {p.description}
                          </p>

                          <div className="flex flex-col gap-3 pt-4 border-t border-border-primary/50 mt-auto">
                            <div className="flex flex-col gap-2">
                              <div className="flex items-center gap-1 text-text-secondary text-xs font-semibold">
                                <Clock className="w-3.5 h-3.5 text-brand-primary" />
                                <span>{p.duration}</span>
                              </div>
                              {p.price && (
                                <div className="text-white text-[11px] leading-tight font-black bg-gradient-to-r from-brand-primary to-emerald-500 px-3 py-2 rounded-md shadow-md w-full">
                                  {p.price}
                                </div>
                              )}
                            </div>
                            <div className="flex items-center justify-between gap-2 mt-1">
                              {p.title?.includes('MScFE') && (
                                <button 
                                  onClick={() => handleOpenFormModal('form-mscfe-scholarship-2026')}
                                  className="inline-flex items-center gap-1.5 text-xs font-bold text-white bg-brand-primary hover:bg-brand-hover px-3 py-1.5 rounded-lg shadow-sm transition-all cursor-pointer"
                                >
                                  <FileTextIcon className="w-3.5 h-3.5" />
                                  <span>{t('mscfe_scholarship_questionnaire')}</span>
                                </button>
                              )}
                              <button 
                                onClick={() => onApplyNow(p.title)}
                                className="flex items-center gap-1 text-xs font-bold text-brand-primary group-hover:underline cursor-pointer ml-auto"
                              >
                                S'inscrire
                                <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="bg-bg-secondary p-12 text-center rounded-2xl border border-border-primary space-y-3">
                    <Search className="w-12 h-12 text-text-secondary/40 mx-auto" />
                    <p className="text-text-secondary font-semibold text-sm">Aucun programme ne correspond aux filtres sélectionnés.</p>
                    <button 
                      onClick={() => setFilters(INITIAL_FILTER_STATE)}
                      className="text-brand-primary text-xs font-bold hover:underline cursor-pointer"
                    >
                      Réinitialiser tous les filtres
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        {renderFloatingAdWidget()}
        {renderMScFEAdModal()}
        {renderLeftFloatingStack()}
      </div>
    );
  }



  if (activeTab === 'actualites') {
    return (
      <div className="bg-bg-primary text-text-primary min-h-screen">
        {renderTopAdBanner()}
        <div className="max-w-[1440px] mx-auto space-y-8 py-10 px-6 md:px-12">
          {/* Header */}
          <div className="border-b border-border-primary/50 pb-6 space-y-2">
            <h1 className="font-sans font-bold text-3xl text-text-primary flex items-center gap-2">
              {t('news_section_title')}
            </h1>
            <p className="text-text-secondary text-xs md:text-sm max-w-3xl">
              {t('news_section_subtitle')}
            </p>
          </div>

          <div className="flex flex-col lg:flex-row gap-8 items-start">
            {/* Sidebar filter de côté (Même logique qu'avant) */}
            <aside className="w-full lg:w-[280px] space-y-6 shrink-0 bg-bg-secondary p-5 rounded-2xl border border-border-primary shadow-sm">
              <div>
                <h3 className="text-xs uppercase font-bold text-text-primary tracking-widest mb-4 flex items-center gap-2">
                  Catégories d'Actualités
                </h3>
                <div className="flex flex-wrap lg:flex-col gap-2">
                  {['Tous', 'Événements', 'Académique', 'Partenariats', 'Annonces', 'Alumni'].map((cat) => {
                    const isSelected = selectedNewsCategory === cat;
                    const count = cat === 'Tous' ? news.length : news.filter(n => n.category === cat).length;
                    return (
                      <button 
                        key={cat}
                        onClick={() => setSelectedNewsCategory(cat)}
                        className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all flex items-center justify-between cursor-pointer border ${
                          isSelected 
                            ? 'bg-brand-primary text-white border-brand-primary font-bold shadow-sm' 
                            : 'bg-bg-primary hover:bg-border-primary/40 text-text-primary border-border-primary/60'
                        }`}
                      >
                        <span>{cat === 'Tous' ? 'Toutes les actualités' : cat}</span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isSelected ? 'bg-white/20 text-white' : 'bg-border-primary/50 text-text-secondary'}`}>
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </aside>

            {/* Articles Feed à la suite (Single Column Stacked Feed, Style Facebook Informations) */}
            <div className="flex-grow space-y-6 w-full">
              {filteredNews.length > 0 ? (
                <div className="space-y-6">
                  {filteredNews.map((n) => (
                    <article
                      key={n.id}
                      className="bg-bg-secondary border border-border-primary rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-all space-y-4 p-6"
                    >
                      {/* Header de la publication */}
                      <div className="flex items-center justify-between pb-3 border-b border-border-primary/50">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-brand-primary to-emerald-600 text-white font-black text-xs flex items-center justify-center shadow-sm shrink-0">
                            IDLA
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="font-bold text-sm text-text-primary">IDLA Official</h3>
                              <span className="text-[10px] font-bold text-brand-primary bg-brand-primary/10 border border-brand-primary/20 px-2.5 py-0.5 rounded-full">
                                {n.category}
                              </span>
                            </div>
                            <p className="text-[11px] text-text-secondary flex items-center gap-1 mt-0.5">
                              <span>Publié le {n.date}</span>
                              <span>•</span>
                              <span>🌐 Public</span>
                            </p>
                          </div>
                        </div>

                        {n.isFeatured && (
                          <span className="bg-amber-500/10 text-amber-700 text-[10px] font-bold px-2.5 py-1 rounded-full border border-amber-500/20 flex items-center gap-1">
                            <Flame className="w-3 h-3 text-amber-600" /> À la Une
                          </span>
                        )}
                      </div>

                      {/* Titre & Description */}
                      <div className="space-y-2">
                        <h2 
                          onClick={() => setSelectedArticle(n)}
                          className="font-bold text-lg text-text-primary hover:text-brand-primary transition-colors leading-snug cursor-pointer"
                        >
                          {n.title}
                        </h2>

                        {n.category === 'Événements' && (n.startDate || n.endDate) && (
                          <div className="inline-flex items-center gap-1.5 bg-brand-primary/10 text-brand-primary font-bold text-xs px-3 py-1 rounded-lg border border-brand-primary/20">
                            <span>📅 Du {n.startDate || '?'} au {n.endDate || '?'}</span>
                          </div>
                        )}

                        {/* Indicateur de document officiel multi-articles */}
                        {n.description?.includes('ARTICLE 1') && (
                          <div className="inline-flex items-center gap-1.5 bg-sky-500/10 text-sky-700 dark:text-sky-300 font-bold text-[11px] px-2.5 py-1 rounded-lg border border-sky-500/20 w-fit">
                            <FileTextIcon className="w-3.5 h-3.5 text-brand-primary" />
                            <span>Document Officiel — 4 Articles Réglementaires & Grille Tarifaire</span>
                          </div>
                        )}

                        <p className="text-[13.5px] text-text-secondary leading-relaxed line-clamp-3 font-normal" style={{ fontFamily: "'Inter', 'Segoe UI', system-ui, sans-serif" }}>
                          {getArticlePreview(n.description || '')}
                        </p>

                        {/* Lien rapide vers le formulaire ou action officielle */}
                        {(n.formId || n.formUrl || n.category === 'Événements' || n.title?.includes('MScFE')) && (
                          <div className="pt-2 flex flex-wrap items-center gap-2">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                if (n.formId) {
                                  handleOpenFormModal(n.formId);
                                } else if (n.formUrl === '#candidature' || n.title?.includes('MScFE')) {
                                  handleOpenFormModal('form-mscfe-scholarship-2026');
                                } else if (n.formUrl) {
                                  window.open(n.formUrl, '_blank', 'noopener,noreferrer');
                                } else if (n.category === 'Événements') {
                                  handleOpenFormModal('system_event_registration');
                                }
                              }}
                              className="inline-flex items-center gap-2 bg-brand-primary/10 hover:bg-brand-primary text-brand-primary hover:text-white text-xs font-bold px-4 py-2 rounded-xl transition-all cursor-pointer border border-brand-primary/20"
                            >
                              <FileTextIcon className="w-4 h-4" />
                              {n.title?.includes('MScFE')
                                ? t('mscfe_fill_questionnaire')
                                : (n.category === 'Événements' ? (language === 'en' ? 'Register for Event' : "S'inscrire à l'événement") : (language === 'en' ? 'Access Form' : 'Accéder au formulaire'))}
                            </button>

                            {(n.id === 'news-mscfe-scholarship-policy' || n.title?.includes('MScFE')) && (
                              <>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    downloadMScFEPolicyPdf('fr');
                                  }}
                                  className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-text-primary text-xs font-bold px-3 py-2 rounded-xl transition-all cursor-pointer border border-border-primary"
                                  title="Télécharger la politique officielle en français (PDF)"
                                >
                                  <DownloadIcon className="w-3.5 h-3.5 text-brand-primary" />
                                  <span>{t('mscfe_policy_btn_fr')}</span>
                                </button>
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    downloadMScFEPolicyPdf('en');
                                  }}
                                  className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-text-primary text-xs font-bold px-3 py-2 rounded-xl transition-all cursor-pointer border border-border-primary"
                                  title="Download official policy in English (PDF)"
                                >
                                  <DownloadIcon className="w-3.5 h-3.5 text-sky-600" />
                                  <span>{t('mscfe_policy_btn_en')}</span>
                                </button>
                              </>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Image média pleine largeur */}
                      {n.image && (
                        <div 
                          onClick={() => setSelectedArticle(n)}
                          className="rounded-xl overflow-hidden cursor-pointer group relative border border-border-primary/60 max-h-96"
                        >
                          <img
                            src={n.image}
                            alt={n.title}
                            className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-500 max-h-96"
                          />
                        </div>
                      )}

                      {/* Footer d'actions d'information */}
                      <div className="pt-3 border-t border-border-primary/50 flex items-center justify-between gap-2 text-xs">
                        <button
                          onClick={() => handleShareArticle(n)}
                          className="flex items-center gap-1.5 font-bold text-text-secondary hover:text-brand-primary hover:bg-bg-primary px-3 py-2 rounded-xl transition-all cursor-pointer"
                          title="Partager cette publication"
                        >
                          <ShareIcon className="w-4 h-4" />
                          <span>{copySuccess ? 'Lien copié !' : 'Partager'}</span>
                        </button>

                        <button
                          onClick={() => setSelectedArticle(n)}
                          className="flex items-center gap-1.5 font-bold text-brand-primary hover:bg-brand-primary/10 px-4 py-2 rounded-xl transition-all cursor-pointer"
                        >
                          <span>Lire l'article complet</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="bg-bg-secondary p-12 text-center rounded-2xl border border-border-primary space-y-2">
                  <p className="text-text-secondary font-semibold text-sm">Aucune actualité disponible dans cette catégorie.</p>
                  <button
                    onClick={() => setSelectedNewsCategory('Tous')}
                    className="text-brand-primary text-xs font-bold hover:underline cursor-pointer"
                  >
                    Afficher toutes les actualités
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ── Modal article plein écran avec fond flouté ── */}
        {selectedArticle && (
          <div
            className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
            onClick={() => setSelectedArticle(null)}
            role="dialog"
            aria-modal="true"
            aria-label={selectedArticle.title}
          >
            <div
              ref={modalRef}
              className="relative bg-white dark:bg-[#0f1117] w-full max-w-2xl max-h-[90vh] rounded-2xl shadow-2xl overflow-hidden flex flex-col border border-[#c6c6cf]/60 dark:border-white/10"
              onClick={(e) => e.stopPropagation()}
            >
                {/* Image header */}
              <div className="relative h-56 shrink-0 overflow-hidden">
                <img src={selectedArticle.image} alt={selectedArticle.title} className="w-full h-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                
                {/* Actions Top Right */}
                <div className="absolute top-4 right-4 flex items-center gap-2">
                  <button
                    onClick={(e) => { e.stopPropagation(); handleShareArticle(selectedArticle); }}
                    className="h-9 px-4 bg-white/20 hover:bg-white/30 text-white rounded-full flex items-center justify-center transition-colors cursor-pointer backdrop-blur-sm gap-2 text-xs font-bold border border-white/30"
                    aria-label="Partager"
                  >
                    {copySuccess ? <CheckCircle2 className="w-3.5 h-3.5" /> : <ShareIcon className="w-3.5 h-3.5" />}
                    {copySuccess ? 'Lien copié !' : 'Partager'}
                  </button>
                  <button
                    onClick={() => setSelectedArticle(null)}
                    className="w-9 h-9 bg-black/50 hover:bg-black/70 text-white rounded-full flex items-center justify-center transition-colors cursor-pointer backdrop-blur-sm"
                    aria-label="Fermer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {/* Catégorie + date en bas de l'image */}
                <div className="absolute bottom-4 left-5 flex items-center gap-2">
                  <span className="bg-brand-primary text-white text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider">
                    {selectedArticle.category}
                  </span>
                  <span className="text-white/80 text-xs font-medium">{selectedArticle.date}</span>
                </div>
              </div>

              {/* Contenu scrollable */}
              <div className="overflow-y-auto flex-1 p-6 md:p-8 space-y-5">
                <h2 className="font-bold text-xl md:text-2xl text-[#00020e] dark:text-white leading-snug tracking-tight" style={{ fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif" }}>
                  {selectedArticle.title}
                </h2>
                {selectedArticle.category === 'Événements' && (selectedArticle.startDate || selectedArticle.endDate) && (
                  <div className="flex items-center gap-2 text-sm font-bold text-brand-primary bg-brand-primary/10 w-fit px-4 py-2 rounded-lg">
                    📅 Du {selectedArticle.startDate || '?'} au {selectedArticle.endDate || '?'}
                  </div>
                )}
                <FormattedDescription text={selectedArticle.description || ''} />

                {/* Bannière d'action dédiée pour la Bourse MScFE ou formulaire rattaché */}
                {(selectedArticle.formUrl === '#candidature' || selectedArticle.id === 'news-mscfe-scholarship-policy' || selectedArticle.title?.includes('MScFE')) ? (
                  <div className="bg-gradient-to-br from-brand-primary/10 via-brand-primary/5 to-transparent border border-brand-primary/30 rounded-2xl p-6 space-y-4 mt-6 shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 text-brand-primary font-bold text-base">
                        <GraduationCapIcon className="w-5 h-5" />
                        <span>{t('mscfe_candidature_docs')}</span>
                      </div>
                      <span className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase">
                        {t('mscfe_scholarship_badge')}
                      </span>
                    </div>
                    <p className="text-xs text-text-secondary leading-relaxed">
                      {t('mscfe_scholarship_desc')}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        onClick={() => {
                          setSelectedArticle(null);
                          handleOpenFormModal(selectedArticle.formId || 'form-mscfe-scholarship-2026');
                        }}
                        className="inline-flex items-center gap-2 bg-brand-primary hover:bg-brand-hover text-white text-xs font-bold px-5 py-2.5 rounded-xl transition-all shadow cursor-pointer"
                      >
                        <FileTextIcon className="w-4 h-4" />
                        <span>{t('mscfe_fill_scholarship')}</span>
                      </button>
                      <button
                        onClick={() => {
                          setSelectedArticle(null);
                          onApplyNow('Master of Science in Financial Engineering (MScFE)');
                        }}
                        className="inline-flex items-center gap-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-white border border-slate-300 dark:border-slate-600 text-xs font-bold px-4 py-2.5 rounded-xl transition-all shadow-sm cursor-pointer"
                      >
                        <span>{t('mscfe_standard_candidature')}</span>
                      </button>
                      <button
                        onClick={() => downloadMScFEPolicyPdf('fr')}
                        className="inline-flex items-center gap-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-white border border-slate-300 dark:border-slate-600 text-xs font-bold px-4 py-2.5 rounded-xl transition-all shadow-sm cursor-pointer"
                        title="Télécharger la politique officielle en français (PDF)"
                      >
                        <DownloadIcon className="w-4 h-4 text-brand-primary" />
                        <span>{t('mscfe_policy_pdf_fr')}</span>
                      </button>
                      <button
                        onClick={() => downloadMScFEPolicyPdf('en')}
                        className="inline-flex items-center gap-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-white border border-slate-300 dark:border-slate-600 text-xs font-bold px-4 py-2.5 rounded-xl transition-all shadow-sm cursor-pointer"
                        title="Download official policy in English (PDF)"
                      >
                        <DownloadIcon className="w-4 h-4 text-sky-600" />
                        <span>{t('mscfe_policy_pdf_en')}</span>
                      </button>
                    </div>
                  </div>
                ) : (selectedArticle.formId || selectedArticle.category === 'Événements') ? (
                  <div className="bg-brand-primary/10 border border-brand-primary/30 rounded-2xl p-5 space-y-3 mt-4">
                    {(() => {
                      const isEvent = selectedArticle.category === 'Événements';
                      const isExpired = isEvent && selectedArticle.endDate && new Date(selectedArticle.endDate + 'T23:59:59').getTime() < Date.now();
                      
                      return (
                        <>
                          <div className="flex items-center gap-2 text-brand-primary font-bold text-sm">
                            <FileTextIcon className="w-5 h-5" />
                            <span>
                              {isEvent 
                                ? isExpired ? "Inscription terminée" : "Inscription à l'événement" 
                                : "Formulaire officiel rattaché à cette actualité"}
                            </span>
                          </div>
                          <p className="text-xs text-text-secondary">
                            {isEvent 
                              ? isExpired 
                                ? "La date limite pour s'inscrire à cet événement est dépassée."
                                : "Veuillez remplir ce formulaire pour valider votre participation à cet événement."
                              : "Veuillez compléter ce formulaire officiel pour soumettre votre demande ou faire enregistrer vos informations."}
                          </p>
                          {!isExpired && (selectedArticle.formId || isEvent) && (
                            <button
                              onClick={() => {
                                const targetForm = selectedArticle.formId || (isEvent ? 'system_event_registration' : '');
                                if (targetForm) handleOpenFormModal(targetForm);
                              }}
                              className="bg-brand-primary hover:bg-brand-hover text-white text-xs font-bold px-5 py-2.5 rounded-xl transition-all shadow cursor-pointer flex items-center gap-2"
                            >
                              <FileTextIcon className="w-4 h-4" />
                              {isEvent ? "S'inscrire à l'événement" : "Remplir le formulaire en ligne"}
                            </button>
                          )}
                        </>
                      );
                    })()}
                  </div>
                ) : null}

                {selectedArticle.formUrl && selectedArticle.formUrl !== '#candidature' && !selectedArticle.title?.includes('MScFE') && (
                  <div className="bg-sky-500/10 border border-sky-500/30 rounded-2xl p-5 space-y-3 mt-4">
                    <div className="flex items-center gap-2 text-sky-600 font-bold text-sm">
                      <FileTextIcon className="w-5 h-5" />
                      <span>Lien externe de formulaire</span>
                    </div>
                    <a
                      href={selectedArticle.formUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold px-5 py-2.5 rounded-xl transition-all shadow"
                    >
                      Accéder au formulaire externe ↗
                    </a>
                  </div>
                )}
              </div>

              {/* Footer de la modal */}
              <div className="shrink-0 border-t border-[#c6c6cf]/40 dark:border-white/10 px-6 py-4 bg-white dark:bg-[#0f1117] flex items-center justify-between gap-4">
                <p className="text-xs text-slate-400">IDLA — {selectedArticle.date}</p>
                <button
                  onClick={() => setSelectedArticle(null)}
                  className="bg-brand-primary hover:bg-slate-800 text-white text-xs font-bold px-5 py-2.5 rounded-lg transition-colors cursor-pointer"
                >
                  Fermer
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── MODALE & PAGE DÉDIÉE PUBLIQUE : Formulaire sur mesure officiel ── */}
        {activeFormModal && (
          <div className="fixed inset-0 z-[220] flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-md overflow-y-auto" onClick={() => setActiveFormModal(null)}>
            <div className="bg-bg-secondary text-text-primary w-full max-w-3xl my-auto rounded-3xl shadow-2xl overflow-hidden flex flex-col border border-brand-primary/30 animate-in fade-in zoom-in-95 duration-200" onClick={(e) => e.stopPropagation()}>
              {/* Standalone Header Bar */}
              <div className="px-6 py-5 border-b border-border-primary bg-bg-primary flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2 text-[11px] font-extrabold text-brand-primary uppercase tracking-wider mb-1">
                    <span>IDLA Academy</span>
                    <span>•</span>
                    <span>Formulaire Officiel d'Inscription</span>
                  </div>
                  <h3 className="font-extrabold text-lg sm:text-xl text-text-primary flex items-center gap-2">
                    <FileTextIcon className="w-6 h-6 text-brand-primary" /> {activeFormModal.title}
                  </h3>
                  <p className="text-xs text-text-secondary mt-1 max-w-xl">{activeFormModal.description}</p>
                </div>
                <button onClick={() => setActiveFormModal(null)} className="text-text-secondary hover:text-text-primary bg-bg-secondary hover:bg-border-primary/50 p-2 rounded-full transition-all cursor-pointer">
                  <X className="w-6 h-6" />
                </button>
              </div>

              {formSubmittedSuccess ? (
                <div className="p-10 text-center space-y-5 my-auto bg-bg-primary/50">
                  <div className="w-20 h-20 rounded-full bg-brand-primary/10 text-brand-primary flex items-center justify-center mx-auto shadow-inner">
                    <CheckCircle2 className="w-12 h-12 text-brand-primary" />
                  </div>
                  <h4 className="font-extrabold text-2xl text-text-primary">Formulaire & Candidature Transmis avec Succès !</h4>
                  <p className="text-sm text-text-secondary max-w-lg mx-auto leading-relaxed">
                    Vos informations ont bien été enregistrées. Le **document PDF officiel du dossier de candidature** a été ouvert automatiquement et une confirmation a été envoyée par e-mail.
                  </p>
                  <div className="bg-brand-primary/10 border border-brand-primary/30 p-4 rounded-2xl max-w-md mx-auto text-xs text-brand-primary font-bold">
                    ✉️ Vérifiez votre boîte de réception (et vos courriers indésirables / Spams).
                  </div>
                  <div className="pt-2 flex flex-wrap justify-center gap-3">
                    <a
                      href="https://cloud.appwrite.io/v1/storage/buckets/documents/files/dossier_concours_idla_2026/view?project=6a44f36c002ed43aca9a"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bg-brand-primary hover:bg-brand-hover text-white font-extrabold text-xs px-6 py-3.5 rounded-2xl transition-all cursor-pointer shadow-lg flex items-center gap-2"
                    >
                      <FileTextIcon className="w-4 h-4" /> {t('form_modalites_programmes') || 'Modalités des programmes'}
                    </a>
                    <button
                      onClick={handleDownloadModalPdf}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs px-6 py-3.5 rounded-2xl transition-all cursor-pointer shadow-lg flex items-center gap-2"
                    >
                      <DownloadIcon className="w-4 h-4" /> {t('form_download_pdf') || "Fiche d'inscription à télécharger (à joindre au dossier)"}
                    </button>
                    <button
                      onClick={() => setActiveFormModal(null)}
                      className="bg-bg-primary hover:bg-border-primary/50 text-text-primary border border-border-primary font-bold text-xs px-6 py-3.5 rounded-2xl transition-all cursor-pointer"
                    >
                      Fermer la fenêtre
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handlePublicFormSubmit} className="p-6 sm:p-8 overflow-y-auto flex-1 space-y-6 max-h-[80vh]">
                  {formEmailError && (
                    <div className="bg-rose-500/10 border border-rose-500/30 p-4 rounded-2xl text-xs font-bold text-rose-600 dark:text-rose-400 flex items-center gap-2">
                      <AlertTriangle className="w-5 h-5 flex-shrink-0" />
                      <span>{formEmailError}</span>
                    </div>
                  )}

                  {(() => {
                    // Calcul du tarif dynamique
                    const desc = activeFormModal.description || '';
                    const feeMatch = desc.match(/(\d[\d\s]*\d)\s*FCFA/i);
                    const feeAmount = feeMatch ? feeMatch[1] : null;

                    return (
                      <>
                        {feeAmount && (
                          <div className="bg-brand-primary/10 border border-brand-primary/30 rounded-2xl p-4 flex items-center justify-between">
                            <div className="flex items-center gap-2 text-brand-primary text-xs font-extrabold">
                              <ShieldAlert className="w-5 h-5" />
                              <span>Frais de traitement & Dossier de candidature :</span>
                            </div>
                            <span className="text-base font-extrabold text-brand-primary bg-white dark:bg-bg-secondary px-4 py-1.5 rounded-xl border border-brand-primary/20 shadow-sm">
                              {feeAmount} FCFA
                            </span>
                          </div>
                        )}

                        {activeFormModal.fields.map((f) => {
                          const val = activeFormValues[f.label] || '';

                          // Logique d'options en cascade
                          let availableOptions = f.options || [];
                          if (f.cascadeParentId) {
                            const parentField = activeFormModal.fields.find((p) => p.id === f.cascadeParentId);
                            const parentVal = parentField ? activeFormValues[parentField.label] : '';
                            if (parentVal) {
                              const parentLower = String(parentVal).toLowerCase();
                              if (parentLower.includes('1ère') || parentLower.includes('licence 1') || parentLower.includes('bachelor 1')) {
                                availableOptions = availableOptions.filter(o => !o.toLowerCase().includes('master') && !o.toLowerCase().includes('msc'));
                              } else if (parentLower.includes('4ème') || parentLower.includes('master') || parentLower.includes('diploma')) {
                                availableOptions = availableOptions.filter(o => o.toLowerCase().includes('msc') || o.toLowerCase().includes('master') || o.toLowerCase().includes('diploma') || o.toLowerCase().includes('llm'));
                              }
                            }
                          }

                          return (
                            <div key={f.id} className="space-y-1.5 bg-bg-secondary/30 p-3 rounded-xl border border-border-primary/50">
                              <label className="text-xs font-bold text-text-primary flex items-center justify-between">
                                <span>{f.label} {f.required && <span className="text-rose-500">*</span>}</span>
                                {f.required && <span className="text-[10px] text-text-secondary uppercase font-semibold">Obligatoire</span>}
                              </label>

                              {f.helpText && (
                                <p className="text-[11px] text-text-secondary italic">{f.helpText}</p>
                              )}

                              {/* Input text */}
                              {f.type === 'text' && (
                                <input
                                  type="text"
                                  required={f.required}
                                  value={val}
                                  placeholder={f.placeholder || ''}
                                  onChange={(e) => setActiveFormValues({ ...activeFormValues, [f.label]: e.target.value })}
                                  className="form-control w-full p-2.5 rounded-lg border border-border-primary text-xs outline-none focus:ring-2 focus:ring-brand-primary"
                                />
                              )}

                              {/* Textarea */}
                              {f.type === 'textarea' && (
                                <textarea
                                  rows={3}
                                  required={f.required}
                                  value={val}
                                  placeholder={f.placeholder || ''}
                                  onChange={(e) => setActiveFormValues({ ...activeFormValues, [f.label]: e.target.value })}
                                  className="form-control w-full p-2.5 rounded-lg border border-border-primary text-xs outline-none focus:ring-2 focus:ring-brand-primary"
                                />
                              )}

                              {/* Number */}
                              {f.type === 'number' && (
                                <input
                                  type="number"
                                  required={f.required}
                                  value={val}
                                  placeholder={f.placeholder || ''}
                                  onChange={(e) => setActiveFormValues({ ...activeFormValues, [f.label]: e.target.value })}
                                  className="form-control w-full p-2.5 rounded-lg border border-border-primary text-xs outline-none focus:ring-2 focus:ring-brand-primary"
                                />
                              )}

                              {/* Date */}
                              {f.type === 'date' && (() => {
                                // Compute age constraint boundaries
                                const today = new Date();
                                const maxDate = f.minAge != null
                                  ? new Date(today.getFullYear() - f.minAge, today.getMonth(), today.getDate()).toISOString().split('T')[0]
                                  : undefined;
                                const minDate = f.maxAge != null
                                  ? new Date(today.getFullYear() - f.maxAge, today.getMonth(), today.getDate()).toISOString().split('T')[0]
                                  : undefined;

                                // Validate current value
                                let ageError = '';
                                if (val) {
                                  const birth = new Date(val);
                                  let age = today.getFullYear() - birth.getFullYear();
                                  const monthDiff = today.getMonth() - birth.getMonth();
                                  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birth.getDate())) age--;
                                  if (f.minAge != null && age < f.minAge) ageError = `Le candidat doit avoir au moins ${f.minAge} ans.`;
                                  if (f.maxAge != null && age > f.maxAge) ageError = `Le candidat ne doit pas dépasser ${f.maxAge} ans.`;
                                }

                                return (
                                  <div className="space-y-1">
                                    <input
                                      type="date"
                                      required={f.required}
                                      value={val}
                                      max={maxDate}
                                      min={minDate}
                                      onChange={(e) => setActiveFormValues({ ...activeFormValues, [f.label]: e.target.value })}
                                      className={`form-control w-full p-2.5 rounded-lg border text-xs outline-none focus:ring-2 transition-all ${ageError ? 'border-rose-500 focus:ring-rose-500' : 'border-border-primary focus:ring-brand-primary'}`}
                                    />
                                    {ageError && (
                                      <p className="text-[11px] font-bold text-rose-600 bg-rose-500/10 border border-rose-500/30 px-2.5 py-1.5 rounded-lg flex items-center gap-1">
                                        ⚠️ {ageError}
                                      </p>
                                    )}
                                    {(f.minAge != null || f.maxAge != null) && !ageError && (
                                      <p className="text-[10px] text-text-secondary italic">
                                        {f.minAge != null && f.maxAge != null
                                          ? `Âge requis : entre ${f.minAge} et ${f.maxAge} ans.`
                                          : f.minAge != null
                                          ? `Âge minimum requis : ${f.minAge} ans.`
                                          : `Âge maximum autorisé : ${f.maxAge} ans.`}
                                      </p>
                                    )}
                                  </div>
                                );
                              })()}

                              {/* Select */}
                              {f.type === 'select' && (
                                <select
                                  required={f.required}
                                  value={val}
                                  onChange={(e) => setActiveFormValues({ ...activeFormValues, [f.label]: e.target.value })}
                                  className="form-control w-full p-2.5 rounded-lg border border-border-primary text-xs font-bold outline-none focus:ring-2 focus:ring-brand-primary"
                                >
                                  <option value="">-- Sélectionnez une option --</option>
                                  {availableOptions.map((opt) => (
                                    <option key={opt} value={opt}>{opt}</option>
                                  ))}
                                </select>
                              )}

                              {/* Radio */}
                              {f.type === 'radio' && (
                                <div className="flex flex-wrap gap-2 pt-1">
                                  {availableOptions.map((opt) => {
                                    const selected = val === opt;
                                    return (
                                      <button
                                        key={opt}
                                        type="button"
                                        onClick={() => setActiveFormValues({ ...activeFormValues, [f.label]: opt })}
                                        className={`px-3 py-2 rounded-xl text-xs font-bold transition-all border cursor-pointer flex items-center gap-1.5 ${
                                          selected
                                            ? 'bg-brand-primary text-white border-brand-primary shadow-sm'
                                            : 'bg-bg-primary text-text-primary border-border-primary hover:border-brand-primary/50'
                                        }`}
                                      >
                                        <div className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center ${selected ? 'border-white bg-white' : 'border-text-secondary'}`}>
                                          {selected && <div className="w-1.5 h-1.5 rounded-full bg-brand-primary" />}
                                        </div>
                                        <span>{opt}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}

                              {/* Checkbox */}
                              {f.type === 'checkbox' && (
                                <div className="flex flex-wrap gap-2 pt-1">
                                  {availableOptions.map((opt) => {
                                    const currArr: string[] = Array.isArray(val) ? val : [];
                                    const checked = currArr.includes(opt);
                                    return (
                                      <button
                                        key={opt}
                                        type="button"
                                        onClick={() => {
                                          const next = checked ? currArr.filter((item) => item !== opt) : [...currArr, opt];
                                          setActiveFormValues({ ...activeFormValues, [f.label]: next });
                                        }}
                                        className={`px-3 py-2 rounded-xl text-xs font-bold transition-all border cursor-pointer flex items-center gap-1.5 ${
                                          checked
                                            ? 'bg-brand-primary text-white border-brand-primary shadow-sm'
                                            : 'bg-bg-primary text-text-primary border-border-primary hover:border-brand-primary/50'
                                        }`}
                                      >
                                        <div className={`w-3.5 h-3.5 rounded border flex items-center justify-center ${checked ? 'border-white bg-white' : 'border-text-secondary'}`}>
                                          {checked && <CheckCircle2 className="w-3 h-3 text-brand-primary" />}
                                        </div>
                                        <span>{opt}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}

                              {/* File Upload */}
                              {f.type === 'file' && (
                                <input
                                  type="file"
                                  required={f.required}
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                      setActiveFormValues({ ...activeFormValues, [f.label]: `${file.name} (Fichier téléversé)` });
                                    }
                                  }}
                                  className="w-full text-xs text-text-secondary border border-border-primary rounded-lg p-2 bg-bg-primary cursor-pointer"
                                />
                              )}
                            </div>
                          );
                        })}

                        <div className="pt-4 border-t border-border-primary flex justify-end gap-3">
                          <button
                            type="button"
                            onClick={() => setActiveFormModal(null)}
                            className="px-5 py-2.5 rounded-xl text-xs font-bold text-text-secondary hover:bg-bg-secondary border border-border-primary cursor-pointer"
                          >
                            Annuler
                          </button>
                          <button
                            type="submit"
                            disabled={isSubmittingForm}
                            className="bg-brand-primary disabled:opacity-50 hover:bg-brand-hover text-white text-xs font-bold px-6 py-3 rounded-xl transition-all flex items-center gap-2 cursor-pointer shadow-lg"
                          >
                            {isSubmittingForm ? (
                              <>
                                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                                Génération du PDF & Envoi en cours...
                              </>
                            ) : (
                              <>
                                <Send className="w-4 h-4" />
                                {feeAmount ? `Soumettre et Valider (${feeAmount} FCFA)` : 'Transmettre mon formulaire'}
                              </>
                            )}
                          </button>
                        </div>
                      </>
                    );
                  })()}
                </form>
              )}
            </div>
          </div>
        )}
        {renderFloatingAdWidget()}
        {renderMScFEAdModal()}
        {renderLeftFloatingStack()}
      </div>
    );
  }



  if (activeTab === 'temoignages') {
    return (
      <div className="bg-bg-primary text-text-primary min-h-screen">
        {renderTopAdBanner()}
        <div className="max-w-[1440px] mx-auto space-y-12 py-12 px-6 md:px-12">
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
            <div className="space-y-2">
              <span className="inline-block px-3 py-1 bg-brand-light text-brand-primary text-xs font-bold rounded-full uppercase tracking-wider">
                {t('nav_testimonials')}
              </span>
              <h1 className="font-sans font-bold text-4xl text-text-primary">{t('testimonials_section_title')}</h1>
              <p className="text-text-secondary text-sm max-w-2xl">
                {t('testimonials_section_subtitle')}
              </p>
            </div>
            <button
              onClick={() => { setTestimonialSent(false); setShowTestimonialModal(true); }}
              className="shrink-0 bg-brand-primary text-white px-5 py-3 rounded-lg text-sm font-bold hover:bg-slate-800 transition-all flex items-center gap-2 cursor-pointer"
            >
              <Quote className="w-4 h-4" /> {t('testimonials_btn_share')}
            </button>
          </div>

          {/* Quick Category filter pills */}
          <div className="flex gap-2 overflow-x-auto pb-2 border-b border-border-primary/30">
            {['Tous', 'Programmes Masters', 'Executive Education', 'Alumni Stories'].map((pill) => (
              <button 
                key={pill}
                onClick={() => setSelectedTestimonialType(pill)}
                className={`px-5 py-2 rounded-full text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                  selectedTestimonialType === pill 
                    ? 'bg-brand-primary text-white shadow-sm' 
                    : 'bg-bg-secondary hover:bg-bg-primary text-text-secondary border border-border-primary/60'
                }`}
              >
                {pill}
              </button>
            ))}
          </div>

          {/* Testimonials Grid representation */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredTestimonials.map((t) => (
              <div 
                key={t.id} 
                className="bg-bg-secondary p-6 rounded-xl border border-border-primary flex flex-col justify-between group hover:-translate-y-1 transition-all duration-300 shadow-sm"
              >
                <div className="space-y-4">
                  <span className="material-symbols-outlined text-brand-primary text-4xl block opacity-60">
                    <Quote className="w-8 h-8 text-brand-primary" />
                  </span>
                  <p className="text-sm text-text-primary italic leading-relaxed">
                    "{t.text}"
                  </p>
                </div>

                <div className="flex items-center gap-3 pt-6 mt-6 border-t border-border-primary/50">
                  <img 
                    className="w-12 h-12 rounded-full object-cover border border-border-primary" 
                    alt={t.name} 
                    src={t.image}
                  />
                  <div>
                    <h4 className="font-bold text-sm text-text-primary">{t.name}</h4>
                    <p className="text-xs text-text-secondary">{t.role} • {t.promo}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* MODALE — Formulaire public de témoignage */}
        {showTestimonialModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm" onClick={closeTestimonialModal}>
            <div className="bg-bg-secondary text-text-primary w-full max-w-md rounded-2xl shadow-2xl overflow-hidden border border-border-primary" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between px-6 py-4 border-b border-border-primary/40 bg-bg-primary text-text-primary">
                <h3 className="font-bold text-base flex items-center gap-2"><Quote className="w-5 h-5 text-brand-primary" /> Partager mon témoignage</h3>
                <button onClick={closeTestimonialModal} className="text-text-secondary hover:text-text-primary cursor-pointer"><X className="w-5 h-5" /></button>
              </div>
              {testimonialSent ? (
                <div className="p-8 text-center space-y-3">
                  <CheckCircle2 className="w-12 h-12 text-brand-primary mx-auto" />
                  <h4 className="font-bold text-lg">Merci pour votre témoignage !</h4>
                  <p className="text-sm text-[#45464e]">Il sera publié après validation par notre équipe. Merci de contribuer au rayonnement de l'IDLA.</p>
                  <button onClick={closeTestimonialModal} className="mt-2 bg-brand-primary text-white px-6 py-2.5 rounded-lg text-sm font-bold hover:bg-slate-800 transition-all">Fermer</button>
                </div>
              ) : (
                <form onSubmit={submitTestimonial} className="p-6 space-y-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-text-secondary uppercase">Nom complet *</label>
                    <input type="text" value={tName} onChange={(e) => setTName(e.target.value)} placeholder="ex: Aïcha Diallo"
                      className="form-control w-full p-2.5 rounded-lg border border-border-primary focus:ring-2 focus:ring-brand-primary outline-none text-sm" required />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-text-secondary uppercase">Fonction</label>
                      <input type="text" value={tRole} onChange={(e) => setTRole(e.target.value)} placeholder="ex: Data Analyst"
                        className="form-control w-full p-2.5 rounded-lg border border-border-primary focus:ring-2 focus:ring-brand-primary outline-none text-sm" />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-text-secondary uppercase">Promotion</label>
                      <input type="text" value={tPromo} onChange={(e) => setTPromo(e.target.value)} placeholder="ex: Promo 2022"
                        className="form-control w-full p-2.5 rounded-lg border border-border-primary focus:ring-2 focus:ring-brand-primary outline-none text-sm" />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-text-secondary uppercase">Votre témoignage *</label>
                    <textarea value={tText} onChange={(e) => setTText(e.target.value)} rows={4} placeholder="Racontez votre expérience à l'IDLA…"
                      className="form-control w-full p-2.5 rounded-lg border border-border-primary focus:ring-2 focus:ring-brand-primary outline-none text-sm" required />
                  </div>
                  <button type="submit" className="w-full bg-brand-primary text-white py-3 rounded-lg font-bold text-sm hover:bg-brand-hover transition-all flex items-center justify-center gap-2">
                    <Send className="w-4 h-4" /> Soumettre mon témoignage
                  </button>
                </form>
              )}
            </div>
          </div>
        )}

        {/* MODALE — Grille Tarifaire Accounting & Bookkeeping */}
        {showAccountingPricingModal && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-fadeIn" onClick={() => setShowAccountingPricingModal(false)}>
            <div className="bg-bg-secondary text-text-primary w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-3xl shadow-2xl border border-border-primary p-6 md:p-8 space-y-6" onClick={(e) => e.stopPropagation()}>
              
              <div className="flex items-start justify-between border-b border-border-primary/60 pb-4">
                <div>
                  <div className="text-xs font-extrabold text-brand-primary uppercase tracking-wider">
                    International Distance Learning Academy — Centre de Formation Continue
                  </div>
                  <h3 className="text-2xl font-black text-text-primary mt-1">
                    Professional Accounting & Bookkeeping Programs
                  </h3>
                  <p className="text-xs text-text-secondary mt-1">
                    Qualifications professionnelles nord-américaines (USA / Canada) & britanniques directement accessibles en ligne.
                  </p>
                </div>
                <button onClick={() => setShowAccountingPricingModal(false)} className="p-2 text-text-secondary hover:text-text-primary cursor-pointer rounded-lg hover:bg-bg-primary">
                  <X className="w-6 h-6" />
                </button>
              </div>

              {/* Table */}
              <div className="overflow-x-auto border border-border-primary rounded-2xl shadow-sm">
                <table className="w-full text-left text-xs">
                  <thead className="bg-bg-primary text-text-secondary uppercase font-bold border-b border-border-primary">
                    <tr>
                      <th className="p-4">Program / Certification</th>
                      <th className="p-4">Curriculum & Certifying Body</th>
                      <th className="p-4 text-center">Examination Price</th>
                      <th className="p-4 text-right">Academy Student Direct Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-primary/60 text-text-primary font-medium">
                    <tr className="hover:bg-bg-primary/50">
                      <td className="p-4 font-bold text-brand-primary">Intuit Bookkeeping Professional Certificate</td>
                      <td className="p-4">Intuit</td>
                      <td className="p-4 text-center font-bold text-amber-600">$95</td>
                      <td className="p-4 text-right font-mono font-bold">$95 + $308.70 <span className="text-slate-400">($403.70)</span></td>
                    </tr>
                    <tr className="hover:bg-bg-primary/50">
                      <td className="p-4 font-bold text-brand-primary">Introduction to Financial Accounting</td>
                      <td className="p-4">Wharton School (University of Pennsylvania)</td>
                      <td className="p-4 text-center font-bold text-amber-600">$95</td>
                      <td className="p-4 text-right font-mono font-bold">$95 + $308.70 <span className="text-slate-400">($403.70)</span></td>
                    </tr>
                    <tr className="hover:bg-bg-primary/50">
                      <td className="p-4 font-bold text-brand-primary">Financial Accounting Fundamentals</td>
                      <td className="p-4">Darden School of Business (University of Virginia)</td>
                      <td className="p-4 text-center font-bold text-amber-600">$95</td>
                      <td className="p-4 text-right font-mono font-bold">$95 + $308.70 <span className="text-slate-400">($403.70)</span></td>
                    </tr>
                    <tr className="hover:bg-bg-primary/50">
                      <td className="p-4 font-bold text-brand-primary">Principles of Financial Accounting</td>
                      <td className="p-4">IESE Business School</td>
                      <td className="p-4 text-center font-bold text-amber-600">$95</td>
                      <td className="p-4 text-right font-mono font-bold">$95 + $308.70 <span className="text-slate-400">($403.70)</span></td>
                    </tr>
                    <tr className="hover:bg-bg-primary/50">
                      <td className="p-4 font-bold text-brand-primary">Accounting & Bookkeeping Masterclass</td>
                      <td className="p-4">Irfan Sharif (CA & ACCA Lead)</td>
                      <td className="p-4 text-center font-bold text-amber-600">$95</td>
                      <td className="p-4 text-right font-mono font-bold">$95 + $250.00 <span className="text-slate-400">($345.00)</span></td>
                    </tr>
                    <tr className="hover:bg-bg-primary/50">
                      <td className="p-4 font-bold text-brand-primary">Easily Conquer Double-Entry Bookkeeping</td>
                      <td className="p-4">Sonya Ashbarry (Accounting Specialist)</td>
                      <td className="p-4 text-center font-bold text-amber-600">$95</td>
                      <td className="p-4 text-right font-mono font-bold">$95 + $250.00 <span className="text-slate-400">($345.00)</span></td>
                    </tr>
                    <tr className="hover:bg-bg-primary/50">
                      <td className="p-4 font-bold text-brand-primary">Accounting 101: Financial Accounting</td>
                      <td className="p-4">Stefan Ignatovski (CPA, PhD)</td>
                      <td className="p-4 text-center font-bold text-amber-600">$95</td>
                      <td className="p-4 text-right font-mono font-bold">$95 + $250.00 <span className="text-slate-400">($345.00)</span></td>
                    </tr>
                    <tr className="hover:bg-bg-primary/50">
                      <td className="p-4 font-bold text-brand-primary">Introduction to Bookkeeping & Accounting</td>
                      <td className="p-4">The Open University (UK)</td>
                      <td className="p-4 text-center font-bold text-amber-600">$95</td>
                      <td className="p-4 text-right font-mono font-bold">$95 + $308.70 <span className="text-slate-400">($403.70)</span></td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Policy Section (Bilingual) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-5 bg-bg-primary rounded-2xl border border-border-primary space-y-2">
                  <h4 className="font-extrabold text-xs text-brand-primary uppercase tracking-wider">
                    Key Examination & Enrollment Policy
                  </h4>
                  <ul className="text-xs text-text-secondary space-y-1.5 leading-relaxed">
                    <li>• <strong>Standardized Assessment Fee</strong>: All listed certification exams are offered at a flat rate of $95 per attempt.</li>
                    <li>• <strong>Institutional Credentials</strong>: Official verified certificates and digital transcripts are issued directly by the respective certifying bodies upon passing the examination.</li>
                  </ul>
                </div>

                <div className="p-5 bg-bg-primary rounded-2xl border border-border-primary space-y-2">
                  <h4 className="font-extrabold text-xs text-brand-primary uppercase tracking-wider">
                    Politique d'examen et d'inscription
                  </h4>
                  <ul className="text-xs text-text-secondary space-y-1.5 leading-relaxed">
                    <li>• <strong>Frais d'évaluation standardisés</strong> : Tous les examens de certification répertoriés sont proposés au tarif unique de 95 $ (tentatives incluses).</li>
                    <li>• <strong>Titres académiques officiels</strong> : Les certificats vérifiés et les relevés de notes numériques sont délivrés directement par les organismes de certification respectifs après la réussite à l'examen.</li>
                  </ul>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  onClick={() => setShowAccountingPricingModal(false)}
                  className="bg-brand-primary hover:bg-brand-hover text-white px-6 py-2.5 rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer"
                >
                  Fermer la Grille Tarifaire
                </button>
              </div>

            </div>
          </div>
        )}
        {renderFloatingAdWidget()}
        {renderMScFEAdModal()}
        {renderLeftFloatingStack()}
      </div>
    );
  }

  return null;
}
