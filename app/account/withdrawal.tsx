import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { useAuth } from '@/hooks/use-auth';
import { colors, shadows } from '@/lib/theme';
import {
  createWithdrawalRequest,
  deleteWithdrawalAccountTemplate,
  getSellerAvailableBalance,
  listWithdrawalAccountTemplates,
  saveWithdrawalAccountTemplate,
  updateWithdrawalAccountTemplate,
} from '@/services/support-service';
import { formatCurrency } from '@/utils/currency';

export default function WithdrawalScreen() {
  const { user } = useAuth();
  const [bankName, setBankName] = useState('');
  const [accountName, setAccountName] = useState(user?.name ?? '');
  const [accountNumber, setAccountNumber] = useState('');
  const [amount, setAmount] = useState('');
  const [availableBalance, setAvailableBalance] = useState(0);
  const [savedAccounts, setSavedAccounts] = useState<
    Array<{ id: string; bankName: string; accountName: string; accountNumber: string }>
  >([]);
  const [selectedAccountId, setSelectedAccountId] = useState('');

  const reloadData = async () => {
    if (!user) return;
    const [balance, templates] = await Promise.all([
      getSellerAvailableBalance(user.user_id).catch(() => 0),
      listWithdrawalAccountTemplates(user.user_id).catch(() => []),
    ]);
    setAvailableBalance(balance);
    setSavedAccounts(templates);
    if (!templates.some((template) => template.id === selectedAccountId)) {
      setSelectedAccountId('');
    }
  };

  useEffect(() => {
    if (!user) return;
    void reloadData().then(() => undefined);
  }, [user]);

  useEffect(() => {
    if (!savedAccounts.length || selectedAccountId) {
      return;
    }
    const first = savedAccounts[0];
    setSelectedAccountId(first.id);
    setBankName(first.bankName);
    setAccountName(first.accountName);
    setAccountNumber(first.accountNumber);
  }, [savedAccounts, selectedAccountId]);

  const submitWithdrawal = async () => {
    if (!user) return;
    if (!bankName.trim() || !accountName.trim() || !accountNumber.trim() || Number(amount) <= 0) {
      Alert.alert('Missing bank details', 'Please complete bank name, account holder, account number, and amount.');
      return;
    }

    if (Number(amount) > availableBalance) {
      Alert.alert('Withdrawal limit', `You can withdraw up to ${formatCurrency(availableBalance)} only.`);
      return;
    }

    try {
      await saveWithdrawalAccountTemplate({
        sellerId: user.user_id,
        bankName: bankName.trim(),
        accountName: accountName.trim(),
        accountNumber: accountNumber.trim(),
      });
      await createWithdrawalRequest({
        sellerId: user.user_id,
        bankName: bankName.trim(),
        accountName: accountName.trim(),
        accountNumber: accountNumber.trim(),
        amount: Number(amount),
      });
      Alert.alert('Withdrawal requested', 'Admin will verify escrow balance and process your payout.');
      setAmount('');
      await reloadData();
    } catch (error) {
      Alert.alert('Unable to submit', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const handleUpdateSelectedAccount = async () => {
    if (!selectedAccountId) {
      Alert.alert('No account selected', 'Select a saved payout account first.');
      return;
    }
    if (!bankName.trim() || !accountName.trim() || !accountNumber.trim()) {
      Alert.alert('Missing account details', 'Please complete bank name, account holder, and account number.');
      return;
    }

    try {
      await updateWithdrawalAccountTemplate({
        accountId: selectedAccountId,
        bankName: bankName.trim(),
        accountName: accountName.trim(),
        accountNumber: accountNumber.trim(),
      });
      Alert.alert('Updated', 'Saved payout account has been updated.');
      await reloadData();
    } catch (error) {
      Alert.alert('Unable to update', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const handleDeleteSelectedAccount = async () => {
    if (!selectedAccountId) {
      Alert.alert('No account selected', 'Select a saved payout account first.');
      return;
    }

    Alert.alert('Delete account template?', 'This saved payout account will be removed.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void deleteWithdrawalAccountTemplate(selectedAccountId)
            .then(async () => {
              setSelectedAccountId('');
              setBankName('');
              setAccountName(user?.name ?? '');
              setAccountNumber('');
              await reloadData();
            })
            .catch((error: unknown) => {
              Alert.alert('Unable to delete', error instanceof Error ? error.message : 'Please try again.');
            });
        },
      },
    ]);
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ padding: 20, gap: 16 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <Stack.Screen options={{ title: 'Withdrawal' }} />
      <View style={styles.card}>
        <Text style={styles.title}>Seller withdrawal</Text>
        <Text style={styles.description}>Request payout after orders are completed and escrow is ready to release.</Text>
      </View>

      <View style={styles.card}>
        <View style={styles.balanceCard}>
          <Text style={styles.balanceLabel}>Available balance</Text>
          <Text style={styles.balanceValue}>{formatCurrency(availableBalance)}</Text>
        </View>
        {savedAccounts.length ? (
          <View style={styles.templatesWrap}>
            <Text style={styles.templatesTitle}>Saved payout accounts</Text>
            <Text style={styles.templatesHint}>Tap a saved account to auto-fill your withdrawal form.</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.templatesRow}>
              {savedAccounts.map((account) => {
                const active = selectedAccountId === account.id;
                const masked = account.accountNumber.length > 4
                  ? `****${account.accountNumber.slice(-4)}`
                  : account.accountNumber;
                return (
                  <Pressable
                    key={account.id}
                    style={[styles.templateChip, active && styles.templateChipActive]}
                    onPress={() => {
                      setSelectedAccountId(account.id);
                      setBankName(account.bankName);
                      setAccountName(account.accountName);
                      setAccountNumber(account.accountNumber);
                    }}
                  >
                    <Text style={[styles.templateChipTitle, active && styles.templateChipTitleActive]}>{account.bankName}</Text>
                    <Text style={[styles.templateChipMeta, active && styles.templateChipMetaActive]}>
                      {account.accountName} | {masked}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <View style={styles.templateActions}>
              <Pressable style={styles.templateActionButton} onPress={() => void handleUpdateSelectedAccount()}>
                <Text style={styles.templateActionText}>Edit Selected</Text>
              </Pressable>
              <Pressable style={[styles.templateActionButton, styles.templateActionDanger]} onPress={() => void handleDeleteSelectedAccount()}>
                <Text style={[styles.templateActionText, styles.templateActionDangerText]}>Delete Selected</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
        <View style={styles.fieldBlock}>
          <Text style={styles.fieldLabel}>Bank name</Text>
          <Text style={styles.fieldHint}>Example: Maybank, CIMB, Bank Islam</Text>
          <TextInput value={bankName} onChangeText={setBankName} placeholder="Bank name" style={styles.input} />
        </View>
        <View style={styles.fieldBlock}>
          <Text style={styles.fieldLabel}>Account holder name</Text>
          <Text style={styles.fieldHint}>Use the exact name registered with your bank account.</Text>
          <TextInput value={accountName} onChangeText={setAccountName} placeholder="Account holder name" style={styles.input} />
        </View>
        <View style={styles.fieldBlock}>
          <Text style={styles.fieldLabel}>Bank account number</Text>
          <Text style={styles.fieldHint}>Digits only, no spaces or symbols.</Text>
          <TextInput value={accountNumber} onChangeText={setAccountNumber} placeholder="Account number" keyboardType="number-pad" style={styles.input} />
        </View>
        <View style={styles.fieldBlock}>
          <Text style={styles.fieldLabel}>Amount (RM)</Text>
          <Text style={styles.fieldHint}>Must be less than or equal to your available balance.</Text>
          <TextInput value={amount} onChangeText={setAmount} placeholder="Amount RM" keyboardType="numeric" style={styles.input} />
        </View>
        <Pressable style={styles.button} onPress={() => void submitWithdrawal()}>
          <Text style={styles.buttonText}>Request Withdrawal</Text>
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
  balanceCard: { borderRadius: 8, backgroundColor: colors.brand50, padding: 14 },
  balanceLabel: { fontSize: 13, fontWeight: '700', color: colors.brand700 },
  balanceValue: { marginTop: 4, fontSize: 26, fontWeight: '900', color: colors.ink },
  templatesWrap: { gap: 8 },
  templatesTitle: { fontSize: 13, fontWeight: '800', color: colors.ink },
  templatesHint: { fontSize: 12, color: colors.slate600 },
  templatesRow: { gap: 8 },
  templateChip: { borderRadius: 12, backgroundColor: colors.brand50, paddingHorizontal: 12, paddingVertical: 9, minWidth: 180 },
  templateChipActive: { backgroundColor: colors.brand700 },
  templateChipTitle: { fontSize: 12, fontWeight: '900', color: colors.brand700 },
  templateChipTitleActive: { color: colors.white },
  templateChipMeta: { marginTop: 2, fontSize: 11, color: colors.slate600 },
  templateChipMetaActive: { color: colors.white },
  templateActions: { flexDirection: 'row', gap: 8 },
  templateActionButton: { flex: 1, borderRadius: 10, backgroundColor: colors.brand50, paddingVertical: 9 },
  templateActionText: { textAlign: 'center', fontSize: 12, fontWeight: '800', color: colors.brand700 },
  templateActionDanger: { backgroundColor: '#fff1f2' },
  templateActionDangerText: { color: '#be123c' },
  fieldBlock: { gap: 5 },
  fieldLabel: { fontSize: 13, fontWeight: '800', color: colors.ink },
  fieldHint: { fontSize: 12, color: colors.slate600 },
  input: { borderRadius: 8, backgroundColor: '#f8fafc', paddingHorizontal: 14, paddingVertical: 13, fontSize: 15, color: colors.ink },
  button: { borderRadius: 8, backgroundColor: colors.brand600, paddingVertical: 15 },
  buttonText: { textAlign: 'center', fontSize: 15, fontWeight: '800', color: colors.white },
});
