import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useColorScheme,
} from 'react-native';
import { checkForUpdate, getInstalledVersionName, VERSION_URL, type VersionInfo } from './checkForUpdate';

type Props = {
  /** Defaults to VERSION_URL in checkForUpdate.ts */
  versionUrl?: string;
  /** Open the website instead of the APK link directly. */
  openWebsite?: boolean;
  /** Minimum time between checks when the app returns to the foreground. */
  recheckIntervalMs?: number;
};

/**
 * Render once near the root of your app, e.g. <UpdatePrompt /> inside App.tsx.
 * Checks on launch and whenever the app comes back to the foreground.
 */
export function UpdatePrompt({ versionUrl = VERSION_URL, openWebsite = false, recheckIntervalMs = 15 * 60 * 1000 }: Props) {
  const [update, setUpdate] = useState<VersionInfo | null>(null);
  const [dismissedCode, setDismissedCode] = useState<number | null>(null);
  const lastCheck = useRef(0);
  const dark = useColorScheme() === 'dark';

  const runCheck = useCallback(async () => {
    lastCheck.current = Date.now();
    const info = await checkForUpdate(versionUrl);
    setUpdate(info);
  }, [versionUrl]);

  useEffect(() => {
    runCheck();
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active' && Date.now() - lastCheck.current > recheckIntervalMs) runCheck();
    });
    return () => sub.remove();
  }, [runCheck, recheckIntervalMs]);

  if (!update) return null;
  const forced = update.forceUpdate;
  const visible = forced || dismissedCode !== update.latestVersionCode;

  const dismiss = () => {
    if (!forced) setDismissedCode(update.latestVersionCode);
  };

  const openUpdate = async () => {
    const url = openWebsite && update.websiteUrl ? update.websiteUrl : update.apkUrl;
    try {
      await Linking.openURL(url);
    } catch {
      if (update.websiteUrl && url !== update.websiteUrl) await Linking.openURL(update.websiteUrl).catch(() => {});
    }
    // A forced dialog stays up. The user must install the new APK to continue.
    if (!forced) dismiss();
  };

  const notes = update.changelog
    .split(/\r?\n/)
    .map(l => l.replace(/^\s*[-*•]\s*/, '').trim())
    .filter(Boolean);

  const c = dark ? colors.dark : colors.light;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      // Android back button: ignored when the update is forced.
      onRequestClose={dismiss}
    >
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: c.card }]}>
          <Text style={[styles.title, { color: c.text }]}>
            {forced ? 'Update required' : 'Update available'}
          </Text>
          <Text style={[styles.sub, { color: c.muted }]}>
            Version {update.latestVersionName} is available. You have {getInstalledVersionName()}.
          </Text>

          {notes.length > 0 && (
            <ScrollView style={styles.notes} contentContainerStyle={{ paddingVertical: 4 }}>
              {notes.map((n, i) => (
                <Text key={i} style={[styles.note, { color: c.text }]}>
                  • {n}
                </Text>
              ))}
            </ScrollView>
          )}

          {forced && (
            <Text style={[styles.sub, { color: c.muted, marginTop: 8 }]}>
              This version is no longer supported. Please install the update to continue.
            </Text>
          )}

          <View style={styles.row}>
            {!forced && (
              <Pressable onPress={dismiss} style={[styles.btn, styles.btnGhost]} accessibilityRole="button">
                <Text style={[styles.btnText, { color: c.muted }]}>Later</Text>
              </Pressable>
            )}
            <Pressable
              onPress={openUpdate}
              style={({ pressed }) => [styles.btn, { backgroundColor: c.accent, opacity: pressed ? 0.85 : 1 }]}
              accessibilityRole="button"
            >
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
  card: { borderRadius: 16, padding: 20, maxHeight: '80%' },
  title: { fontSize: 20, fontWeight: '700', marginBottom: 6 },
  sub: { fontSize: 14, lineHeight: 20 },
  notes: { marginTop: 12, maxHeight: 220 },
  note: { fontSize: 15, lineHeight: 22 },
  row: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 20, gap: 8 },
  btn: { paddingVertical: 12, paddingHorizontal: 20, borderRadius: 10, minWidth: 96, alignItems: 'center' },
  btnGhost: { backgroundColor: 'transparent' },
  btnText: { fontSize: 16, fontWeight: '600' },
});
