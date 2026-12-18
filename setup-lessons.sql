-- مِسمع: بيانات شرح الطالب ومحادثاته.
-- نفّذ هذا الملف يدويًا في Supabase SQL Editor للمشروع المقصود بعد مراجعته.
create extension if not exists pgcrypto;

create table if not exists public.voice_lessons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 240),
  subject text not null default 'أخرى' check (char_length(subject) <= 120),
  transcript text not null check (char_length(transcript) <= 30000),
  study_pack jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.voice_lesson_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  lesson_id uuid not null references public.voice_lessons(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 4000),
  created_at timestamptz not null default now()
);

create index if not exists voice_lessons_user_created_idx
  on public.voice_lessons (user_id, created_at desc);
create index if not exists voice_lessons_user_subject_idx
  on public.voice_lessons (user_id, subject);
create index if not exists voice_messages_lesson_created_idx
  on public.voice_lesson_messages (lesson_id, created_at);
create index if not exists voice_messages_user_created_idx
  on public.voice_lesson_messages (user_id, created_at desc);

alter table public.voice_lessons enable row level security;
alter table public.voice_lesson_messages enable row level security;

drop policy if exists "students manage own voice lessons" on public.voice_lessons;
create policy "students manage own voice lessons"
  on public.voice_lessons for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "students read own voice messages" on public.voice_lesson_messages;
create policy "students read own voice messages"
  on public.voice_lesson_messages for select to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.voice_lessons lesson
      where lesson.id = lesson_id and lesson.user_id = (select auth.uid())
    )
  );

drop policy if exists "students add own voice messages" on public.voice_lesson_messages;
create policy "students add own voice messages"
  on public.voice_lesson_messages for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.voice_lessons lesson
      where lesson.id = lesson_id and lesson.user_id = (select auth.uid())
    )
  );

-- Audio is private. The client creates a short-lived signed URL for transcription,
-- then attempts to delete the object as soon as transcription finishes.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'voice-recordings',
  'voice-recordings',
  false,
  25165824,
  array['audio/ogg', 'audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/wav', 'application/octet-stream']
)
on conflict (id) do update set
  public = false,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "students upload own voice recordings" on storage.objects;
create policy "students upload own voice recordings"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'voice-recordings'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "students read own voice recordings" on storage.objects;
create policy "students read own voice recordings"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'voice-recordings'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "students delete own voice recordings" on storage.objects;
create policy "students delete own voice recordings"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'voice-recordings'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
