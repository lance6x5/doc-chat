// Inline SVG icons: one 24px grid, 1.75 stroke, round caps (styled by .icon in styles.css).
function Svg({ children, className = 'icon' }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

export const LockIcon = () => (
  <Svg>
    <rect x="5" y="10.5" width="14" height="10" rx="1.5" />
    <path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3" />
  </Svg>
);

export const PencilIcon = () => (
  <Svg>
    <path d="M4 20l1.2-4.4L15.8 5a1.9 1.9 0 0 1 2.7 0l.5.5a1.9 1.9 0 0 1 0 2.7L8.4 18.8z" />
    <path d="M14 6.8l3.2 3.2" />
  </Svg>
);

export const ChevronIcon = () => (
  <Svg className="icon chev">
    <path d="M9.5 6l6 6-6 6" />
  </Svg>
);

export const CopyIcon = () => (
  <Svg>
    <rect x="8.5" y="8.5" width="11" height="11" rx="1.5" />
    <path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5" />
  </Svg>
);

export const BookOpenIcon = () => (
  <Svg>
    <path d="M12 6.5C10 5 7 4.6 3.5 5.2v13c3.5-.6 6.5-.2 8.5 1.3 2-1.5 5-1.9 8.5-1.3v-13C17 4.6 14 5 12 6.5z" />
    <path d="M12 6.5v13" />
  </Svg>
);

/** Three leaning paperbacks, for the empty drop zone. */
export const ShelfArt = () => (
  <svg className="dropzone-art" viewBox="0 0 76 54" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
    <rect x="8" y="10" width="13" height="40" rx="1" />
    <path d="M8 18h13M8 42h13" />
    <rect x="24" y="6" width="13" height="44" rx="1" />
    <path d="M24 15h13M24 41h13" />
    <rect x="44" y="12" width="13" height="40" rx="1" transform="rotate(14 50 32)" />
    <path d="M2 51h72" strokeLinecap="round" />
  </svg>
);
