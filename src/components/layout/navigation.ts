import {
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  Settings,
  Upload,
  Users,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  group: 'overview' | 'data' | 'output'
}

export const NAV_ITEMS: NavItem[] = [
  {
    to: '/',
    label: 'Dashboard',
    icon: LayoutDashboard,
    group: 'overview',
  },
  {
    to: '/import',
    label: 'Import & Workbook Data',
    icon: Upload,
    group: 'data',
  },
  {
    to: '/attendance',
    label: 'Employees & Attendance',
    icon: Users,
    group: 'data',
  },
  {
    to: '/dtr',
    label: 'DTR Workspace',
    icon: FileText,
    group: 'output',
  },
  {
    to: '/settings',
    label: 'Schedule & Settings',
    icon: Settings,
    group: 'output',
  },
]

export const NAV_GROUP_LABELS: Record<NavItem['group'], string> = {
  overview: 'Overview',
  data: 'Data & Attendance',
  output: 'Document & Rules',
}

export { FileSpreadsheet }
