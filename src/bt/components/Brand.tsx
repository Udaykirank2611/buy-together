export default function Brand({ light = false }: { light?: boolean }) {
  return (
    <span className={'bt-brand' + (light ? ' bt-brand-light' : '')}>
      <svg aria-hidden="true" viewBox="0 0 42 40" fill="none">
        <path
          d="M7 14h19l1.9 18.1a2 2 0 0 1-2 2.2H5.2a2 2 0 0 1-2-2.2L5 15.8A2 2 0 0 1 7 14Z"
          fill="currentColor"
          opacity=".88"
        />
        <path
          d="M15.1 14V10a5.6 5.6 0 0 1 11.2 0v4"
          stroke="currentColor"
          strokeWidth="2.9"
          strokeLinecap="round"
        />
        <path
          d="m19 14 16.3-1.4a2 2 0 0 1 2.2 1.7L40 29.7a2 2 0 0 1-1.9 2.3l-17.4 1.6a2 2 0 0 1-2.2-1.8l-1.4-15.7A2 2 0 0 1 19 14Z"
          fill="currentColor"
          stroke="white"
          strokeWidth="1.8"
        />
        <path
          d="m23 17-.4-4.6a4 4 0 0 1 8-.8l.4 4.7"
          stroke="white"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </svg>
      <span>
        Deal<span>ationship</span>
      </span>
    </span>
  )
}
