"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell, BookOpen, Building2, CalendarDays, ClipboardCheck, ClipboardList, FileBarChart, FileClock, GraduationCap, Inbox,
  LayoutDashboard, ListChecks, Settings, ShieldCheck, Users, Wallet, UserCheck, Landmark,
} from "lucide-react";
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu,
  SidebarMenuBadge, SidebarMenuButton, SidebarMenuItem, SidebarRail,
} from "@/components/ui/sidebar";

type Item = { href: string; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number };

export function AppSidebar({
  roles,
  counts,
  user,
}: {
  roles: { hr: boolean; ro: boolean; hod: boolean; approver: boolean };
  counts: { approvals: number };
  user: { name: string; designation: string };
}) {
  const pathname = usePathname();
  const isActive = (href: string) => pathname === href || (href !== "/dashboard" && pathname.startsWith(`${href}/`)) || pathname === href;

  const groups: { label: string; items: Item[] }[] = [
    {
      label: "My training",
      items: [
        { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
        { href: "/courses", label: "Course catalogue", icon: BookOpen },
        { href: "/my/applications", label: "My applications", icon: ClipboardList },
        { href: "/my/training", label: "Training history", icon: GraduationCap },
        { href: "/notifications", label: "Notifications", icon: Bell },
      ],
    },
  ];
  const manage: Item[] = [];
  if (roles.approver) manage.push({ href: "/approvals", label: "Approvals", icon: Inbox, badge: counts.approvals });
  if (roles.ro) manage.push({ href: "/team", label: "Team schedule", icon: CalendarDays });
  if (roles.hod) manage.push({ href: "/department", label: "My department", icon: Landmark });
  if (manage.length) groups.push({ label: "Manage", items: manage });
  if (roles.hr) {
    groups.push({
      label: "HR administration",
      items: [
        { href: "/admin/employees", label: "Employees", icon: Users },
        { href: "/admin/organisation", label: "Departments and roles", icon: Building2 },
        { href: "/admin/courses", label: "Courses", icon: ListChecks },
        { href: "/admin/applications", label: "All applications", icon: ClipboardCheck },
        { href: "/admin/attendance", label: "Attendance", icon: UserCheck },
        { href: "/admin/records", label: "Training records", icon: FileClock },
        { href: "/admin/compliance", label: "Mandatory compliance", icon: ShieldCheck },
        { href: "/admin/budget", label: "Budget", icon: Wallet },
        { href: "/admin/reports", label: "Reports", icon: FileBarChart },
        { href: "/admin/audit", label: "Audit log", icon: ListChecks },
        { href: "/admin/settings", label: "Settings", icon: Settings },
      ],
    });
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<Link href="/dashboard" />} tooltip="Silverleaf Training">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <svg aria-hidden viewBox="0 0 24 24" className="size-4"><path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z" fill="currentColor" /></svg>
              </span>
              <span className="grid leading-tight">
                <span className="text-sm font-semibold">Silverleaf</span>
                <span className="text-xs text-muted-foreground">Training Management</span>
              </span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        {groups.map((g) => (
          <SidebarGroup key={g.label}>
            <SidebarGroupLabel>{g.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {g.items.map((item) => (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton render={<Link href={item.href} />} isActive={isActive(item.href)} tooltip={item.label}>
                      <item.icon />
                      <span>{item.label}</span>
                    </SidebarMenuButton>
                    {item.badge ? <SidebarMenuBadge aria-label={`${item.badge} waiting`}>{item.badge}</SidebarMenuBadge> : null}
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter>
        <div className="grid px-2 py-1 leading-tight group-data-[collapsible=icon]:hidden">
          <span className="truncate text-sm font-medium">{user.name}</span>
          <span className="truncate text-xs text-muted-foreground">{user.designation}</span>
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
