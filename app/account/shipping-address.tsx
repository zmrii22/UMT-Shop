import * as Linking from 'expo-linking';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useEffect, useState } from 'react';

import { TextField } from '@/components/ui/text-field';
import { useAuth } from '@/hooks/use-auth';
import type { ShippingAddress } from '@/data/mock-addresses';
import { colors, shadows } from '@/lib/theme';
import { addShippingAddress, listShippingAddresses, removeShippingAddress, updateShippingAddress } from '@/services/shipping-service';

export default function ShippingAddressScreen() {
  const { user } = useAuth();
  const [addresses, setAddresses] = useState<ShippingAddress[]>([]);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [label, setLabel] = useState('Hostel');
  const [line1, setLine1] = useState('');
  const [line2, setLine2] = useState('');
  const [city, setCity] = useState('Kuala Nerus');
  const [stateName, setStateName] = useState('Terengganu');
  const [postalCode, setPostalCode] = useState('');
  const [country, setCountry] = useState('Malaysia');
  const [landmark, setLandmark] = useState('');
  const [note, setNote] = useState('');
  const [editingId, setEditingId] = useState<string>('');

  useEffect(() => {
    if (!user) {
      setAddresses([]);
      return;
    }

    listShippingAddresses(user.user_id).then(setAddresses).catch(() => setAddresses([]));
  }, [user]);

  const handleAdd = async () => {
    if (!user) {
      return;
    }

    if (!name.trim() || !phone.trim() || !line1.trim() || !city.trim() || !stateName.trim() || !postalCode.trim()) {
      Alert.alert('Missing fields', 'Please fill in recipient name, phone, address, city, state, and postal code.');
      return;
    }

    if (!/^\d{5}$/.test(postalCode.trim())) {
      Alert.alert('Invalid postal code', 'Postal code must be 5 digits.');
      return;
    }

    if (phone.trim().length < 9) {
      Alert.alert('Invalid phone', 'Please enter a valid contact number.');
      return;
    }

    try {
      if (editingId) {
        await updateShippingAddress(editingId, {
          name,
          phone,
          label,
          line1,
          line2,
          city,
          state: stateName,
          postalCode,
          country,
          landmark,
          note,
        });
      } else {
        await addShippingAddress(user.user_id, {
          name,
          phone,
          label,
          line1,
          line2,
          city,
          state: stateName,
          postalCode,
          country,
          landmark,
          note,
          primary: addresses.length === 0,
        });
      }
      const nextAddresses = await listShippingAddresses(user.user_id);
      setAddresses(nextAddresses);
      setEditingId('');
      setName('');
      setPhone('');
      setLabel('Hostel');
      setLine1('');
      setLine2('');
      setCity('Kuala Nerus');
      setStateName('Terengganu');
      setPostalCode('');
      setCountry('Malaysia');
      setLandmark('');
      setNote('');
    } catch (error) {
      Alert.alert('Address save failed', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const beginEdit = (address: ShippingAddress) => {
    setEditingId(address.id);
    setName(address.name);
    setPhone(address.phone);
    setLabel(address.label);
    setLine1(address.line1);
    setLine2(address.line2);
    setCity(address.city);
    setStateName(address.state);
    setPostalCode(address.postalCode);
    setCountry(address.country);
    setLandmark(address.landmark || '');
    setNote(address.note || '');
  };

  const cancelEdit = () => {
    setEditingId('');
    setName('');
    setPhone('');
    setLabel('Hostel');
    setLine1('');
    setLine2('');
    setCity('Kuala Nerus');
    setStateName('Terengganu');
    setPostalCode('');
    setCountry('Malaysia');
    setLandmark('');
    setNote('');
  };

  const handleDelete = async (addressId: string) => {
    try {
      await removeShippingAddress(addressId);
      setAddresses((current) => current.filter((address) => address.id !== addressId));
    } catch (error) {
      Alert.alert('Delete failed', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const openMap = async (address: ShippingAddress) => {
    const query = encodeURIComponent(
      [address.line1, address.line2, address.city, address.state, address.postalCode, address.country]
        .filter(Boolean)
        .join(', ')
    );
    const url = `https://www.google.com/maps/search/?api=1&query=${query}`;

    try {
      const supported = await Linking.canOpenURL(url);

      if (!supported) {
        Alert.alert('Maps unavailable', 'No supported maps app or browser was found.');
        return;
      }

      await Linking.openURL(url);
    } catch {
      Alert.alert('Maps unavailable', 'Unable to open the maps link right now.');
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ padding: 20, gap: 16 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      {addresses.map((address) => (
        <View key={address.id} style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.name}>{address.name}</Text>
            <View style={styles.badgeRow}>
              <Text style={styles.labelBadge}>{address.label}</Text>
              {address.primary ? <Text style={styles.badge}>Primary</Text> : null}
            </View>
          </View>
          <Text style={styles.body}>{address.phone}</Text>
          <Text style={styles.body}>{address.line1}</Text>
          <Text style={styles.body}>{address.line2}</Text>
          <Text style={styles.body}>
            {address.postalCode} {address.city}, {address.state}
          </Text>
          <Text style={styles.body}>{address.country}</Text>
          {address.landmark ? <Text style={styles.note}>Landmark: {address.landmark}</Text> : null}
          {address.note ? <Text style={styles.note}>{address.note}</Text> : null}
          <View style={styles.actions}>
            <Pressable style={styles.mapButton} onPress={() => void openMap(address)}>
              <Text style={styles.mapButtonText}>Open in Maps</Text>
            </Pressable>
            <Pressable style={styles.mapButton} onPress={() => beginEdit(address)}>
              <Text style={styles.mapButtonText}>Edit</Text>
            </Pressable>
            {!address.primary ? (
              <Pressable style={styles.deleteButton} onPress={() => void handleDelete(address.id)}>
                <Text style={styles.deleteButtonText}>Delete</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ))}

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>{editingId ? 'Edit Address' : 'Add New Address'}</Text>
        <TextField label="Recipient name" value={name} onChangeText={setName} />
        <TextField label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <TextField label="Address label" value={label} onChangeText={setLabel} placeholder="Hostel / Home / Campus" />
        <TextField label="Address line 1" value={line1} onChangeText={setLine1} placeholder="Room, block, street" />
        <TextField label="Address line 2" value={line2} onChangeText={setLine2} placeholder="Apartment, building, campus" />
        <View style={styles.doubleRow}>
          <View style={styles.flex}>
            <TextField label="City" value={city} onChangeText={setCity} />
          </View>
          <View style={styles.flex}>
            <TextField label="State" value={stateName} onChangeText={setStateName} />
          </View>
        </View>
        <View style={styles.doubleRow}>
          <View style={styles.flex}>
            <TextField label="Postal code" value={postalCode} onChangeText={setPostalCode} keyboardType="number-pad" />
          </View>
          <View style={styles.flex}>
            <TextField label="Country" value={country} onChangeText={setCountry} />
          </View>
        </View>
        <TextField label="Landmark" value={landmark} onChangeText={setLandmark} placeholder="Near gate / block / cafe" />
        <TextField label="Delivery note" value={note} onChangeText={setNote} placeholder="Extra instructions for rider" />
        <View style={styles.actions}>
          <Pressable style={styles.button} onPress={() => void handleAdd()}>
            <Text style={styles.buttonText}>{editingId ? 'Update Address' : 'Save Address'}</Text>
          </Pressable>
          {editingId ? (
            <Pressable style={styles.deleteButton} onPress={cancelEdit}>
              <Text style={styles.deleteButtonText}>Cancel Edit</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.sand },
  card: { borderRadius: 24, backgroundColor: colors.white, padding: 20, gap: 14, ...shadows.card },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { flex: 1, fontSize: 18, fontWeight: '700', color: colors.ink },
  labelBadge: {
    borderRadius: 999,
    backgroundColor: '#eff6ff',
    paddingHorizontal: 12,
    paddingVertical: 6,
    color: '#1d4ed8',
    fontSize: 12,
    fontWeight: '700',
  },
  badge: {
    borderRadius: 999,
    backgroundColor: colors.brand50,
    paddingHorizontal: 12,
    paddingVertical: 6,
    color: colors.brand700,
    fontSize: 12,
    fontWeight: '700',
  },
  body: { fontSize: 15, color: colors.slate600 },
  note: { fontSize: 14, color: colors.slate500 },
  sectionTitle: { fontSize: 20, fontWeight: '700', color: colors.ink },
  doubleRow: { flexDirection: 'row', gap: 12 },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  mapButton: {
    borderRadius: 16,
    backgroundColor: colors.brand50,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  mapButtonText: { fontSize: 13, fontWeight: '700', color: colors.brand700 },
  deleteButton: {
    borderRadius: 16,
    backgroundColor: '#fff1f2',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  deleteButtonText: { fontSize: 13, fontWeight: '700', color: colors.coral },
  button: { borderRadius: 22, backgroundColor: colors.brand600, paddingHorizontal: 20, paddingVertical: 16, flex: 1 },
  buttonText: { textAlign: 'center', fontSize: 16, fontWeight: '700', color: colors.white },
});
