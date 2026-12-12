# Database architecture

All objects are created by `supabase/migrations/`. Every table has Row Level Security enabled. Client roles (`anon`, `authenticated`) only have `SELECT` on tables; all writes go through `SECURITY DEFINER` functions with `search_path = ''` that validate input and check permissions.

## Tables

| Table | Purpose | Key constraints |
| --- | --- | --- |
| `profiles` | Participant name, privacy consent (timestamp and version), optional notification consent | PK = `auth.users.id`, cascade delete |
| `user_roles` | Administrator role assignments | PK (`user_id`, `role`); no client write access |
| `categories` | Question categories | unique `slug`, unique `name` |
| `questions` | Bank entry: code, category, topic, difficulty, status, current version | unique `code` (`Q-0001`…) |
| `question_versions` | Immutable wording, explanation, reference URL per version | unique (`question_id`, `version`); update blocked by trigger |
| `question_options` | Four options per version | unique (`question_version_id`, `position`), position 1–4 |
| `question_answer_keys` | Correct option per version | composite FK guarantees the option belongs to the same version; admin-only |
| `weekly_quizzes` | Week number, title, topic, open/close times, status, `results_published_at` (null = results hidden from participants) | unique `week_number`, `closes_at > opens_at` |
| `weekly_quiz_questions` | The five question versions in a quiz | unique (`quiz_id`, `position`) with position 1–5, unique (`quiz_id`, `question_id`) |
| `quiz_attempts` | One per participant per quiz: randomised order, status, score | **unique (`quiz_id`, `user_id`)**, consistency check on status/score |
| `participant_answers` | Selected option per question and correctness after grading | unique (`attempt_id`, `quiz_question_id`) |
| `achievements` | Badge definitions (rule + threshold) | unique `code` |
| `participant_achievements` | Badges earned | PK (`user_id`, `achievement_id`) |
| `audit_logs` | Who did what and when (admin actions, submissions, exports, deletions) | admin-only read |
| `app_settings` | Timezone, sample start date, policy version | admin-only read |
| `private.rate_limits` | Fixed-window counters per user and action | not exposed through the API |

```
categories ─< questions ─< question_versions ─< question_options
                   │              │                   ▲
                   │              └── question_answer_keys (1:1, admin only)
                   │              ▲
weekly_quizzes ─< weekly_quiz_questions (5 per quiz, pinned to a version)
      │                    ▲
      └─< quiz_attempts ─< participant_answers
               │
profiles ──────┘──< participant_achievements >── achievements
user_roles (admin)          audit_logs          app_settings
```

## Versioning

Editing a question's text, options, correct answer, explanation or reference creates a new row in `question_versions`. Quizzes reference a specific version, so published and closed quizzes, attempts, answers and reports never change. Draft quizzes are moved to the newest version automatically. Version, option and key rows cannot be updated (trigger), only added.

## Row Level Security summary

| Data | Anonymous | Participant | Administrator |
| --- | --- | --- | --- |
| Non-draft quizzes, categories, badge definitions | read | read | read all |
| Own profile, attempts, badges | – | read own | read all |
| Question bank, quiz composition, answer keys, individual answers | – | none (served via functions) | read |
| Audit log, settings | – | – | read |
| Any write | – | via functions only | via admin functions only |

## Main functions

Participant: `get_quiz_overview`, `start_attempt`, `get_attempt`, `save_answer`, `submit_attempt`, `get_my_dashboard`, `update_my_profile`, `export_my_data`.

Administrator (each starts with `private.require_admin()`): `admin_save_question`, `admin_set_question_status`, `admin_list_questions`, `admin_get_question`, `admin_import_questions`, `admin_export_questions`, `admin_save_quiz`, `admin_set_quiz_questions`, `admin_auto_select_questions`, `admin_publish_quiz`, `admin_close_quiz`, `admin_unpublish_quiz`, `admin_delete_quiz`, `admin_list_quizzes`, `admin_get_quiz`, `admin_get_overview`, `admin_list_participants`, `admin_participant_history`, `admin_report`, `admin_grant_admin`, `admin_revoke_admin`, `admin_list_admins`, `admin_list_audit_logs`, `admin_get_settings`, `admin_reschedule_sample_quizzes`.

Scheduler: `refresh_quiz_statuses` (pg_cron). Service role only: `notification_recipients`.

## Automatic question selection

`admin_auto_select_questions` ranks active questions in tiers: (1) matches topic/category and difficulty and was not used within N weeks (default 4) of this quiz, (2) matches the subject with any difficulty, (3) anything not recently used, (4) anything active. Within a tier, questions used least often and longest ago come first, with random tie-breaking. The admin sees a note when it had to relax the filters.

## Rate limits (database)

| Action | Limit |
| --- | --- |
| `save_answer` | 120 per minute per user |
| `submit_attempt` | 20 per minute per user |
| `start_attempt` | 30 per hour per user |
| `update_my_profile` | 20 per hour per user |

Email sending is limited separately by Supabase Auth (see SUPABASE_SETUP.md).
