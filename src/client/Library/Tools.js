import React from "react";
import { SearchField } from "../Components/ui";
import { SortBar } from "./SortBar";

// Sticky search and sort controls shared by the three library lists
export const Tools = React.forwardRef(({ label, search, onSearch, options, sort, onSort, summary }, ref) => (
  <div className="lb-tools" ref={ref}>
    <div className="lb-search">
      <SearchField accessibilityLabel={`Search ${label}`} id={`search-${label}`} placeholder={`Search ${label}`} value={search} onChange={({ value }) => onSearch(value)} />
    </div>
    <SortBar options={options} value={sort} onChange={onSort} summary={summary} />
  </div>
));
