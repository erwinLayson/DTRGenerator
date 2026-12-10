import {
  CalendarPlus,
  Clock,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  Settings,
  Table2,
  Upload,
  Users,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  group: 'overview' | 'data' | 'output' | 'system'
}

export const NAV_ITEMS: NavItem[] = [
  {
    to: '/',
    label: 'Dashboard',
    icon: LayoutDashboard,
    group: 'overview',
  },
  {
    to: '/upload',
    label: 'Upload Excel',
    icon: Upload,
    group: 'data',
  },
  {
    to: '/imported-data',
    label: 'Imported Data',
    icon: Table2,
    group: 'data',
  },
  {
    to: '/employees',
    label: 'Employees',
    icon: Users,
    group: 'data',
  },
  {
    to: '/attendance',
    label: 'Attendance Records',
    icon: Clock,
    group: 'data',
  },
  {
    to: '/custom-dtr',
    label: 'Create Custom DTR',
    icon: CalendarPlus,
    group: 'output',
  },
  {
    to: '/dtr-preview',
    label: 'DTR Preview',
    icon: FileText,
    group: 'output',
  },
  {
    to: '/settings',
    label: 'Application Settings',
    icon: Settings,
    group: 'system',
  },
]

export const NAV_GROUP_LABELS: Record<NavItem['group'], string> = {
  overview: 'Overview',
  data: 'Import & Processing',
  output: 'Document Output',
  system: 'Configuration',
}

export { FileSpreadsheet }
