/**
 * LeaderboardScreen - weekly running leaderboard (Leaderboard tab).
 *
 * Paints the last board from cache, then refreshes from relays every time
 * the tab gains focus, and on pull-to-refresh. Data: NostrLeaderboardService.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { theme } from '../styles/theme';
import { TopBar } from '../components/ui/TopBar';
import { OstrichRefreshScrollView } from '../components/ui/OstrichRefreshScrollView';
import { LeaderboardCard } from '../components/leaderboard/LeaderboardCard';
import {
  NostrLeaderboardService,
  type WeeklyLeaderboard,
} from '../services/leaderboard/NostrLeaderboardService';

export const LeaderboardScreen: React.FC = () => {
  const [board, setBoard] = useState<WeeklyLeaderboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [myNpub, setMyNpub] = useState<string | undefined>();
  const inFlight = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem('@runstr:npub').then((npub) => setMyNpub(npub ?? undefined));
    NostrLeaderboardService.getCached().then((cached) => {
      if (cached) {
        setBoard((current) => current ?? cached);
        setLoading(false);
      }
    });
  }, []);

  const refresh = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    try {
      setBoard(await NostrLeaderboardService.refresh());
    } finally {
      inFlight.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  const onPullToRefresh = useCallback(() => {
    setRefreshing(true);
    refresh();
  }, [refresh]);

  const boards = (board?.boards ?? []).filter((b) => b.entries.length > 0);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <TopBar />
      <OstrichRefreshScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshing={refreshing}
        onRefresh={onPullToRefresh}
      >
        <Text style={styles.heading}>This week</Text>
        <Text style={styles.subheading}>Fastest runs since Monday, from Nostr</Text>

        {loading && boards.length === 0 ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={theme.colors.accent} />
          </View>
        ) : boards.length === 0 ? (
          <View style={styles.center}>
            <Ionicons name="trophy-outline" size={56} color={theme.colors.accent} />
            <Text style={styles.emptyTitle}>No runs yet this week</Text>
            <Text style={styles.emptyText}>
              Finish a 5K or longer and you'll show up here.
            </Text>
          </View>
        ) : (
          <View style={styles.boards}>
            {boards.map((b) => (
              <LeaderboardCard key={b.key} board={b} currentUserNpub={myNpub} />
            ))}
          </View>
        )}
      </OstrichRefreshScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },
  heading: {
    fontSize: 22,
    fontWeight: theme.typography.weights.semiBold,
    color: theme.colors.text,
  },
  subheading: {
    fontSize: 13,
    color: theme.colors.textMuted,
    marginTop: 4,
    marginBottom: 16,
  },
  boards: {
    gap: 12,
  },
  center: {
    alignItems: 'center',
    paddingHorizontal: 40,
    paddingVertical: 48,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: theme.typography.weights.semiBold,
    color: theme.colors.text,
    marginTop: 16,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 15,
    color: theme.colors.textMuted,
    textAlign: 'center',
    lineHeight: 22,
  },
});

export default LeaderboardScreen;
