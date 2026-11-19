import { mockAddresses, type ShippingAddress } from '@/data/mock-addresses';
import { deleteDocument, getCollection, getNextNumericId, isFirebaseConfigured, setDocument, updateDocument } from '@/lib/firebase';

export async function listShippingAddresses(userId: string): Promise<ShippingAddress[]> {
  if (!isFirebaseConfigured) {
    return mockAddresses;
  }

  try {
    const addresses = await getCollection<Record<string, unknown>>('shippingAddresses');
    return addresses
      .filter((address) => String(address.user_id ?? '') === String(userId))
      .map((address) => ({
        id: String(address.id ?? ''),
        name: String(address.name ?? ''),
        phone: String(address.phone ?? ''),
        line1: String(address.line1 ?? ''),
        line2: String(address.line2 ?? ''),
        city: String(address.city ?? ''),
        state: String(address.state ?? ''),
        postalCode: String(address.postalCode ?? ''),
        country: String(address.country ?? 'Malaysia'),
        label: String(address.label ?? 'Home'),
        landmark: String(address.landmark ?? ''),
        note: String(address.note ?? ''),
        primary: Boolean(address.primary),
      }));
  } catch {
    return mockAddresses;
  }
}

export async function addShippingAddress(userId: string, address: Omit<ShippingAddress, 'id'>) {
  const nextId = await getNextNumericId('shippingAddresses', 'numeric_id', 0);
  const id = `address-${nextId}`;

  await setDocument('shippingAddresses', id, {
    numeric_id: nextId,
    id,
    user_id: userId,
    ...address,
  });
}

export async function removeShippingAddress(addressId: string) {
  await deleteDocument('shippingAddresses', addressId);
}

export async function updateShippingAddress(addressId: string, patch: Partial<Omit<ShippingAddress, 'id'>>) {
  await updateDocument('shippingAddresses', addressId, patch);
}
