create extension if not exists "pgcrypto";

create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  gst_number text not null,
  phone text not null,
  company_code varchar(10) not null unique,
  office_lat double precision,
  office_lng double precision,
  attendance_radius_meters integer not null default 200,
  google_drive_folder_url text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'suspended', 'rejected')),
  verification_status text not null default 'pending' check (verification_status in ('pending', 'under_review', 'verified', 'rejected')),
  verification_notes text,
  verified_at timestamptz,
  verified_by uuid,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  name text not null,
  email text not null,
  phone text not null,
  department text not null,
  role text not null default 'employee' check (role in ('admin', 'hr', 'employee')),
  profile_photo_url text,
  id_proof_url text,
  daily_report_drive_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default timezone('utc', now())
);

alter table public.companies add column if not exists attendance_radius_meters integer not null default 200;
alter table public.companies add column if not exists google_drive_folder_url text;
alter table public.companies add column if not exists status text not null default 'pending';
alter table public.companies add column if not exists verification_status text not null default 'pending';
alter table public.companies add column if not exists verification_notes text;
alter table public.companies add column if not exists verified_at timestamptz;
alter table public.companies add column if not exists verified_by uuid;
alter table public.users add column if not exists daily_report_drive_url text;

update public.companies
set status = 'approved'
where status is null;

create table if not exists public.assets (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  asset_tag text not null,
  name text not null,
  category text not null,
  serial_number text,
  status text not null default 'available' check (status in ('available', 'assigned', 'repair', 'retired')),
  assigned_to uuid references public.users (id) on delete set null,
  assigned_at timestamptz,
  notes text,
  created_at timestamptz not null default timezone('utc', now()),
  unique (company_id, asset_tag)
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies (id) on delete cascade,
  recipient_user_id uuid not null references auth.users (id) on delete cascade,
  sender_user_id uuid references auth.users (id) on delete set null,
  title text not null,
  body text not null,
  channel text not null default 'in_app' check (channel in ('in_app', 'email')),
  kind text not null default 'system',
  read_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.notification_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email_enabled boolean not null default true,
  in_app_enabled boolean not null default true,
  attendance_alerts boolean not null default true,
  hr_alerts boolean not null default true,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.google_workspace_integrations (
  company_id uuid primary key references public.companies (id) on delete cascade,
  workspace_domain text,
  drive_sync_enabled boolean not null default false,
  report_folder_id text,
  report_template_file_id text,
  service_account_email text,
  sync_status text not null default 'not_connected' check (sync_status in ('not_connected', 'pending', 'connected', 'error')),
  last_sync_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.daily_report_sync_logs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  report_date date not null,
  sync_status text not null default 'pending' check (sync_status in ('pending', 'synced', 'failed')),
  external_file_id text,
  external_modified_at timestamptz,
  message text,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.platform_super_admins (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  name text not null,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.company_verification_documents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  document_type text not null,
  file_url text not null,
  uploaded_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  date date not null,
  check_in_time time,
  check_out_time time,
  location_lat double precision,
  location_lng double precision,
  face_verified boolean not null default false,
  status text not null default 'present' check (status in ('present', 'absent', 'late')),
  created_at timestamptz not null default timezone('utc', now()),
  unique (user_id, date)
);

create table if not exists public.leaves (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  type text not null,
  from_date date not null,
  to_date date not null,
  days integer not null,
  reason text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.salary_slips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  month integer not null check (month between 1 and 12),
  year integer not null,
  basic numeric(12,2) not null default 0,
  hra numeric(12,2) not null default 0,
  bonus numeric(12,2) not null default 0,
  tds numeric(12,2) not null default 0,
  net numeric(12,2) not null default 0,
  slip_file_url text,
  uploaded_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.broadcasts (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.users (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  to_group text not null,
  subject text not null,
  body text not null,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.daily_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  date date not null,
  tasks text not null,
  hours numeric(5,2) not null,
  mood text not null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (user_id, date)
);

create table if not exists public.daily_report_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  date date not null,
  drive_link text,
  drive_link_opened_at timestamptz,
  submitted_at timestamptz not null default timezone('utc', now()),
  unique (user_id, date)
);

alter table public.daily_report_submissions add column if not exists drive_link_opened_at timestamptz;

create table if not exists public.channels (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies (id) on delete cascade,
  name text not null,
  description text,
  type text not null default 'public' check (type in ('public', 'private', 'direct')),
  created_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (company_id, name, type)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels (id) on delete cascade,
  company_id uuid not null references public.companies (id) on delete cascade,
  sender_id uuid not null references public.users (id) on delete cascade,
  content text,
  file_url text,
  file_type text,
  reply_to uuid references public.messages (id) on delete set null,
  edited_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  check (content is not null or file_url is not null)
);

create table if not exists public.channel_members (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  last_read_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  unique (channel_id, user_id)
);

create table if not exists public.message_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (message_id, user_id, emoji)
);

alter table public.messages add column if not exists is_pinned boolean not null default false;
alter table public.messages add column if not exists read_at timestamptz;
alter table public.messages add column if not exists file_name text;
alter table public.messages add column if not exists file_size bigint;
alter table public.channels add column if not exists icon text;

create table if not exists public.meetings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  channel_id uuid references public.channels(id) on delete set null,
  title text not null,
  scheduled_at timestamptz not null,
  duration_minutes int not null default 60,
  created_by uuid references public.users(id) on delete set null,
  jitsi_room text,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.meeting_participants (
  id uuid primary key default gen_random_uuid(),
  meeting_id uuid not null references public.meetings(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  status text not null default 'invited'
    check (status in ('invited','accepted','declined')),
  created_at timestamptz not null default timezone('utc', now()),
  unique(meeting_id, user_id)
);

create index if not exists idx_users_company_id on public.users (company_id);
create index if not exists idx_attendance_company_date on public.attendance (company_id, date);
create index if not exists idx_leaves_company_status on public.leaves (company_id, status);
create index if not exists idx_broadcasts_company_created on public.broadcasts (company_id, created_at desc);
create index if not exists idx_reports_company_date on public.daily_reports (company_id, date);
create index if not exists idx_report_submissions_company_date on public.daily_report_submissions (company_id, date);
create index if not exists idx_salary_company_period on public.salary_slips (company_id, year, month);
create index if not exists idx_company_verification_company_id on public.company_verification_documents (company_id);
create index if not exists idx_assets_company_status on public.assets (company_id, status);
create index if not exists idx_notifications_recipient_created on public.notifications (recipient_user_id, created_at desc);
create index if not exists idx_sync_logs_company_date on public.daily_report_sync_logs (company_id, report_date desc);
create index if not exists idx_channels_company_type on public.channels (company_id, type, created_at desc);
create index if not exists idx_messages_channel_created on public.messages (channel_id, created_at);
create index if not exists idx_messages_company_created on public.messages (company_id, created_at desc);
create index if not exists idx_channel_members_user_id on public.channel_members (user_id, channel_id);
create index if not exists idx_reactions_message_id on public.message_reactions (message_id);
create index if not exists idx_messages_read_at on public.messages (channel_id, read_at);
create index if not exists idx_meetings_company_scheduled on public.meetings (company_id, scheduled_at desc);
create index if not exists idx_meeting_participants_user_id on public.meeting_participants (user_id, meeting_id);

alter table public.companies enable row level security;
alter table public.users enable row level security;
alter table public.attendance enable row level security;
alter table public.leaves enable row level security;
alter table public.salary_slips enable row level security;
alter table public.broadcasts enable row level security;
alter table public.daily_reports enable row level security;
alter table public.daily_report_submissions enable row level security;
alter table public.platform_super_admins enable row level security;
alter table public.company_verification_documents enable row level security;
alter table public.assets enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.google_workspace_integrations enable row level security;
alter table public.daily_report_sync_logs enable row level security;
alter table public.channels enable row level security;
alter table public.messages enable row level security;
alter table public.channel_members enable row level security;
alter table public.message_reactions enable row level security;
alter table public.meetings enable row level security;
alter table public.meeting_participants enable row level security;

-- Columns the app writes that older versions of this file left out.
alter table public.daily_report_submissions add column if not exists tasks text;

-- Tables only. Access rules, registration and file privacy are in
-- supabase/migrations/*_lock_down_access.sql. Run that file straight after this one:
-- until it runs, row level security blocks all access.
insert into storage.buckets (id, name, public) values
  ('profile-photos', 'profile-photos', false),
  ('id-proofs', 'id-proofs', false),
  ('salary-slips', 'salary-slips', false),
  ('company-verification', 'company-verification', false)
on conflict (id) do update set public = false;
