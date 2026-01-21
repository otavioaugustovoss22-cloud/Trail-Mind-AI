import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { ViewState, UserProfile, UserLevel, Trail, AIPlan, ChecklistItem, ChatMessage } from './types';
import { generateTrailPlan, createChatSession, sendChatMessageStream, resetChat, findNearbyTrailsAI, getSuggestedTrail } from './services/geminiService';
import { 
  signInWithSupabase, 
  signUpWithSupabase, 
  updateUserProfile, 
  getUserProfile, 
  upsertProfile, 
  searchTrails,
  saveTrailPlan,
  signOutSupabase,
  getUserStats,
  createCheckoutSession,
  supabase
} from './services/supabaseClient';
import { Card } from './components/Card';
import { 
  MapPin, Mountain, User, Clock, 
  ChevronRight, Search, ArrowLeft, LogOut,
  Droplets, Utensils, Shirt, CheckCircle2, Circle,
  AlertTriangle, Navigation, Footprints, Wind, CheckSquare,
  Thermometer, MessageCircle, Send, Sparkles,
  Map as MapIcon, Compass, CloudSun, Tent,
  CheckCircle2 as SuccessIcon,
  AlertTriangle as ErrorIcon,
  Star, Mail, Lock, CreditCard, Calendar, SlidersHorizontal
} from './components/Icons';
import { GenerateContentResponse } from '@google/genai';

// --- UTILS ---

const getErrorMessage = (error: unknown): string => {
  if (!error) return "Erro desconhecido";
  if (typeof error === 'string') return error;
  if (error instanceof Error) return error.message;

  if (typeof error === 'object') {
    const err = error as any;
    if (typeof err.message === 'string' && err.message) return err.message;
    if (typeof err.error_description === 'string' && err.error_description) return err.error_description;
    
    // Recursive check
    if (err.message && typeof err.message === 'object') {
      return getErrorMessage(err.message);
    }
  }
  return "Ocorreu um erro inesperado.";
};

// --- CONSTANTS ---
const DAILY_SEARCH_LIMIT = 3;

// --- COMPONENTS ---

const Toast: React.FC<{ message: string; type: 'success' | 'error'; onClose: () => void }> = ({ message, type, onClose }) => {
  useEffect(() => {
    const timer = setTimeout(onClose, 4000);
    return () => clearTimeout(timer);
  }, [onClose]);

  return (
    <div className={`fixed top-6 left-1/2 -translate-x-1/2 z-[100] flex items-center gap-3 px-6 py-4 rounded-2xl shadow-2xl backdrop-blur-xl animate-fade-in border ${
      type === 'success' 
        ? 'bg-emerald-900/60 border-emerald-500/30 text-emerald-100' 
        : 'bg-red-900/60 border-red-500/30 text-red-100'
    }`}>
      {type === 'success' ? <SuccessIcon className="w-5 h-5 text-emerald-400" /> : <ErrorIcon className="w-5 h-5 text-red-400" />}
      <span className="font-medium text-sm">{message}</span>
    </div>
  );
};

interface OnboardingProps {
  onComplete: (level: UserLevel, weight: number, height: number) => void;
  initialData?: UserProfile | null;
  isLoading: boolean;
}

const OnboardingView: React.FC<OnboardingProps> = ({ onComplete, initialData, isLoading }) => {
  const [localLevel, setLocalLevel] = useState<UserLevel>(initialData?.level || UserLevel.BEGINNER);
  const [localWeight, setLocalWeight] = useState(initialData?.weight || 70);
  const [localHeight, setLocalHeight] = useState(initialData?.height || 170);
  const [description, setDescription] = useState('');

  const levelDescriptions = {
    [UserLevel.BEGINNER]: "Perfeito para quem está começando. A IA recomendará trilhas mais curtas, com menos elevação e fornecerá dicas detalhadas de segurança.",
    [UserLevel.INTERMEDIATE]: "Para quem já tem alguma experiência. A IA buscará desafios moderados e focará em otimizar seu equipamento e tempo.",
    [UserLevel.ADVANCED]: "Para os veteranos das trilhas. A IA focará em performance, sugerindo rotas desafiadoras e equipamentos técnicos."
  };

  useEffect(() => {
    setDescription(levelDescriptions[localLevel]);
  }, [localLevel]);

  return (
    <div className="min-h-screen bg-slate-950 p-6 flex flex-col items-center justify-center max-w-md mx-auto text-slate-100 animate-fade-in">
      <div className="w-full">
        <div className="mb-10 text-center">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-emerald-500/10 mb-6 border border-emerald-500/30 shadow-[0_0_40px_-10px_rgba(16,185,129,0.3)]">
             <Mountain className="w-10 h-10 text-emerald-400" />
          </div>
          <h2 className="text-3xl font-bold mb-3 tracking-tight">Perfil do Explorador</h2>
          <p className="text-slate-400">Personalize sua experiência de trilha.</p>
        </div>

        <div className="space-y-6">
          <div className="glass p-6 rounded-3xl">
            <label className="block text-xs font-bold text-emerald-500 uppercase tracking-wider mb-4 flex items-center gap-2">
              <Compass className="w-4 h-4" /> Nível de Experiência
            </label>
            <div className="space-y-3">
              {[UserLevel.BEGINNER, UserLevel.INTERMEDIATE, UserLevel.ADVANCED].map((l) => (
                <button
                  key={l}
                  onClick={() => setLocalLevel(l)}
                  className={`w-full p-4 rounded-xl border text-left transition-all duration-300 flex justify-between items-center ${localLevel === l ? 'border-emerald-500 bg-emerald-500/10 text-white shadow-lg shadow-emerald-900/20' : 'border-slate-800 bg-slate-800/50 hover:bg-slate-800 hover:border-slate-700 text-slate-400'}`}
                >
                  <span className="font-medium text-sm">{l}</span>
                  {localLevel === l && <CheckCircle2 className="w-5 h-5 text-emerald-400" />}
                </button>
              ))}
            </div>
            <div className="mt-4 min-h-[70px] flex items-center justify-center">
              {description && (
                <p className="text-xs text-slate-400 text-center leading-relaxed animate-fade-in px-2">{description}</p>
              )}
            </div>
          </div>
          
          <div className="grid grid-cols-2 gap-4">
             <div className="glass p-5 rounded-2xl">
               <label className="text-[10px] text-emerald-500 font-bold uppercase mb-2 block tracking-wider">Peso (kg)</label>
               <input type="number" value={localWeight} onChange={e => setLocalWeight(Number(e.target.value))} className="w-full bg-transparent text-2xl font-bold text-white outline-none placeholder-slate-600" />
             </div>
             <div className="glass p-5 rounded-2xl">
               <label className="text-[10px] text-emerald-500 font-bold uppercase mb-2 block tracking-wider">Altura (cm)</label>
               <input type="number" value={localHeight} onChange={e => setLocalHeight(Number(e.target.value))} className="w-full bg-transparent text-2xl font-bold text-white outline-none placeholder-slate-600" />
             </div>
          </div>

          <button 
            onClick={() => onComplete(localLevel, localWeight, localHeight)}
            disabled={isLoading}
            className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-4 rounded-xl transition-all shadow-lg shadow-emerald-900/50 active:scale-[0.98] mt-6 disabled:opacity-70 flex items-center justify-center gap-2"
          >
            {isLoading ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"/> : "Iniciar Jornada"}
          </button>
        </div>
      </div>
    </div>
  );
};

const FloatingAIButton: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <button 
    onClick={onClick}
    className="fixed bottom-6 right-6 w-14 h-14 bg-gradient-to-tr from-emerald-600 to-emerald-400 rounded-full shadow-2xl shadow-emerald-600/40 flex items-center justify-center text-white z-50 hover:scale-110 active:scale-95 transition-all duration-300 border-2 border-white/10"
  >
    <Sparkles className="w-6 h-6 animate-pulse" />
  </button>
);

export default function App() {
  // --- STATE ---
  const [view, setView] = useState<ViewState>('AUTH');
  const [lastView, setLastView] = useState<ViewState>('DASHBOARD');
  const [isSignUp, setIsSignUp] = useState(false);
  const [sessionUser, setSessionUser] = useState<any | null>(null); 
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null); 
  
  // Real stats & AI suggestions
  const [userStats, setUserStats] = useState({ count: 0, distance: 0 });
  const [suggestedTrail, setSuggestedTrail] = useState<(Trail & { reason: string }) | null>(null);
  const [isFetchingSuggestion, setIsFetchingSuggestion] = useState(false);

  const [locationInput, setLocationInput] = useState('');
  const [isLocating, setIsLocating] = useState(false);
  const [foundTrails, setFoundTrails] = useState<Trail[]>([]);
  const [filters, setFilters] = useState<{ difficulty: Trail['difficulty'] | null }>({ difficulty: null });
  const [selectedTrail, setSelectedTrail] = useState<Trail | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [plan, setPlan] = useState<AIPlan | null>(null);
  
  // Subscription & Payment State
  const [isPaying, setIsPaying] = useState(false);
  const [cardName, setCardName] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');

  // Chat State
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [isChatLoading, setIsChatLoading] = useState(false);
  const [chatContext, setChatContext] = useState<'GENERAL' | 'TRAIL'>('GENERAL');
  const chatEndRef = useRef<HTMLDivElement>(null);

  // Form states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoadingAuth, setIsLoadingAuth] = useState(false);
  const [isLoadingProfile, setIsLoadingProfile] = useState(false);
  
  // Initialization state
  const [isInitializing, setIsInitializing] = useState(true);

  // Toast state
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  // Memoize onClose to prevent toast weirdness
  const closeToast = useCallback(() => setNotification(null), []);

  const showToast = (message: string, type: 'success' | 'error') => {
    setNotification({ message, type });
  };

  useEffect(() => {
    // Initial Session Check
    const initSession = async () => {
      setIsInitializing(true);
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          setSessionUser(session.user);
          // Parallel fetch for speed
          const [profile, stats] = await Promise.all([
            getUserProfile(session.user.id),
            getUserStats(session.user.id)
          ]);
          
          if (profile) {
             // --- DAILY USAGE LOGIC ---
            let dailyCount = 0;
            if (!profile.isPremium) {
                try {
                    const usageKey = `usage_v1_${session.user.id}`;
                    const usageData = localStorage.getItem(usageKey);
                    const today = new Date().toISOString().split('T')[0];
                    if (usageData) {
                        const parsed = JSON.parse(usageData);
                        if (parsed.date === today) {
                            dailyCount = parsed.count || 0;
                        } else {
                            localStorage.setItem(usageKey, JSON.stringify({ count: 0, date: today }));
                        }
                    } else {
                        localStorage.setItem(usageKey, JSON.stringify({ count: 0, date: today }));
                    }
                } catch(e) {
                    console.error("Failed to parse usage data from localStorage", e);
                }
            }
            setUserProfile({ ...profile, searchCount: dailyCount });
             // --- END DAILY USAGE LOGIC ---
             setUserStats(stats);
             if (!profile.level) setView('ONBOARDING');
             else setView('DASHBOARD');
          } else {
             setView('ONBOARDING');
          }
        } else {
          setView('AUTH');
        }
      } catch (e) {
        console.error("Session check failed", e);
        setView('AUTH');
      } finally {
        setIsInitializing(false);
      }
    };

    initSession();

    // Subscription for future changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      // Avoid listener actions during manual login/signup process
      if (isLoadingAuth) return;

      setSessionUser(session?.user || null);
      if (session?.user) {
        // Only refetch if the user changes or there's no profile
        if (!userProfile || userProfile.email !== session.user.email) { 
           const profile = await getUserProfile(session.user.id);
           setUserProfile(profile);
           const stats = await getUserStats(session.user.id);
           setUserStats(stats);
        }
      } else if (!isInitializing) {
          setUserProfile(null);
          setView('AUTH');
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  // Proactive AI Suggestions & Stats Refresh
  useEffect(() => {
    if (view === 'DASHBOARD' && sessionUser && userProfile) {
      getUserStats(sessionUser.id).then(setUserStats);
      
      // Fetch suggestion only if we don't have one
      if (!suggestedTrail) {
        setIsFetchingSuggestion(true);
        getSuggestedTrail(userProfile)
          .then(setSuggestedTrail)
          .finally(() => setIsFetchingSuggestion(false));
      }
    }
  }, [view, sessionUser, userProfile]);

  useEffect(() => {
    if (view === 'CHAT' && chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages, view]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoadingAuth(true);

    try {
      let user: any;
      let isNewUser = false;

      if (isSignUp) {
        const { user: newUserResponse, error } = await signUpWithSupabase(email, password);
        if (error) throw error;
        user = newUserResponse;
        isNewUser = true;
      } else {
        const { user: existingUser, error } = await signInWithSupabase(email, password);
        if (error) throw error;
        user = existingUser;
      }
      
      // Handle mock user flow separately
      if (user && user.id.startsWith('mock-user')) {
          setSessionUser(user);
          const name = email.split('@')[0];
          const mockProfile: UserProfile = {
             name: name.charAt(0).toUpperCase() + name.slice(1),
             email: email,
             level: isSignUp ? UserLevel.BEGINNER : UserLevel.INTERMEDIATE,
             weight: 75,
             height: 175,
             isPremium: false,
             searchCount: 0,
             lastSearchReset: new Date().toISOString(),
          };
          setUserProfile(mockProfile);
          if (isSignUp) {
             setView('ONBOARDING');
             showToast("Conta criada! (Simulação)", 'success');
          } else {
             const stats = await getUserStats(user.id);
             setUserStats(stats);
             setView('DASHBOARD');
             showToast("Login realizado!", 'success');
          }
          return; // Exit after handling mock user
      }
      
      // Handle REAL user flow
      if (user) {
        // If it's a new user, we MUST create their profile record.
        if (isNewUser) {
          const name = email.split('@')[0];
          // This will now throw an error if it fails, which will be caught below.
          await upsertProfile(user.id, email, name);
          showToast("Conta criada! Complete seu perfil.", 'success');
        }
        
        // This logic now runs for both login and successful signup.
        setSessionUser(user);
        const [profile, stats] = await Promise.all([
          getUserProfile(user.id),
          getUserStats(user.id)
        ]);
        
        setUserStats(stats);

        if (profile) {
          setUserProfile(profile);
          if (!profile.level) {
            setView('ONBOARDING');
          } else {
            setView('DASHBOARD');
            if (!isNewUser) showToast("Bem-vindo de volta!", 'success');
          }
        } else {
          // This should only be hit for new users, forcing them to onboard.
          setView('ONBOARDING');
        }
      }
    } catch (error: any) {
      const rawMsg = getErrorMessage(error);
      showToast(rawMsg, 'error');
    } finally {
      setIsLoadingAuth(false);
    }
  };


  const handleOnboardingComplete = async (level: UserLevel, weight: number, height: number) => {
    if (!sessionUser) return;
    setIsLoadingProfile(true);

    try {
      await updateUserProfile(sessionUser.id, { level, weight, height });
      setUserProfile(prev => ({ ...prev!, level, weight, height }));
      setView('DASHBOARD');
    } catch (e: any) {
      showToast(getErrorMessage(e), 'error');
    } finally {
      setIsLoadingProfile(false);
    }
  };

  const executeSearch = async (lat?: number, lng?: number) => {
    if (!sessionUser || !userProfile) return;

    // --- DAILY LIMIT CHECK ---
    if (!userProfile.isPremium && (userProfile.searchCount || 0) >= DAILY_SEARCH_LIMIT) {
        showToast(`Você atingiu seu limite de ${DAILY_SEARCH_LIMIT} buscas gratuitas diárias.`, 'error');
        return;
    }

    setIsLocating(true);
    setFoundTrails([]); // Limpa os resultados anteriores

    try {
        // Etapa 1: Busca rápida no banco de dados e exibe os resultados imediatamente
        const dbTrails = await searchTrails(locationInput);
        setFoundTrails(dbTrails);

        // Etapa 2: Enquanto os primeiros resultados são exibidos, busca com IA
        const aiTrails = await findNearbyTrailsAI(lat || locationInput, lng, userProfile.isPremium);

        // Etapa 3: Combina os resultados da IA com os do banco, evitando duplicatas
        setFoundTrails(currentDbTrails => {
            const existingNames = new Set(currentDbTrails.map(t => t.name.trim().toLowerCase()));
            const uniqueAiTrails = aiTrails.filter(aiTrail => 
                !existingNames.has(aiTrail.name.trim().toLowerCase())
            );
            return [...currentDbTrails, ...uniqueAiTrails];
        });
        
        // --- INCREMENT COUNT ON SUCCESS ---
        if (!userProfile.isPremium) {
            const newCount = (userProfile.searchCount || 0) + 1;
            setUserProfile(prev => ({...prev!, searchCount: newCount}));
            const today = new Date().toISOString().split('T')[0];
            localStorage.setItem(`usage_v1_${sessionUser.id}`, JSON.stringify({ count: newCount, date: today }));
        }

    } catch (e) {
        console.error("Search execution failed:", e);
        showToast("Ocorreu um erro durante a busca. Tente novamente.", 'error');
    } finally {
        setIsLocating(false); // Remove o spinner apenas quando TUDO terminar
    }
};

  const handleSearch = async () => {
    if (!locationInput) return;
    executeSearch();
  };

  const handleUseGPS = () => {
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude } = position.coords;
          setLocationInput(`GPS: ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`);
          executeSearch(latitude, longitude);
        },
        (error) => {
          showToast("Erro ao obter localização GPS.", 'error');
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    } else {
      showToast("GPS não suportado.", 'error');
    }
  };

  const handleSelectTrail = async (trail: Trail) => {
    setSelectedTrail(trail);
    setIsGenerating(true);
    setView('PLANNER');
    
    if (userProfile) {
      const generatedPlan = await generateTrailPlan(trail, userProfile);
      setPlan(generatedPlan);
      setIsGenerating(false);
      
      if (sessionUser) {
        saveTrailPlan(sessionUser.id, generatedPlan, trail)
          .then(() => showToast("Plano salvo automaticamente!", 'success'))
          .catch(error => {
            console.error(error);
            showToast("Erro ao salvar plano.", 'error');
          });
      }
    }
  };
  
  const handleStartNavigation = () => {
    setView('NAVIGATION');
  };

  const handleStartTrailChat = () => {
    if (selectedTrail) {
      createChatSession(selectedTrail);
      setChatContext('TRAIL');
      if (chatContext !== 'TRAIL' || chatMessages.length === 0) {
        setChatMessages([{
          id: 'intro',
          role: 'ai',
          text: `Plano pronto para ${selectedTrail.name}. O que precisa saber?`
        }]);
      }
      setLastView(view);
      setView('CHAT');
    }
  };

  const handleOpenGlobalChat = () => {
    createChatSession(undefined);
    setChatContext('GENERAL');
    if (chatContext !== 'GENERAL' || chatMessages.length === 0) {
      setChatMessages([{
        id: 'intro',
        role: 'ai',
        text: `Olá! Sou seu guia. Equipamentos, preparo ou dúvidas?`
      }]);
    }
    setLastView(view);
    setView('CHAT');
  };

  const handleSendMessage = async () => {
    if (!chatInput.trim() || isChatLoading) return;

    const userMsg: ChatMessage = { id: Date.now().toString(), role: 'user', text: chatInput };
    setChatMessages(prev => [...prev, userMsg]);
    setChatInput('');
    setIsChatLoading(true);

    try {
      const aiMsgId = (Date.now() + 1).toString();
      setChatMessages(prev => [...prev, { id: aiMsgId, role: 'ai', text: '', isStreaming: true }]);

      const stream = await sendChatMessageStream(userMsg.text);
      let fullText = '';
      
      for await (const chunk of stream) {
        const c = chunk as GenerateContentResponse;
        if (c.text) {
           fullText += c.text;
           setChatMessages(prev => prev.map(m => m.id === aiMsgId ? { ...m, text: fullText } : m));
        }
      }
      setChatMessages(prev => prev.map(m => m.id === aiMsgId ? { ...m, isStreaming: false } : m));

    } catch (error) {
      setChatMessages(prev => [...prev, { id: Date.now().toString(), role: 'ai', text: 'Sem sinal. Tente novamente.' }]);
    } finally {
      setIsChatLoading(false);
    }
  };

  const toggleChecklistItem = (id: string) => {
    if (!plan) return;
    setPlan({ ...plan, checklist: plan.checklist.map(i => i.id === id ? { ...i, checked: !i.checked } : i) });
  };

  const handleBack = () => {
    if (view === 'NAVIGATION') setView('PLANNER');
    else if (view === 'CHAT') setView(lastView);
    else if (view === 'PAYMENT') setView('DASHBOARD');
    else if (view === 'PLANNER') { setView('SCANNER'); setPlan(null); }
    else if (view === 'SCANNER') { setView('DASHBOARD'); setFoundTrails([]); setLocationInput(''); setFilters({ difficulty: null }); }
  };
  
  const handleNavigateToScanner = () => {
    setLocationInput('');
    setFoundTrails([]);
    setFilters({ difficulty: null });
    setView('SCANNER');
  };

  const handleSubscribe = () => {
    if (!sessionUser) return;
    setView('PAYMENT');
  };

  const handlePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionUser) return;
    setIsPaying(true);

    try {
      const priceId = "price_1SpxUORsN0b8LQJQ2Xt9oVtd";
      await createCheckoutSession(sessionUser.id, priceId);
      
      // Simulate payment processing
      await new Promise(resolve => setTimeout(resolve, 2000));

      await updateUserProfile(sessionUser.id, { isPremium: true });
      setUserProfile(prev => ({...prev!, isPremium: true}));
      
      showToast("Pagamento aprovado! Bem-vindo ao Premium.", 'success');
      setView('DASHBOARD');

    } catch (e: any) {
      showToast(getErrorMessage(e), 'error');
    } finally {
      setIsPaying(false);
      // Clear fields after attempt
      setCardName(''); setCardNumber(''); setCardExpiry(''); setCardCvc('');
    }
  };

  const filteredTrails = useMemo(() => {
    if (!filters.difficulty) return foundTrails;
    return foundTrails.filter(t => t.difficulty === filters.difficulty);
  }, [foundTrails, filters]);

  // --- RENDERERS ---

  if (isInitializing) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-6 text-white animate-fade-in">
        <div className="w-20 h-20 bg-emerald-600 rounded-3xl flex items-center justify-center mb-6 shadow-[0_0_40px_-10px_rgba(16,185,129,0.3)] animate-pulse">
          <Mountain className="w-10 h-10 text-white" />
        </div>
        <div className="flex flex-col items-center gap-3">
           <h1 className="text-2xl font-bold tracking-tight">TrailMind AI</h1>
           <div className="flex items-center gap-2 text-sm text-slate-400">
             <div className="w-2 h-2 bg-emerald-500 rounded-full animate-bounce"></div>
             <div className="w-2 h-2 bg-emerald-500 rounded-full animate-bounce delay-75"></div>
             <div className="w-2 h-2 bg-emerald-500 rounded-full animate-bounce delay-150"></div>
           </div>
        </div>
      </div>
    );
  }

  const renderAuth = () => (
    <div className="flex flex-col items-center justify-center min-h-screen p-6 overflow-hidden bg-slate-950">
      <div className="absolute inset-0 h-full w-full bg-[url('https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&q=80&w=1000')] bg-cover bg-center animate-kenburns"></div>
      <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-[4px]"></div>
      
      <Card className="w-full max-w-sm p-8 z-10 !glass !border-slate-700/50 shadow-2xl animate-slide-up">
        <div className="text-center mb-10">
          <div className="mx-auto w-16 h-16 bg-emerald-600 rounded-2xl flex items-center justify-center mb-4 animate-pulse-glow">
            <Mountain className="text-white w-8 h-8" />
          </div>
          <h1 className="text-3xl font-bold text-white tracking-tight">TrailMind AI</h1>
          <p className="text-slate-400 text-sm mt-2 font-medium tracking-wide">Seu guia de trilha inteligente.</p>
        </div>
        
        <form onSubmit={handleAuth} className="space-y-4">
          <div className="relative group">
            <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 group-focus-within:text-emerald-400 transition-colors" />
            <input 
              type="email" 
              name="email"
              autoComplete="email"
              value={email} 
              onChange={(e) => setEmail(e.target.value)} 
              required 
              className="w-full pl-12 pr-4 py-3.5 rounded-xl border border-slate-700 bg-slate-900/50 text-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all placeholder-slate-600" 
              placeholder="explorer@trail.com" 
            />
          </div>
          <div className="relative group">
            <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-500 group-focus-within:text-emerald-400 transition-colors" />
            <input 
              type="password" 
              name="password"
              autoComplete={isSignUp ? "new-password" : "current-password"}
              value={password} 
              onChange={(e) => setPassword(e.target.value)} 
              required 
              className="w-full pl-12 pr-4 py-3.5 rounded-xl border border-slate-700 bg-slate-900/50 text-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all placeholder-slate-600" 
              placeholder="••••••••" 
            />
          </div>
          <button type="submit" disabled={isLoadingAuth} className="w-full bg-gradient-to-br from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white font-bold py-4 rounded-xl transition-all shadow-xl shadow-emerald-950/40 active:scale-[0.98] disabled:opacity-70 flex justify-center mt-2">
            {isLoadingAuth ? <div className="w-6 h-6 border-2 border-white/30 border-t-white rounded-full animate-spin"></div> : (isSignUp ? "Criar Conta" : "Acessar Base")}
          </button>
        </form>
        
        <div className="mt-8 pt-6 border-t border-slate-700/50">
          <button type="button" onClick={() => { setIsSignUp(!isSignUp); setEmail(''); setPassword(''); }} className="w-full text-center text-sm text-slate-400 hover:text-emerald-400 font-medium transition-colors hover:underline underline-offset-2">
            {isSignUp ? "Já possui cadastro? Entrar." : "Novo explorador? Criar conta."}
          </button>
        </div>
      </Card>
    </div>
  );

  const renderDashboard = () => (
    <div className="min-h-screen bg-slate-950 max-w-md mx-auto pb-20 text-white animate-fade-in relative">
      <header className="bg-slate-950/90 backdrop-blur-md p-6 sticky top-0 z-20 border-b border-slate-800 flex justify-between items-center">
        <div>
          <p className="text-emerald-500 text-[10px] font-bold uppercase tracking-widest mb-1">Bem-vindo, {userProfile?.level}</p>
          <h2 className="text-2xl font-bold text-white">{userProfile?.name}</h2>
        </div>
        <button onClick={() => { signOutSupabase(); setSessionUser(null); setView('AUTH'); }} className="p-3 bg-slate-900 rounded-full hover:bg-slate-800 text-slate-400 transition-colors border border-slate-800">
          <LogOut className="w-5 h-5" />
        </button>
      </header>

      <div className="p-6 space-y-6">
        {/* AI Suggestion Card */}
        {isFetchingSuggestion && (
           <Card className="h-[210px] flex items-center justify-center animate-pulse">
              <div className="flex items-center gap-3 text-slate-600">
                <Sparkles className="w-5 h-5" />
                <span className="text-sm font-medium">Buscando sua próxima aventura...</span>
              </div>
           </Card>
        )}
        {suggestedTrail && !isFetchingSuggestion && (
          <div>
            <p className="text-xs font-bold text-emerald-500 uppercase tracking-wider mb-2 flex items-center gap-2"><Sparkles className="w-4 h-4" /> Sugestão do Dia</p>
            <Card onClick={() => handleSelectTrail(suggestedTrail)} className="group !bg-slate-900">
              <div className="relative h-40">
                <img src={suggestedTrail.imageUrl} alt={suggestedTrail.name} className="w-full h-full object-cover opacity-80 group-hover:opacity-100 group-hover:scale-105 transition-all duration-700" />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-900 via-slate-900/40 to-transparent"></div>
                <div className="absolute bottom-4 left-4">
                   <h3 className="font-bold text-lg text-white mb-1 shadow-black drop-shadow-lg">{suggestedTrail.name}</h3>
                   <div className="flex items-center text-slate-300 text-xs font-medium"><MapPin className="w-3 h-3 mr-1 text-emerald-500" /> {suggestedTrail.location}</div>
                </div>
              </div>
              <div className="p-4 border-t border-slate-800">
                <p className="text-xs text-slate-400 italic">"{suggestedTrail.reason}"</p>
              </div>
            </Card>
          </div>
        )}

        <Card onClick={handleNavigateToScanner} className="!bg-gradient-to-br !from-emerald-800 !to-slate-900 !border-none shadow-2xl shadow-emerald-900/20 relative group flex flex-col justify-center items-center text-center p-6 min-h-[160px]">
           <div className="w-12 h-12 bg-emerald-500 rounded-2xl flex items-center justify-center mb-4 shadow-lg shadow-emerald-500/20">
              <Compass className="w-6 h-6 text-white" />
            </div>
            <h3 className="text-xl font-bold mb-1">Nova Aventura</h3>
            <p className="text-slate-300 text-sm font-medium">Encontre trilhas e receba um plano da IA.</p>
        </Card>

        {/* Concrete Stats Section */}
        <div className="grid grid-cols-2 gap-4">
          <Card className="p-5">
             <MapIcon className="w-8 h-8 text-emerald-500 mb-3" />
             <div className="text-2xl font-bold">{userStats.count}</div>
             <div className="text-xs text-slate-400 font-medium uppercase tracking-wider">Aventuras Planejadas</div>
          </Card>
          <Card className="p-5">
             <Footprints className="w-8 h-8 text-emerald-500 mb-3" />
             <div className="text-2xl font-bold">{userStats.distance}km</div>
             <div className="text-xs text-slate-400 font-medium uppercase tracking-wider">Distância Total</div>
          </Card>
        </div>
        
        {userProfile?.isPremium ? (
          <Card className="p-5 !border-amber-500/30 !bg-gradient-to-br !from-amber-500/10 !to-transparent flex items-center justify-center gap-4">
             <Star className="w-8 h-8 text-amber-400 fill-amber-400" />
             <div className="text-center">
                <h3 className="font-bold text-white">Você é Premium</h3>
                <p className="text-xs text-slate-400">Buscas ilimitadas e trilhas bônus.</p>
             </div>
          </Card>
        ) : (
          <div className="space-y-4">
            <Card className="p-4 text-center">
                <p className="text-xs text-slate-400 uppercase font-bold tracking-wider mb-1">Buscas Gratuitas (Hoje)</p>
                <p className="text-2xl font-bold"><span className="text-emerald-400">{DAILY_SEARCH_LIMIT - (userProfile?.searchCount || 0)}</span> / {DAILY_SEARCH_LIMIT}</p>
            </Card>
            <Card className="p-5 !border-amber-500/20 relative group">
              <div className="absolute top-0 right-0 w-32 h-32 bg-amber-500/10 rounded-full blur-3xl -mr-16 -mt-16 group-hover:bg-amber-500/20 transition-all"></div>
              <div className="relative z-10">
                <h3 className="text-lg font-bold mb-1 flex items-center gap-2 text-white"><Star className="w-4 h-4 text-amber-400 fill-amber-400" /> TrailMind Premium</h3>
                <p className="text-xs text-slate-300 mb-3">Buscas ilimitadas, trilhas bônus e mapas offline.</p>
                <div className="flex items-end gap-1 mb-4">
                    <span className="text-2xl font-bold text-white">R$ 4,99</span>
                    <span className="text-xs text-slate-400 mb-1">/mês</span>
                </div>
                <button onClick={handleSubscribe} className="w-full py-3 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-white font-bold rounded-xl shadow-lg shadow-amber-900/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2">
                  Assinar Agora
                </button>
              </div>
            </Card>
          </div>
        )}
      </div>
      
      <FloatingAIButton onClick={handleOpenGlobalChat} />
    </div>
  );
  
  const renderScanner = () => {
    const limitReached = !userProfile?.isPremium && (userProfile?.searchCount || 0) >= DAILY_SEARCH_LIMIT;
    const isInitialState = !isLocating && foundTrails.length === 0 && !locationInput;
    const isNoResultsState = !isLocating && filteredTrails.length === 0 && (locationInput || filters.difficulty);

    const difficultyOptions: Trail['difficulty'][] = ['Fácil', 'Moderada', 'Difícil'];

    return (
    <div className="min-h-screen bg-slate-950 max-w-md mx-auto flex flex-col text-white animate-slide-up relative">
      <div className="p-6 bg-slate-950/95 sticky top-0 z-20 border-b border-slate-800">
        <div className="flex items-center gap-4 mb-6">
          <button onClick={handleBack} className="p-2 -ml-2 hover:bg-slate-900 rounded-full text-slate-400 transition-colors"><ArrowLeft className="w-6 h-6" /></button>
          <h2 className="text-xl font-bold text-white">Destinos</h2>
        </div>
        <div className="relative group">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 w-5 h-5 group-focus-within:text-emerald-500 transition-colors" />
          <input 
            type="text" 
            value={locationInput} 
            onChange={(e) => setLocationInput(e.target.value)} 
            onKeyDown={e => e.key === 'Enter' && !limitReached && handleSearch()} 
            placeholder={limitReached ? "Limite de buscas atingido" : "Buscar montanha ou região..."}
            className="w-full pl-12 pr-12 py-4 rounded-2xl bg-slate-900 border border-slate-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none text-white placeholder-slate-600 transition-all font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            disabled={limitReached} 
          />
          <button onClick={handleUseGPS} disabled={limitReached} className="absolute right-3 top-1/2 -translate-y-1/2 p-2 bg-slate-800 rounded-xl text-emerald-500 hover:bg-emerald-500 hover:text-white transition-all disabled:opacity-50 disabled:cursor-not-allowed"><MapPin className="w-4 h-4" /></button>
        </div>
        <div className="mt-4">
           <div className="flex items-center gap-2 mb-2">
             <SlidersHorizontal className="w-4 h-4 text-slate-500"/>
             <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Filtros</label>
           </div>
           <div className="flex items-center gap-2">
             {difficultyOptions.map(d => (
                <button key={d} onClick={() => setFilters(f => ({...f, difficulty: f.difficulty === d ? null : d}))}
                  className={`px-4 py-2 text-xs font-bold rounded-lg border transition-all ${filters.difficulty === d ? 'bg-emerald-500/10 border-emerald-500 text-emerald-400' : 'bg-slate-800/50 border-slate-700 text-slate-300 hover:border-slate-600'}`}>
                  {d}
                </button>
             ))}
           </div>
        </div>
      </div>

      <div className="p-6 flex-1 overflow-y-auto custom-scrollbar">
        {isLocating && (
          <div className="flex flex-col items-center justify-center py-20 text-slate-500">
            <div className="w-10 h-10 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin mb-4"></div>
            <p className="text-sm font-medium tracking-wide">
               {locationInput.includes("GPS") ? "IA analisando arredores..." : "Buscando as melhores rotas..."}
            </p>
          </div>
        )}

        {!isLocating && filteredTrails.map(trail => {
          const isLocked = trail.isBonus && !userProfile?.isPremium;
          return (
          <Card key={trail.id} onClick={isLocked ? handleSubscribe : () => handleSelectTrail(trail)} className="group !bg-slate-900 mb-5 relative overflow-hidden">
            <div className={`transition-all duration-300 ${isLocked ? 'blur-sm grayscale' : ''}`}>
              <div className="relative h-48">
                <img src={trail.imageUrl} alt={trail.name} className="w-full h-full object-cover opacity-80 group-hover:opacity-100 group-hover:scale-105 transition-all duration-700" />
                {trail.isBonus && (
                  <div className="absolute top-4 left-4 bg-gradient-to-br from-amber-500 to-orange-500 shadow-lg shadow-amber-900/40 px-3 py-1.5 rounded-lg text-xs font-bold text-white border-2 border-white/20 flex items-center gap-1.5 z-10">
                    <Star className="w-3 h-3 fill-white" /> Bônus Premium
                  </div>
                )}
                <div className="absolute top-4 right-4 bg-slate-950/80 backdrop-blur-md px-3 py-1.5 rounded-lg text-xs font-bold text-emerald-400 border border-slate-700 flex items-center gap-1">
                  <Mountain className="w-3 h-3" /> {trail.difficulty}
                </div>
                <div className="absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t from-slate-900 to-transparent"></div>
                <div className="absolute bottom-4 left-4">
                  <h3 className="font-bold text-xl text-white mb-1 shadow-black drop-shadow-lg">{trail.name}</h3>
                  <div className="flex items-center text-slate-300 text-xs font-medium"><MapPin className="w-3 h-3 mr-1 text-emerald-500" /> {trail.location}</div>
                </div>
              </div>
              <div className="p-4 grid grid-cols-2 gap-4 border-t border-slate-800">
                <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold">
                  <Footprints className="w-4 h-4 text-emerald-600" /> {trail.distanceKm}km
                </div>
                <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold justify-end">
                  <Clock className="w-4 h-4 text-emerald-600" /> {trail.estimatedTimeBase}
                </div>
              </div>
            </div>
            {isLocked && (
              <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-[2px] flex flex-col items-center justify-center text-center p-4 cursor-pointer">
                <Lock className="w-8 h-8 text-amber-400 mb-3" />
                <h4 className="font-bold text-amber-300">Trilha Premium</h4>
                <p className="text-xs text-slate-300">Assine para desbloquear esta e outras trilhas bônus.</p>
              </div>
            )}
          </Card>
        )})}
        
        {limitReached && (
            <div className="text-center text-slate-500 mt-10 p-6 glass rounded-2xl border-amber-500/30">
                <Star className="w-12 h-12 mx-auto mb-4 text-amber-400 opacity-50" />
                <h3 className="font-bold text-amber-400 text-lg">Limite de Buscas Atingido</h3>
                <p className="text-sm max-w-xs mx-auto mt-1 mb-4">
                  Você usou suas {DAILY_SEARCH_LIMIT} buscas gratuitas de hoje. Volte amanhã ou assine o Premium.
                </p>
                <button onClick={handleSubscribe} className="bg-amber-500 text-white font-bold py-2 px-5 rounded-lg transition-colors hover:bg-amber-400">
                    Seja Premium
                </button>
            </div>
        )}

        {isInitialState && !limitReached && (
           <div className="text-center text-slate-600 mt-10 flex flex-col items-center animate-fade-in">
              <Compass className="w-16 h-16 mx-auto mb-4 opacity-10" />
              <h3 className="font-bold text-slate-400 text-lg">Explore Novos Horizontes</h3>
              <p className="text-sm max-w-xs mx-auto mt-1">
                Busque por nome, cidade ou use o GPS para encontrar sua próxima aventura.
              </p>
           </div>
        )}
        
        {isNoResultsState && (
          <div className="text-center text-slate-600 mt-10">
            <div className="flex flex-col items-center">
              <Tent className="w-12 h-12 mx-auto mb-3 opacity-20" />
              <p className="text-sm font-medium text-slate-400">Nenhuma trilha encontrada.</p>
              <p className="text-xs text-slate-500">Tente um termo diferente ou ajuste os filtros.</p>
            </div>
          </div>
        )}
      </div>

      <FloatingAIButton onClick={handleOpenGlobalChat} />
    </div>
    );
  };

  const renderPlanner = () => {
    if (isGenerating || !plan || !selectedTrail) {
      return (
        <div className="min-h-screen bg-slate-950 max-w-md mx-auto flex flex-col items-center justify-center p-8 text-center text-white animate-fade-in">
          <div className="w-16 h-16 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin mb-8"></div>
          <h3 className="text-2xl font-bold mb-3">TrailMind AI</h3>
          <p className="text-slate-400 text-sm max-w-[250px] leading-relaxed">Gerando plano técnico personalizado...</p>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-slate-950 max-w-md mx-auto flex flex-col text-white animate-fade-in pb-10">
        <div className="relative h-[300px] w-full shrink-0">
          <img src={selectedTrail.imageUrl} className="w-full h-full object-cover opacity-80" alt="Trail" />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/50 to-transparent"></div>
          <button onClick={handleBack} className="absolute top-6 left-6 p-3 bg-slate-950/40 backdrop-blur-md rounded-full text-white hover:bg-slate-900 transition-all border border-white/10"><ArrowLeft className="w-5 h-5" /></button>
          <div className="absolute bottom-8 left-6 right-6">
            <div className="flex items-center gap-2 mb-3">
              <span className="px-2.5 py-1 bg-emerald-600 rounded-md text-[10px] font-bold uppercase tracking-wider shadow-lg">Plano Oficial</span>
               {selectedTrail.isBonus && (
                  <span className="px-2.5 py-1 bg-amber-500 rounded-md text-[10px] font-bold uppercase tracking-wider shadow-lg flex items-center gap-1"><Star className="w-2.5 h-2.5 fill-white"/> Bônus</span>
                )}
            </div>
            <h1 className="text-3xl font-bold leading-tight mb-2 text-white shadow-black drop-shadow-xl">{selectedTrail.name}</h1>
            <div className="flex items-center gap-2 text-sm text-slate-300 font-medium">
               <CloudSun className="w-4 h-4 text-emerald-400" /> {plan.weatherForecast}
            </div>
          </div>
        </div>

        <div className="flex-1 px-6 space-y-8 -mt-4 relative z-10">
          <Card className="p-4 grid grid-cols-3 gap-2 shadow-xl">
             <div className="text-center p-2 group relative">
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-max bg-slate-950 text-white text-xs rounded-md py-1 px-2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none border border-slate-700 shadow-lg">
                  Estimativa com base no seu nível e perfil.
                </div>
               <div className="w-8 h-8 bg-slate-800 rounded-full flex items-center justify-center mx-auto mb-2"><Clock className="w-4 h-4 text-emerald-400" /></div>
               <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mb-0.5">Tempo</p>
               <p className="text-sm font-bold">{plan.estimatedDuration}</p>
             </div>
             <div className="text-center p-2 border-l border-r border-slate-800 group relative">
                <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-max bg-slate-950 text-white text-xs rounded-md py-1 px-2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none border border-slate-700 shadow-lg">
                  Cálculo para a duração e clima previstos.
                </div>
               <div className="w-8 h-8 bg-slate-800 rounded-full flex items-center justify-center mx-auto mb-2"><Droplets className="w-4 h-4 text-blue-400" /></div>
               <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mb-0.5">Água</p>
               <p className="text-sm font-bold">{plan.waterLiters}L</p>
             </div>
             <div className="text-center p-2 group relative">
               <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-max bg-slate-950 text-white text-xs rounded-md py-1 px-2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none border border-slate-700 shadow-lg">
                  Horário ideal para evitar calor e escuridão.
               </div>
               <div className="w-8 h-8 bg-slate-800 rounded-full flex items-center justify-center mx-auto mb-2"><Thermometer className="w-4 h-4 text-orange-400" /></div>
               <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mb-0.5">Saída</p>
               <p className="text-sm font-bold">{plan.bestTime}</p>
             </div>
          </Card>

          <div className="space-y-4">
            <h3 className="text-lg font-bold flex items-center gap-2"><Shirt className="w-5 h-5 text-emerald-500" /> Vestuário & Gear</h3>
            <div className="grid grid-cols-2 gap-3">
              <Card className="p-4">
                <p className="text-[10px] text-slate-500 font-bold uppercase mb-1">Tronco</p>
                <p className="text-sm font-medium text-slate-200">{plan.clothing.upper}</p>
              </Card>
              <Card className="p-4">
                <p className="text-[10px] text-slate-500 font-bold uppercase mb-1">Pés</p>
                <p className="text-sm font-medium text-slate-200">{plan.clothing.footwear}</p>
              </Card>
              <Card className="col-span-2 p-4">
                 <p className="text-[10px] text-slate-500 font-bold uppercase mb-2">Equipamento Essencial</p>
                 <div className="flex flex-wrap gap-2">
                   {plan.equipment.map((item, i) => (
                     <span key={i} className="px-3 py-1 bg-slate-800 rounded-lg text-xs font-medium text-emerald-400 border border-slate-700">{item}</span>
                   ))}
                 </div>
              </Card>
            </div>
          </div>

          <div className="space-y-6">
            {/* Weather Forecast Card */}
            {plan.weatherForecast && (
                <Card className="p-4">
                  <div className="flex items-center gap-3">
                    <CloudSun className="w-6 h-6 text-emerald-500 shrink-0" />
                    <div>
                      <h4 className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">Previsão do Tempo</h4>
                      <p className="text-sm text-slate-200 font-medium">{plan.weatherForecast}</p>
                    </div>
                  </div>
                </Card>
            )}

            {/* Critical Alerts Section */}
            {plan.alerts.length > 0 && (
              <div>
                <h3 className="text-lg font-bold flex items-center gap-2 mb-3 text-orange-400">
                  <AlertTriangle className="w-5 h-5" /> Alertas Críticos
                </h3>
                <div className="space-y-3">
                  {plan.alerts.map((alert, index) => (
                    <Card key={index} className="!bg-orange-900/20 !border-orange-500/30 p-4 flex items-start gap-3">
                      <AlertTriangle className="w-5 h-5 text-orange-400 mt-0.5 shrink-0" />
                      <p className="text-sm text-orange-200 leading-relaxed">{alert}</p>
                    </Card>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold flex items-center gap-2"><CheckSquare className="w-5 h-5 text-emerald-500" /> Checklist</h3>
              <span className="text-xs font-bold bg-slate-800 text-slate-300 px-3 py-1 rounded-full border border-slate-700">{plan.checklist.filter(i => i.checked).length}/{plan.checklist.length}</span>
            </div>
            <div className="space-y-2">
              {plan.checklist.map((item) => (
                <div key={item.id} onClick={() => toggleChecklistItem(item.id)} className={`flex items-center p-4 rounded-xl border transition-all cursor-pointer group ${item.checked ? 'bg-emerald-900/10 border-emerald-500/30' : 'bg-slate-900 border-slate-800 hover:border-slate-700'}`}>
                  <div className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center mr-4 transition-colors ${item.checked ? 'bg-emerald-500 border-emerald-500' : 'border-slate-600 group-hover:border-emerald-500/50'}`}>
                    {item.checked && <CheckCircle2 className="w-4 h-4 text-white" />}
                  </div>
                  <div className="flex-1">
                    <p className={`text-sm font-medium transition-colors ${item.checked ? 'text-emerald-400/70 line-through' : 'text-slate-200'}`}>{item.item}</p>
                    <p className="text-[10px] text-slate-500 uppercase font-bold tracking-wider mt-0.5">{item.category}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          
          <div className="space-y-3 pt-4">
            <button 
                onClick={handleStartNavigation} 
                className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-4 rounded-xl transition-all shadow-lg shadow-emerald-900/50 active:scale-[0.98] flex items-center justify-center gap-3"
            >
                <Navigation className="w-5 h-5" /> Iniciar Navegação
            </button>
            <button 
                onClick={handleStartTrailChat} 
                className="w-full bg-slate-800 hover:bg-slate-700 text-emerald-400 font-bold py-3 rounded-xl border border-slate-700 flex items-center justify-center gap-3 transition-all active:scale-[0.98]"
            >
                <MessageCircle className="w-5 h-5" /> Chat Guia (IA)
            </button>
          </div>

        </div>
      </div>
    );
  };

  const renderNavigation = () => {
    if (!plan || !selectedTrail) {
      return (
        <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-center p-4">
          <p className="text-red-400 mb-4">Erro: Plano de navegação não encontrado.</p>
          <button onClick={() => setView('DASHBOARD')} className="bg-emerald-600 text-white px-4 py-2 rounded-lg">Voltar ao Painel</button>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-slate-950 max-w-md mx-auto flex flex-col text-white animate-fade-in">
        <header className="p-6 bg-slate-950/95 sticky top-0 z-20 border-b border-slate-800 flex items-center gap-4">
          <button onClick={() => setView('PLANNER')} className="p-2 -ml-2 hover:bg-slate-900 rounded-full text-slate-400 transition-colors"><ArrowLeft className="w-6 h-6" /></button>
          <div>
            <h2 className="text-xl font-bold text-white truncate">{selectedTrail.name}</h2>
            <p className="text-xs text-emerald-400 font-medium flex items-center gap-1.5"><Navigation className="w-3 h-3"/> Navegação Ativa</p>
          </div>
        </header>
        
        <main className="p-6 flex-1 space-y-6 overflow-y-auto">
          <Card className="p-8 text-center shadow-2xl shadow-emerald-950/20">
              <Compass className="w-12 h-12 text-emerald-500 mx-auto mb-4 animate-pulse" />
              <p className="text-base text-slate-400 font-medium mb-1">Tempo Estimado Restante</p>
              <p className="text-5xl font-bold text-white tracking-tight">{plan.estimatedDuration}</p>
          </Card>

          <div className="grid grid-cols-2 gap-4">
            <Card className="p-5">
              <Footprints className="w-6 h-6 text-emerald-500 mb-2" />
              <p className="text-xs text-slate-400 font-medium">Distância</p>
              <p className="text-xl font-bold">{selectedTrail.distanceKm} km</p>
            </Card>
            <Card className="p-5">
              <Mountain className="w-6 h-6 text-emerald-500 mb-2" />
              <p className="text-xs text-slate-400 font-medium">Elevação</p>
              <p className="text-xl font-bold">{selectedTrail.elevationGainM} m</p>
            </Card>
          </div>

          {plan.alerts && plan.alerts.length > 0 && (
            <div className="bg-orange-900/20 border border-orange-500/30 rounded-2xl p-5">
                <h4 className="flex items-center gap-2 text-sm font-bold text-orange-400 mb-3 tracking-wide">
                  <AlertTriangle className="w-4 h-4" /> Próximo Alerta
                </h4>
                <p className="text-orange-100 font-medium text-sm">{plan.alerts[0]}</p>
            </div>
          )}

          <Card className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                  <CheckSquare className="w-6 h-6 text-emerald-500" />
                  <div>
                      <p className="font-bold">Checklist</p>
                      <p className="text-xs text-slate-400">Itens essenciais</p>
                  </div>
              </div>
              <p className="text-lg font-bold bg-slate-800 text-slate-200 px-3 py-1 rounded-md border border-slate-700">
                  {plan.checklist.filter(i => i.checked).length}/{plan.checklist.length}
              </p>
          </Card>
        </main>
        
        <footer className="p-6 sticky bottom-0 bg-gradient-to-t from-slate-950 to-transparent">
          <button 
              onClick={() => { setView('DASHBOARD'); showToast('Aventura concluída!', 'success'); }}
              className="w-full bg-red-600 hover:bg-red-500 text-white font-bold py-4 rounded-xl transition-all shadow-lg shadow-red-900/50 active:scale-[0.98] flex items-center justify-center gap-2"
          >
              Finalizar Trilha
          </button>
        </footer>
      </div>
    );
  };
  
  const renderPayment = () => (
    <div className="min-h-screen bg-slate-950 max-w-md mx-auto flex flex-col text-white animate-fade-in">
      <div className="p-6 bg-slate-950/95 sticky top-0 z-20 border-b border-slate-800">
        <div className="flex items-center gap-4">
          <button onClick={handleBack} className="p-2 -ml-2 hover:bg-slate-900 rounded-full text-slate-400 transition-colors"><ArrowLeft className="w-6 h-6" /></button>
          <h2 className="text-xl font-bold text-white">Assinatura Premium</h2>
        </div>
      </div>
      
      <div className="p-6 flex-1">
        <Card className="p-6 space-y-6">
          <div>
             <p className="text-xs text-slate-400 uppercase font-bold tracking-wider">Você está assinando:</p>
             <h3 className="text-2xl font-bold text-white flex items-center gap-2 mt-1"><Star className="w-5 h-5 text-amber-400 fill-amber-400" /> TrailMind Premium</h3>
          </div>
          <ul className="text-sm text-slate-300 space-y-2 border-t border-b border-slate-800 py-4">
            <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-500" /> Mapas offline e navegação</li>
            <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-500" /> Rastreamento de performance</li>
            <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-500" /> Suporte prioritário</li>
          </ul>
          <div className="text-right">
             <p className="text-sm text-slate-400">Total</p>
             <p className="text-3xl font-bold text-white">R$ 4,99<span className="text-base font-medium text-slate-400">/mês</span></p>
          </div>
        </Card>

        <form onSubmit={handlePayment} className="mt-6 space-y-4">
          <div className="relative group">
            <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-emerald-400 transition-colors" />
            <input type="text" value={cardName} onChange={e => setCardName(e.target.value)} required placeholder="Nome no cartão" className="w-full pl-11 pr-4 py-3.5 rounded-xl border border-slate-700 bg-slate-900 text-white focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all placeholder-slate-600" />
          </div>
           <div className="relative group">
            <CreditCard className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-emerald-400 transition-colors" />
            <input type="tel" value={cardNumber} onChange={e => setCardNumber(e.target.value)} required placeholder="Número do cartão" className="w-full pl-11 pr-4 py-3.5 rounded-xl border border-slate-700 bg-slate-900 text-white focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all placeholder-slate-600" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="relative group">
              <Calendar className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-emerald-400 transition-colors" />
              <input type="text" value={cardExpiry} onChange={e => setCardExpiry(e.target.value)} required placeholder="MM/AA" className="w-full pl-11 pr-4 py-3.5 rounded-xl border border-slate-700 bg-slate-900 text-white focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all placeholder-slate-600" />
            </div>
            <div className="relative group">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500 group-focus-within:text-emerald-400 transition-colors" />
              <input type="tel" value={cardCvc} onChange={e => setCardCvc(e.target.value)} required placeholder="CVC" className="w-full pl-11 pr-4 py-3.5 rounded-xl border border-slate-700 bg-slate-900 text-white focus:ring-1 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all placeholder-slate-600" />
            </div>
          </div>
           <p className="flex items-center justify-center gap-2 text-xs text-slate-500 pt-2">
             <Lock className="w-3 h-3" /> Pagamento seguro via Stripe
          </p>
          <button type="submit" disabled={isPaying} className="w-full bg-gradient-to-br from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white font-bold py-4 rounded-xl transition-all shadow-xl shadow-emerald-950/40 active:scale-[0.98] disabled:opacity-70 flex justify-center mt-4">
            {isPaying ? <div className="w-6 h-6 border-2 border-white/30 border-t-white rounded-full animate-spin"></div> : "Pagar e Ativar Premium"}
          </button>
        </form>
      </div>
    </div>
  );

  const renderChat = () => (
    <div className="min-h-screen bg-slate-950 max-w-md mx-auto flex flex-col text-white animate-fade-in">
      <div className="p-4 bg-slate-950/95 sticky top-0 z-20 border-b border-slate-800 flex items-center gap-4 shadow-lg shadow-black/20">
        <button onClick={handleBack} className="p-2 -ml-2 hover:bg-slate-800 rounded-full text-slate-400 transition-colors"><ArrowLeft className="w-6 h-6" /></button>
        <div>
           <h2 className="text-lg font-bold text-white flex items-center gap-2"><Sparkles className="w-4 h-4 text-emerald-400" /> TrailMind Chat</h2>
           <p className="text-xs text-slate-400 font-medium">
             {chatContext === 'TRAIL' && selectedTrail ? `Guia: ${selectedTrail.name}` : 'Consultoria Técnica'}
           </p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {chatMessages.map((msg) => (
          <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] p-4 rounded-2xl text-sm leading-relaxed shadow-md ${
              msg.role === 'user' 
                ? 'bg-emerald-600 text-white rounded-tr-none' 
                : 'bg-slate-800 border border-slate-700 text-slate-200 rounded-tl-none'
            }`}>
              {msg.text}
              {msg.isStreaming && <span className="inline-block w-1.5 h-3.5 ml-1 bg-emerald-400 animate-pulse align-middle"></span>}
            </div>
          </div>
        ))}
        <div ref={chatEndRef} />
      </div>

      <div className="p-4 bg-slate-950 border-t border-slate-800">
        <div className="relative">
          <input 
            type="text" 
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
            placeholder={chatContext === 'TRAIL' ? "Dúvida sobre a trilha..." : "Pergunte sobre equipamentos..."} 
            className="w-full pl-5 pr-12 py-4 rounded-2xl bg-slate-900 border border-slate-800 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 outline-none text-white placeholder-slate-500 transition-all shadow-inner"
            disabled={isChatLoading}
          />
          <button 
            onClick={handleSendMessage} 
            disabled={!chatInput.trim() || isChatLoading}
            className="absolute right-2 top-1/2 -translate-y-1/2 p-2.5 bg-emerald-600 rounded-xl text-white hover:bg-emerald-500 disabled:opacity-50 disabled:bg-slate-800 transition-all shadow-lg shadow-emerald-900/40"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="font-sans antialiased text-slate-200 selection:bg-emerald-500/30 selection:text-emerald-200">
      {notification && <Toast message={notification.message} type={notification.type} onClose={closeToast} />}
      {view === 'AUTH' && renderAuth()}
      {view === 'ONBOARDING' && <OnboardingView onComplete={handleOnboardingComplete} initialData={userProfile} isLoading={isLoadingProfile} />}
      {view === 'DASHBOARD' && renderDashboard()}
      {view === 'SCANNER' && renderScanner()}
      {view === 'PLANNER' && renderPlanner()}
      {view === 'NAVIGATION' && renderNavigation()}
      {view === 'PAYMENT' && renderPayment()}
      {view === 'CHAT' && renderChat()}
    </div>
  );
}