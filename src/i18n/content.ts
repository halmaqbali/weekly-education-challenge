import { getLang } from './index';

/** Arabic names for the fixed set of achievement badges (keyed by code). */
const ACHIEVEMENTS_AR: Record<string, { name: string; description: string }> = {
  first_steps: { name: 'الخطوات الأولى', description: 'أكمل أول تحدٍّ أسبوعي لك.' },
  perfect_score: { name: 'الدرجة الكاملة', description: 'أجب عن الأسئلة الخمسة كلها إجابة صحيحة في أسبوع واحد.' },
  streak_3: { name: 'على الطريق', description: 'شارك ثلاثة أسابيع متتالية.' },
  dedicated: { name: 'متعلّم مثابر', description: 'أكمل أربعة تحديات أسبوعية.' },
  points_15: { name: 'باني المعرفة', description: 'اجمع 15 نقطة إجمالًا.' },
  perfect_3: { name: 'خبير', description: 'احصل على الدرجة الكاملة ثلاث مرات.' },
  streak_8: { name: 'لا يتوقف', description: 'شارك ثمانية أسابيع متتالية.' },
};

export function achievementName(code: string, fallback: string): string {
  return getLang() === 'ar' ? (ACHIEVEMENTS_AR[code]?.name ?? fallback) : fallback;
}

export function achievementDescription(code: string, fallback: string): string {
  return getLang() === 'ar' ? (ACHIEVEMENTS_AR[code]?.description ?? fallback) : fallback;
}
