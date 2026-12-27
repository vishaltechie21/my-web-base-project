import React from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@shared/utils/cn';

/**
 * The one button in the app.
 *
 * The variants below were derived from the class signatures already repeated
 * across the codebase, so adopting this should not change how anything looks —
 * it just stops every screen re-deciding what a primary button is.
 *
 * Pass `to` to render a react-router `Link` that looks identical; pass `href`
 * for a real external anchor. Otherwise it is a `<button>`, and `type`
 * defaults to "button" because a bare <button> inside a <form> submits it,
 * which is the single most common accidental-submit bug.
 */
export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'soft'
  | 'danger'
  | 'danger-soft';

export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg';

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-white border border-transparent hover:bg-primary-dark shadow-2xs focus-visible:ring-primary/50',
  secondary:
    'bg-white text-neutral-800 border border-neutral-300 hover:bg-neutral-50 hover:border-neutral-400 shadow-2xs focus-visible:ring-primary/40',
  outline:
    'bg-white text-primary border border-primary/30 hover:bg-primary/5 hover:border-primary/50 focus-visible:ring-primary/40',
  ghost:
    'bg-transparent text-neutral-600 border border-transparent hover:bg-neutral-100 hover:text-neutral-900 focus-visible:ring-primary/30',
  soft: 'bg-primary/10 text-primary-700 border border-primary/20 hover:bg-primary/20 focus-visible:ring-primary/40',
  danger:
    'bg-error text-white border border-transparent hover:brightness-95 shadow-2xs focus-visible:ring-error/50',
  'danger-soft':
    'bg-error/10 text-error border border-error/20 hover:bg-error/20 focus-visible:ring-error/40',
};

/** Height is fixed per size so a row of buttons always lines up. */
const SIZES: Record<ButtonSize, string> = {
  xs: 'h-7 px-2 text-[11px] gap-1 rounded-md',
  sm: 'h-8 px-3 text-xs gap-1.5 rounded-lg',
  md: 'h-9 px-4 text-sm gap-2 rounded-lg',
  lg: 'h-11 px-5 text-sm gap-2 rounded-lg',
};

/** Square icon-only sizes, so a lone icon doesn't sit in a wide pill. */
const ICON_SIZES: Record<ButtonSize, string> = {
  xs: 'h-7 w-7 p-0 text-[11px] rounded-md',
  sm: 'h-8 w-8 p-0 text-xs rounded-lg',
  md: 'h-9 w-9 p-0 text-sm rounded-lg',
  lg: 'h-11 w-11 p-0 text-base rounded-lg',
};

const BASE =
  'inline-flex items-center justify-center font-semibold whitespace-nowrap transition-colors cursor-pointer ' +
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 ' +
  'disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none';

interface CommonProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** FontAwesome class, e.g. "fa-solid fa-plus". Rendered before the label. */
  icon?: string;
  /** FontAwesome class rendered after the label. */
  trailingIcon?: string;
  /** Swaps the leading icon for a spinner and blocks interaction. */
  loading?: boolean;
  /** Renders a square button. Requires `aria-label`, since there is no text. */
  iconOnly?: boolean;
  fullWidth?: boolean;
  className?: string;
  children?: React.ReactNode;
}

type ButtonAsButton = CommonProps &
  Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, keyof CommonProps> & {
    to?: undefined;
    href?: undefined;
  };

type ButtonAsLink = CommonProps &
  Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, keyof CommonProps | 'href'> & {
    /** Internal route — renders a react-router Link. */
    to: string;
    href?: undefined;
  };

type ButtonAsAnchor = CommonProps &
  Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, keyof CommonProps> & {
    /** External URL — renders a plain anchor. */
    href: string;
    to?: undefined;
  };

export type ButtonProps = ButtonAsButton | ButtonAsLink | ButtonAsAnchor;

export function Button(props: ButtonProps) {
  const {
    variant = 'primary',
    size = 'md',
    icon,
    trailingIcon,
    loading = false,
    iconOnly = false,
    fullWidth = false,
    className,
    children,
    ...rest
  } = props as CommonProps & Record<string, unknown>;

  const classes = cn(
    BASE,
    VARIANTS[variant],
    iconOnly ? ICON_SIZES[size] : SIZES[size],
    fullWidth && 'w-full',
    className
  );

  // An icon with no words still says what it does on hover.
  if (iconOnly && rest.title === undefined) rest.title = rest['aria-label'];

  const content = (
    <>
      {loading ? (
        <i className="fa-solid fa-circle-notch fa-spin" aria-hidden />
      ) : (
        icon && <i className={icon} aria-hidden />
      )}
      {!iconOnly && children}
      {!iconOnly && !loading && trailingIcon && <i className={trailingIcon} aria-hidden />}
    </>
  );

  // `rest` is only ever an index-signature type here, because the props were
  // widened to destructure the shared ones off a three-way union. The double
  // assertion is the cost of that; `props.to`/`props.href` above are the real
  // narrowing, so the element we return always matches the props we were given.
  if (typeof props.to === 'string') {
    const { to, ...anchorRest } = rest as unknown as {
      to: string;
    } & React.AnchorHTMLAttributes<HTMLAnchorElement>;
    return (
      <Link to={to} className={classes} {...anchorRest}>
        {content}
      </Link>
    );
  }

  if (typeof props.href === 'string') {
    const anchorRest = rest as unknown as React.AnchorHTMLAttributes<HTMLAnchorElement>;
    return (
      <a className={classes} {...anchorRest}>
        {content}
      </a>
    );
  }

  const buttonRest = rest as unknown as React.ButtonHTMLAttributes<HTMLButtonElement>;
  return (
    <button
      // A <button> with no type submits the surrounding form. Default to
      // "button" so only an explicit type="submit" ever does.
      type={buttonRest.type ?? 'button'}
      aria-busy={loading || undefined}
      {...buttonRest}
      disabled={buttonRest.disabled || loading}
      className={classes}
    >
      {content}
    </button>
  );
}

export default Button;
