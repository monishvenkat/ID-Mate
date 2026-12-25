import {
  LayoutDashboard,
  FileSpreadsheet,
  Images,
  Layers,
  PenTool,
  Eye,
  Printer,
  Settings,
} from 'lucide-react';

export const NAV_ITEMS = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    description: 'Overview, saved templates, and recent job activity',
  },
  {
    id: 'import',
    label: 'Data Import',
    icon: FileSpreadsheet,
    description: 'Import XLSX or CSV records, map columns, and validate',
    milestone: 'Milestone 2',
  },
  {
    id: 'photos',
    label: 'Photo Matching',
    icon: Images,
    description: 'Match student/employee photos by filename, Excel map, or manually',
    milestone: 'Milestone 3',
  },
  {
    id: 'templates',
    label: 'Template Library',
    icon: Layers,
    description: 'Manage saved templates or import PNG, JPG, or PDF backgrounds',
    milestone: 'Milestone 4',
  },
  {
    id: 'editor',
    label: 'Template Editor',
    icon: PenTool,
    description: 'Design front and back card layouts with dynamic fields and QR codes',
    milestone: 'Milestone 4 & 5',
  },
  {
    id: 'preview',
    label: 'Card Preview',
    icon: Eye,
    description: 'Inspect front and back cards with real student records and photos',
    milestone: 'Milestone 6',
  },
  {
    id: 'generate',
    label: 'Bulk Generate',
    icon: Printer,
    description: 'Export individual or combined multi-card print-ready PDFs',
    milestone: 'Milestone 7',
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: Settings,
    description: 'Configure default card dimensions, page sizes, and print margins',
    milestone: 'Milestone 8',
  },
];
