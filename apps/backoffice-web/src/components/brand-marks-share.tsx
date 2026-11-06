/** The Facebook mark (the theme's own drawing of it on the article page). It takes the colour of the text around it. */
export function FacebookMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="9 9 14 14"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M23 16.0425C23 12.1769 19.8656 9.04248 16 9.04248C12.1344 9.04248 9 12.1769 9 16.0425C9 19.5362 11.5594 22.4322 14.9062 22.9578V18.0665H13.1284V16.0425H14.9062V14.5003C14.9062 12.7462 15.9516 11.7765 17.5503 11.7765C18.3162 11.7765 19.1175 11.9134 19.1175 11.9134V13.6362H18.2344C17.3653 13.6362 17.0934 14.1756 17.0934 14.73V16.0425H19.0347L18.7247 18.0665H17.0938V22.9584C20.4406 22.4331 23 19.5372 23 16.0425Z" />
    </svg>
  );
}

/** The X mark (the theme's own drawing of it on the article page). It takes the colour of the text around it. */
export function XMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="8.5 8.5 15 15"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M20.2932 9.23462H22.5833L17.5807 14.9669L23.4665 22.7685H18.8585L15.2468 18.0378L11.1188 22.7685H8.82654L14.1769 16.6352L8.5332 9.23569H13.2585L16.5183 13.5589L20.2932 9.23462ZM19.4879 21.3946H20.7572L12.5652 10.537H11.2041L19.4879 21.3946Z" />
    </svg>
  );
}
