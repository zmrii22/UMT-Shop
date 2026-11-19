import { Stack } from 'expo-router';

export default function AdminLayout() {
  return (
    <Stack>
      <Stack.Screen
        name="dashboard"
        options={{
          title: 'Admin Console',
          headerBackTitle: '',
          headerShadowVisible: false,
          headerStyle: { backgroundColor: '#eef7f2' },
        }}
      />
      <Stack.Screen
        name="[section]"
        options={{
          headerBackTitle: '',
          headerShadowVisible: false,
          headerStyle: { backgroundColor: '#eef7f2' },
        }}
      />
    </Stack>
  );
}
