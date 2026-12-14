export interface KMCollection {
  id: number;
  name: string;
  slug: string;
  description: string;
  icon: string;
  parent: number | null;
  parent_name?: string;
  display_order: number;
  is_system: boolean;
  visibility: 'company_wide' | 'team_only' | 'restricted' | 'private';
  articles_count: number;
  children_count: number;
  created_at: string;
  updated_at: string;
}

export type KMRecordType =
  | 'product_overview'
  | 'comparison'
  | 'playbook'
  | 'objection'
  | 'faq'
  | 'use_case'
  | 'offer'
  | 'brand_guideline'
  | 'competitor'
  | 'marketing_copy'
  | 'article'
  | 'tech_doc'
  | 'architecture'
  | 'api_ref'
  | 'db_model'
  | 'infrastructure'
  | 'deployment'
  | 'sop'
  | 'troubleshooting'
  | 'incident'
  | 'decision'
  | 'project'
  | 'config'
  | 'glossary';

export type KMProductSlug =
  | 'cardflow'
  | 'vidyaflow'
  | 'printflow'
  | 'eazeflow'
  | 'web_services'
  | 'infrastructure'
  | 'corporate';

export type KMArticleStatus = 'draft' | 'in_review' | 'published' | 'archived';

export interface KMRevision {
  id: number;
  article: number;
  version: number;
  title: string;
  summary: string;
  content: string;
  metadata: Record<string, unknown>;
  created_by: number | null;
  created_by_username?: string;
  change_summary: string;
  created_at: string;
}

export interface KMRelationship {
  id: number;
  source_article: number;
  target_article: number;
  source_article_title?: string;
  source_slug?: string;
  target_article_title?: string;
  target_record_type?: string;
  target_product_slug?: string;
  target_slug?: string;
  target_status?: string;
  relationship_type:
    | 'relates_to'
    | 'implements'
    | 'documents'
    | 'depends_on'
    | 'troubleshoots'
    | 'decided_by'
    | 'deployed_by';
  notes: string;
  created_at: string;
}

export interface KMDocument {
  id: number;
  title: string;
  file: string;
  file_type: string;
  mime_type: string;
  file_size: number;
  product_slug?: string;
  approval_status?: string;
  version_label?: string;
  article: number | null;
  article_title?: string;
  collection: number | null;
  collection_name?: string;
  uploaded_by: number | null;
  uploaded_by_username?: string;
  visibility: 'company_wide' | 'team_only' | 'restricted';
  extracted_text?: string;
  created_at: string;
  updated_at: string;
}

export interface KMArticle {
  id: number;
  title: string;
  slug: string;
  summary: string;
  collection: number | null;
  collection_name?: string;
  record_type: KMRecordType;
  record_type_display: string;
  product_slug: KMProductSlug | '';
  product_slug_display?: string;
  status: KMArticleStatus;
  visibility: 'company_wide' | 'team_only' | 'restricted' | 'private';
  version: number;
  word_count: number;
  is_verified: boolean;
  is_stale?: boolean;
  is_pinned: boolean;
  view_count: number;
  owner: number | null;
  owner_username?: string;
  author: number | null;
  author_username?: string;
  tags: string[];
  metadata: Record<string, unknown>;
  draft_content?: string;
  published_content?: string;
  revisions?: KMRevision[];
  outgoing_relationships?: KMRelationship[];
  incoming_relationships?: KMRelationship[];
  attachments?: KMDocument[];
  reviewer?: number | null;
  reviewer_username?: string;
  verified_at?: string | null;
  verified_by?: number | null;
  verified_by_username?: string;
  last_reviewed_at?: string | null;
  next_review_at?: string | null;
  is_favorited?: boolean;
  created_at: string;
  updated_at: string;
}

export interface KMDashboardData {
  total_articles: number;
  published_count: number;
  draft_count: number;
  in_review_count: number;
  verified_count: number;
  needs_attention_count: number;
  products_covered?: number;
  total_chunks_indexed?: number;
  last_indexed_at?: string | null;
  open_gaps_count?: number;
  predefined_qas_count?: number;
  answer_templates_count?: number;
  open_conflicts_count?: number;
  total_conversations?: number;
  total_questions?: number;
  low_confidence_count?: number;
  escalations_count?: number;
  helpful_feedback_count?: number;
  not_helpful_feedback_count?: number;
  top_questions?: Array<{ content: string; product_context: string; count: number }>;
  failed_retrievals?: Array<{ id: number; question: string; product_context: string; reason: string; occurrence_count: number }>;
  top_sources?: Array<{ source_label: string; count: number }>;
  top_objections?: Array<{ resolved_product: string; count: number }>;
  by_record_type: Array<{ record_type: string; count: number }>;
  by_product: Array<{ product_slug: string; count: number }>;
  recently_updated: KMArticle[];
  continue_reading: KMArticle[];
  needs_attention: KMArticle[];
}

export interface KMSearchResponse {
  query: string;
  total: number;
  results: KMArticle[];
}

export type KMProductContextKey =
  | 'all'
  | 'cardflow'
  | 'vidyaflow'
  | 'printflow'
  | 'eazeflow'
  | 'web_services'
  | 'corporate';

export interface KMChatCitation {
  source_type: string;
  source_id: number;
  title: string;
  source_label: string;
  product_slug: string;
  fact_status: 'confirmed' | 'planned' | 'historical' | 'unverified';
  version: number;
  verified_at: string | null;
}

export interface KMConversationMessage {
  id: number;
  conversation: number;
  role: 'user' | 'assistant' | 'system';
  content: string;
  product_context: KMProductContextKey;
  resolved_product: string;
  sources: KMChatCitation[];
  suggested_followups: string[];
  model_used: string;
  token_usage: number;
  confidence_status: 'verified' | 'partial' | 'unverified' | 'no_match';
  intent?: string;
  confidence_score?: number;
  template_used?: string;
  escalated?: boolean;
  user_feedback?: { rating: 'helpful' | 'not_helpful'; comment: string } | null;
  created_at: string;
}

export interface KMConversation {
  id: number;
  title: string;
  product_context: KMProductContextKey;
  product_display: string;
  active_topic_product: string;
  language?: string;
  is_pinned: boolean;
  is_archived: boolean;
  message_count: number;
  last_message_preview: string;
  conversation_summary?: string;
  messages?: KMConversationMessage[];
  created_at: string;
  updated_at: string;
}

export interface KMSuggestedPrompt {
  product_slug: string;
  category: string;
  question: string;
}

export interface KMAIConfig {
  id: number;
  provider: 'rag_synthesizer' | 'gemini' | 'openai' | 'anthropic' | 'ollama';
  model_name: string;
  api_endpoint: string;
  has_api_key: boolean;
  temperature: number;
  max_tokens: number;
  timeout_seconds: number;
  enable_streaming: boolean;
  confidence_threshold?: number;
  enable_hinglish?: boolean;
  default_language?: string;
  system_instructions: string;
  last_indexed_at: string | null;
  total_chunks_indexed: number;
  total_requests: number;
  total_tokens_used: number;
  last_error: string;
  updated_at: string;
}

export interface KMUnansweredQuery {
  id: number;
  question: string;
  product_context: string;
  user: number | null;
  username?: string;
  reason: 'no_knowledge_match' | 'unverified_only' | 'negative_feedback';
  occurrence_count: number;
  status: 'open' | 'addressed' | 'ignored';
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface KMAnswerTemplate {
  id: number;
  slug: string;
  name: string;
  intent: string;
  intent_display: string;
  description: string;
  structure_markdown: string;
  required_sections: string[];
  forbidden_claims: string[];
  is_active: boolean;
  is_verified: boolean;
  approval_status: string;
}

export interface KMPredefinedQA {
  id: number;
  product_slug: string;
  product_display: string;
  intent: string;
  intent_display: string;
  canonical_question: string;
  alternative_phrasings: string[];
  synonyms: string[];
  language: 'en' | 'hi_en';
  short_answer: string;
  detailed_answer: string;
  template: number | null;
  template_name?: string;
  confidence_requirement: number;
  fact_status: 'available' | 'planned' | 'in_development' | 'historical';
  approval_status: 'draft' | 'in_review' | 'approved' | 'published' | 'archived';
  is_verified: boolean;
  is_active: boolean;
  is_restricted: boolean;
  hit_count: number;
  approved_by_username?: string | null;
  approved_at?: string | null;
  created_at: string;
}

export interface KMConflictRecord {
  id: number;
  title: string;
  product_slug: string;
  product_display: string;
  conflict_type: string;
  conflict_type_display: string;
  field_or_topic: string;
  source_a_label: string;
  source_a_value: string;
  source_a_rank: number;
  source_b_label: string;
  source_b_value: string;
  source_b_rank: number;
  severity: 'high' | 'medium' | 'low';
  status: 'open' | 'resolved' | 'dismissed';
  recommended_truth: string;
  resolution_summary: string;
  detected_by: string;
  resolved_by_username?: string | null;
  resolved_at?: string | null;
  updated_at: string;
}

export interface KMEvaluationReport {
  total_cases: number;
  categories_covered: number;
  passed_cases: number;
  answer_correctness_rate: number;
  retrieval_precision: number;
  retrieval_recall: number;
  citation_correctness_rate: number;
  hallucination_rate: number;
  avg_latency_ms: number;
  p95_latency_ms: number;
}


