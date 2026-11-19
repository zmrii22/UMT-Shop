import { Stack, router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { useAuth } from '@/hooks/use-auth';
import { colors, shadows } from '@/lib/theme';
import { createSupportTicket } from '@/services/support-service';

export default function SupportScreen() {
  const { user } = useAuth();
  const [category, setCategory] = useState('Order help');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submitTicket = async () => {
    if (!user) return;
    if (!subject.trim() || !message.trim()) {
      Alert.alert('Missing details', 'Please add a subject and describe the issue.');
      return;
    }

    setIsSubmitting(true);
    try {
      const ticket = await createSupportTicket({
        userId: user.user_id,
        category,
        subject: subject.trim(),
        message: message.trim(),
      });
      Alert.alert('Support connected', 'A support chat has been opened with admin.');
      router.push({ pathname: '/chat/[id]' as never, params: { id: ticket.threadId } as never });
    } catch (error) {
      Alert.alert('Support unavailable', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ padding: 20, gap: 16 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <Stack.Screen options={{ title: 'Customer Support' }} />
      <View style={styles.card}>
        <Text style={styles.title}>Customer support</Text>
        <Text style={styles.description}>Start with auto reply support. Admin can continue the conversation in chat.</Text>
        <Pressable style={styles.chip} onPress={() => router.push('/account/support-history' as never)}>
          <Text style={styles.chipText}>Open Support History</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.label}>Issue type</Text>
        <View style={styles.chipRow}>
          {['Order help', 'Tracking number', 'Payment', 'Product issue'].map((item) => (
            <Pressable key={item} style={[styles.chip, category === item && styles.chipActive]} onPress={() => setCategory(item)}>
              <Text style={[styles.chipText, category === item && styles.chipTextActive]}>{item}</Text>
            </Pressable>
          ))}
        </View>
        <TextInput value={subject} onChangeText={setSubject} placeholder="Subject" style={styles.input} />
        <TextInput
          value={message}
          onChangeText={setMessage}
          placeholder="Explain what happened"
          style={[styles.input, styles.textArea]}
          multiline
        />
        <Pressable style={[styles.button, isSubmitting && styles.buttonDisabled]} onPress={() => void submitTicket()}>
          <Text style={styles.buttonText}>{isSubmitting ? 'Connecting...' : 'Chat With Agent'}</Text>
        </Pressable>
      </View>

    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.sand },
  card: { borderRadius: 8, backgroundColor: colors.white, padding: 18, gap: 12, ...shadows.card },
  title: { fontSize: 24, fontWeight: '800', color: colors.ink },
  description: { fontSize: 15, lineHeight: 22, color: colors.slate600 },
  label: { fontSize: 14, fontWeight: '700', color: colors.ink },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 999, backgroundColor: '#eef2f7', paddingHorizontal: 12, paddingVertical: 8 },
  chipActive: { backgroundColor: colors.brand600 },
  chipText: { fontSize: 13, fontWeight: '700', color: colors.slate600 },
  chipTextActive: { color: colors.white },
  input: { borderRadius: 8, backgroundColor: '#f8fafc', paddingHorizontal: 14, paddingVertical: 13, fontSize: 15, color: colors.ink },
  textArea: { minHeight: 120, textAlignVertical: 'top' },
  button: { borderRadius: 8, backgroundColor: colors.brand600, paddingVertical: 15 },
  buttonDisabled: { opacity: 0.75 },
  buttonText: { textAlign: 'center', fontSize: 15, fontWeight: '800', color: colors.white },
});
