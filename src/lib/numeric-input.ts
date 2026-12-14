export function numericValueAfterFocus(value: string): string {
  return value === "0" ? "" : value;
}

export function numericValueAfterBlur(value: string): string {
  return value.trim() === "" ? "0" : value;
}
