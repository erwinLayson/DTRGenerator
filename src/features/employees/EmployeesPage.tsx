import {
  ArrowRight,
  Check,
  FileText,
  Pencil,
  Search,
  Upload,
  Users,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Badge,
  Button,
  CardContent,
  CardHeader,
  ContentCard,
  EmptyState,
  FilterPanel,
  FormFieldError,
  PageHeader,
  PageLayout,
  StatusBadge,
  Tooltip,
} from '../../components/ui/index.ts'
import { useAppState } from '../../hooks/useAppState.ts'
import { useToast } from '../../hooks/useToast.ts'

export function EmployeesPage() {
  const { state, dispatch } = useAppState()
  const { toast } = useToast()
  const navigate = useNavigate()

  const [query, setQuery] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editCode, setEditCode] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)

  const filteredEmployees = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return state.employees
    return state.employees.filter((emp) =>
      [emp.name, emp.code, emp.groupLabel, emp.tbiProject, emp.capstoneTitle]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(q)),
    )
  }, [state.employees, query])

  if (state.employees.length === 0) {
    return (
      <PageLayout>
        <PageHeader
          title="Employees"
          description="Review automatically grouped employees, verify Work metadata, and select personnel for attendance inspection."
          actions={
            <Link to="/upload">
              <Button variant="outline">
                <Upload className="h-4 w-4" aria-hidden={true} />
                Upload Excel
              </Button>
            </Link>
          }
        />

        <EmptyState
          icon={Users}
          badge={<Badge variant="neutral">0 Employees</Badge>}
          title="No employees extracted in this session"
          description="Upload your attendance workbook (such as SKSU Internship.xlsx) to automatically extract and match all employees."
          action={
            <Link to="/upload">
              <Button variant="primary">Upload Attendance File</Button>
            </Link>
          }
        />
      </PageLayout>
    )
  }

  const startEditing = (id: string, name: string, code: string) => {
    setEditingId(id)
    setEditName(name)
    setEditCode(code)
    setNameError(null)
  }

  const saveEdit = (id: string) => {
    const trimmedName = editName.trim()
    if (!trimmedName) {
      setNameError('Employee name cannot be empty.')
      return
    }
    setNameError(null)
    dispatch({
      type: 'UPDATE_EMPLOYEE',
      payload: {
        id,
        updates: {
          name: trimmedName,
          code: editCode.trim() || trimmedName.toUpperCase(),
        },
      },
    })
    setEditingId(null)
    toast.success('Employee information updated', `Saved updated name "${trimmedName}".`)
  }

  return (
    <PageLayout>
      <PageHeader
        title="Employees"
        description="Review automatically grouped employees, verify Work metadata, and jump directly to attendance records or DTR preview."
        actions={
          <Link to="/attendance">
            <Button variant="primary" size="sm">
              Review Attendance Records
              <ArrowRight className="h-4 w-4" aria-hidden={true} />
            </Button>
          </Link>
        }
      />

      {/* Search & Count */}
      <FilterPanel>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <search className="w-full max-w-md">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden={true}
              />
              <label htmlFor="employee-search" className="visually-hidden">
                Search employees by name, group, or project
              </label>
              <input
                id="employee-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by name, group, or TBI project…"
                className="block w-full rounded border border-slate-300 bg-white py-1.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400"
              />
            </div>
          </search>
          <p className="text-xs text-slate-600 tabular-nums">
            Showing <strong className="font-semibold text-slate-900">{filteredEmployees.length}</strong>{' '}
            of {state.employees.length} employee(s)
          </p>
        </div>
      </FilterPanel>

      {/* Employee Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        {filteredEmployees.map((emp) => {
          const isSelected = emp.id === state.selectedEmployeeId
          const isEditing = editingId === emp.id

          return (
            <ContentCard
              key={emp.id}
              className={`flex flex-col justify-between ${
                isSelected ? 'border-slate-900 ring-1 ring-slate-900' : ''
              }`}
            >
              <div>
                <CardHeader className="px-4 py-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      {isEditing ? (
                        <div className="space-y-2">
                          <div>
                            <label
                              htmlFor={`emp-name-${emp.id}`}
                              className="block text-[11px] font-medium text-slate-600"
                            >
                              Employee Name
                            </label>
                            <input
                              id={`emp-name-${emp.id}`}
                              type="text"
                              value={editName}
                              aria-invalid={Boolean(nameError)}
                              aria-describedby={nameError ? `emp-name-err-${emp.id}` : undefined}
                              onChange={(e) => {
                                setEditName(e.target.value)
                                if (nameError) setNameError(null)
                              }}
                              className="mt-0.5 block w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900"
                            />
                            <FormFieldError id={`emp-name-err-${emp.id}`} message={nameError} />
                          </div>
                          <div>
                            <label
                              htmlFor={`emp-code-${emp.id}`}
                              className="block text-[11px] font-medium text-slate-600"
                            >
                              Identifier / Code
                            </label>
                            <input
                              id={`emp-code-${emp.id}`}
                              type="text"
                              value={editCode}
                              onChange={(e) => setEditCode(e.target.value)}
                              className="mt-0.5 block w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                            />
                          </div>
                          <div className="flex gap-2">
                            <Button size="sm" variant="primary" onClick={() => saveEdit(emp.id)}>
                              <Check className="h-3.5 w-3.5" aria-hidden={true} />
                              Save
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setEditingId(null)
                                setNameError(null)
                              }}
                            >
                              <X className="h-3.5 w-3.5" aria-hidden={true} />
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="truncate text-base font-semibold tracking-tight text-slate-900">
                              {emp.name}
                            </h2>
                            {isSelected ? <Badge variant="info">Selected</Badge> : null}
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <Badge variant="neutral">ID: {emp.code}</Badge>
                            {emp.groupLabel ? (
                              <Badge variant="info">Group: {emp.groupLabel}</Badge>
                            ) : null}
                            {emp.matchConfidence ? (
                              <StatusBadge status={emp.matchConfidence} showIcon={false} />
                            ) : null}
                          </div>
                        </>
                      )}
                    </div>

                    {!isEditing ? (
                      <Tooltip content="Edit employee name or identifier" align="end">
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`Edit ${emp.name}`}
                          onClick={() => startEditing(emp.id, emp.name, emp.code)}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden={true} />
                        </Button>
                      </Tooltip>
                    ) : null}
                  </div>
                </CardHeader>

                <CardContent className="space-y-3.5 px-4 py-3.5">
                  {/* Grouped Project & Thesis Metadata */}
                  {emp.tbiProject || emp.capstoneTitle ? (
                    <dl className="divide-y divide-slate-100 rounded border border-slate-200 bg-slate-50/70 px-3 text-xs">
                      {emp.tbiProject ? (
                        <div className="py-2">
                          <dt className="text-[11px] font-medium text-slate-500">TBI Project</dt>
                          <dd className="mt-0.5 font-medium text-slate-900">{emp.tbiProject}</dd>
                        </div>
                      ) : null}
                      {emp.capstoneTitle ? (
                        <div className="py-2">
                          <dt className="text-[11px] font-medium text-slate-500">
                            Capstone / Thesis
                          </dt>
                          <dd className="mt-0.5 leading-relaxed text-slate-700">
                            {emp.capstoneTitle}
                          </dd>
                        </div>
                      ) : null}
                    </dl>
                  ) : null}

                  {/* Compact Attendance Statistics */}
                  <dl className="grid grid-cols-3 divide-x divide-slate-200 rounded border border-slate-200 bg-white text-center">
                    <div className="px-2 py-2">
                      <dt className="text-[11px] text-slate-500">Logged Days</dt>
                      <dd className="tabular-nums mt-0.5 text-sm font-semibold text-slate-900">
                        {emp.recordCount}
                      </dd>
                    </div>
                    <div className="px-2 py-2">
                      <dt className="text-[11px] text-slate-500">Incomplete</dt>
                      <dd
                        className={`tabular-nums mt-0.5 text-sm font-semibold ${
                          emp.incompleteCount > 0 ? 'text-amber-700' : 'text-slate-900'
                        }`}
                      >
                        {emp.incompleteCount}
                      </dd>
                    </div>
                    <div className="px-2 py-2">
                      <dt className="text-[11px] text-slate-500">Worked Hours</dt>
                      <dd className="tabular-nums mt-0.5 text-sm font-semibold text-slate-900">
                        {emp.totalWorkedHours.toFixed(2)}
                      </dd>
                    </div>
                  </dl>

                  {/* Covered Months */}
                  {emp.availableMonths && emp.availableMonths.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-medium text-slate-500">Months:</span>
                      {emp.availableMonths.map((m) => (
                        <Badge key={m.key} variant="neutral">
                          {m.label}
                        </Badge>
                      ))}
                    </div>
                  ) : null}
                </CardContent>
              </div>

              {/* Consistent Card Footer Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/50 px-4 py-2.5">
                <Button
                  variant={isSelected ? 'primary' : 'outline'}
                  size="sm"
                  onClick={() => {
                    dispatch({ type: 'SELECT_EMPLOYEE', payload: emp.id })
                    navigate('/attendance')
                  }}
                >
                  Inspect Attendance
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden={true} />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    dispatch({ type: 'SELECT_EMPLOYEE', payload: emp.id })
                    navigate('/dtr-preview')
                  }}
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden={true} />
                  DTR Preview
                </Button>
              </div>
            </ContentCard>
          )
        })}
      </div>
    </PageLayout>
  )
}
