export const TABLES = [
  "events",
  "participants",
  "registrations",
  "attendance",
  "announcements",
] as const;

export type TableName = (typeof TABLES)[number];

export const PRIMARY_KEYS: Record<TableName, string> = {
  events: "event_id",
  participants: "participant_id",
  registrations: "registration_id",
  attendance: "attendance_id",
  announcements: "announcement_id",
};

export const TABLE_LABELS: Record<TableName, string> = {
  events: "Events",
  participants: "Participants",
  registrations: "Registrations",
  attendance: "Attendance",
  announcements: "Announcements",
};

export const REGISTRATION_STATUSES = [
  "confirmed",
  "waitlisted",
  "cancelled",
] as const;

export type RegistrationStatus = (typeof REGISTRATION_STATUSES)[number];

export type EventRow = {
  event_id: string;
  title: string;
  date: string;
  location: string;
  description: string;
  capacity: number;
  created_at: string;
};

export type Participant = {
  participant_id: string;
  name: string;
  email: string;
  created_at: string;
};

export type Registration = {
  registration_id: string;
  event_id: string;
  participant_id: string;
  pass_code: string;
  status: RegistrationStatus | string;
  notes: string;
  registered_at: string;
};

export type AttendanceRow = {
  attendance_id: string;
  registration_id: string;
  time_in: string;
};

export type Announcement = {
  announcement_id: string;
  event_id: string;
  message: string;
  created_at: string;
};

export type Confirmation = {
  registration_id: string;
  pass_code: string;
  status: string;
  event_title: string;
  event_date: string;
  event_location: string;
  participant_name: string;
  participant_email: string;
  message: string;
};

export type EmailMeta = {
  to: string;
  subject: string;
  status: string;
  note?: string;
  preview_url?: string;
};

export type RegisterResult = {
  registration_id: string;
  pass_code: string;
  status: string;
  confirmation: Confirmation;
  email?: EmailMeta;
  checkin_url?: string;
};

export type CheckInResult = AttendanceRow & {
  already_checked_in?: boolean;
  pass_code?: string;
  participant_name?: string;
  event_title?: string;
  event_date?: string;
  event_location?: string;
  message?: string;
};

export type PassData = {
  registration_id: string;
  pass_code: string;
  participant_name: string;
  participant_email: string;
  event_title: string;
  event_date: string;
  event_location: string;
  status: string;
  checked_in_at?: string | null;
};

export type RegisterRequest = {
  operation: "register";
  event_id: string;
  participant_id: string;
  participant_name: string;
  participant_email: string;
  event_title: string;
  event_date: string;
  event_location: string;
  notes?: string;
  app_url?: string;
};

export type CheckInRequest = {
  operation: "checkin";
  registration_id: string;
  pass_code?: string;
  participant_name?: string;
  participant_email?: string;
  event_title?: string;
  event_date?: string;
  event_location?: string;
};
