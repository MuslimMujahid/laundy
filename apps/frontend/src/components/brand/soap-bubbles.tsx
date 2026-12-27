/** Bubbles at the corner of a bar of soap. */
export function SoapBubbles() {
  return (
    <span aria-hidden="true" className="absolute -top-4.5 -right-3.5 size-14">
      <span className="bubble absolute top-0 left-0 size-5.5" />
      <span className="bubble absolute -top-0.5 right-0 size-10.5" />
      <span className="bubble absolute right-0 bottom-0 size-4" />
    </span>
  );
}
