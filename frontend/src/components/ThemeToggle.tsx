import Icon from './Icon'
import { UiButton } from './ui/Ui'
import { useTheme } from '../theme/theme-context'

export function ThemeToggle({ className = '' }: { className?: string }) {
  const { theme, toggleTheme } = useTheme()
  const nextTheme = theme === 'light' ? 'dark' : 'light'

  return (
    <UiButton
      aria-label={`Switch to ${nextTheme} theme`}
      className={`ui-button-icon theme-toggle ${className}`}
      onClick={toggleTheme}
      title={`Switch to ${nextTheme} theme`}
      type="button"
      variant="ghost"
    >
      <Icon name={theme === 'light' ? 'moon' : 'sun'} size={19} />
    </UiButton>
  )
}
