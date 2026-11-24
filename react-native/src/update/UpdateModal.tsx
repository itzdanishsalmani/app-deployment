import React from 'react';
import { Linking, Modal, Pressable, StyleSheet, Text, View, useColorScheme } from 'react-native';

// EDIT: your deployed download site (the page with the "Download APK" button).
export const DOWNLOAD_PAGE_URL = 'https://your-project.vercel.app/';

type Props = {
  /** Set from your own version-check API (e.g. appUpdateRequired === true). */
  visible: boolean;
  /** If true the user can't dismiss the modal. */
  forced?: boolean;
  message?: string;
  onDismiss?: () => void;
  downloadPageUrl?: string;
};

/**
 * Controlled modal. Your API decides when to show it; "Update" opens the download website
 * in the browser, where the user taps "Download APK" and then installs the file.
 *
 * Usage:
 *   const [needsUpdate, setNeedsUpdate] = useState(false);
 *   // after your API call: setNeedsUpdate(res.appUpdateRequired === true);
 *   <UpdateModal visible={needsUpdate} forced onDismiss={() => setNeedsUpdate(false)} />
 */
export function UpdateModal({
  visible,
  forced = false,
  message = 'A new version of the app is available. Tap Update to open the download page, then download and install it.',
  onDismiss,
  downloadPageUrl = DOWNLOAD_PAGE_URL,
}: Props) {
  const dark = useColorScheme() === 'dark';
  const c = dark ? colors.dark : colors.light;

  const openDownloadPage = () => {
    Linking.openURL(downloadPageUrl).catch(() => {});
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (!forced) onDismiss?.();
      }}
    >
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: c.card }]}>
          <Text style={[styles.title, { color: c.text }]}>{forced ? 'Update required' : 'Update available'}</Text>
          <Text style={[styles.body, { color: c.muted }]}>{message}</Text>
          <View style={styles.row}>
            {!forced && (
              <Pressable onPress={onDismiss} style={styles.btn}>
                <Text style={[styles.btnText, { color: c.muted }]}>Later</Text>
              </Pressable>
            )}
            <Pressable onPress={openDownloadPage} style={[styles.btn, { backgroundColor: c.accent }]}>
              <Text style={[styles.btnText, { color: c.accentText }]}>Update</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const colors = {
  light: { card: '#ffffff', text: '#14181f', muted: '#5b6472', accent: '#0f766e', accentText: '#ffffff' },
  dark: { card: '#171b22', text: '#e8ebf0', muted: '#9aa3b2', accent: '#2dd4bf', accentText: '#04201d' },
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 24 },
  card: { borderRadius: 16, padding: 20 },
  title: { fontSize: 20, fontWeight: '700', marginBottom: 8 },
  body: { fontSize: 15, lineHeight: 22 },
  row: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 20, gap: 8 },
  btn: { paddingVertical: 12, paddingHorizontal: 20, borderRadius: 10, minWidth: 96, alignItems: 'center' },
  btnText: { fontSize: 16, fontWeight: '600' },
});
