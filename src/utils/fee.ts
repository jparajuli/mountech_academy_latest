/** What a course costs, as shown to people. An admin's own wording wins. */
export function feeLabel(course: { isPaid?: boolean | number; price?: number | null; priceLabel?: string | null }): string {
  if (!course.isPaid) return 'Free';
  if (course.priceLabel) return course.priceLabel;
  return course.price ? `$${course.price}` : 'Fee on request';
}
