import { CATEGORY_LABELS, categorizeByBasis } from './categorize.js';

const normalize = (value) => String(value || '').trim().toLowerCase();

export const canViewAllCategories = (user) =>
  ['admin', 'superadmin'].includes(normalize(user?.role));

// Counts must come from the existing role-filtered report data, not all staff.
export function getVisibleCategories(user, counts) {
  if (!user) return [];
  return CATEGORY_LABELS.filter(({ key }) =>
    canViewAllCategories(user) || (counts?.[key] || 0) > 0
  );
}

// Rankings compare department peers; personal report permissions stay separate.
export function getDepartmentRankingEmployees(allEmployees, visibleEmployees, user, filters = {}) {
  if (!user) return [];
  const allowedDepartments = new Set(
    visibleEmployees.map((employee) => normalize(employee.department)).filter(Boolean)
  );
  const allowedCategories = new Set(
    visibleEmployees.map((employee) => categorizeByBasis(employee.incentiveCategory))
  );
  if (user.department) allowedDepartments.add(normalize(user.department));

  return allEmployees.filter((employee) => {
    const department = normalize(employee.department);
    if (!canViewAllCategories(user)) {
      if (!allowedDepartments.has(department)) return false;
      if (!allowedCategories.has(categorizeByBasis(employee.incentiveCategory))) return false;
    }
    if (filters.department && department !== normalize(filters.department)) return false;
    if (filters.category && categorizeByBasis(employee.incentiveCategory) !== filters.category) return false;
    if (filters.firm && employee.firm !== filters.firm) return false;
    if (filters.incentiveCategory && employee.incentiveCategory !== filters.incentiveCategory) return false;
    return true;
  });
}
