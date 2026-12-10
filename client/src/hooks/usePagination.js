import { useState } from 'react';

/**
 * Simple client-side pagination state manager.
 *
 * @param {number} totalItems
 * @param {number} [perPage=20]
 * @returns pagination controls
 */
export default function usePagination(totalItems, perPage = 20) {
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(totalItems / perPage));

  return {
    page,
    totalPages,
    hasNext: page < totalPages,
    hasPrev: page > 1,
    goNext:  () => setPage((p) => Math.min(p + 1, totalPages)),
    goPrev:  () => setPage((p) => Math.max(p - 1, 1)),
    goTo:    (n) => setPage(Math.min(Math.max(1, n), totalPages)),
    reset:   () => setPage(1),
    offset:  (page - 1) * perPage,
  };
}
