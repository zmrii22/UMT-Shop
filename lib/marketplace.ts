export const CATEGORY_OPTIONS = [
  { id: 1, label: 'Electronics', icon: 'laptop-outline' },
  { id: 2, label: 'Accessories', icon: 'watch-outline' },
  { id: 3, label: 'Tech', icon: 'hardware-chip-outline' },
  { id: 4, label: 'Stationery', icon: 'document-text-outline' },
  { id: 5, label: 'Lifestyle', icon: 'happy-outline' },
  { id: 6, label: 'Hostel', icon: 'bed-outline' },
  { id: 7, label: 'Food', icon: 'restaurant-outline' },
  { id: 8, label: 'Others', icon: 'apps-outline' },
] as const;

export const CONDITION_OPTIONS = ['New', 'Like New', 'Used', 'Good', 'Fair'] as const;

export function getCategoryLabel(categoryId: number) {
  return CATEGORY_OPTIONS.find((option) => option.id === categoryId)?.label ?? 'General';
}

export function getCategoryIcon(categoryLabel: string) {
  return (
    CATEGORY_OPTIONS.find((option) => option.label.toLowerCase() === categoryLabel.toLowerCase())?.icon ??
    'grid-outline'
  );
}
