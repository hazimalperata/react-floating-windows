/**
 * The search button of the landing page's top bar. The dialog and its script are in
 * components/Search.astro, which finds this button by `data-search-open`; the markup is the same
 * as components/SearchButton.astro, so both bars look alike.
 */
export function SearchButton() {
  return (
    <button type="button" className="search-button" data-search-open aria-haspopup="dialog">
      <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
        <circle cx="6.5" cy="6.5" r="4.6" fill="none" stroke="currentColor" strokeWidth="2.2" />
        <path d="M10.2 10.2l4 4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
      <span className="search-button__label">Search</span>
    </button>
  );
}
