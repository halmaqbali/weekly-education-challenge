-- Bilingual content (English and Arabic).
-- English stays required; Arabic is optional and the app falls back to
-- English where an Arabic translation is missing. Safe to run more than once.

alter table public.question_versions
  add column if not exists question_text_ar text
    check (question_text_ar is null or char_length(btrim(question_text_ar)) between 5 and 1000),
  add column if not exists explanation_ar text
    check (explanation_ar is null or char_length(btrim(explanation_ar)) between 5 and 2000);

alter table public.question_options
  add column if not exists option_text_ar text
    check (option_text_ar is null or char_length(btrim(option_text_ar)) between 1 and 500);

alter table public.weekly_quizzes
  add column if not exists title_ar text
    check (title_ar is null or char_length(btrim(title_ar)) between 3 and 200),
  add column if not exists topic_ar text
    check (topic_ar is null or char_length(btrim(topic_ar)) between 2 and 120),
  add column if not exists description_ar text
    check (description_ar is null or char_length(description_ar) <= 2000);

alter table public.categories
  add column if not exists name_ar text
    check (name_ar is null or char_length(btrim(name_ar)) between 2 and 80);
