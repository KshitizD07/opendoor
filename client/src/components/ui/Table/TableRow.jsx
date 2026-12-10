import { Children, cloneElement, isValidElement } from 'react';
import { cn } from '@/lib/cn';
import { useTableHeaders } from './Table';

export default function TableRow({ children, onClick, selected, className }) {
  const headers = useTableHeaders();

  const enhancedChildren = Children.map(children, (child, index) => {
    if (!isValidElement(child)) return child;
    const headerLabel = child.props.label ?? headers[index];
    if (!headerLabel) return child;
    return cloneElement(child, { label: headerLabel });
  });

  return (
    <tr
      onClick={onClick}
      className={cn(
        onClick && 'od-table-row--clickable',
        selected && 'od-table-row--selected',
        className
      )}
    >
      {enhancedChildren}
    </tr>
  );
}
