export type ShippingAddress = {
  id: string;
  name: string;
  phone: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  label: string;
  landmark: string;
  note: string;
  primary: boolean;
};

export const mockAddresses: ShippingAddress[] = [
  {
    id: 'addr-1',
    name: 'Nurul Aina',
    phone: '0123456789',
    line1: 'Kolej Siswa 2, Room B-14',
    line2: 'Universiti Malaysia Terengganu',
    city: 'Kuala Nerus',
    state: 'Terengganu',
    postalCode: '21030',
    country: 'Malaysia',
    label: 'Hostel',
    landmark: 'Near guard post',
    note: 'Leave at guard post if unavailable.',
    primary: true,
  },
];
