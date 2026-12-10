import { cn } from '@/lib/cn';

/**
 * Architectural surface card with 1px structural hairline border (box-shadow: none by default).
 *
 * @param {'surface'|'subtle'|'ink'|'stage'} [tone='surface']
 * @param {boolean} [interactive=false]
 * @param {boolean} [elevated=false]
 */
export function Card({
  as: Component = 'div',
  tone = 'surface',
  interactive = false,
  elevated = false,
  children,
  className,
  ...rest
}) {
  return (
    <Component
      className={cn(
        'od-card',
        tone === 'subtle' && 'od-card--subtle',
        tone === 'ink' && 'od-card--ink',
        tone === 'stage' && 'od-card--stage',
        interactive && 'od-card--interactive',
        elevated && 'od-card--elevated',
        className
      )}
      {...rest}
    >
      {children}
    </Component>
  );
}

export function CardHeader({ children, className, ...rest }) {
  return (
    <div className={cn('od-card-header', className)} {...rest}>
      {children}
    </div>
  );
}

export function CardTitle({ as: Component = 'h3', children, className, ...rest }) {
  return (
    <Component className={cn('od-card-title', className)} {...rest}>
      {children}
    </Component>
  );
}

export function CardDescription({ children, className, ...rest }) {
  return (
    <p className={cn('od-card-desc', className)} {...rest}>
      {children}
    </p>
  );
}

export function CardBody({ children, className, ...rest }) {
  return (
    <div className={cn('od-card-body', className)} {...rest}>
      {children}
    </div>
  );
}

export function CardFooter({ children, className, ...rest }) {
  return (
    <div className={cn('od-card-footer', className)} {...rest}>
      {children}
    </div>
  );
}

export default Card;
