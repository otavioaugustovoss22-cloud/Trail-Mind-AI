import { GoogleGenAI, Type, type Schema, type GenerateContentResponse } from "@google/genai";
import { UserProfile, Trail, AIPlan } from "../types";

// Helper to simulate delay - Reduced for speed
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// --- PLAN GENERATION ---

const planSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    bestTime: { type: Type.STRING, description: "Horário ideal (ex: 07:00)" },
    estimatedDuration: { type: Type.STRING, description: "Duração (ex: 3h 30m)" },
    waterLiters: { type: Type.NUMBER, description: "Água em Litros" },
    scenicHighlights: { 
      type: Type.ARRAY, 
      items: { type: Type.STRING },
      description: "3 pontos visuais curtos"
    },
    equipment: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Lista curta de equipamentos essenciais"
    },
    clothing: {
      type: Type.OBJECT,
      properties: {
        upper: { type: Type.STRING, description: "Peça superior" },
        lower: { type: Type.STRING, description: "Peça inferior" },
        footwear: { type: Type.STRING, description: "Calçado" }
      }
    },
    alerts: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Alertas curtos de segurança"
    },
    checklist: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          category: { type: Type.STRING },
          item: { type: Type.STRING },
          required: { type: Type.BOOLEAN }
        }
      }
    },
    weatherForecast: { type: Type.STRING, description: "Resumo do clima (1 frase)" }
  },
  required: ["bestTime", "estimatedDuration", "waterLiters", "scenicHighlights", "checklist", "alerts", "clothing"]
};

export const generateTrailPlan = async (
  trail: Trail,
  user: UserProfile
): Promise<AIPlan> => {
  const apiKey = process.env.API_KEY;

  if (!apiKey) {
    console.log("No API Key available, using mock data.");
    await delay(150); // Faster mock
    return getMockPlan(trail, user);
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    
    // Optimized prompt for speed and JSON strictness
    const prompt = `
      Gere um plano de trilha JSON para "${trail.name}" (${trail.distanceKm}km, ${trail.difficulty}).
      Usuário: ${user.level}, ${user.weight || 70}kg.
      Seja direto, técnico e curto. Sem verbosidade.
    `;

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: planSchema,
        thinkingConfig: { thinkingBudget: 0 }, // Prioritize speed
      }
    });

    const text = response.text;
    if (!text) throw new Error("No response from AI");

    const data = JSON.parse(text);

    const checklist = (data.checklist || []).map((item: any, index: number) => ({
      id: `check-${index}`,
      category: item.category || "Geral",
      item: item.item,
      required: item.required,
      checked: false
    }));

    return {
      trailId: trail.id,
      ...data,
      checklist
    };

  } catch (error) {
    console.error("Gemini API Error (falling back to mock):", error);
    await delay(150); // Faster mock
    return getMockPlan(trail, user);
  }
};

const getMockPlan = (trail: Trail, user: UserProfile): AIPlan => {
  return {
    trailId: trail.id,
    bestTime: "07:30",
    estimatedDuration: "4h 15m",
    waterLiters: 2.5,
    scenicHighlights: ["Mirante da Águia", "Vale dos Cristais", "Cachoeira Escondida"],
    equipment: ["Bastões", "Kit Médico", "Protetor Solar"],
    clothing: {
      upper: "Dry-fit + Anorak",
      lower: "Calça Trekking",
      footwear: "Bota Grip Médio"
    },
    alerts: [
      "Terreno escorregadio km 2",
      "Sem sinal de celular",
      "Insetos na base"
    ],
    checklist: [
      { id: '1', category: 'Essencial', item: 'Lanterna', required: true, checked: false },
      { id: '2', category: 'Hidratação', item: '2L Água', required: true, checked: false },
      { id: '3', category: 'Nutrição', item: 'Snacks', required: true, checked: false },
      { id: '4', category: 'Segurança', item: 'Apito', required: true, checked: false },
    ],
    weatherForecast: "Nublado, 22°C, vento leve."
  };
};

// --- LOCATION SEARCH WITH AI ---

const getRandomImage = (keyword: string) => {
  const images = [
    "https://images.unsplash.com/photo-1551632811-561732d1e306?auto=format&fit=crop&q=80&w=1000",
    "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&q=80&w=1000",
    "https://images.unsplash.com/photo-1483729558449-99ef09a8c325?auto=format&fit=crop&q=80&w=1000",
    "https://images.unsplash.com/photo-1501555088652-021faa106b9b?auto=format&fit=crop&q=80&w=1000",
    "https://images.unsplash.com/photo-1454496522488-7a8e488e8606?auto=format&fit=crop&q=80&w=1000"
  ];
  return images[Math.floor(Math.random() * images.length)];
};

const trailListSchema: Schema = {
  type: Type.ARRAY,
  items: {
    type: Type.OBJECT,
    properties: {
      name: { type: Type.STRING },
      location: { type: Type.STRING },
      distanceKm: { type: Type.NUMBER },
      elevationGainM: { type: Type.NUMBER },
      difficulty: { type: Type.STRING, enum: ["Fácil", "Moderada", "Difícil"] },
      estimatedTimeBase: { type: Type.STRING },
      tags: { type: Type.ARRAY, items: { type: Type.STRING } },
      isBonus: { type: Type.BOOLEAN, description: "Marcar como 'true' para 3-5 das trilhas mais exclusivas ou espetaculares." }
    },
    required: ["name", "location", "distanceKm", "elevationGainM", "difficulty", "estimatedTimeBase"]
  }
};

export const findNearbyTrailsAI = async (
  queryOrLat: number | string, 
  lng?: number, 
  isPremium: boolean = false
): Promise<Trail[]> => {
  const apiKey = process.env.API_KEY;

  if (!apiKey) {
    console.log("No API Key available, returning mock trails.");
    await delay(150); // Faster mock
    return [
      { id: 'm1', name: 'Trilha do Mirante', location: 'Parque Local', distanceKm: 4.5, elevationGainM: 320, difficulty: 'Fácil', estimatedTimeBase: '2h', imageUrl: getRandomImage(''), tags: ['Vista', 'Família'] },
      { id: 'm2', name: 'Pico das Nuvens (Bônus)', location: 'Serra da Mantiqueira', distanceKm: 8.2, elevationGainM: 850, difficulty: 'Difícil', estimatedTimeBase: '5h', imageUrl: getRandomImage(''), tags: ['Montanha', 'Técnica'], isBonus: true },
      { id: 'm3', name: 'Cachoeira Secreta', location: 'Vale Verde', distanceKm: 2.1, elevationGainM: 100, difficulty: 'Fácil', estimatedTimeBase: '1h', imageUrl: getRandomImage(''), tags: ['Cachoeira', 'Água'] },
      { id: 'm4', name: 'Travessia da Serra', location: 'Serra Fina', distanceKm: 25.0, elevationGainM: 2100, difficulty: 'Difícil', estimatedTimeBase: '2 dias', imageUrl: getRandomImage(''), tags: ['Desafio', 'Camping'] },
      { id: 'm5', name: 'Morro do Gavião', location: 'Campos do Jordão', distanceKm: 6.0, elevationGainM: 450, difficulty: 'Moderada', estimatedTimeBase: '3h', imageUrl: getRandomImage(''), tags: ['Vista Panorâmica'] },
    ];
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    
    const locationPrompt = typeof queryOrLat === 'number' && lng
      ? `GPS: ${queryOrLat}, ${lng}`
      : `região: ${queryOrLat}`;

    const prompt = isPremium
      ? `Liste 25 trilhas REAIS e DETALHADAS perto de: ${locationPrompt}. Para 3-5 das trilhas mais espetaculares, defina 'isBonus' como true. Forneça tags de alta qualidade como 'Cachoeira', 'Vista Panorâmica', 'Ideal para Crianças', 'Técnica'.
         JSON Array com: name, location, distanceKm (number), elevationGainM (number), difficulty (Fácil/Moderada/Difícil), estimatedTimeBase, tags, isBonus (boolean).`
      : `Liste 5 trilhas REAIS perto de: ${locationPrompt}.
         JSON Array com: name, location, distanceKm (number), elevationGainM (number), difficulty (Fácil/Moderada/Difícil), estimatedTimeBase, tags.`;

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
        responseMimeType: "application/json",
        responseSchema: trailListSchema,
        thinkingConfig: { thinkingBudget: 0 }, // Prioritize speed
      }
    });

    const text = response.text;
    if (!text) throw new Error("No response from AI");
    
    let rawTrails = [];
    try {
      rawTrails = JSON.parse(text);
    } catch (e) {
      console.warn("Parsing failed", e);
      return [];
    }

    if (!Array.isArray(rawTrails)) return [];

    return rawTrails.map((t: any, i: number) => ({
      id: `ai-${Date.now()}-${i}`,
      name: t.name || "Trilha Sugerida",
      location: t.location || "Região Local",
      distanceKm: t.distanceKm || 5,
      elevationGainM: t.elevationGainM || 200,
      difficulty: t.difficulty || "Moderada",
      estimatedTimeBase: t.estimatedTimeBase || "3h",
      imageUrl: getRandomImage(t.name),
      tags: t.tags || ["Aventura"],
      isBonus: t.isBonus || false
    }));

  } catch (error) {
    console.error("Error searching trails with AI:", error);
    return [];
  }
};

// --- DASHBOARD SUGGESTION ---

const suggestedTrailSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    name: { type: Type.STRING },
    location: { type: Type.STRING },
    distanceKm: { type: Type.NUMBER },
    elevationGainM: { type: Type.NUMBER },
    difficulty: { type: Type.STRING, enum: ["Fácil", "Moderada", "Difícil"] },
    estimatedTimeBase: { type: Type.STRING },
    reason: { type: Type.STRING, description: "Uma frase curta e inspiradora explicando por que esta trilha foi sugerida." },
    tags: { type: Type.ARRAY, items: { type: Type.STRING } }
  },
  required: ["name", "location", "distanceKm", "elevationGainM", "difficulty", "estimatedTimeBase", "reason"]
};

export const getSuggestedTrail = async (user: UserProfile): Promise<(Trail & { reason: string }) | null> => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    await delay(300);
    return {
      id: 'sugg-mock-1',
      name: "Vale da Lua (Sugestão)",
      location: "Chapada dos Veadeiros, GO",
      distanceKm: 1.2,
      elevationGainM: 50,
      difficulty: 'Fácil',
      estimatedTimeBase: "1h",
      tags: ["Família", "Geologia"],
      imageUrl: getRandomImage("Vale da Lua"),
      reason: "Uma caminhada leve com formações rochosas únicas, ideal para seu nível."
    };
  }
  
  try {
    const ai = new GoogleGenAI({ apiKey });
    const prompt = `
      Sugira uma trilha real e incrível no Brasil para um usuário com perfil: ${user.level}.
      A sugestão deve ser inspiradora e adequada.
      Retorne um JSON único com: name, location, distanceKm, elevationGainM, difficulty, estimatedTimeBase, tags, e uma 'reason' curta e motivadora.
      Exemplo de 'reason': "Perfeita para um desafio de fim de semana com vistas recompensadoras."
    `;

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
        responseMimeType: "application/json",
        responseSchema: suggestedTrailSchema,
        thinkingConfig: { thinkingBudget: 0 },
      }
    });

    const text = response.text;
    if (!text) throw new Error("No suggestion from AI");

    const data = JSON.parse(text);

    return {
      id: `sugg-${Date.now()}`,
      imageUrl: getRandomImage(data.name),
      ...data
    };
  } catch (error) {
    console.error("Error getting suggested trail:", error);
    return null;
  }
};


// --- CHAT FEATURE ---

let chatSession: any = null;

export const resetChat = () => {
  chatSession = null;
};

export const createChatSession = (trail?: Trail) => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) return null;

  const ai = new GoogleGenAI({ apiKey });
  
  let instruction = "";
  
  if (trail) {
    // Instructions focused on brevity and directness
    instruction = `Guia de trilha para: ${trail.name}.
    Responda em Português. Seja conciso, curto e direto.
    Use tópicos para facilitar a leitura.
    Foque estritamente em segurança e dados técnicos.`;
  } else {
    instruction = `Consultor de montanhismo.
    Responda em Português.
    Respostas curtas (máximo 3 frases ou lista de bullets).
    Seja direto e motivador.`;
  }

  chatSession = ai.chats.create({
    model: 'gemini-3-flash-preview',
    config: {
      systemInstruction: instruction,
      thinkingConfig: { thinkingBudget: 0 }, // Prioritize speed
    }
  });
  return chatSession;
};

export const sendChatMessageStream = async (message: string) => {
  if (!chatSession) {
    throw new Error("Chat session not initialized");
  }
  return await chatSession.sendMessageStream({ message });
};