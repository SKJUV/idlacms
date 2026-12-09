import { useLanguage } from '../context/LanguageContext';

interface PublicFooterProps {
  setActiveTab: (tab: any) => void;
}

export default function PublicFooter({ setActiveTab }: PublicFooterProps) {
  const { language } = useLanguage();
  const isEnglish = language === 'en';
  const linkClass = 'text-left text-sm text-sky-100 transition-colors hover:text-white';

  return (
    <footer className="bg-[#0284c7] px-6 py-12 text-white md:px-12">
      <div className="mx-auto grid max-w-[1440px] grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-4">
          <div className="text-xl font-bold text-white">IDLA</div>
          <p className="text-xs leading-relaxed text-sky-100">
            {isEnglish
              ? 'The International Distance Learning Academy is dedicated to excellent distance education for future leaders.'
              : "L'International Distance Learning Academy est dédiée à l'enseignement d'excellence et à distance pour les futurs leaders."}
          </p>
        </div>
        <div>
          <h4 className="mb-4 text-sm font-bold uppercase tracking-wider text-white">{isEnglish ? 'Programs' : 'Filières'}</h4>
          <ul className="space-y-2">
            {[
              isEnglish ? 'Engineering & Technology' : 'Ingénierie & Tech',
              isEnglish ? 'Business & Management' : 'Business & Management',
              isEnglish ? 'Health & Administration' : 'Santé & Administration',
            ].map((label) => (
              <li key={label}>
                <button className={linkClass} onClick={() => setActiveTab('programmes')}>{label}</button>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h4 className="mb-4 text-sm font-bold uppercase tracking-wider text-white">{isEnglish ? 'Admissions' : 'Admissions'}</h4>
          <ul className="space-y-2">
            <li><button className={linkClass} onClick={() => setActiveTab('candidature')}>{isEnglish ? 'Apply for admission' : 'Dossier de candidature'}</button></li>
            <li><button className={linkClass} onClick={() => setActiveTab('bourse')}>{isEnglish ? 'Scholarships' : 'Bourses et financement'}</button></li>
            <li><button className={linkClass} onClick={() => setActiveTab('flexpay')}>FLEX-PAY</button></li>
          </ul>
        </div>
        <div>
          <h4 className="mb-4 text-sm font-bold uppercase tracking-wider text-white">{isEnglish ? 'Contact' : 'Contact'}</h4>
          <p className="text-sm text-sky-100">{isEnglish ? 'Yaounde, Cameroon' : 'Yaoundé, Cameroun'}</p>
          <a className="mt-1 inline-block text-sm text-sky-100 transition-colors hover:text-white" href="mailto:contact@idla.edu">contact@idla.edu</a>
        </div>
      </div>
      <div className="mx-auto mt-8 flex max-w-[1440px] flex-col justify-between gap-2 border-t border-sky-400/30 pt-4 text-xs text-sky-200 sm:flex-row">
        <p>© {new Date().getFullYear()} IDLA — International Distance Learning Academy. {isEnglish ? 'All rights reserved.' : 'Tous droits réservés.'}</p>
        <p>{isEnglish ? 'Designed with Excellence in Africa' : 'Conçu avec Excellence en Afrique'}</p>
      </div>
    </footer>
  );
}
