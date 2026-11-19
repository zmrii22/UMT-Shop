export type AppUser = {
  $id: string;
  user_id: string;
  full_name: string;
  email: string;
  phone_number: string;
  password_hash: string;
  profile_picture: string;
  faculty_department: string;
  is_verified: boolean;
  created_at: string;
  name: string;
  role?: 'buyer' | 'seller' | 'admin';
  status?: 'active' | 'suspended' | 'banned';
  expo_push_token?: string;
  presence_status?: 'online' | 'offline';
  last_seen?: string;
};

export type SignupPayload = {
  name: string;
  email: string;
  phoneNumber?: string;
  facultyDepartment?: string;
  password: string;
};

export type UserProfile = {
  user_id: number;
  full_name: string;
  email: string;
  phone_number: string;
  password_hash: string;
  profile_picture: string;
  faculty_department: string;
  is_verified: boolean;
  created_at: string;
  role?: 'buyer' | 'seller' | 'admin';
  status?: 'active' | 'suspended' | 'banned';
  expo_push_token?: string;
  presence_status?: 'online' | 'offline';
  last_seen?: string;
};
