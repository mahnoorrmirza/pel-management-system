import { useEffect, useMemo, useRef, useState } from 'react'

export type SearchableSelectOption = {
  description?: string
  label: string
  value: string
}

type SearchableSelectProps = {
  label: string
  onChange: (value: string) => void
  options: SearchableSelectOption[]
  placeholder?: string
  value?: string
}

function SearchableSelect({
  label,
  onChange,
  options,
  placeholder = 'Choose an option',
  value = '',
}: SearchableSelectProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    if (!normalized) return options
    return options.filter(
      (option) =>
        option.label.toLowerCase().includes(normalized) ||
        option.description?.toLowerCase().includes(normalized),
    )
  }, [options, query])

  useEffect(() => {
    if (!isOpen) return
    inputRef.current?.focus()
  }, [isOpen])

  useEffect(() => {
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    window.addEventListener('pointerdown', closeOnOutsideClick)
    return () => window.removeEventListener('pointerdown', closeOnOutsideClick)
  }, [])

  function choose(option: SearchableSelectOption) {
    onChange(option.value)
    setQuery('')
    setIsOpen(false)
  }

  return (
    <div className="pel-searchable-select" ref={containerRef}>
      <span className="pel-searchable-label">{label}</span>
      <button
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        className="pel-searchable-trigger"
        onClick={() => setIsOpen((open) => !open)}
        type="button"
      >
        <span>
          {options.find((option) => option.value === value)?.label ?? placeholder}
        </span>
        <span aria-hidden="true">⌄</span>
      </button>
      {isOpen && (
        <div className="pel-searchable-popover">
          <input
            aria-label={`Search ${label}`}
            className="pel-searchable-input"
            onChange={(event) => {
              setQuery(event.target.value)
              setActiveIndex(0)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setIsOpen(false)
              } else if (event.key === 'ArrowDown') {
                event.preventDefault()
                setActiveIndex((index) => Math.min(index + 1, filtered.length - 1))
              } else if (event.key === 'ArrowUp') {
                event.preventDefault()
                setActiveIndex((index) => Math.max(index - 1, 0))
              } else if (event.key === 'Enter' && filtered[activeIndex]) {
                event.preventDefault()
                choose(filtered[activeIndex])
              }
            }}
            placeholder={`Search ${label.toLowerCase()}…`}
            ref={inputRef}
            value={query}
          />
          <div aria-label={label} className="pel-searchable-options" role="listbox">
            {filtered.length === 0 ? (
              <p className="pel-searchable-empty">No matching workspaces.</p>
            ) : (
              filtered.map((option, index) => (
                <button
                  aria-selected={activeIndex === index}
                  className={`pel-searchable-option${activeIndex === index ? ' is-active' : ''}`}
                  key={option.value}
                  onClick={() => choose(option)}
                  onMouseEnter={() => setActiveIndex(index)}
                  role="option"
                  type="button"
                >
                  <strong>{option.label}</strong>
                  {option.description && <span>{option.description}</span>}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default SearchableSelect
