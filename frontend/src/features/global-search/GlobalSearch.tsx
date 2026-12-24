import { useEffect, useMemo, useRef, useState } from 'react'
import { apiClient, type GlobalSearchResultApi } from '../../api/apiClient'
import Icon from '../../components/Icon'
import type { SearchPage } from './types'

type GlobalSearchProps = {
  search: string
  onSearch: (value: string) => void
  onOpenRecord: (page: SearchPage, id: string) => void
}

const TYPE_TO_META: Record<
  GlobalSearchResultApi['type'],
  { label: string; page: SearchPage }
> = {
  student: { label: 'Student', page: 'Students' },
  lead: { label: 'Enquiry', page: 'Leads & Enquiries' },
  application: { label: 'Application', page: 'Applications' },
  document: { label: 'Document', page: 'Documents' },
  task: { label: 'Task', page: 'Tasks & Follow-ups' },
  employee: { label: 'Team', page: 'Employees' },
}

const CATEGORY_ORDER: GlobalSearchResultApi['type'][] = [
  'student',
  'lead',
  'application',
  'task',
  'employee',
  'document',
]

function GlobalSearch({ search, onSearch, onOpenRecord }: GlobalSearchProps) {
  const [results, setResults] = useState<GlobalSearchResultApi[]>([])
  const [loading, setLoading] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const trimmed = search.trim()
    let cancelled = false
    const timer = window.setTimeout(async () => {
      if (trimmed.length < 2) {
        if (!cancelled) {
          setResults([])
          setLoading(false)
        }
        return
      }
      setLoading(true)
      try {
        const res = await apiClient.searchGlobal(trimmed)
        if (!cancelled) setResults(res.results)
      } catch {
        if (!cancelled) setResults([])
      } finally {
        if (!cancelled) setLoading(false)
      }
    }, 220)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [search])

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onSearch('')
        setIsOpen(false)
        inputRef.current?.blur()
      }
    }
    window.addEventListener('pointerdown', handlePointerDown)
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown)
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [onSearch])

  const categories = useMemo(
    () =>
      CATEGORY_ORDER.map((type) => ({
        type,
        label: TYPE_TO_META[type].label,
        items: results.filter((r) => r.type === type),
      })).filter((c) => c.items.length > 0),
    [results],
  )

  return (
    <div className="global-search-container" ref={containerRef}>
      <label className="search-box">
        <Icon name="search" size={19} />
        <input
          aria-label="Search all records"
          aria-expanded={isOpen}
          aria-controls="global-search-results"
          autoComplete="off"
          onChange={(event) => {
            onSearch(event.target.value)
            setIsOpen(true)
          }}
          onFocus={() => setIsOpen(true)}
          placeholder="Search students, enquiries, applications..."
          ref={inputRef}
          role="combobox"
          type="search"
          value={search}
        />
        {search && (
          <button
            aria-label="Clear search"
            className="global-search-clear"
            onClick={() => {
              onSearch('')
              setIsOpen(true)
              inputRef.current?.focus()
            }}
            type="button"
          >
            ×
          </button>
        )}
      </label>

      {isOpen && (
        <div
          aria-label="Global search results"
          className="global-search-results"
          id="global-search-results"
          role="listbox"
        >
          <div className="global-search-heading">
            <span>Search results</span>
            <span>{loading ? 'Searching…' : `${results.length} found`}</span>
          </div>
          {search.trim().length < 2 ? (
            <div className="global-search-empty">
              <strong>Search your workspace</strong>
              <span>Type at least 2 characters — name, reference, email, or phone.</span>
            </div>
          ) : loading ? (
            <div className="global-search-empty" role="status">
              <strong>Searching…</strong>
              <span>Checking records you have access to.</span>
            </div>
          ) : categories.length === 0 ? (
            <div className="global-search-empty" role="status">
              <strong>No results found.</strong>
              <span>Try another search term.</span>
            </div>
          ) : (
            categories.map(({ type, label, items }) => (
              <section className="global-search-category" key={type}>
                <h2>
                  {label}
                  <span>{items.length}</span>
                </h2>
                {items.map((item) => (
                  <button
                    className="global-search-result"
                    key={`${item.type}-${item.id}`}
                    onClick={() => {
                      setIsOpen(false)
                      onSearch('')
                      onOpenRecord(TYPE_TO_META[item.type].page, item.id)
                    }}
                    role="option"
                    type="button"
                  >
                    <span className="global-result-copy">
                      <strong>{item.title}</strong>
                      <span>{item.subtitle}</span>
                    </span>
                    <span className="global-result-id">{item.badge}</span>
                  </button>
                ))}
              </section>
            ))
          )}
        </div>
      )}
    </div>
  )
}

export default GlobalSearch
