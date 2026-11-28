import { env } from '../lib/env';
import { Container } from '../components/layout/Layout';
import { Card } from '../components/ui/primitives';

export const PRIVACY_LAST_UPDATED = '24 November 2026';

export function PrivacyPage() {
  const contact = env.contactEmail
    ? <a href={`mailto:${env.contactEmail}`} className="text-brand-700 underline">{env.contactEmail}</a>
    : 'the organiser using the contact details published on this site';
  return (
    <Container className="max-w-3xl">
      <Card className="prose-sm space-y-5 text-slate-700 [&_h2]:mt-6 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-navy-900 [&_li]:ml-5 [&_li]:list-disc">
        <h1 className="text-2xl font-bold text-navy-900 sm:text-3xl">Privacy policy</h1>
        <p className="text-sm text-slate-500">Version 1.0 · Last updated {PRIVACY_LAST_UPDATED}</p>
        <p>The Weekly Education Knowledge Challenge is an independent educational initiative run by {env.organiserName}. It is not operated by or affiliated with UNESCO or the United Nations. This policy explains what we collect and why.</p>
        <h2>What we collect</h2>
        <ul>
          <li>Your full name and email address, provided at registration.</li>
          <li>The date you accepted this policy, and whether you opted in to notification emails.</li>
          <li>Your quiz attempts: selected answers, scores, timestamps and earned badges.</li>
          <li>Technical data needed to keep the service secure, such as sign-in times and bot-protection checks (Cloudflare Turnstile).</li>
        </ul>
        <h2>Why we use it</h2>
        <ul>
          <li>To verify your email address and sign you in without a password.</li>
          <li>To run the weekly quiz, grade your answers and show your results and progress.</li>
          <li>To produce anonymised or aggregated participation statistics for improving the programme.</li>
          <li>To send weekly challenge notifications, only if you opted in. You can withdraw this consent at any time in Account settings.</li>
        </ul>
        <p>We do not sell your data or use it for advertising.</p>
        <h2>Who can see it</h2>
        <p>Only you can see your personal records. Authorised administrators can see participant details and results to run the challenge. Data is stored with our hosting provider, Supabase, and emails are delivered by our email provider (for example Resend).</p>
        <h2>How long we keep it</h2>
        <p>We keep your data while your account is active. You can delete your account at any time, which permanently removes your profile, attempts, answers and badges. Security audit records keep only a reference that no longer identifies you.</p>
        <h2>Your rights</h2>
        <ul>
          <li>Access and download your data (Account settings → Download my data).</li>
          <li>Correct your name (Account settings).</li>
          <li>Delete your account and data (Account settings → Delete my account).</li>
          <li>Withdraw consent to optional emails at any time.</li>
        </ul>
        <p>For any other request, contact {contact}.</p>
        <h2>Cookies and storage</h2>
        <p>We use your browser's local storage only to keep you signed in. We do not use advertising or analytics cookies.</p>
      </Card>
    </Container>
  );
}
