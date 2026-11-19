import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import { Image } from 'expo-image';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useState } from 'react';

import { TextField } from '@/components/ui/text-field';
import { useAuth } from '@/hooks/use-auth';
import { colors, shadows } from '@/lib/theme';
import { updateCurrentUserProfile } from '@/services/auth-service';
import { uploadImagesToCloudinary } from '@/services/cloudinary-service';

export default function EditProfileScreen() {
  const { user, refreshSession } = useAuth();
  const [fullName, setFullName] = useState(user?.full_name ?? '');
  const [phoneNumber, setPhoneNumber] = useState(user?.phone_number ?? '');
  const [facultyDepartment, setFacultyDepartment] = useState(user?.faculty_department ?? '');
  const [profilePicture, setProfilePicture] = useState(user?.profile_picture ?? '');

  const uploadProfileAsset = async (asset: ImagePicker.ImagePickerAsset) => {
    try {
      const [uploadedUrl] = await uploadImagesToCloudinary([
        {
          uri: asset.uri,
          type: asset.mimeType ?? 'image/jpeg',
          name: asset.fileName ?? 'profile.jpg',
        },
      ]);

      setProfilePicture(uploadedUrl);
    } catch (error) {
      Alert.alert('Upload failed', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  const handlePickPhoto = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      Alert.alert('Gallery permission needed', 'Please allow photo library access to choose a profile picture.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
    });

    if (result.canceled || !result.assets.length) {
      return;
    }

    await uploadProfileAsset(result.assets[0]);
  };

  const handleTakePhoto = async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();

    if (!permission.granted) {
      Alert.alert('Camera permission needed', 'Please allow camera access to take your profile picture.');
      return;
    }

    const result = await ImagePicker.launchCameraAsync({
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
    });

    if (result.canceled || !result.assets.length) {
      return;
    }

    await uploadProfileAsset(result.assets[0]);
  };

  const handlePhotoAction = () => {
    Alert.alert('Profile photo', 'Choose how you want to update your picture.', [
      { text: 'Camera', onPress: () => void handleTakePhoto() },
      { text: 'Gallery', onPress: () => void handlePickPhoto() },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const handleSave = async () => {
    try {
      await updateCurrentUserProfile({
        full_name: fullName,
        phone_number: phoneNumber,
        faculty_department: facultyDepartment,
        profile_picture: profilePicture,
      });
      await refreshSession();
      Alert.alert('Profile updated', 'Your profile information has been saved.');
    } catch (error) {
      Alert.alert('Save failed', error instanceof Error ? error.message : 'Please try again.');
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ padding: 20, gap: 16 }}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      <View style={styles.card}>
        <Text style={styles.title}>Edit Profile</Text>
        <View style={styles.avatarWrap}>
          {profilePicture ? (
            <Image source={{ uri: profilePicture }} style={styles.avatar} />
          ) : (
            <View style={styles.avatarPlaceholder}>
              <Text style={styles.avatarText}>{fullName?.[0] ?? 'U'}</Text>
            </View>
          )}
          <Pressable style={styles.cameraButton} onPress={handlePhotoAction}>
            <Ionicons name="camera-outline" size={16} color={colors.white} />
          </Pressable>
        </View>

        <TextField label="Full name" value={fullName} onChangeText={setFullName} />
        <TextField label="Phone number" value={phoneNumber} onChangeText={setPhoneNumber} />
        <TextField label="Faculty / department" value={facultyDepartment} onChangeText={setFacultyDepartment} />
        <TextField label="Profile image URL" value={profilePicture} onChangeText={setProfilePicture} />
        <Pressable style={styles.button} onPress={() => void handleSave()}>
          <Text style={styles.buttonText}>Save Profile</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.sand },
  card: { borderRadius: 24, backgroundColor: colors.white, padding: 20, gap: 14, ...shadows.card },
  title: { fontSize: 22, fontWeight: '700', color: colors.ink },
  avatarWrap: { alignSelf: 'center', marginTop: 8 },
  avatar: { width: 96, height: 96, borderRadius: 48 },
  avatarPlaceholder: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.brand100 },
  avatarText: { fontSize: 34, fontWeight: '800', color: colors.brand700 },
  cameraButton: { position: 'absolute', right: -2, bottom: -2, width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 17, backgroundColor: colors.brand600 },
  button: { borderRadius: 18, backgroundColor: colors.brand600, paddingVertical: 16 },
  buttonText: { textAlign: 'center', fontSize: 16, fontWeight: '700', color: colors.white },
});
