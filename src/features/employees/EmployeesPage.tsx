import {
  ArrowRight,
  Check,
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
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  PageHeader,
} from '../../components/ui/index.ts'
import { useAppState } from '../../hooks/useAppState.ts'
import { useToast } from '../../hooks/useToast.ts'

export function EmployeesPage() {
  const { state, dispatch } = useAppState()
  const { showToast } = useToast()
  const navigate = useNavigate()

  const [query, setQuery] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editCode, setEditCode] = useState('')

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
      <div className="space-y-6">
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
      </div>
    )
  }

  const startEditing = (id: string, name: string, code: string) => {
    setEditingId(id)
    setEditName(name)
    setEditCode(code)
  }

  const saveEdit = (id: string) => {
    const trimmedName = editName.trim()
    if (!trimmedName) return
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
    showToast({
      title: 'Employee details updated',
      description: `Saved updated name "${trimmedName}" in browser memory.`,
      variant: 'success',
    })
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Employees"
        description="Automatically grouped employees matched between TimeSheet columns and Work metadata. Select an employee to inspect monthly attendance."
        actions={
          <Link to="/attendance">
            <Button variant="primary" size="sm">
              Review Attendance Records
              <ArrowRight className="h-4 w-4" aria-hidden={true} />
            </Button>
          </Link>
        }
      />

      {/* Search Bar */}
      <search>
        <div className="relative max-w-md">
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
            className="block w-full rounded-md border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400"
          />
        </div>
      </search>

      {/* Employee Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        {filteredEmployees.map((emp) => {
          const isSelected = emp.id === state.selectedEmployeeId
          const isEditing = editingId === emp.id

          return (
            <Card
              key={emp.id}
              className={isSelected ? 'border-slate-900 ring-1 ring-slate-900' : ''}
            >
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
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
                            onChange={(e) => setEditName(e.target.value)}
                            className="mt-0.5 block w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm text-slate-900"
                          />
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
                            onClick={() => setEditingId(null)}
                          >
                            <X className="h-3.5 w-3.5" aria-hidden={true} />
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-wrap items-center gap-2">
                          <CardTitle className="truncate">{emp.name}</CardTitle>
                          {emp.groupLabel ? (
                            <Badge variant="info">Group: {emp.groupLabel}</Badge>
                          ) : null}
                          {emp.matchConfidence ? (
                            <Badge
                              variant={
                                emp.matchConfidence === 'exact'
                                  ? 'success'
                                  : emp.matchConfidence === 'manual'
                                    ? 'info'
                                    : 'warning'
                              }
                            >
                              {emp.matchConfidence} match
                            </Badge>
                          ) : null}
                        </div>
                        <CardDescription>
                          {emp.tbiProject ? `TBI Project: ${emp.tbiProject}` : `ID: ${emp.code}`}
                        </CardDescription>
                      </>
                    )}
                  </div>

                  {!isEditing ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={`Edit ${emp.name}`}
                      onClick={() => startEditing(emp.id, emp.name, emp.code)}
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden={true} />
                    </Button>
                  ) : null}
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                {emp.capstoneTitle ? (
                  <p className="text-xs leading-relaxed text-slate-600">
                    <span className="font-medium text-slate-700">Capstone/Thesis:</span>{' '}
                    {emp.capstoneTitle}
                  </p>
                ) : null}

                <dl className="grid grid-cols-3 gap-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-center">
                  <div>
                    <dt className="text-[11px] text-slate-500">Logged Days</dt>
                    <dd className="tabular-nums mt-0.5 text-sm font-semibold text-slate-900">
                      {emp.recordCount}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-500">Incomplete/Flagged</dt>
                    <dd className="tabular-nums mt-0.5 text-sm font-semibold text-amber-800">
                      {emp.incompleteCount}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-slate-500">Worked Hours</dt>
                    <dd className="tabular-nums mt-0.5 text-sm font-semibold text-slate-900">
                      {emp.totalWorkedHours.toFixed(2)}
                    </dd>
                  </div>
                </dl>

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

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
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
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
