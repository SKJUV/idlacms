import { useState, useEffect, Suspense, lazy } from 'react';
import { useToast } from './context/ToastContext';
import { useAppStore } from './store/useAppStore';
import Header from './components/Header';
import AdminSidebar from './components/AdminSidebar';
import { Program, NewsArticle, Testimonial, Donation } from './types';
import { account, databases, APPWRITE_CONFIG, isAppwriteDbConfigured, Query, Permission, ID, Role as AppwriteRole } from './lib/appwrite';
import { dbAdapter } from './lib/dbAdapter';
import { captureReferralFromLocation, getCapturedReferralProgram, migrateLegacyReferralHash } from './lib/referral';
import { buildCampaignReferralPath, getReferralFormId } from './lib/referralPrograms';

// Lazy loading des gros composants pour le Code Splitting
const PublicPortal = lazy(() => import('./components/PublicPortal'));
const ApplicationForm = lazy(() => import('./components/ApplicationForm'));
const ApplicationSuccess = lazy(() => import('./components/ApplicationSuccess'));
const StudentPortal = lazy(() => import('./components/StudentPortal'));
const AdminPortal = lazy(() => import('./components/AdminPortal'));
const TeacherPortal = lazy(() => import('./components/TeacherPortal'));
const PasswordReset = lazy(() => import('./components/PasswordReset'));
const FormPage = lazy(() => import('./components/FormPage'));
const AmbassadorForm = lazy(() => import('./components/AmbassadorForm'));
const FlexPayPublic = lazy(() => import('./components/FlexPayPublic'));

export type ActiveTab =
  | 'home'
  | 'bourse'
  | 'flexpay'
  | 'flexpay-register'
  | 'programmes'
  | 'actualites'
  | 'temoignages'
  | 'formulaire'
  | 'candidature'
  | 'ambassadeur'
  | 'success'
  | 'student-login'
  | 'student-dashboard'
  | 'student-programs'
  | 'student-schedule'
  | 'student-chat'
  | 'student-catalog'
  | 'student-profile'
  | 'student-settings'
  | 'student-flexpay'
  | 'password-reset'
  | 'admin-login'
  | 'admin-dashboard'
  | 'admin-users'
  | 'admin-teachers'
  | 'admin-add-user'
  | 'admin-programmes'
  | 'admin-academic'
  | 'admin-testimonials'
  | 'admin-news'
  | 'admin-preregistrations'
  | 'admin-forms'
  | 'admin-scholarship-referrals'
  | 'admin-donations'
  | 'admin-marketing'
  | 'admin-email-automation'
  | 'admin-settings'
  | 'admin-profile'
  | 'admin-flexpay'
  | 'teacher-dashboard'
  | 'teacher-schedule'
  | 'teacher-students'
  | 'teacher-profile';

export type Role = 'guest' | 'student' | 'admin' | 'teacher';

const PUBLIC_CONTENT_TABS: ActiveTab[] = ['home', 'bourse', 'programmes', 'actualites', 'temoignages'];
const PUBLIC_TABS: ActiveTab[] = [...PUBLIC_CONTENT_TABS, 'flexpay'];
const STUDENT_TABS: ActiveTab[] = [
  'student-login', 'student-dashboard', 'student-schedule', 'student-chat', 'student-programs', 'student-catalog',
  'student-profile', 'student-settings', 'student-flexpay',
];
const ADMIN_TABS: ActiveTab[] = [
  'admin-login', 'admin-dashboard', 'admin-users', 'admin-teachers', 'admin-add-user', 'admin-programmes',
  'admin-academic', 'admin-testimonials', 'admin-news', 'admin-preregistrations', 'admin-forms', 'admin-scholarship-referrals', 'admin-flexpay', 'admin-donations',
  'admin-marketing', 'admin-email-automation', 'admin-settings', 'admin-profile',
];
const TEACHER_TABS: ActiveTab[] = [
  'teacher-dashboard', 'teacher-schedule', 'teacher-students', 'teacher-profile',
];
const TAB_TO_PATH: Record<ActiveTab, string> = {
  home: '/',
  bourse: '/bourse',
  flexpay: '/flexpay',
  'flexpay-register': '/flexpay/inscription',
  programmes: '/programmes',
  actualites: '/actualites',
  temoignages: '/temoignages',
  formulaire: '/formulaire',
  candidature: '/candidature',
  ambassadeur: '/ambassadeur',
  success: '/candidature/confirmation',
  'student-login': '/etudiant',
  'student-dashboard': '/etudiant/tableau-de-bord',
  'student-schedule': '/etudiant/emploi-du-temps',
  'student-chat': '/etudiant/discussion',
  'student-programs': '/etudiant/programmes',
  'student-catalog': '/etudiant/catalogue',
  'student-profile': '/etudiant/profil',
  'student-settings': '/etudiant/parametres',
  'student-flexpay': '/etudiant/flexpay',
  'password-reset': '/reinitialisation',
  'admin-login': '/admin',
  'admin-dashboard': '/admin/tableau-de-bord',
  'admin-users': '/admin/utilisateurs',
  'admin-add-user': '/admin/utilisateurs/nouveau',
  'admin-teachers': '/admin/enseignants',
  'admin-programmes': '/admin/programmes',
  'admin-academic': '/admin/structure-academique',
  'admin-testimonials': '/admin/temoignages',
  'admin-news': '/admin/actualites',
  'admin-preregistrations': '/admin/pre-inscriptions',
  'admin-forms': '/admin/formulaires',
  'admin-scholarship-referrals': '/admin/bourse-parrainage',
  'admin-donations': '/admin/dons',
  'admin-marketing': '/admin/marketing',
  'admin-email-automation': '/admin/relances',
  'admin-settings': '/admin/parametres',
  'admin-profile': '/admin/profil',
  'admin-flexpay': '/admin/flexpay',
  'teacher-dashboard': '/enseignant/tableau-de-bord',
  'teacher-schedule': '/enseignant/emploi-du-temps',
  'teacher-students': '/enseignant/etudiants',
  'teacher-profile': '/enseignant/profil',
};

const tabFromPath = (pathname: string): ActiveTab => {
  const pathOnly = pathname.split('?')[0].split('#')[0];
  const clean = pathOnly.replace(/\/+$/, '') || '/';

  // On n'écrase plus l'onglet par 'home' si c'est une route protégée.
  // On laisse la vérification de session gérer l'accès plus tard.

  if (clean === '/candidat' || clean === '/candidat/dossier') {
    return 'student-login';
  }

  const found = Object.entries(TAB_TO_PATH).find(([_, path]) => {
    const cleanPath = path.replace(/\/+$/, '') || '/';
    return cleanPath === clean;
  });

  return found ? (found[0] as ActiveTab) : 'home';
};

export default function App() {
  const { warning: showWarningToast } = useToast();
  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    if (typeof window === 'undefined') return 'home';
    const migrated = migrateLegacyReferralHash();
    if (migrated.tab) return migrated.tab;
    captureReferralFromLocation();
    return tabFromPath(window.location.pathname);
  });
  const [selectedApplicationProgram, setSelectedApplicationProgram] = useState<string | undefined>(() => {
    if (typeof window === 'undefined') return undefined;
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('program') || params.get('filiere') || undefined;
    if (captureReferralFromLocation()) {
      return getCapturedReferralProgram();
    }
    return fromUrl;
  });

  useEffect(() => {
    const migrated = migrateLegacyReferralHash();
    const captured = captureReferralFromLocation();
    if (migrated.tab && migrated.tab !== activeTab) {
      setActiveTab(migrated.tab);
    }
    if (captured) {
      setSelectedApplicationProgram(getCapturedReferralProgram());
    }
  }, []);
  const [role, setRole] = useState<Role>('guest');
  const [isSessionChecking, setIsSessionChecking] = useState(true);

  // Check active session on mount
  useEffect(() => {
    const checkSession = async () => {
      if (!isAppwriteDbConfigured()) {
        setIsSessionChecking(false);
        return;
      }

      let sessionEmail = sessionStorage.getItem('idla_portal_session_email');

      try {
        const user = await account.get();
        if (user) {
          const userEmail = user.email.toLowerCase().trim();
          if (!sessionEmail) {
            sessionEmail = userEmail;
            sessionStorage.setItem('idla_portal_session_email', userEmail);
          }

          if (userEmail === sessionEmail.toLowerCase().trim()) {
            const userLabels = (user.labels || []).map((l: string) => l.toLowerCase());
            let userRole: Role = 'student';

            if (userLabels.some((l: string) => l.includes('admin'))) {
              userRole = 'admin';
            } else if (userLabels.some((l: string) => l.includes('teacher'))) {
              userRole = 'teacher';
            }

            // 1. Check if user is in cmsUsers collection (Admin / Teacher)
            if (userRole === 'student' && APPWRITE_CONFIG.collections.cmsUsers) {
              try {
                const res = await databases.listDocuments(
                  APPWRITE_CONFIG.databaseId,
                  APPWRITE_CONFIG.collections.cmsUsers,
                  [Query.equal('email', userEmail)]
                );
                if (res.documents.length > 0) {
                  const doc = res.documents[0];
                  const r = (doc.role || '').toLowerCase();
                  if (r.includes('admin') || r.includes('super admin') || r.includes('writer') || r.includes('marketer') || r.includes('oc')) {
                    userRole = 'admin';
                  } else if (r.includes('teacher') || r.includes('enseignant')) {
                    userRole = 'teacher';
                  }
                }
              } catch (err) {
                console.warn("Erreur lors de la vérification de l'accès CMS :", err);
              }
            }

            // 2. Check if user is in teachers collection
            if (userRole === 'student' && APPWRITE_CONFIG.collections.teachers) {
              try {
                const res = await databases.listDocuments(
                  APPWRITE_CONFIG.databaseId,
                  APPWRITE_CONFIG.collections.teachers,
                  [Query.equal('email', userEmail)]
                );
                if (res.documents.length > 0) {
                  userRole = 'teacher';
                }
              } catch (err) {
                console.warn("Erreur lors de la vérification de l'accès enseignant :", err);
              }
            }

            setRole(userRole);
            if (userRole === 'admin') {
              if (activeTab === 'admin-login' || STUDENT_TABS.includes(activeTab) || TEACHER_TABS.includes(activeTab)) {
                setActiveTab('admin-dashboard');
              }
            } else if (userRole === 'teacher') {
              if (activeTab === 'admin-login' || activeTab === 'student-login' || ADMIN_TABS.includes(activeTab) || STUDENT_TABS.includes(activeTab)) {
                setActiveTab('teacher-dashboard');
              }
            } else {
              if (activeTab === 'student-login' || ADMIN_TABS.includes(activeTab) || TEACHER_TABS.includes(activeTab)) {
                setActiveTab('student-dashboard');
              }
            }
          } else {
            sessionStorage.removeItem('idla_portal_session_email');
            setRole('guest');
          }
        } else {
          sessionStorage.removeItem('idla_portal_session_email');
          setRole('guest');
        }
      } catch (err) {
        sessionStorage.removeItem('idla_portal_session_email');
        setRole('guest');

        // Redirection sécurisée si aucune session active n'existe sur le serveur
        if (ADMIN_TABS.includes(activeTab) && activeTab !== 'admin-login') {
          setActiveTab('admin-login');
        } else if (STUDENT_TABS.includes(activeTab) && activeTab !== 'student-login') {
          setActiveTab('student-login');
        } else if (TEACHER_TABS.includes(activeTab)) {
          setActiveTab('student-login');
        }
      } finally {
        setIsSessionChecking(false);
      }
    };
    checkSession();
  }, []);

  // Synchroniser avec Zustand Store
  useEffect(() => {
    useAppStore.setState({ role, activeTab, isSessionChecking });
  }, [role, activeTab, isSessionChecking]);

  // Enforce role-based access control on tab changes
  useEffect(() => {
    if (isSessionChecking) return;
    
    if (role === 'guest') {
      if (ADMIN_TABS.includes(activeTab) && activeTab !== 'admin-login') {
        setActiveTab('admin-login');
      } else if (STUDENT_TABS.includes(activeTab) && activeTab !== 'student-login') {
        setActiveTab('student-login');
      } else if (TEACHER_TABS.includes(activeTab)) {
        setActiveTab('student-login');
      }
    } else if (role === 'student') {
      if (ADMIN_TABS.includes(activeTab) || TEACHER_TABS.includes(activeTab)) {
        setActiveTab('student-dashboard');
      }
    } else if (role === 'teacher') {
      if (ADMIN_TABS.includes(activeTab) || STUDENT_TABS.includes(activeTab)) {
        setActiveTab('teacher-dashboard');
      }
    } else if (role === 'admin') {
      if (STUDENT_TABS.includes(activeTab) || TEACHER_TABS.includes(activeTab)) {
        setActiveTab('admin-dashboard');
      }
    }
  }, [activeTab, role, isSessionChecking]);

  // Inactivity Auto-Logout Timer (15 minutes) & Multi-Tab Session Synchronization
  useEffect(() => {
    if (role === 'guest') return;

    const INACTIVITY_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes d'inactivité
    let timer: NodeJS.Timeout;

    const resetTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        handleLogout();
        showWarningToast("Session fermée automatiquement suite à 15 minutes d'inactivité pour sécuriser votre compte.");
      }, INACTIVITY_TIMEOUT_MS);
    };

    const activityEvents = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    activityEvents.forEach((evt) => window.addEventListener(evt, resetTimer));

    resetTimer();

    // Synchronization multi-onglets de déconnexion
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'idla_session_logout') {
        setRole('guest');
        setActiveTab('home');
      }
    };
    window.addEventListener('storage', handleStorageChange);

    return () => {
      clearTimeout(timer);
      activityEvents.forEach((evt) => window.removeEventListener(evt, resetTimer));
      window.removeEventListener('storage', handleStorageChange);
    };
  }, [role]);

  // Theme management (Dark / Light)
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('theme');
      if (saved === 'light' || saved === 'dark') return saved;
      return 'dark'; // Default to dark theme
    }
    return 'dark';
  });

  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('theme', theme);
  }, [theme]);

  // Synchronise l’URL (conserve id + ref sur le formulaire de campagne)
  useEffect(() => {
    const target = TAB_TO_PATH[activeTab];
    const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
    const cleanTarget = target.replace(/\/+$/, '') || '/';
    const captured = captureReferralFromLocation();
    const referralProgram = captured ? getCapturedReferralProgram() : undefined;
    const candidatureProgram = selectedApplicationProgram || referralProgram;
    const defaultFormId = getReferralFormId(referralProgram);

    if (currentPath !== cleanTarget) {
      if (activeTab === 'formulaire') {
        const params = new URLSearchParams(window.location.search);
        if (!params.get('id')) params.set('id', defaultFormId);
        if (captured) params.set('ref', captured);
        window.history.pushState({ tab: activeTab }, '', `${target}?${params.toString()}`);
        return;
      }
      const params = new URLSearchParams();
      if (activeTab === 'candidature') {
        if (candidatureProgram) params.set('program', candidatureProgram);
      }
      const qs = params.toString();
      window.history.pushState({ tab: activeTab }, '', qs ? `${target}?${qs}` : target);
      return;
    }

    if (activeTab === 'formulaire') {
      const params = new URLSearchParams(window.location.search);
      let changed = false;
      if (!params.get('id')) {
        params.set('id', defaultFormId);
        changed = true;
      }
      if (captured && !params.get('ref')) {
        params.set('ref', captured);
        changed = true;
      }
      if (changed) {
        window.history.replaceState({ tab: activeTab }, '', `${target}?${params.toString()}`);
      }
    }
  }, [activeTab, selectedApplicationProgram]);

  // Back/Forward browser navigation support
  useEffect(() => {
    const onPopState = () => {
      captureReferralFromLocation();
      setActiveTab(tabFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Listen to window focus to detect session shifts (e.g. logging into a different account in another tab)
  useEffect(() => {
    const handleFocus = async () => {
      if (!isAppwriteDbConfigured()) return;
      try {
        const user = await account.get();
        if (user) {
          const userEmail = user.email.toLowerCase().trim();
          const storedEmail = sessionStorage.getItem('idla_portal_session_email');
          
          if (storedEmail && storedEmail.toLowerCase().trim() !== userEmail) {
            // Session was hijacked/changed in another tab!
            console.warn("Session change detected. Logging out tab.");
            sessionStorage.removeItem('idla_portal_session_email');
            setRole('guest');
            setActiveTab('home');
            clearAppwriteSession();
          }
        } else {
          // Cookie session is gone!
          const storedEmail = sessionStorage.getItem('idla_portal_session_email');
          if (storedEmail) {
            sessionStorage.removeItem('idla_portal_session_email');
            setRole('guest');
            setActiveTab('home');
          }
        }
      } catch (err) {
        // Ignorer silencieusement l'erreur pour ne pas déconnecter l'utilisateur
        // lorsqu'il change simplement d'onglet.
      }
    };
    
    // Le système de déconnexion automatique au changement d'onglet est désactivé
    // pour éviter les déconnexions intempestives liées à Appwrite.
  }, [role, activeTab]);

  // Database Real Records States (Removed default MockData initialization)
  const [programs, setPrograms] = useState<Program[]>([]);
  const [news, setNews] = useState<NewsArticle[]>([]);
  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [pendingTestimonials, setPendingTestimonials] = useState<Testimonial[]>([]);
  const [donations, setDonations] = useState<Donation[]>([]);
  const [dbError, setDbError] = useState<string | null>(null);

  // Candidate identity from ApplicationForm
  const [candidateName, setCandidateName] = useState('');
  const [candidateEmail, setCandidateEmail] = useState('');
  const [candidateTempPassword, setCandidateTempPassword] = useState('');

  // Fetch data directly from Appwrite (Strict Database + Local backup sync)
  useEffect(() => {
    const loadPublicContent = async () => {
      let localPrograms: Program[] = [];
      try {
        const parsed = JSON.parse(localStorage.getItem('idla_local_programs') || '[]');
        let changed = false;
        localPrograms = parsed.map((p: any) => {
          if (p && p.id === 'unique') {
            changed = true;
            return { ...p, id: `prog-${Math.floor(100000 + Math.random() * 900000)}` };
          }
          return p;
        });
        if (changed) {
          localStorage.setItem('idla_local_programs', JSON.stringify(localPrograms));
        }
      } catch (e) {}

      if (!isAppwriteDbConfigured()) {
        setDbError("Configuration de la base de données distante manquante. Affichage des programmes en stockage local.");
        setPrograms(localPrograms);
        return;
      }

      try {
        setDbError(null);

        // Fetch Programs
        if (APPWRITE_CONFIG.collections.programs) {
          const res = await databases.listDocuments(APPWRITE_CONFIG.databaseId, APPWRITE_CONFIG.collections.programs, [Query.limit(5000), Query.orderDesc('$createdAt')]);
          const remoteProgs: Program[] = res.documents.map((doc: any) => ({
            id: doc.$id,
            title: doc.title,
            description: doc.description,
            type: doc.type,
            category: doc.category,
            duration: doc.duration,
            image: doc.image,
            isNew: !!doc.isNew,
            price: doc.price,
            procedures: doc.procedures,
          }));

          const finalPrograms = remoteProgs.sort((a, b) => a.title.localeCompare(b.title));
          try {
            localStorage.setItem('idla_local_programs', JSON.stringify(finalPrograms));
          } catch (e) {}
          setPrograms(finalPrograms);
        } else {
          let freshLocal: any[] = [];
          try { freshLocal = JSON.parse(localStorage.getItem('idla_local_programs') || '[]'); } catch (e) {}
          setPrograms(freshLocal);
        }
        // Fetch News
        if (APPWRITE_CONFIG.collections.news) {
          const res = await databases.listDocuments(APPWRITE_CONFIG.databaseId, APPWRITE_CONFIG.collections.news, [Query.limit(5000), Query.orderDesc('$createdAt')]);
          if (res.documents.length > 0) {
            setNews(

              res.documents.map((doc: any) => ({
                id: doc.$id,
                title: doc.title,
                description: doc.description,
                date: new Date(doc.date).toLocaleDateString('fr-FR', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                }),
                category: doc.category,
                image: doc.image,
                isFeatured: doc.isFeatured,
                formId: doc.formId,
                formUrl: doc.formUrl,
                startDate: doc.startDate,
                endDate: doc.endDate,
              }))
            );
          }
        }

        // Fetch Testimonials
        if (APPWRITE_CONFIG.collections.testimonials) {
          const res = await databases.listDocuments(APPWRITE_CONFIG.databaseId, APPWRITE_CONFIG.collections.testimonials, [Query.limit(5000), Query.orderDesc('$createdAt')]);
          if (res.documents.length > 0) {
            setTestimonials(
              res.documents.map((doc: any) => ({
                id: doc.$id,
                name: doc.name,
                role: doc.role,
                text: doc.text,
                image: doc.image,
                promo: doc.promo,
                category: doc.category,
                isFeatured: doc.isFeatured,
              }))
            );
          }
        }

        // Fetch Donations
        try {
          const dons = await dbAdapter.donations.list();
          setDonations(dons);
        } catch (e) {}
      } catch (err: any) {
        console.error("Impossible d'accéder au serveur Appwrite:", err);
        if (localPrograms.length > 0) setPrograms(localPrograms);
        if (err.type === 'project_paused' || err.code === 403) {
          setDbError(
            "La base de données distante est temporairement indisponible. Veuillez contacter l'administrateur système."
          );
        } else {
          setDbError("Erreur de connexion à la base de données distante. Vérifiez votre configuration réseau.");
        }
      }
    };

    loadPublicContent();
  }, []);

  // Synchronisation instantanée de la mémoire locale vers l'état global lors de toute navigation (Public & Etudiants)
  useEffect(() => {
    try {
      const localPrograms: Program[] = JSON.parse(localStorage.getItem('idla_local_programs') || '[]');
      if (localPrograms.length > 0) {
        setPrograms((curr) => {
          const combined = [...localPrograms, ...curr];
          const uniqueMap = new Map<string, Program>();
          combined.forEach((p) => {
            if (p && p.title) {
              const titleKey = p.title.toLowerCase().trim();
              if (!uniqueMap.has(titleKey)) {
                uniqueMap.set(titleKey, p);
              }
            }
          });
          return Array.from(uniqueMap.values());
        });
      }
    } catch (e) {}
  }, [activeTab, role]);

  // Background auto-sync of local programs to cloud when an admin session is active (runs once per admin login)
  useEffect(() => {
    if (role === 'admin' && isAppwriteDbConfigured() && APPWRITE_CONFIG.collections.programs) {
      const syncPrograms = async () => {
        try {
          const res = await databases.listDocuments(
            APPWRITE_CONFIG.databaseId,
            APPWRITE_CONFIG.collections.programs,
            [Query.limit(5000)]
          );
          const remoteProgs = res.documents;
          const remoteIds = new Set(remoteProgs.map((cd: any) => cd.$id));
          const remoteTitles = new Set(remoteProgs.map((cd: any) => (cd.title || '').toLowerCase().trim()));

          let currentLocal: any[] = [];
          try {
            currentLocal = JSON.parse(localStorage.getItem('idla_local_programs') || '[]');
          } catch (e) {}

          for (const lp of currentLocal) {
            const cleanTitle = (lp.title || '').toLowerCase().trim();
            const existsById = lp.id && remoteIds.has(lp.id);
            const existsByTitle = cleanTitle && remoteTitles.has(cleanTitle);

            if (!existsById && !existsByTitle && lp.id && lp.title) {
              const safeCategory = ['Sciences', 'Management', 'Tech', 'Droit', 'Santé', 'Communication'].includes(lp.category)
                ? lp.category
                : 'Tech';
              try {
                await databases.createDocument(
                  APPWRITE_CONFIG.databaseId,
                  APPWRITE_CONFIG.collections.programs,
                  ID.unique(),
                  {
                    title: lp.title,
                    description: lp.description || lp.title,
                    type: lp.type || 'Master',
                    category: safeCategory,
                    duration: lp.duration || '1 an',
                    image: lp.image || 'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?auto=format&fit=crop&w=1200&q=80',
                    isNew: !!lp.isNew,
                    price: lp.price,
                    procedures: lp.procedures,
                  },
                  [Permission.read(AppwriteRole.any()), Permission.update(AppwriteRole.any()), Permission.delete(AppwriteRole.any())]
                );
              } catch (e: any) {
                if (e?.code !== 409) {
                  console.warn("Auto-sync local program vers cloud:", e);
                }
              }
            }
          }
        } catch (err) {
          console.warn("Erreur auto-sync dans App.tsx:", err);
        }
      };
      syncPrograms();
    }
  }, [role]);

  const clearAppwriteSession = () => {
    account.deleteSession({ sessionId: 'current' }).catch(() => {});
  };

  const handleApplicationSuccess = (name: string, email: string, tempPass?: string) => {
    setCandidateName(name);
    setCandidateEmail(email);
    setCandidateTempPassword(tempPass || '');
    setActiveTab('success');
  };

  const handleApplyToProgram = (programTitle?: string) => {
    const captured = captureReferralFromLocation();
    if (captured) {
      const next = buildCampaignReferralPath(captured, programTitle || getCapturedReferralProgram());
      window.history.pushState({ tab: 'formulaire' }, '', next);
      setActiveTab('formulaire');
      return;
    }
    setSelectedApplicationProgram(programTitle);
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams();
      if (programTitle) params.set('program', programTitle);
      const qs = params.toString();
      window.history.pushState({ tab: 'candidature' }, '', qs ? `/candidature?${qs}` : '/candidature');
    }
    setActiveTab('candidature');
  };

  const handleSubmitTestimonial = (t: Omit<Testimonial, 'id' | 'image'>) => {
    setPendingTestimonials((curr) => [
      {
        ...t,
        id: `pending-${Date.now()}`,
        image: `https://ui-avatars.com/api/?name=${encodeURIComponent(t.name)}&background=0d9488&color=fff`,
      },
      ...curr,
    ]);
  };

  const handleSubmitDonation = async (d: Pick<Donation, 'donor' | 'email' | 'amount' | 'message'>) => {
    try {
      const created = await dbAdapter.donations.create({
        ...d,
        date: new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }),
        status: 'Nouveau',
      });
      setDonations((curr) => [created, ...curr]);
    } catch (e) {
      setDonations((curr) => [
        {
          ...d,
          id: `don-${Date.now()}`,
          date: new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }),
          status: 'Nouveau',
        },
        ...curr,
      ]);
    }
  };

  const handleLogout = () => {
    clearAppwriteSession();
    sessionStorage.removeItem('idla_portal_session_email');
    localStorage.setItem('idla_session_logout', Date.now().toString());
    setRole('guest');
    setActiveTab('home');
  };

  const openStudentArea = () => {
    if (role === 'student') {
      setActiveTab('student-dashboard');
      return;
    }
    if (role === 'admin') {
      clearAppwriteSession();
      sessionStorage.removeItem('idla_portal_session_email');
    }
    setRole('guest');
    setActiveTab('student-login');
  };

  const openAdminArea = () => {
    if (role === 'admin') {
      setActiveTab('admin-dashboard');
      return;
    }
    clearAppwriteSession();
    sessionStorage.removeItem('idla_portal_session_email');
    setRole('guest');
    setActiveTab('admin-login');
  };

  const handleLoginSuccess = async () => {
    try {
      const user = await account.get();
      const userEmail = user.email.toLowerCase().trim();
      const userLabels = (user.labels || []).map((l: string) => l.toLowerCase());
      let userRole: Role = 'student';

      if (userLabels.some((l: string) => l.includes('admin'))) {
        userRole = 'admin';
      } else if (userLabels.some((l: string) => l.includes('teacher'))) {
        userRole = 'teacher';
      }

      if (userRole === 'student' && isAppwriteDbConfigured()) {
        let isTeacher = false;
        let isAdmin = false;

        // Check Admins first
        if (APPWRITE_CONFIG.collections.cmsUsers) {
          try {
            const res = await databases.listDocuments(
              APPWRITE_CONFIG.databaseId,
              APPWRITE_CONFIG.collections.cmsUsers,
              [Query.equal('email', userEmail)]
            );
            if (res.documents.length > 0) {
              const doc = res.documents[0];
              const r = (doc.role || '').toLowerCase();
              if (r.includes('admin') || r.includes('super admin') || r.includes('writer') || r.includes('marketer') || r.includes('oc')) {
                isAdmin = true;
              }
            }
          } catch (dbErr) {
            console.warn("Impossible de lire cmsUsers...", dbErr);
          }
        }

        // Check Teachers if not Admin
        if (!isAdmin && APPWRITE_CONFIG.collections.teachers) {
          try {
            const res = await databases.listDocuments(
              APPWRITE_CONFIG.databaseId,
              APPWRITE_CONFIG.collections.teachers,
              [Query.equal('email', userEmail)]
            );
            if (res.documents.length > 0) isTeacher = true;
          } catch (dbErr) {
            console.warn("Impossible de lire teachers...", dbErr);
          }
        }

        if (isTeacher) {
          userRole = 'teacher';
        } else if (isAdmin) {
          userRole = 'admin';
        } else if (activeTab === 'admin-login') {
          alert("Accès refusé : Ce compte n'a pas les privilèges d'administrateur.");
          clearAppwriteSession();
          sessionStorage.removeItem('idla_portal_session_email');
          setRole('guest');
          setActiveTab('admin-login');
          return;
        }
      }

      setRole(userRole);
      if (userRole === 'teacher') {
        if (!TEACHER_TABS.includes(activeTab)) setActiveTab('teacher-dashboard');
      } else if (userRole === 'admin') {
        if (!ADMIN_TABS.includes(activeTab)) setActiveTab('admin-dashboard');
      } else {
        if (!STUDENT_TABS.includes(activeTab)) setActiveTab('student-dashboard');
      }
    } catch (err) {
      console.error("Erreur lors de l'authentification :", err);
      sessionStorage.removeItem('idla_portal_session_email');
      setRole('guest');
      if (activeTab === 'admin-login') {
        alert("Une erreur est survenue lors de l'authentification admin.");
        setActiveTab('admin-login');
      } else {
        setActiveTab('student-login');
      }
    }
  };

  const isDashboardLayout =
    (role === 'admin' && ADMIN_TABS.includes(activeTab)) ||
    (role === 'student' && STUDENT_TABS.includes(activeTab) && activeTab !== 'student-login') ||
    (role === 'teacher' && TEACHER_TABS.includes(activeTab));

  const showPublicHeader = PUBLIC_TABS.includes(activeTab);

  if (isSessionChecking) {
    return (
      <div className="min-h-screen bg-bg-primary flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-brand-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className={`min-h-screen overflow-x-hidden bg-bg-primary text-text-primary`}>


      {/* Public Header with Theme Controls */}
      {showPublicHeader && (
        <Header
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          onSignUpClick={() => setActiveTab('candidature')}
          onStudentLoginClick={openStudentArea}
          onAdminLoginClick={openAdminArea}
          onLogoutClick={handleLogout}
          isLoggedIn={role !== 'guest'}
          theme={theme}
          setTheme={setTheme}
        />
      )}

      {/* Persistent Sidebar for Authenticated Portals */}
      {isDashboardLayout && (
        <AdminSidebar
          role={role}
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          onLogout={handleLogout}
          theme={theme}
          setTheme={setTheme}
        />
      )}

      <main className={`transition-all duration-300 w-full ${isDashboardLayout ? 'lg:pl-[280px]' : ''}`}>
        <Suspense fallback={
          <div className="flex-1 min-h-[50vh] flex items-center justify-center">
            <div className="flex flex-col items-center gap-3">
              <div className="w-10 h-10 border-4 border-brand-primary border-t-transparent rounded-full animate-spin" />
              <p className="text-sm font-semibold text-text-secondary animate-pulse">Chargement en cours...</p>
            </div>
          </div>
        }>
        {/* PUBLIC WEBPAGE PORTAL */}
        {PUBLIC_CONTENT_TABS.includes(activeTab) && (
          <PublicPortal
            activeTab={activeTab as any}
            setActiveTab={setActiveTab}
            onApplyNow={handleApplyToProgram}
            programs={programs}
            news={news}
            testimonials={testimonials}
            onSubmitTestimonial={handleSubmitTestimonial}
            onSubmitDonation={handleSubmitDonation}
          />
        )}

        {(activeTab === 'flexpay' || activeTab === 'flexpay-register') && (
          <FlexPayPublic
            mode={activeTab === 'flexpay-register' ? 'register' : 'details'}
            programs={programs}
            setActiveTab={setActiveTab}
          />
        )}

        {/* DEDICATED STANDALONE FORM PAGE */}
        {activeTab === 'formulaire' && (
          <FormPage
            onBack={() => setActiveTab('actualites')}
            newsList={news}
            programs={programs}
            theme={theme}
            setTheme={setTheme}
          />
        )}

        {/* AMBASSADOR REGISTRATION FORM */}
        {activeTab === 'ambassadeur' && (
          <AmbassadorForm
            onBack={() => setActiveTab('home')}
            programs={programs}
            theme={theme}
            setTheme={setTheme}
          />
        )}

        {/* APPLICATION STEPPER FORM */}
        {activeTab === 'candidature' && (
          <ApplicationForm
            onSuccess={handleApplicationSuccess}
            onBackToHome={() => {
              if (role === 'student') {
                setActiveTab('student-programs');
              } else {
                setActiveTab('home');
              }
            }}
            programs={programs}
            initialProgram={selectedApplicationProgram}
          />
        )}

        {/* SUBMISSION SUCCESS CONFIRMATION */}
        {activeTab === 'success' && (
          <ApplicationSuccess
            candidateName={candidateName}
            email={candidateEmail}
            tempPassword={candidateTempPassword}
            onGoToCandidatePortal={async () => {
              // Re-créer la session Appwrite avec les identifiants temporaires
              // pour que StudentPortal puisse charger les candidatures
              if (candidateEmail && candidateTempPassword) {
                try {
                  await account.deleteSession('current').catch(() => undefined);
                  await account.createEmailPasswordSession({
                    email: candidateEmail.trim().toLowerCase(),
                    password: candidateTempPassword,
                  });
                  sessionStorage.setItem('idla_portal_session_email', candidateEmail.trim().toLowerCase());
                } catch (err) {
                  console.warn('Auto-login après soumission échoué:', err);
                }
              }
              setRole('student');
              setActiveTab('student-dashboard');
            }}
            onBackToHome={() => setActiveTab('home')}
          />
        )}

        {/* MOT DE PASSE OUBLIÉ — PAGE DE RÉINITIALISATION */}
        {activeTab === 'password-reset' && (
          <PasswordReset
            onBackToHome={() => setActiveTab('home')}
            onGoToLogin={() => setActiveTab('student-login')}
          />
        )}

        {/* STUDENT LEARNING PORTAL */}
        {STUDENT_TABS.includes(activeTab) && (
          <StudentPortal
            isLoggedIn={role === 'student'}
            knownEmail={candidateEmail}
            knownName={candidateName}
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            onLoginSuccess={handleLoginSuccess}
            onBackToHome={() => setActiveTab('home')}
            programs={programs}
            onApplyNow={handleApplyToProgram}
          />
        )}

        {/* CMS ADMINISTRATION CONSOLE */}
        {ADMIN_TABS.includes(activeTab) && (
          <AdminPortal
            activeTab={activeTab as any}
            setActiveTab={setActiveTab}
            isLoggedIn={role === 'admin'}
            onLoginSuccess={handleLoginSuccess}
            programs={programs}
            setPrograms={setPrograms}
            news={news}
            setNews={setNews}
            testimonials={testimonials}
            setTestimonials={setTestimonials}
            pendingTestimonials={pendingTestimonials}
            setPendingTestimonials={setPendingTestimonials}
            donations={donations}
            setDonations={setDonations}
          />
        )}

        {/* TEACHER PORTAL */}
        {TEACHER_TABS.includes(activeTab) && (
          <TeacherPortal
            activeTab={activeTab as any}
            setActiveTab={setActiveTab}
            isLoggedIn={role === 'teacher'}
            programs={programs}
          />
        )}
        </Suspense>
      </main>
    </div>
  );
}
