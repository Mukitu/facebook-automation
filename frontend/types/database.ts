export type Plan = "free" | "pro" | "business";
export type SubscriptionStatus = "active" | "past_due" | "cancelled" | "trialing";
export type ProductStatus = "active" | "draft" | "archived";
export type PostStatus = "pending" | "published" | "failed" | "cancelled";
export type PostRecurrence = "one_time" | "daily" | "weekly" | "monthly";
export type Direction = "inbound" | "outbound";
export type Source = "message" | "comment";

export interface Profile {
  id: string;
  full_name: string | null;
  email: string | null;
  avatar_url: string | null;
  company: string | null;
  phone: string | null;
  timezone: string;
  created_at: string;
  updated_at: string;
}

export interface Subscription {
  id: string;
  user_id: string;
  plan: Plan;
  status: SubscriptionStatus;
  current_period_start: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  payment_provider: string | null;
  provider_customer_id: string | null;
  provider_sub_id: string | null;
  period_start: string | null;
  period_end: string | null;
  cancel_at: string | null;
  trial_ends_at: string | null;
  features: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface FacebookPage {
  id: string;
  user_id: string;
  page_id: string;
  page_name: string;
  page_avatar: string | null;
  page_access_token: string | null;
  webhook_verified: boolean;
  ai_enabled: boolean;
  auto_reply_comments: boolean;
  auto_reply_messages: boolean;
  connected_at: string;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  user_id: string;
  name: string;
  sku: string | null;
  price: number;
  currency: string;
  stock: number;
  description: string | null;
  image_url: string | null;
  status: ProductStatus;
  metadata: Record<string, unknown>;
  category: string | null;
  tags: string[];
  compare_at_price: number | null;
  weight: number | null;
  barcode: string | null;
  low_stock_threshold: number;
  created_at: string;
  updated_at: string;
}

export interface Faq {
  id: string;
  user_id: string;
  question: string;
  answer: string;
  category: string | null;
  is_active: boolean;
  sort_order: number;
  tags: string[];
  priority: number;
  created_at: string;
  updated_at: string;
}

export interface Knowledge {
  id: string;
  user_id: string;
  title: string;
  content: string;
  source: string;
  tags: string[];
  is_active: boolean;
  category: string;
  priority: number;
  created_at: string;
  updated_at: string;
}

export interface ScheduledPost {
  id: string;
  user_id: string;
  page_id: string | null;
  title: string | null;
  content: string;
  media_urls: string[];
  scheduled_at: string;
  status: PostStatus;
  error_message: string | null;
  published_at: string | null;
  recurrence: PostRecurrence;
  recurrence_days: number[];
  recurrence_end: string | null;
  is_paused: boolean;
  is_draft: boolean;
  retry_count: number;
  max_retries: number;
  next_run_at: string | null;
  last_run_at: string | null;
  last_error: string | null;
  timezone: string;
  created_at: string;
  updated_at: string;
}

export interface PostPublishLog {
  id: string;
  user_id: string;
  post_id: string | null;
  page_id: string | null;
  status: string;
  error: string | null;
  response: Record<string, unknown>;
  published_at: string;
}

export interface Message {
  id: string;
  user_id: string;
  page_id: string | null;
  sender_id: string | null;
  sender_name: string | null;
  direction: Direction;
  content: string;
  is_ai_generated: boolean;
  status: string;
  created_at: string;
}

export interface Comment {
  id: string;
  user_id: string;
  page_id: string | null;
  post_id: string | null;
  comment_id: string | null;
  author_name: string | null;
  author_id: string | null;
  content: string;
  is_ai_replied: boolean;
  status: string;
  created_at: string;
}

export interface ReplyLog {
  id: string;
  user_id: string;
  page_id: string | null;
  source: Source;
  source_id: string | null;
  ai_model: string | null;
  prompt: string | null;
  reply: string;
  tokens_used: number;
  latency_ms: number;
  status: string;
  error: string | null;
  created_at: string;
}

export interface AnalyticsDaily {
  id: string;
  user_id: string;
  day: string;
  messages: number;
  comments: number;
  ai_replies: number;
  handoffs: number;
  orders: number;
  revenue: number;
  latency_ms: number;
}

export interface AnalyticsEntry {
  id: string;
  user_id: string;
  metric: string;
  value: number;
  dimensions: Record<string, unknown>;
  recorded_at: string;
  created_at: string;
}

export interface ActivityLog {
  id: string;
  user_id: string;
  action: string;
  entity: string | null;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  ip_address: string | null;
  created_at: string;
}

export interface BillingEvent {
  id: string;
  user_id: string;
  type: string;
  plan: string | null;
  amount: number;
  currency: string;
  invoice_id: string | null;
  metadata: Record<string, unknown>;
  occurred_at: string;
}

export interface Pagination {
  page: number;
  pageSize: number;
}

export interface Paginated<T> {
  data: T[];
  count: number;
  page: number;
  pageSize: number;
}
