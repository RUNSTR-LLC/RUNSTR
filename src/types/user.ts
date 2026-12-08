/**
 * User and Authentication Types
 * TypeScript definitions for users, authentication, and profiles
 */

// Authentication Types
export type AuthProvider = 'apple' | 'google' | 'nostr';

export interface User {
  id: string;
  email?: string;
  name: string;
  avatar?: string;
  npub: string; // Nostr public key
  nsec?: string; // Nostr private key (encrypted)
  role: 'member' | 'captain';
  teamId?: string;
  currentTeamId?: string;
  createdAt: string;
  lastSyncAt?: string;

  // Nostr Profile Data (from kind 0 events)
  bio?: string; // about field from Nostr profile
  website?: string; // website field from Nostr profile
  picture?: string; // picture field from Nostr profile (avatar URL)
  banner?: string; // banner field from Nostr profile (banner URL)
  lud16?: string; // Lightning address from Nostr profile
  displayName?: string; // display_name from Nostr profile
}

// Enhanced Authentication Types for Phase 1
export interface AuthResult {
  success: boolean;
  user?: User;
  needsOnboarding?: boolean;
  needsRoleSelection?: boolean;
  needsWalletCreation?: boolean;
  error?: string;
  nsec?: string; // Password for onboarding display
}

// Extended User interface with wallet info
export interface UserWithWallet extends User {
  personalWalletAddress?: string;
  lightningAddress?: string;
  walletBalance?: number;
  hasWalletCredentials?: boolean;
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}
