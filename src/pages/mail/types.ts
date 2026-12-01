export interface MailRecipient {
  name?: string;
  email: string;
}

export interface MailAttachment {
  id: number;
  filename: string;
  content_type: string;
  file_size: number;
  sha256: string;
  is_inline: boolean;
  download_url: string;
  preview_url?: string;
  can_preview?: boolean;
  created_at: string;
}

export interface MailDeliveryLog {
  id: number;
  message: number | null;
  mailbox: number | null;
  mailbox_email?: string;
  direction: 'outbound' | 'inbound' | 'bounce' | 'automation';
  sender_email: string;
  recipient_email: string;
  subject: string;
  status: string;
  smtp_host: string;
  smtp_code: string;
  smtp_response: string;
  error_message: string;
  retry_count: number;
  max_retries: number;
  next_retry_at: string | null;
  external_queue_id: string;
  created_at: string;
  updated_at: string;
}

export interface MailInternalNote {
  id: number;
  message: number;
  author: number | null;
  author_username: string;
  note: string;
  created_at: string;
}

export interface MailMessageSummary {
  id: number;
  mailbox: number;
  mailbox_email: string;
  mailbox_display_name?: string;
  folder: 'inbox' | 'sent' | 'drafts' | 'snoozed' | 'scheduled' | 'archive' | 'spam' | 'trash';
  custom_folder: number | null;
  direction: 'inbound' | 'outbound' | 'draft' | 'system';
  message_id: string;
  thread_id: string;
  from_name: string;
  from_email: string;
  to_recipients: MailRecipient[];
  subject: string;
  snippet: string;
  is_read: boolean;
  is_starred: boolean;
  is_important: boolean;
  has_attachments: boolean;
  labels: string[];
  delivery_status: string;
  scheduled_for: string | null;
  snoozed_until?: string | null;
  sent_at: string | null;
  received_at: string | null;
  imap_uid?: number | null;
  uid_validity?: number;
  imap_folder?: string;
  assigned_to: number | null;
  assigned_to_username?: string;
  conversation_status: 'open' | 'in_progress' | 'waiting_customer' | 'resolved';
  priority: 'low' | 'normal' | 'high' | 'urgent';
  follow_up_at: string | null;
  related_enquiry: number | null;
  created_at: string;
}

export interface MailMessageDetail extends MailMessageSummary {
  in_reply_to: string;
  references_header: string;
  reply_to_email: string;
  cc_recipients: MailRecipient[];
  bcc_recipients: MailRecipient[];
  body_text: string;
  body_html: string;
  raw_headers: Record<string, string>;
  spam_score: number;
  auth_results: {
    spf?: string;
    dkim?: string;
    dmarc?: string;
    raw?: string;
  };
  attachments: MailAttachment[];
  internal_notes: MailInternalNote[];
  thread_messages: MailMessageSummary[];
  delivery_logs: MailDeliveryLog[];
  updated_at: string;
}

export interface MailboxAccount {
  id: number;
  email: string;
  local_part: string;
  domain: string;
  display_name: string;
  description?: string;
  mailbox_type: 'primary' | 'department' | 'noreply' | 'alias_only';
  has_password: boolean;
  quota_mb: number;
  used_bytes: number;
  server_usage_bytes?: number | null;
  total_messages_server?: number | null;
  server_provisioned?: boolean;
  used_mb: number;
  available_mb?: number;
  usage_percent?: number;
  message_count?: number;
  is_active: boolean;
  is_default_sender: boolean;
  aliases: string[];
  forward_to: string[];
  keep_local_copy_on_forward: boolean;
  signature_html: string;
  signature_text: string;
  auto_reply_enabled: boolean;
  auto_reply_subject: string;
  auto_reply_body: string;
  auto_reply_start: string | null;
  auto_reply_end: string | null;
  imap_sync_enabled: boolean;
  last_imap_sync_at: string | null;
  last_imap_uid: number;
  uid_validity?: number;
  last_imap_error: string;
  unread_count: number;
  created_at: string;
  updated_at: string;
}

export interface MailboxAccess {
  id: number;
  user: number;
  username: string;
  user_email: string;
  mailbox: number;
  mailbox_email: string;
  can_read: boolean;
  can_send: boolean;
  can_manage: boolean;
  is_default: boolean;
  created_at: string;
}

export interface MailFolder {
  id: number;
  mailbox: number;
  name: string;
  slug: string;
  color: string;
  sort_order: number;
  message_count: number;
}

export interface MailContact {
  id: number;
  name: string;
  email: string;
  company: string;
  phone: string;
  group: 'lead' | 'client' | 'partner' | 'vendor' | 'team' | 'general';
  product_interest: string;
  source: string;
  location: string;
  tags: string[];
  notes: string;
  consent_status: 'not_set' | 'opted_in' | 'unsubscribed' | 'bounced';
  consent_source: string;
  consent_timestamp: string | null;
  assigned_to: number | null;
  assigned_to_username?: string;
  source_enquiry: number | null;
  last_contacted_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface MailCampaign {
  id: number;
  name: string;
  objective: string;
  sender_mailbox: number;
  sender_email: string;
  reply_to_email: string;
  template: number | null;
  subject: string;
  body_text: string;
  body_html: string;
  segment_filters: {
    group?: string;
    product_interest?: string;
    location?: string;
    tag?: string;
  };
  status: 'draft' | 'pending_approval' | 'approved' | 'scheduled' | 'sending' | 'completed' | 'cancelled';
  scheduled_for: string | null;
  end_at: string | null;
  throttle_per_minute: number;
  enable_open_tracking: boolean;
  enable_click_tracking: boolean;
  selected_count: number;
  queued_count: number;
  accepted_count: number;
  bounced_count: number;
  failed_count: number;
  unsubscribe_count: number;
  click_count: number;
  open_count_estimate: number;
  created_by_username?: string;
  approved_by_username?: string;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface KMToMailSnippets {
  product_pitches: Array<{ id: number; product: string; title: string; summary: string }>;
  approved_pricing: Array<{
    id: number;
    product: string;
    product_slug: string;
    plan_name: string;
    price_display: string;
    billing_period: string;
    setup_fee_display: string;
    summary_snippet: string;
  }>;
  approved_faqs: Array<{ id: number; product: string; question: string; answer: string }>;
}

export interface MailSuppression {
  id: number;
  email: string;
  reason: 'hard_bounce' | 'soft_bounce_limit' | 'complaint' | 'unsubscribe' | 'manual_block';
  diagnostic_code: string;
  bounce_count: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface DnsCheckItem {
  key: string;
  label: string;
  expected: string;
  actual: string[];
  passed: boolean;
  status: 'pass' | 'fail' | 'warning' | 'unreachable';
  recommendation: string;
}

export interface MailDomainConfig {
  id: number;
  domain: string;
  mail_host: string;
  vps_ip: string;
  smtp_host: string;
  smtp_port: number;
  smtp_use_tls: boolean;
  smtp_use_ssl: boolean;
  smtp_username: string;
  has_smtp_password: boolean;
  smtp_mode: 'self_hosted' | 'local_postfix' | 'external_relay';
  imap_host: string;
  imap_port: number;
  imap_use_ssl: boolean;
  inbound_webhook_secret: string;
  dkim_selector: string;
  dkim_public_key: string;
  dkim_private_key_path: string;
  spf_expected: string;
  dmarc_expected: string;
  dns_verification_cache: {
    checked_at?: string;
    all_passed?: boolean;
    checks?: DnsCheckItem[];
  };
  last_dns_checked_at: string | null;
  auto_ack_enquiry_enabled: boolean;
  enquiry_ack_template_key: string;
  enquiry_notify_template_key: string;
  enquiry_notify_recipients: string;
  retention_trash_days: number;
  retention_spam_days: number;
  max_attachment_mb: number;
  block_remote_images_by_default: boolean;
  updated_at: string;
}

export interface MailDashboardData {
  mailboxes_count: number;
  active_mailboxes: number;
  contacts_count: number;
  suppressed_count: number;
  folder_counts: {
    all_inboxes?: number;
    all_inboxes_unread?: number;
    inbox: number;
    inbox_unread: number;
    assigned_to_me: number;
    starred: number;
    snoozed?: number;
    important: number;
    sent: number;
    drafts: number;
    scheduled: number;
    archive: number;
    spam: number;
    trash: number;
  };
  correspondents?: Array<{ email: string; name: string }>;
  metrics_24h: {
    sent: number;
    received: number;
  };
  metrics_7d: {
    sent_or_accepted: number;
    received: number;
    bounced: number;
    failed_or_deferred: number;
  };
  domain_health: {
    domain: string;
    mail_host: string;
    smtp_mode: string;
    last_dns_checked_at: string | null;
    dns_all_passed: boolean;
    dns_checks: DnsCheckItem[];
  };
  recent_logs: MailDeliveryLog[];
}

export interface PaginatedMailMessages {
  results: MailMessageSummary[];
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  has_next: boolean;
  has_prev: boolean;
}

export interface EmailTemplateRecord {
  id: number;
  name: string;
  template_key: string;
  template_type: string;
  template_type_display: string;
  subject: string;
  body_text: string;
  body_html: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}
