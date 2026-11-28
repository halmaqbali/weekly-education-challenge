import type { ReactNode } from 'react';
import { env } from '../lib/env';
import { Container } from '../components/layout/Layout';
import { Card } from '../components/ui/primitives';
import { useI18n } from '../i18n';

export const PRIVACY_LAST_UPDATED = '24 November 2026';
const PRIVACY_LAST_UPDATED_AR = '24 نوفمبر 2026';

interface PolicyText {
  title: string;
  meta: string;
  intro: string;
  sections: Array<{ heading: string; items?: string[]; paragraphs?: string[] }>;
  contactBefore: string;
  contactFallback: string;
  storageHeading: string;
  storage: string;
}

const EN = (organiser: string): PolicyText => ({
  title: 'Privacy policy',
  meta: `Version 1.0 · Last updated ${PRIVACY_LAST_UPDATED}`,
  intro: `The Weekly Education Knowledge Challenge is an independent educational initiative run by ${organiser}. It is not operated by or affiliated with UNESCO or the United Nations. This policy explains what we collect and why.`,
  sections: [
    {
      heading: 'What we collect',
      items: [
        'Your full name and email address, provided at registration.',
        'The date you accepted this policy, and whether you opted in to notification emails.',
        'Your quiz attempts: selected answers, scores, timestamps and earned badges.',
        'Technical data needed to keep the service secure, such as sign-in times and bot-protection checks (Cloudflare Turnstile).',
      ],
    },
    {
      heading: 'Why we use it',
      items: [
        'To verify your email address and sign you in without a password.',
        'To run the weekly quiz, grade your answers and show your results and progress.',
        'To produce anonymised or aggregated participation statistics for improving the programme.',
        'To send weekly challenge notifications, only if you opted in. You can withdraw this consent at any time in Account settings.',
      ],
      paragraphs: ['We do not sell your data or use it for advertising.'],
    },
    {
      heading: 'Who can see it',
      paragraphs: ['Only you can see your personal records. Authorised administrators can see participant details and results to run the challenge. Data is stored with our hosting provider, Supabase, and emails are delivered by our email provider (for example Resend).'],
    },
    {
      heading: 'How long we keep it',
      paragraphs: ['We keep your data while your account is active. You can delete your account at any time, which permanently removes your profile, attempts, answers and badges. Security audit records keep only a reference that no longer identifies you.'],
    },
    {
      heading: 'Your rights',
      items: [
        'Access and download your data (Account settings → Download my data).',
        'Correct your name (Account settings).',
        'Delete your account and data (Account settings → Delete my account).',
        'Withdraw consent to optional emails at any time.',
      ],
    },
  ],
  contactBefore: 'For any other request, contact',
  contactFallback: 'the organiser using the contact details published on this site',
  storageHeading: 'Cookies and storage',
  storage: "We use your browser's local storage only to keep you signed in and to remember your language. We do not use advertising or analytics cookies.",
});

const AR = (organiser: string): PolicyText => ({
  title: 'سياسة الخصوصية',
  meta: `الإصدار 1.0 · آخر تحديث ${PRIVACY_LAST_UPDATED_AR}`,
  intro: `تحدي المعرفة التربوية الأسبوعي مبادرة تعليمية مستقلة يديرها ${organiser}، ولا تديرها اليونسكو أو الأمم المتحدة ولا ترتبط بهما. توضح هذه السياسة البيانات التي نجمعها وسبب جمعها.`,
  sections: [
    {
      heading: 'البيانات التي نجمعها',
      items: [
        'اسمك الكامل وعنوان بريدك الإلكتروني اللذان تقدمهما عند التسجيل.',
        'تاريخ موافقتك على هذه السياسة، وما إذا كنت قد وافقت على تلقي رسائل التنبيه.',
        'محاولاتك في الاختبارات: الإجابات التي اخترتها، والدرجات، والأوقات، والأوسمة التي حصلت عليها.',
        'البيانات التقنية اللازمة لحماية الخدمة، مثل أوقات تسجيل الدخول وفحوص الحماية من الروبوتات (Cloudflare Turnstile).',
      ],
    },
    {
      heading: 'سبب استخدامنا لها',
      items: [
        'للتحقق من بريدك الإلكتروني وتسجيل دخولك دون كلمة مرور.',
        'لإدارة الاختبار الأسبوعي وتصحيح إجاباتك وعرض نتائجك وتقدّمك.',
        'لإعداد إحصاءات مشاركة مجمّعة أو مجهولة الهوية لتطوير البرنامج.',
        'لإرسال تنبيهات التحدي الأسبوعي، فقط إذا وافقت على ذلك. ويمكنك سحب موافقتك في أي وقت من إعدادات الحساب.',
      ],
      paragraphs: ['لا نبيع بياناتك ولا نستخدمها لأغراض إعلانية.'],
    },
    {
      heading: 'من يمكنه الاطلاع عليها',
      paragraphs: ['أنت وحدك من يرى سجلاتك الشخصية. ويمكن للمشرفين المخوّلين الاطلاع على بيانات المشاركين ونتائجهم لإدارة التحدي. تُخزَّن البيانات لدى مزوّد الاستضافة Supabase، وتُرسَل الرسائل عبر مزوّد البريد الإلكتروني (مثل Resend).'],
    },
    {
      heading: 'مدة الاحتفاظ بها',
      paragraphs: ['نحتفظ ببياناتك ما دام حسابك نشطًا. ويمكنك حذف حسابك في أي وقت، فيُحذف ملفك ومحاولاتك وإجاباتك وأوسمتك نهائيًا. ولا تحتفظ سجلات التدقيق الأمني إلا بمرجع لا يدل على هويتك.'],
    },
    {
      heading: 'حقوقك',
      items: [
        'الاطلاع على بياناتك وتنزيلها (إعدادات الحساب ← تنزيل بياناتي).',
        'تصحيح اسمك (إعدادات الحساب).',
        'حذف حسابك وبياناتك (إعدادات الحساب ← حذف حسابي).',
        'سحب موافقتك على الرسائل الاختيارية في أي وقت.',
      ],
    },
  ],
  contactBefore: 'لأي طلب آخر، تواصل مع',
  contactFallback: 'الجهة المنظمة عبر بيانات التواصل المنشورة في هذا الموقع',
  storageHeading: 'ملفات تعريف الارتباط والتخزين',
  storage: 'نستخدم التخزين المحلي في متصفحك فقط لإبقائك مسجّل الدخول ولتذكّر لغتك المفضلة. ولا نستخدم ملفات تعريف ارتباط إعلانية أو تحليلية.',
});

export function PrivacyPage() {
  const { lang } = useI18n();
  const p = (lang === 'ar' ? AR : EN)(env.organiserName);
  const contact: ReactNode = env.contactEmail
    ? <a href={`mailto:${env.contactEmail}`} dir="ltr" className="text-brand-700 underline">{env.contactEmail}</a>
    : p.contactFallback;
  return (
    <Container className="max-w-3xl">
      <Card className="prose-sm space-y-5 text-slate-700 [&_h2]:mt-6 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-navy-900 [&_li]:ms-5 [&_li]:list-disc">
        <h1 className="text-2xl font-bold text-navy-900 sm:text-3xl">{p.title}</h1>
        <p className="text-sm text-slate-500">{p.meta}</p>
        <p>{p.intro}</p>
        {p.sections.map((s) => (
          <section key={s.heading} className="space-y-3">
            <h2>{s.heading}</h2>
            {s.items && <ul>{s.items.map((i) => <li key={i}>{i}</li>)}</ul>}
            {s.paragraphs?.map((x) => <p key={x}>{x}</p>)}
          </section>
        ))}
        <p>{p.contactBefore} {contact}.</p>
        <h2>{p.storageHeading}</h2>
        <p>{p.storage}</p>
      </Card>
    </Container>
  );
}
