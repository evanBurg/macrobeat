import React from "react";

// Sort options as a row of chips, with what is being shown on the left
export const SortBar = ({ options, value, onChange, summary }) => (
  <div className="lb-sort">
    <span className="lb-count">{summary}</span>
    {options.length > 1 && (
      <div className="lb-chips" role="radiogroup" aria-label="Sort by">
        {options.map(option => (
          <button
            key={option.key}
            type="button"
            role="radio"
            aria-checked={option.key === value}
            className={`lb-chip ${option.key === value ? "lb-chip-on" : ""}`}
            onClick={() => onChange(option.key)}
          >
            {option.label}
          </button>
        ))}
      </div>
    )}
  </div>
);
