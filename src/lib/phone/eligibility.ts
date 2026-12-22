/** Value alerts require an explicit opt-in and a valid conservative threshold. */
export function valueAlertsAllowed(edge: number, enabled: boolean, minimum: number): boolean {
  return enabled === true && Number.isFinite(edge) && Number.isFinite(minimum) && minimum >= 2 && minimum <= 20 && edge >= minimum;
}
