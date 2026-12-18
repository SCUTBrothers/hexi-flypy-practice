export function hasOpenLayer(): boolean {
  if (document.querySelector('[role="dialog"]:not([hidden]), [data-open][data-slot$="-content"]')) {
    return true;
  }
  try {
    return Boolean(document.querySelector("[popover]:popover-open"));
  } catch {
    return false;
  }
}
