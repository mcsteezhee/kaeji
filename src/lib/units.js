// Which units the user works in. Weight, tape measurements and height each have their own, because people mix them: waist
// in inches with weight in kg, or a waist in inches and a height in cm. Everything is stored in kg, cm and
// kcal whatever is picked, so switching only changes what is shown and typed.
export const KG_LB = 2.2046226218, CM_IN = 2.54, KCAL_KJ = 4.184;
export const UNITS = { mass: ['kg', 'lb'], len: ['cm', 'in'], height: ['cm', 'in'], gym: ['kg', 'lb'], energy: ['kcal', 'kJ'] };

// `units` is the older single setting ('metric' or 'imperial'). It is still the weight's, and the other two follow it
// until they are picked, so profiles and backups from before keep working.
export function unitsOf(p) {
  const old = p.units === 'imperial', len = p.lenUnit || (old ? 'in' : 'cm');
  const mass = old ? 'lb' : 'kg';
  return { mass, len, height: p.heightUnit || len, gym: UNITS.gym.includes(p.gymUnit) ? p.gymUnit : mass, energy: p.energyUnit || 'kcal' };
}
// Changes one and leaves the others as they are now. The gym's follows the body weight's until it is picked.
export function setUnit(p, group, unit) {
  if (group === 'gym') { p.gymUnit = unit; return; }
  const now = { ...unitsOf(p), [group]: unit };
  p.units = now.mass === 'lb' ? 'imperial' : 'metric'; p.lenUnit = now.len; p.heightUnit = now.height; p.energyUnit = now.energy;
}
export const otherUnit = (group, unit) => UNITS[group].find((u) => u !== unit);
export const toUnit = (unit, v) => (v == null ? null : unit === 'lb' ? v * KG_LB : unit === 'in' ? v / CM_IN : unit === 'kJ' ? v * KCAL_KJ : v);
export const fromUnit = (unit, v) => (v == null ? null : unit === 'lb' ? v / KG_LB : unit === 'in' ? v * CM_IN : unit === 'kJ' ? v / KCAL_KJ : v);

// Heights in inches are shown and typed as feet and inches. 69.5 → [5, 9.5]. Rounded first, so 71.98 is 6 ft 0, not 5 ft 12.
export function feetInches(inches) {
  const t = Math.round(inches * 10) / 10, ft = Math.floor(t / 12);
  return [ft, Math.round((t - ft * 12) * 10) / 10];
}
// A height that was just typed, when its unit is switched. 172 cm becomes inches, but 69 or 5 typed under "cm" can only have
// been meant as inches or feet. Anything that makes no sense gives null.
export function switchHeight(v, to) {
  const ok = (cm) => cm >= 90 && cm <= 250;
  if (to === 'cm') return ok(v * CM_IN) ? v * CM_IN : ok(v) ? v : null;
  return ok(v) ? v / CM_IN : ok(v * CM_IN) ? v : ok(v * 12 * CM_IN) ? v * 12 : null;
}
