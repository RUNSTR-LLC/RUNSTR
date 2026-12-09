/**
 * LeaderboardCard - one distance's weekly standings (top 10, "See more" up to
 * 25, and your position below if you're further down). Restored from the
 * v1.9.9 DailyLeaderboardCard without zaps or sharing.
 */

import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '../../styles/theme';
import { Avatar } from '../ui/Avatar';
import type { LeaderboardEntry, RaceBoard } from '../../services/leaderboard/NostrLeaderboardService';

const INITIAL_DISPLAY = 10;
const MAX_DISPLAY = 25;

interface LeaderboardCardProps {
  board: RaceBoard;
  currentUserNpub?: string;
}

const Row: React.FC<{ entry: LeaderboardEntry; isYou: boolean }> = ({ entry, isYou }) => (
  <View style={[styles.runnerRow, isYou && styles.userPositionRow]}>
    <View style={styles.rankBadge}>
      <Text style={styles.rankText}>{entry.rank}</Text>
    </View>
    <Avatar name={entry.name} imageUrl={entry.picture} size={28} />
    <Text style={styles.runnerName} numberOfLines={1}>
      {entry.name}
    </Text>
    <Text style={styles.runnerTime}>{entry.formattedScore}</Text>
  </View>
);

export const LeaderboardCard: React.FC<LeaderboardCardProps> = ({ board, currentUserNpub }) => {
  const [showAll, setShowAll] = useState(false);
  const { entries } = board;
  const limit = showAll ? MAX_DISPLAY : INITIAL_DISPLAY;
  const shown = entries.slice(0, limit);
  const you = currentUserNpub
    ? entries.find((e, i) => e.npub === currentUserNpub && i >= limit)
    : undefined;
  const runners = entries.length;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.iconContainer}>
          <Ionicons name="trophy" size={20} color={theme.colors.accent} />
        </View>
        <View style={styles.titleContainer}>
          <Text style={styles.title}>{board.title}</Text>
          <Text style={styles.distance}>{board.label}</Text>
        </View>
      </View>

      <View style={styles.statsRow}>
        <Ionicons name="people" size={16} color={theme.colors.textMuted} />
        <Text style={styles.statText}>
          {runners} {runners === 1 ? 'runner' : 'runners'}
        </Text>
      </View>

      {shown.map((entry) => (
        <Row key={entry.npub} entry={entry} isYou={entry.npub === currentUserNpub} />
      ))}

      {entries.length > INITIAL_DISPLAY && (
        <TouchableOpacity
          style={styles.seeMoreButton}
          onPress={() => setShowAll(!showAll)}
          activeOpacity={0.7}
        >
          <Text style={styles.seeMoreText}>
            {showAll ? 'Show less' : `See more (${Math.min(entries.length, MAX_DISPLAY) - INITIAL_DISPLAY})`}
          </Text>
          <Ionicons name={showAll ? 'chevron-up' : 'chevron-down'} size={16} color={theme.colors.accent} />
        </TouchableOpacity>
      )}

      {you && (
        <>
          <View style={styles.separator}>
            <View style={styles.separatorLine} />
            <Text style={styles.separatorText}>Your position</Text>
            <View style={styles.separatorLine} />
          </View>
          <Row entry={you} isYou />
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#0a0a0a',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1a1a1a',
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  iconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 140, 0, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  titleContainer: {
    flex: 1,
  },
  title: {
    fontSize: 17,
    fontWeight: '600',
    color: theme.colors.accent,
    marginBottom: 2,
  },
  distance: {
    fontSize: 13,
    color: theme.colors.textMuted,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#1a1a1a',
    marginBottom: 8,
  },
  statText: {
    fontSize: 13,
    color: theme.colors.textMuted,
    marginLeft: 6,
  },
  runnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 140, 0, 0.05)',
    borderRadius: 8,
    padding: 10,
    marginTop: 8,
  },
  userPositionRow: {
    borderWidth: 1,
    borderColor: theme.colors.accent,
    backgroundColor: 'rgba(255, 140, 0, 0.1)',
  },
  rankBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: theme.colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  rankText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#000',
  },
  runnerName: {
    flex: 1,
    fontSize: 14,
    color: theme.colors.text,
    marginLeft: 10,
    marginRight: 10,
  },
  runnerTime: {
    fontSize: 14,
    color: theme.colors.accent,
    fontWeight: '600',
  },
  seeMoreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    marginTop: 8,
    gap: 6,
  },
  seeMoreText: {
    fontSize: 14,
    color: theme.colors.accent,
    fontWeight: '500',
  },
  separator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 12,
    paddingHorizontal: 8,
  },
  separatorLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#1a1a1a',
  },
  separatorText: {
    color: theme.colors.textMuted,
    fontSize: 11,
    marginHorizontal: 8,
    textTransform: 'uppercase',
  },
});
