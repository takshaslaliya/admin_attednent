import './PageSkeleton.css';

/** Grey placeholder in the shape of a page, shown while a page or its data loads. */
export const PageSkeleton = ({ rows = 8, cards = true }: { rows?: number; cards?: boolean }) =>
  <div className="page-skeleton" role="status" aria-label="Loading">
    {cards && <div className="page-skeleton-cards">{[0, 1, 2, 3].map((i) => <span key={i} />)}</div>}
    <div className="page-skeleton-table">{Array.from({ length: rows }, (_, i) => <span key={i} />)}</div>
  </div>;
