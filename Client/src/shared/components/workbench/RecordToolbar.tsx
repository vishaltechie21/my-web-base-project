import { Button, Menu, MenuItem, type ButtonVariant } from '@shared/components/ui';
import { cn } from '@shared/utils/cn';
import { TOOLBAR } from './tokens';

/**
 * The record action bar — New · Modify · Delete · Print · Save.
 *
 * Declared as data rather than JSX so every record page gets the same order,
 * the same icons and the same overflow behaviour. A page that cannot delete
 * simply leaves the action out; it does not restyle the bar.
 */
export interface ToolbarAction {
  key: string;
  label: string;
  /** FontAwesome class. */
  icon?: string;
  onClick: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  /** Put it behind the ⋯ menu instead of on the bar. */
  overflow?: boolean;
  /** Marked out in the overflow menu as destructive. */
  destructive?: boolean;
}

export interface RecordToolbarProps {
  actions: ToolbarAction[];
  className?: string;
}

export function RecordToolbar({ actions, className }: RecordToolbarProps) {
  const inline = actions.filter((action) => !action.overflow);
  const overflow = actions.filter((action) => action.overflow);

  return (
    <div className={cn(TOOLBAR, className)}>
      {inline.map((action) => (
        <Button
          key={action.key}
          size="sm"
          variant={action.variant ?? 'ghost'}
          icon={action.icon}
          disabled={action.disabled}
          loading={action.loading}
          onClick={action.onClick}
        >
          {action.label}
        </Button>
      ))}

      {overflow.length > 0 && (
        <Menu
          icon="fa-solid fa-ellipsis"
          variant="ghost"
          ariaLabel="More actions"
        >
          {(close) =>
            overflow.map((action) => (
              <MenuItem
                key={action.key}
                label={action.label}
                icon={action.icon}
                disabled={action.disabled}
                destructive={action.destructive}
                onClick={() => {
                  close();
                  action.onClick();
                }}
              />
            ))
          }
        </Menu>
      )}
    </div>
  );
}

export default RecordToolbar;
