# Project Plan: Browser-Based CSC Form No. 48 DTR Generator

## 1. Overview & Core Constraints

Convert uploaded Excel attendance workbooks (`.xlsx`, `.xls`) into printable and downloadable Philippine Civil Service Commission (CSC) Form No. 48 Daily Time Record documents.

### Strict Runtime & Privacy Constraints
- **100% Client-Side**: All Excel parsing, employee grouping, attendance normalization, validation, DTR layout rendering, PDF generation, and printing happen inside the browser.
- **No Backend / No Database**: Zero server APIs, zero database engines, and zero external uploads.
- **Temporary Memory Only**: No `localStorage`, `sessionStorage`, or `IndexedDB`. Refreshing or closing the tab clears all session data. Users can also wipe memory immediately via **Clear Session** (which revokes tracked `blob:` URLs).

## 2. Technology Stack

| Layer | Technology | Status |
|---|---|---|
| UI Framework | React 19 + TypeScript + Vite 8 | Installed |
| Styling | Tailwind CSS v4 (`@tailwindcss/vite`) | Installed |
| Routing | `react-router-dom` | Installed |
| Icons & Validation | `lucide-react`, `zod` | Installed |
| Excel Parsing | `xlsx` (SheetJS) | Installed |
| PDF Export | `@react-pdf/renderer` | Pending (Phase 6) |
| Browser Printing | `react-to-print` | Pending (Phase 6) |

## 3. Modular Architecture

```text
src/
  app/
    providers/        # AppStateProvider (Context + useReducer) & ToastProvider
    routes/           # AppRoutes for all 7 main pages
  components/
    layout/           # AppShell, Sidebar, MobileNavDrawer, navigation config
    ui/               # Button, Card, Badge, ConfirmDialog, EmptyState, ErrorState, LoadingState, ToastViewport
  features/
    dashboard/        # Session metrics, 4-step workflow overview, privacy summary
    excel-import/     # Upload dropzone, SheetJS parser, SKSU parser, column detection, Imported Data explorer
    employees/        # Employee group-to-Work mapper, search, inline editing
    attendance/       # Monthly filtering, normalization, manual corrections, CSC rules, Settings
    dtr/              # CSC Form No. 48 HTML document model & preview (Phase 5)
    export/           # PDF generation & react-to-print integration (Phase 6)
  hooks/              # useAppState, useToast
  types/              # Shared TypeScript interfaces
  utils/              # Formatting, object URL cleanup, Zod schedule schema
```

## 4. `SKSU Internship.xlsx` Integration Specification

1. **Worksheets**:
   - `Work`: Employee full names (`Last, First` and `First M. Last`), `TBI Project`, and `Capstone/Thesis (SKSU)`.
   - `TimeSheet`: Shared Date (`Col A`) and Weekday (`Col B`) with grouped employee `Time In` / `Time Out` / `Calculated Hours` blocks (`Balolong`, `Gelbolingo`, `Layson`, `Vergara`). Summary columns `S:Y` are parsed strictly as read-only reference data and excluded from daily attendance rows.
   - `Schedule`: Preserved separately as schedule reference data; never treated as attendance records.
2. **Non-Fabrication Rule**:
   - Single `Time In` / `Time Out` entries are **never** silently split into CSC Form No. 48 `AM Arrival`, `AM Departure`, `PM Arrival`, and `PM Departure`.
   - Incomplete records (e.g., missing Time Out) and empty days (weekends/unlogged dates) are preserved accurately and flagged rather than invented.
   - Authorized users must explicitly choose an interpretation rule (`preserve_only`, `split_with_lunch`, `morning_only`, `afternoon_only`) or supply manual CSC slot overrides.

## 5. Phased Development Plan

### Phase 1: Project Setup & Dashboard UI
- Configure Vite, Tailwind CSS, React Router, `AppStateProvider` (`useReducer`), `ToastProvider`, `ConfirmDialog`, `AppShell`, `DashboardPage`, and Zod-validated `SettingsPage`.

### Phase 2: Excel Upload, Workbook Parsing & Column Mapping
- Implement drag-and-drop `.xlsx`/`.xls` upload, SheetJS workbook parsing, Excel 1900/1904 serial date & time normalization, automatic header/column detection, manual column mapping, multi-worksheet strategy, and dedicated `SKSU Internship.xlsx` parsing.

### Phase 3: Employee Extraction & Grouping
- Implement reusable `TimeSheet`-to-`Work` employee matching (supporting both `"Last, First"` and `"First M. Last"`), manual reassignment for unmatched/ambiguous groups, employee search, metadata display, and inline employee detail editing.

### Phase 4: Attendance Processing, Validation & Manual Correction
- Implement employee & multi-month grouping/filtering, TypeScript hours calculation (independent of Excel formula evaluation), incomplete/invalid entry detection, manual time correction preserving original source values, and configurable CSC AM/PM transformation rules.
- Remaining tie-in for CSC output: daily undertime hours/minutes calculation per Form 48 row (completed alongside Phase 5 DTR document generation) and bridging generic-format `RawAttendanceRow` imports into `AttendanceRecordsPage`.

### Phase 5: CSC Form No. 48 Document Generation
- Build the CSC Form No. 48 data builder (`1` to `31` daily rows, leap-year & month-length handling, AM Arrival/Departure, PM Arrival/Departure, Undertime Hours/Minutes, monthly totals, employee certification, and verifying officer/In-Charge signatory).
- Build the HTML CSC Form No. 48 component matching the official/adviser reference template and wire it into `DtrPreviewPage` with employee + month selection and validation warnings for unresolved/incomplete entries.

### Phase 6: PDF Export & Browser Printing
- Install `@react-pdf/renderer` and `react-to-print`.
- Build `@react-pdf/renderer` CSC Form No. 48 PDF document matching the HTML layout, supporting individual download (`DTR_<Employee>_<Month>_<Year>.pdf`), PDF preview, and batch multi-employee PDF export with tracked revocable object URLs.
- Build `react-to-print` print trigger and print stylesheet preserving paper dimensions and hiding dashboard chrome.

### Phase 7: Testing, Optimization & Final Validation
- Add unit tests for undertime calculation, calendar/leap-year handling, and CSC Form 48 row mapping.
- Optimize large-workbook processing (chunking/Web Worker evaluation if needed) and memoization.
- Perform full end-to-end browser verification (upload -> mapping -> employee review -> attendance correction -> DTR preview -> PDF download -> browser print -> Clear Session).
