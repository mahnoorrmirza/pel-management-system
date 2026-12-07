import { useEffect, useMemo, useRef, useState } from 'react'
import Icon from '../../components/Icon'
import { DEMO_DATA_UPDATED_EVENT } from '../settings/systemSettingsData'
import {
  getGlobalSearchIndex,
  GLOBAL_SEARCH_STORAGE_KEYS,
  searchGlobalRecords,
  type SearchPage,
  type SearchResult,
} from './globalSearchData'

type GlobalSearchProps = {
  search: string
  onSearch: (value: string) => void
  onOpenRecord: (page: SearchPage, id: string) => void
}

const categoryOrder = [
  'Student',
  'Lead',
  'Application',
  'Task',
  'Employee',
  'Document',
]

function GlobalSearch({ search, onSearch, onOpenRecord }: GlobalSearchProps) {
  const [index, setIndex] = useState(getGlobalSearchIndex)
  const [isOpen, setIsOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const results = searchGlobalRecords(index, search)

  useEffect(() => {
    const refresh = () => setIndex(getGlobalSearchIndex())
    const refreshStoredRecords = (event: StorageEvent) => {
      if (
        event.key === null ||
        GLOBAL_SEARCH_STORAGE_KEYS.some((key) => key === event.key)
      ) {
        refresh()
      }
    }
    window.addEventListener(DEMO_DATA_UPDATED_EVENT, refresh)
    window.addEventListener('storage', refreshStoredRecords)
    return () => {
      window.removeEventListener(DEMO_DATA_UPDATED_EVENT, refresh)
      window.removeEventListener('storage', refreshStoredRecords)
    }
  }, [])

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
      categoryOrder
        .map((type) => ({
          type,
          results: results.filter((result) => result.type === type),
        }))
        .filter((category) => category.results.length > 0),
    [results],
  )
  function chooseResult(result: SearchResult) {
    setIsOpen(false)
    onSearch('')
    onOpenRecord(result.page, result.id)
  }

  return (
    <div
      className="global-search-container"
      ref={containerRef}
    >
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
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setIsOpen(false)
            }
          }}
          placeholder="Search students, leads, applications..."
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
            <span>{results.length} found</span>
          </div>
          {!search.trim() ? (
            <div className="global-search-empty">
              <strong>Search all records</strong>
              <span>Type a name, reference ID, email, phone or keyword.</span>
            </div>
          ) : categories.length === 0 ? (
            <div className="global-search-empty" role="status">
              <strong>No matching records</strong>
              <span>Try a name, reference ID, email or keyword.</span>
            </div>
          ) : (
            categories.map(({ type, results: categoryResults }) => (
              <section className="global-search-category" key={type}>
                <h2>
                  {type}
                  <span>{categoryResults.length}</span>
                </h2>
                {categoryResults.slice(0, 5).map((result) => (
                  <button
                    aria-label={`Open ${result.type}: ${result.title}, ${result.identifier}`}
                    className="global-search-result"
                    key={`${result.type}-${result.id}`}
                    onClick={() => chooseResult(result)}
                    role="option"
                    type="button"
                  >
                    <span className="global-result-copy">
                      <strong>{result.title}</strong>
                      <span>{result.detail}</span>
                    </span>
                    <span className="global-result-id">{result.identifier}</span>
                  </button>
                ))}
                {categoryResults.length > 5 && (
                  <span className="global-search-more">
                    +{categoryResults.length - 5} more {type.toLowerCase()} results
                  </span>
                )}
              </section>
            ))
          )}
        </div>
      )}
    </div>
  )
}

export default GlobalSearch
