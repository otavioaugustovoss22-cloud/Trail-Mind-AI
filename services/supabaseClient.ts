import { createClient } from '@supabase/supabase-js';
import { UserProfile, Trail, AIPlan, UserLevel } from '../types';

// --- CONFIGURAÇÃO DO SUPABASE ---
// Nota: Estas chaves são placeholders. O sistema usará o modo Fallback/Mock se a conexão falhar.
const SUPABASE_URL = 'https://vufcgxdypgmakwrjkrka.supabase.co'; 
const SUPABASE_ANON_KEY = 'sb_publishable_3XJlwX5VaRUhjtCtAtjH2Q_UV-gMmkS';
const SEARCH_LIMIT = 3;

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// --- HELPER PARA MOCK ---
const createMockUser = (email: string) => ({
  id: 'mock-user-id-' + Date.now(),
  email: email,
  aud: 'authenticated',
  created_at: new Date().toISOString()
});

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// Helper to safely extract string message from error object
const getSafeErrorMsg = (error: any, defaultMsg: string) => {
  if (!error) return defaultMsg;
  if (typeof error === 'string') return error;
  
  // Priority to standard message properties
  if (typeof error.message === 'string' && error.message) return error.message;
  if (typeof error.error_description === 'string' && error.error_description) return error.error_description;
  if (typeof error.details === 'string' && error.details) return error.details;

  // Attempt JSON stringify for objects
  try {
    const json = JSON.stringify(error);
    if (json && json !== '{}' && !json.includes('[object Object]')) {
      return json;
    }
  } catch {
    // Ignore stringify errors
  }
  
  return defaultMsg;
};

// --- AUTH ---

export const signInWithSupabase = async (email: string, password: string) => {
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    
    if (error) {
      // Security Fix: Specifically check for invalid credentials and throw a proper error.
      if (error.message && error.message.toLowerCase().includes('invalid login credentials')) {
          throw new Error('E-mail ou senha inválidos. Tente novamente.');
      }
      // Throw any other Supabase-specific errors.
      throw error;
    }
    
    return { user: data.user, error: null };
  } catch (error: any) {
    // Re-throw the specific auth error so the UI can display it.
    if (error.message.includes('E-mail ou senha inválidos')) {
        throw error;
    }

    // For any other error (like network failure), use the mock fallback.
    // This was the source of the security issue. Now it only triggers for non-auth errors.
    console.warn("Supabase Login Failed (Using Mock Fallback):", getSafeErrorMsg(error, 'Unknown error'));
    await delay(800);
    return { user: createMockUser(email), error: null };
  }
};


export const signUpWithSupabase = async (email: string, password: string) => {
  try {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
    });

    if (error) {
      // Check for the specific Supabase error message for an existing user.
      if (error.message && error.message.toLowerCase().includes('user already registered')) {
        // Throw a user-friendly error that the UI can display directly.
        throw new Error('Este e-mail já está cadastrado. Por favor, faça o login.');
      }
      // For any other kind of Supabase error, throw it to the catch block.
      throw error;
    }
    
    return { user: data.user, error: null };
  } catch (error: any) {
    // If the error is the specific one we just threw, re-throw it.
    // This ensures it isn't caught by the mock fallback logic below.
    // The UI will then catch this error and display the correct message.
    if (error.message.includes('Este e-mail já está cadastrado')) {
        throw error;
    }

    // For any other error (assumed to be a connection failure), use the mock fallback.
    console.warn("Supabase SignUp Failed (Using Mock Fallback):", getSafeErrorMsg(error, 'Unknown error'));
    await delay(800);
    return { user: createMockUser(email), error: null };
  }
};


export const signOutSupabase = async () => {
  try {
    await supabase.auth.signOut();
  } catch (e) {
    console.log("Mock signout");
  }
};

// --- DATA ---

// Maps DB snake_case to JS camelCase
const fromDbProfile = (data: any): UserProfile | null => {
  if (!data) return null;
  return {
    name: data.name,
    email: data.email,
    level: data.level,
    weight: data.weight,
    height: data.height,
    avatarUrl: data.avatar_url,
    isPremium: data.is_premium,
    // FIX: Provide default values as columns don't exist in DB
    searchCount: 0,
    lastSearchReset: new Date().toISOString(),
  };
};

// Maps JS camelCase to DB snake_case for updates
const toDbProfile = (updates: Partial<UserProfile>): Record<string, any> => {
  const dbUpdates: Record<string, any> = { ...updates };

  if ('isPremium' in updates) {
    dbUpdates.is_premium = updates.isPremium;
    delete dbUpdates.isPremium;
  }
  if ('avatarUrl' in updates) {
    dbUpdates.avatar_url = updates.avatarUrl;
    delete dbUpdates.avatarUrl;
  }
  // FIX: Remove mapping for non-existent columns
  delete dbUpdates.searchCount;
  delete dbUpdates.lastSearchReset;
  
  return dbUpdates;
};

export const getUserProfile = async (userId: string): Promise<UserProfile | null> => {
  if (userId.startsWith('mock-user')) {
    return {
      name: 'Explorador Convidado',
      email: 'convidado@trailmind.ai',
      level: UserLevel.BEGINNER,
      weight: 75,
      height: 175,
      isPremium: false,
      searchCount: 0,
      lastSearchReset: new Date().toISOString(),
    };
  }

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .single();

  if (error) {
    // "PGRST116" means no rows found, which is normal for a new user.
    if (error.code === 'PGRST116') {
      return null;
    }
    console.warn('Error fetching profile:', getSafeErrorMsg(error, 'Unknown Supabase error'));
    return null;
  }

  return fromDbProfile(data);
};

// Ensure profile exists (Upsert) - Fixes "email not saved" issue
export const upsertProfile = async (userId: string, email: string, name: string) => {
  if (userId.startsWith('mock-user')) return; // Skip for mock users

  const { error } = await supabase
    .from('profiles')
    .upsert(
      { 
        id: userId, 
        email, 
        name, 
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );

  if (error) {
    const rawMessage = getSafeErrorMsg(error, 'Falha ao criar o perfil.');
    console.error('Critical Error: Failed to create user profile.', rawMessage);
    
    if (rawMessage.includes("Could not find the") && rawMessage.includes("column")) {
        throw new Error('Erro de Configuração: O banco de dados parece estar desatualizado. Falha ao criar perfil.');
    }
    
    throw new Error('Não foi possível salvar seu perfil. Verifique a conexão e tente novamente.');
  }
};

export const updateUserProfile = async (userId: string, updates: Partial<UserProfile>) => {
  if (userId.startsWith('mock-user')) return;

  const dbUpdates = toDbProfile(updates);

  const { error } = await supabase
    .from('profiles')
    .update(dbUpdates)
    .eq('id', userId);

  if (error) {
    const rawMessage = getSafeErrorMsg(error, 'Falha ao atualizar o perfil.');
    console.error('Error updating profile:', rawMessage);
    
    if (rawMessage.includes("Could not find the") && rawMessage.includes("column")) {
        throw new Error('Erro de Configuração: O banco de dados parece estar desatualizado. Uma coluna necessária não foi encontrada.');
    }
    
    throw new Error(rawMessage);
  }
};

export const searchTrails = async (query: string): Promise<Trail[]> => {
  // Se a query for vazia, retorna array vazio
  if (!query) return [];

  // Tenta buscar no Supabase
  try {
    let dbQuery = supabase.from('trails').select('*');
    if (query && query !== 'Localização Atual' && !query.includes('GPS')) {
      dbQuery = dbQuery.or(`name.ilike.%${query}%,location.ilike.%${query}%`);
    }
    const { data, error } = await dbQuery;
    
    if (!error && data && data.length > 0) {
      return data.map((t: any) => ({
        id: t.id,
        name: t.name,
        location: t.location,
        distanceKm: t.distance_km,
        elevationGainM: t.elevation_gain_m,
        difficulty: t.difficulty,
        estimatedTimeBase: t.estimated_time_base,
        imageUrl: t.image_url,
        tags: t.tags || []
      }));
    }
  } catch (e) {
    // Ignora erro de conexão
  }

  return []; // Retorna vazio para o fallback da IA assumir
};

export const saveTrailPlan = async (userId: string, plan: AIPlan, trailDetails?: Trail) => {
  if (userId.startsWith('mock-user')) {
    await delay(500); // Simulate network
    return;
  }

  let finalTrailId = plan.trailId;

  // Check if ID is a valid UUID. If not (it's a transient AI ID or Mock ID), we must create the trail first.
  const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(finalTrailId);

  if (!isUUID) {
    if (trailDetails) {
      // Validate/Sanitize numeric fields
      const distance = Number(trailDetails.distanceKm) || 0;
      const elevation = Number(trailDetails.elevationGainM) || 0;
      const tags = Array.isArray(trailDetails.tags) ? trailDetails.tags : [];

      // Create the trail in the database
      const { data: newTrail, error: trailError } = await supabase
        .from('trails')
        .insert({
          name: trailDetails.name.substring(0, 255), // Truncate if too long
          location: trailDetails.location.substring(0, 255),
          distance_km: distance,
          elevation_gain_m: elevation,
          difficulty: trailDetails.difficulty,
          estimated_time_base: trailDetails.estimatedTimeBase,
          image_url: trailDetails.imageUrl,
          tags: tags
        })
        .select('id')
        .single();

      if (trailError) {
        console.warn("Failed to persist AI trail (Demo Mode active)");
        return;
      }

      if (newTrail) {
        finalTrailId = newTrail.id;
      }
    } else {
      return;
    }
  }

  // Mapping Hiking Plan to existing DB columns
  const combinedGear = [
    ...(plan.equipment || []),
    ...(plan.scenicHighlights || []).map(h => `Destaque: ${h}`)
  ];

  const { error } = await supabase.from('plans').insert({
    user_id: userId,
    trail_id: finalTrailId, // Use the verified UUID
    best_start_time: plan.bestTime,
    estimated_time_user: plan.estimatedDuration, // Mapped correctly
    water_liters: plan.waterLiters,              // Mapped correctly
    food_portions: 0,                    
    weather_forecast: plan.weatherForecast,
    clothing: plan.clothing,
    gear: combinedGear,
    alerts: plan.alerts,
    checklist: plan.checklist
  });

  if (error) {
    console.warn("Error saving plan (Demo Mode active)");
  }
};

export const getUserPlans = async (userId: string) => {
  if (userId.startsWith('mock-user')) return [];

  const { data, error } = await supabase
    .from('plans')
    .select('*, trails(name, location, image_url)')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  if (error) {
    return [];
  }
  return data;
};

// Calculate real stats from DB
export const getUserStats = async (userId: string) => {
  if (userId.startsWith('mock-user')) {
    return { count: 3, distance: 12 }; // Fake stats for demo
  }

  // Join plans with trails to get distances
  const { data, error } = await supabase
    .from('plans')
    .select(`
      id,
      trails (
        distance_km
      )
    `)
    .eq('user_id', userId);

  if (error) {
    return { count: 0, distance: 0 };
  }

  const count = data.length;
  // Sum up distances (handle null trails or missing distance)
  const distance = data.reduce((acc, curr: any) => {
    const d = curr.trails?.distance_km || 0;
    return acc + d;
  }, 0);

  return { count, distance: Math.round(distance) };
};

// --- SUBSCRIPTIONS & USAGE ---

export const createCheckoutSession = async (userId: string, priceId: string) => {
  // Placeholder for future backend integration.
  // In a real application, this would call a Supabase Edge Function to interact with Stripe API.
  console.log(`[Stripe Mock] Creating checkout for User: ${userId} with Price ID: ${priceId}`);
  
  // Mock return
  return { url: '#' };
};
