// Which units the user works in. Weight, tape measurements and height each have their own, because people mix them: waist
// in inches with weight in kg, or a waist in inches and a height in cm. Everything is stored in kg and cm whatever is
// picked, so switching only changes what is shown and typed.
export const KG_LB = 2.2046226218, CM_IN = 2.54;
export const UNITS = { mass: ['kg', 'lb'], len: ['cm', 'in'], height: ['cm', 'in'] };

// `units` is the older single setting ('metric' or 'imperial'). It is still the weight's, and the other two follow it
// until they are picked, so profiles and backups from before keep working.
export function unitsOf(p) {
  const old = p.units === 'imperial', len = p.lenUnit || (old ? 'in' : 'cm');
  return { mass: old ? 'lb' : 'kg', len, height: p.heightUnit || len };
}
// Changes one and leaves the other two as they are now.
export function setUnit(p, group, unit) {
  const now = { ...unitsOf(p), [group]: unit };
  p.units = now.mass === 'lb' ? 'imperial' : 'metric'; p.lenUnit = now.len; p.heightUnit = now.height;
}
export const otherUnit = (group, unit) => UNITS[group].find((u) => u !== unit);
export const toUnit = (unit, v) => (v == null ? null : unit === 'lb' ? v * KG_LB : unit === 'in' ? v / CM_IN : v);
export const fromUnit = (unit, v) => (v == null ? null : unit === 'lb' ? v / KG_LB : unit === 'in' ? v * CM_IN : v);
