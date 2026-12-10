/**
 * Lightweight class-name utility (replaces external clsx dependency).
 */
export function cn(...inputs) {
  const classes = [];
  for (const item of inputs) {
    if (!item) continue;
    if (typeof item === 'string') {
      classes.push(item);
    } else if (Array.isArray(item)) {
      const nested = cn(...item);
      if (nested) classes.push(nested);
    } else if (typeof item === 'object') {
      for (const [key, val] of Object.entries(item)) {
        if (val) classes.push(key);
      }
    }
  }
  return classes.join(' ');
}

export default cn;
