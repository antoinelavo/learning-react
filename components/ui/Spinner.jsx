import cx from './cx';

// Decorative loading circle in the current text color. Pair it with a text
// label or `aria-busy` so screen readers get the state too.
export default function Spinner({ className }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        'inline-block h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent',
        className
      )}
    />
  );
}
