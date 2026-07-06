export const SITE = {
  name: "SellMind AI",
  tagline: "AI-Powered Facebook Business Automation",
  description:
    "Automate your Facebook page with AI. Reply to messages, comments and orders 24/7.",
  url: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  twitter: "@sellmindai",
} as const;

export const NAV_LINKS = [
  { label: "Features", href: "/#features" },
  { label: "How it Works", href: "/#how" },
  { label: "Pricing", href: "/#pricing" },
  { label: "FAQ", href: "/#faq" },
  { label: "Contact", href: "/#contact" },
] as const;

export const DASHBOARD_NAV = [
  { label: "Overview", href: "/dashboard", icon: "LayoutDashboard" },
  { label: "Facebook Pages", href: "/dashboard/pages", icon: "Facebook" },
  { label: "Conversations", href: "/dashboard/conversations", icon: "MessageSquare" },
  { label: "Messages", href: "/dashboard/messages", icon: "MessageSquare" },
  { label: "Comments", href: "/dashboard/comments", icon: "MessagesSquare" },
  { label: "Products", href: "/dashboard/products", icon: "Package" },
  { label: "Scheduler", href: "/dashboard/scheduler", icon: "CalendarClock" },
  { label: "FAQ", href: "/dashboard/faq", icon: "HelpCircle" },
  { label: "Knowledge Base", href: "/dashboard/knowledge", icon: "BookOpen" },
  { label: "AI Settings", href: "/dashboard/ai-settings", icon: "Sparkles" },
  { label: "Automation", href: "/dashboard/automation", icon: "Workflow" },
  { label: "Analytics", href: "/dashboard/analytics", icon: "BarChart3" },
  { label: "Subscription", href: "/dashboard/subscription", icon: "Crown" },
  { label: "Billing", href: "/dashboard/billing", icon: "CreditCard" },
  { label: "Profile", href: "/dashboard/profile", icon: "User" },
  { label: "Settings", href: "/dashboard/settings", icon: "Settings" },
] as const;

export const PRICING_PLANS = [
  {
    id: "free",
    name: "Starter",
    price: 0,
    description: "Perfect for testing the product.",
    features: [
      "1 Facebook Page",
      "100 AI replies / month",
      "Basic knowledge base",
      "Email support",
    ],
  },
  {
    id: "pro",
    name: "Growth",
    price: 29,
    popular: true,
    description: "For serious sellers scaling their pages.",
    features: [
      "5 Facebook Pages",
      "5,000 AI replies / month",
      "Full knowledge base & FAQ",
      "Scheduled posts",
      "Priority support",
    ],
  },
  {
    id: "business",
    name: "Business",
    price: 99,
    description: "Built for agencies and large sellers.",
    features: [
      "Unlimited Facebook Pages",
      "Unlimited AI replies",
      "Advanced analytics",
      "Team access",
      "Dedicated support",
    ],
  },
] as const;
