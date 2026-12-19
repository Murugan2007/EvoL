export type AdminItem = { href: string; label: string; sub: string; badge?: "payments" | "makers" | "products" | "projects" };
export type AdminSection = { key: string; label: string; emoji: string; items: AdminItem[] };

export const SECTIONS: AdminSection[] = [
  { key: "learning", label: "Learning", emoji: "📚", items: [
    { href: "/admin/batches", label: "Courses", sub: "Create and edit courses and batches" },
    { href: "/admin/classes", label: "Classes", sub: "Schedule days and join links" },
    { href: "/admin/attendance", label: "Attendance", sub: "Paste the meeting report or tick learners" },
    { href: "/admin/submissions", label: "Projects", sub: "Accept submissions or ask for changes", badge: "projects" },
    { href: "/admin/learners", label: "Learners", sub: "Everyone enrolled, add or fix enrolments" },
  ] },
  { key: "money", label: "Money", emoji: "💳", items: [
    { href: "/admin/payments", label: "Payments", sub: "Approve or reject registrations", badge: "payments" },
    { href: "/admin/coupons", label: "Coupons", sub: "One-time and multi-use discount codes" },
    { href: "/admin/orders", label: "Orders", sub: "Marketplace orders" },
  ] },
  { key: "market", label: "Marketplace", emoji: "🛍️", items: [
    { href: "/admin/makers", label: "Makers", sub: "Approve maker applications", badge: "makers" },
    { href: "/admin/products", label: "Products", sub: "Review products before they go live", badge: "products" },
  ] },
  { key: "certs", label: "Certificates", emoji: "🎓", items: [
    { href: "/admin/certificates", label: "Issue", sub: "Issue, rename or revoke certificates" },
    { href: "/admin/templates", label: "Design", sub: "Certificate designs, per course" },
  ] },
  { key: "app", label: "App", emoji: "📱", items: [
    { href: "/admin/home", label: "Home screen", sub: "Banners and shortcut icons" },
  ] },
];

export const sectionOf = (path: string) => SECTIONS.find((s) => s.items.some((i) => path.startsWith(i.href)));
