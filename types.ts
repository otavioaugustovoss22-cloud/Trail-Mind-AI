export enum UserLevel {
  BEGINNER = 'Iniciante',
  INTERMEDIATE = 'Explorador',
  ADVANCED = 'Expert'
}

export interface UserProfile {
  name: string;
  email: string;
  level: UserLevel;
  weight?: number; 
  height?: number; 
  avatarUrl?: string;
  isPremium?: boolean;
  searchCount?: number;
  lastSearchReset?: string;
}

export interface Trail {
  id: string;
  name: string;
  location: string;
  distanceKm: number; 
  elevationGainM: number;
  difficulty: 'Fácil' | 'Moderada' | 'Difícil'; 
  estimatedTimeBase: string; 
  imageUrl: string;
  tags: string[];
  isBonus?: boolean;
}

export interface ChecklistItem {
  id: string;
  category: string;
  item: string;
  checked: boolean;
  required: boolean;
}

export interface AIPlan {
  trailId: string;
  bestTime: string; // Best start time
  estimatedDuration: string; // "3h 40m"
  waterLiters: number; // e.g. 2.5
  scenicHighlights: string[]; // "Cachoeira Alta", "Mirante Norte"
  equipment: string[]; // Trekking poles, GPS
  clothing: {
    upper: string;
    lower: string;
    footwear: string;
  };
  alerts: string[]; // "Possibilidade de chuva", "Terreno escorregadio"
  checklist: ChecklistItem[];
  weatherForecast: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'ai';
  text: string;
  isStreaming?: boolean;
}

export type ViewState = 'AUTH' | 'ONBOARDING' | 'DASHBOARD' | 'SCANNER' | 'PLANNER' | 'CHAT' | 'PAYMENT' | 'NAVIGATION';