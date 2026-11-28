import { NavLink, Route, Routes } from 'react-router-dom';
import { cx } from '../../components/ui/primitives';
import { Icon } from '../../components/ui/Icon';
import { AdminOverview } from './AdminOverview';
import { AdminQuestions } from './AdminQuestions';
import { QuestionEditor } from './QuestionEditor';
import { AdminQuizzes } from './AdminQuizzes';
import { QuizEditor } from './QuizEditor';
import { AdminParticipants } from './AdminParticipants';
import { AdminReports } from './AdminReports';
import { AdminSettings } from './AdminSettings';

const sections = [
  { to: '/admin', label: 'Overview', icon: 'chart', end: true },
  { to: '/admin/questions', label: 'Question bank', icon: 'list' },
  { to: '/admin/quizzes', label: 'Weekly quizzes', icon: 'calendar' },
  { to: '/admin/participants', label: 'Participants', icon: 'users' },
  { to: '/admin/reports', label: 'Reports', icon: 'download' },
  { to: '/admin/settings', label: 'Settings', icon: 'settings' },
];

export default function AdminApp() {
  return (
    // The admin area is in English; Arabic content is edited in its own right-to-left fields.
    <div dir="ltr" lang="en" className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:grid lg:grid-cols-[220px_1fr] lg:gap-8">
      <aside className="mb-6 lg:mb-0">
        <p className="mb-3 hidden text-xs font-semibold uppercase tracking-wider text-slate-500 lg:block">Administration</p>
        <nav className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-2 lg:mx-0 lg:flex-col lg:px-0" aria-label="Admin sections">
          {sections.map((s) => (
            <NavLink key={s.to} to={s.to} end={s.end}
              className={({ isActive }) => cx('flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium',
                isActive ? 'bg-navy-800 text-white' : 'text-slate-600 hover:bg-white hover:text-navy-900')}>
              <Icon name={s.icon} className="h-4 w-4" />{s.label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="min-w-0">
        <Routes>
          <Route index element={<AdminOverview />} />
          <Route path="questions" element={<AdminQuestions />} />
          <Route path="questions/new" element={<QuestionEditor />} />
          <Route path="questions/:id" element={<QuestionEditor />} />
          <Route path="quizzes" element={<AdminQuizzes />} />
          <Route path="quizzes/new" element={<QuizEditor />} />
          <Route path="quizzes/:id" element={<QuizEditor />} />
          <Route path="participants" element={<AdminParticipants />} />
          <Route path="reports" element={<AdminReports />} />
          <Route path="settings" element={<AdminSettings />} />
        </Routes>
      </div>
    </div>
  );
}
