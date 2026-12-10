import { createContext, useContext } from 'react';
import { cn } from '@/lib/cn';

const TableHeadersContext = createContext([]);

export function useTableHeaders() {
  return useContext(TableHeadersContext);
}

export default function Table({ headers = [], caption, children, className }) {
  return (
    <TableHeadersContext.Provider value={headers}>
      <div className={cn('od-table-wrap', className)}>
        <table className="od-table">
          {caption && <caption className="od-sr-only">{caption}</caption>}
          <thead>
            <tr>
              {headers.map((h, i) => (
                <th key={i} scope="col">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </TableHeadersContext.Provider>
  );
}
