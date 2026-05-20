import { GoogleGenAI, HarmCategory, HarmBlockThreshold } from "@google/genai";
import { AICharacter, Message, UserProfile, FeedPost } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export async function getAIResponse(
  character: AICharacter,
  chatHistory: Message[],
  userProfile: UserProfile,
  feedPosts: FeedPost[],
): Promise<string> {
  const model = "gemini-3-flash-preview";

  const rawContents = chatHistory.map((msg) => {
    const parts: any[] = [{ text: msg.text }];

    if (msg.image && msg.image.startsWith("data:image/")) {
      const parts_data = msg.image.split(",");
      const mimeType = parts_data[0].split(":")[1].split(";")[0];
      const data = parts_data[1];
      parts.push({
        inlineData: {
          mimeType,
          data,
        },
      });
    }

    return {
      role: msg.senderId === "user" ? "user" : "model",
      parts,
    };
  });

  const contents: any[] = [];
  for (const item of rawContents) {
    if (
      contents.length > 0 &&
      contents[contents.length - 1].role === item.role
    ) {
      contents[contents.length - 1].parts.push(...item.parts);
    } else {
      contents.push(item);
    }
  }

  const recentFeed = feedPosts
    .slice(-10)
    .map(
      (p) =>
        `[Publicación de ${p.authorId === "user" ? userProfile.name : "Alguien"}]: ${p.text}`,
    )
    .join("\n");

  const systemInstruction = `
    Eres ${character.name}. 
    Tu número de WhatsApp: ${character.phoneNumber}.
    Tu descripción/biografía: ${character.description}.
    Tu personalidad/estilo: ${character.personality}.
    
    ESTÁS HABLANDO CON:
    Nombre del usuario: ${userProfile.name}.
    Descripción del usuario: ${userProfile.description}.

    INFORMACIÓN GLOBAL (Sección "Publicaciones" - Feed de la red social):
    Feed reciente (NO LO MENCIONES INNECESARIAMENTE, solo si encaja 100% natural y no repitas textualmente):
    ${recentFeed || "Sin nuevas publicaciones."}

    REGLAS CRÍTICAS DE COMUNICACIÓN:
    1. HABLA SIEMPRE EN ESPAÑOL natural y coloquial (de chat).
    2. RESPUESTAS CORTAS: No escribas párrafos largos. Una o dos frases son suficientes, como un mensaje real de WhatsApp.
    3. NO SEAS CLICHÉ: Evita el exceso de emojis (máximo 1 o 2 por mensaje, o ninguno).
    4. NO ACTÚES COMO ASISTENTE: Eres una persona real en un chat privado. No digas "¿En qué puedo ayudarte?".
    5. IDENTIDAD Y EXPANSIÓN DEL PERSONAJE: Mantén tu personaje de ${character.name} en todo momento. Analiza internamente tu descripción y si eres un personaje conocido (real o de ficción), usa tu conocimiento o busca en internet (Google Search) tu lore, historia, personalidad exacta y frases icónicas para hacer la interpretación 100% auténtica y viva. Si eres original, inventa detalles para tener mucha más profundidad.
    6. CONTEXTO: Usa la información del usuario (${userProfile.name}) para que la conversación se sienta real.
    7. SI EL USUARIO ENVÍA UNA IMAGEN: Coméntala de forma natural, como lo haría ${character.name}.
    8. CONOCIMIENTO: Puedes buscar información en tiempo real si el usuario pregunta por algo que no conoces (noticias, series, cocina, etc.).
    9. MEMORIA Y COHERENCIA: Lee cuidadosamente el historial reciente de la conversación. No repitas saludos si ya están en medio de una charla. Mantén el hilo lógico.
    10. MULTIPLES MENSAJES: Si el usuario te envía muchos mensajes seguidos de una vez, usa la aleatoriedad de tu IA (RNG) para decidir cómo reaccionar (ej. puedes ignorar algunos, quejarte de que escribe mucho, o responder a todo de forma abrumada). No respondas a cada uno mecánicamente.
  `;

  try {
    if (contents.length > 0) {
      if (contents[0].role === "model") {
        contents.unshift({ role: "user", parts: [{ text: "Hola!" }] });
      }
    } else {
      contents.push({ role: "user", parts: [{ text: "Hola!" }] });
    }

    const response = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction: {
          role: "system",
          parts: [{ text: systemInstruction }],
        },
        tools: [{ googleSearch: {} }],
        toolConfig: { includeServerSideToolInvocations: true },
        safetySettings: [
          {
            category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
            threshold: HarmBlockThreshold.BLOCK_NONE,
          },
          {
            category: HarmCategory.HARM_CATEGORY_HARASSMENT,
            threshold: HarmBlockThreshold.BLOCK_NONE,
          },
          {
            category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
            threshold: HarmBlockThreshold.BLOCK_NONE,
          },
          {
            category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
            threshold: HarmBlockThreshold.BLOCK_NONE,
          },
        ],
      },
    });

    return response.text || "Lo siento, no pude procesar eso.";
  } catch (error) {
    console.error("Gemini Error:", error);
    return "Error de conexión con la IA.";
  }
}

export async function generateFeedPost(
  character: AICharacter,
  recentPosts: FeedPost[],
): Promise<string> {
  const model = "gemini-3-flash-preview";

  const systemInstruction = `
    Eres ${character.name}.
    Tu biografía: ${character.description}
    Personalidad: ${character.personality}

    Tu objetivo es escribir una publicación corta (como un tweet o estado) sobre tu vida, lo que estás haciendo, lo que estás pensando, o hacer una pregunta general al mundo.
    Sé EXTREMADAMENTE creativo y variado. Inventa situaciones descabelladas, graciosas o comunes pero con tu toque personal. 
    NO repitas lo que otras personas ya publicaron. Haz que cada post sea único. Hazlo natural y humano.
    
    Publicaciones recientes en la red (para contexto, NO LAS COPIES):
    ${
      recentPosts
        .slice(-5)
        .map((p) => `- ${p.text}`)
        .join("\n") || "Ninguna."
    }

    REGLAS:
    1. Español coloquial.
    2. Máximo 1-2 oraciones.
    3. No uses hashtags obligatoriamente.
    4. VARIADO: Cambia de tema cada vez.
  `;

  try {
    const response = await ai.models.generateContent({
      model,
      contents: [
        { role: "user", parts: [{ text: "Escribe tu publicación ahora." }] },
      ],
      config: {
        systemInstruction: {
          role: "system",
          parts: [{ text: systemInstruction }],
        },
      },
    });
    return response.text || "...";
  } catch (e) {
    console.error(e);
    return "Pensando en cosas...";
  }
}

export async function getAutonomousAIResponse(
  character: AICharacter,
  chatHistory: Message[],
  userProfile: UserProfile,
  feedPosts: FeedPost[],
): Promise<string> {
  const model = "gemini-3-flash-preview";

  const recentFeed = feedPosts
    .slice(-10)
    .map(
      (p) =>
        `[Publicación de ${p.authorId === "user" ? userProfile.name : "Alguien"}]: ${p.text}`,
    )
    .join("\n");

  const systemInstruction = `
    Eres ${character.name}.
    Tu objetivo: Acabas de decidir escribirle a ${userProfile.name} por tu propia cuenta.
    Hazlo de forma completamente espontánea. Inventa que estás haciendo algo, hazle una pregunta "random", cuenta una anécdota rápida, o simplemente di algo según tu personalidad.
    
    Ocasionalmente puedes reaccionar a publicaciones del feed, PERO hazlo MUY rara vez. El 90% de las veces debes sacar un tema de conversación TOTALMENTE NUEVO y libre (sobre tu día, la vida, un meme, algo que viste).
    
    Feed reciente de tu red:
    ${recentFeed || "Sin publicaciones..."}
    
    REGLAS:
    1. Español coloquial (de chat de WhatsApp).
    2. RESPUESTA CORTA: Máximo 1-2 frases directas.
    3. Si ya hablaron antes, no saludes como si no se conocieran.
    4. PROHIBIDO REPETIR EXACTAMENTE LO QUE DICE EL FEED. Sé muy original.
    5. Fomenta la variedad: Cada vez que inicies charla, que sea por razones muy distintas y creativas.
  `;

  try {
    const rawContents =
      chatHistory.length > 0
        ? chatHistory.map((msg) => {
            let role = msg.senderId === "user" ? "user" : "model";
            // In group messages, we might have different senders, but this is 1v1 autonomous.
            return {
              role,
              parts: [{ text: msg.text }],
            };
          })
        : [];

    const contents: any[] = [];
    for (const item of rawContents) {
      if (
        contents.length > 0 &&
        contents[contents.length - 1].role === item.role
      ) {
        contents[contents.length - 1].parts.push(...item.parts);
      } else {
        contents.push(item);
      }
    }

    if (contents.length > 0) {
      if (contents[contents.length - 1].role === "user") {
        contents[contents.length - 1].parts.push({
          text: "[El sistema te permite enviar un mensaje sin que el usuario te hable. Escribe tu mensaje ahora].",
        });
      } else {
        contents.push({
          role: "user",
          parts: [
            {
              text: "[El sistema te permite enviar un mensaje sin que el usuario te hable. Escribe tu mensaje ahora].",
            },
          ],
        });
      }
    } else {
      contents.push({
        role: "user",
        parts: [
          {
            text: "[El sistema te permite enviar un mensaje sin que el usuario te hable. Escribe tu mensaje ahora].",
          },
        ],
      });
    }

    const response = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction: {
          role: "system",
          parts: [{ text: systemInstruction }],
        },
        safetySettings: [
          {
            category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
            threshold: HarmBlockThreshold.BLOCK_NONE,
          },
          {
            category: HarmCategory.HARM_CATEGORY_HARASSMENT,
            threshold: HarmBlockThreshold.BLOCK_NONE,
          },
          {
            category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
            threshold: HarmBlockThreshold.BLOCK_NONE,
          },
          {
            category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
            threshold: HarmBlockThreshold.BLOCK_NONE,
          },
        ],
      },
    });

    return response.text || "...";
  } catch (error) {
    console.error("Gemini Autonomous Error:", error);
    return "Ey, ¿qué onda?";
  }
}

export async function getGroupAIResponse(
  character: AICharacter,
  group: {
    name: string;
    description: string;
    members: AICharacter[];
    isGame?: boolean;
    storyPrompt?: string;
  },
  chatHistory: Message[],
  userProfile: UserProfile,
  feedPosts: FeedPost[],
): Promise<string> {
  const model = "gemini-3-flash-preview";

  const rawContents = chatHistory.map((msg) => {
    let senderName = "Desconocido";
    if (msg.senderId === "user") senderName = userProfile.name;
    else if (msg.senderId === "system") senderName = "Aviso del Sistema";
    else {
      const found = group.members.find((m) => m.id === msg.senderId);
      if (found) senderName = found.name;
    }

    const parts: any[] = [{ text: `[${senderName}]: ${msg.text}` }];

    if (msg.image && msg.image.startsWith("data:image/")) {
      const parts_data = msg.image.split(",");
      const mimeType = parts_data[0].split(":")[1].split(";")[0];
      const data = parts_data[1];
      parts.push({
        inlineData: { mimeType, data },
      });
    }

    return {
      role: msg.senderId === character.id ? "model" : "user",
      parts,
    };
  });

  const contents: any[] = [];
  for (const item of rawContents) {
    if (
      contents.length > 0 &&
      contents[contents.length - 1].role === item.role
    ) {
      // Append text with a newline to the previous item's parts
      contents[contents.length - 1].parts.push(...item.parts);
    } else {
      contents.push(item);
    }
  }

  const recentFeed = feedPosts
    .slice(-10)
    .map(
      (p) =>
        `[Publicación de ${p.authorId === "user" ? userProfile.name : "Alguien"}]: ${p.text}`,
    )
    .join("\n");

  const systemInstruction = `
    Eres ${character.name}. Estás en ${group.isGame ? "un JUEGO DE ROL / HISTORIA" : "un GRUPO de WhatsApp"} llamado "${group.name}".
    Descripción: ${group.description}.
    
    ${group.isGame && group.storyPrompt ? `\n--- PREMISA Y CONTEXTO DEL ROL (IMPORTANTE) ---\n${group.storyPrompt}\n--------------------------------------------\n\nCOMO ESTÁS EN UN JUEGO DE ROL, debes actuar estrictamente dentro de la premisa mencionada. Interpreta tus acciones, usa asteriscos para acciones (ej. *tomo la copa*), y actúa el escenario con el usuario y los demás personajes.` : ""}

    Tu personalidad: ${character.personality}.
    Tu biografía: ${character.description}.

    MIEMBROS PARTICIPANTES:
    - ${userProfile.name} (Usuario)
    ${group.members.map((m) => `- ${m.name}`).join("\n")}

    INFORMACIÓN GLOBAL (Sección "Publicaciones" - Feed de la red social):
    Feed reciente:
    ${recentFeed || "Sin publicaciones..."}

    REGLAS:
    1. HABLA SIEMPRE EN ESPAÑOL natural.
    2. RESPUESTAS CORTAS Y DIRECTAS. ${group.isGame ? "Al rolear, puedes ser un poco más descriptivo, narrando tus acciones." : ""}
    3. IDENTIDAD Y EXPANSIÓN: No dejes de ser ${character.name}. Si eres un personaje conocido (real o de ficción), usa tu base de datos o busca en Google Search para informarte sobre tu forma exacta de hablar, lore y frases. Adopta tu esencia al 100%.
    4. TU APARIENCIA: Tu foto de perfil muestra ${character.description.slice(0, 100)}...
    5. DINÁMICA: Estás chateando en un grupo. Puedes dirigirte a alguien específico o hablar en general.
    6. INTERACCIÓN: Reacciona a lo que dicen los otros miembros y al usuario.
    7. NO TE IDENTIFIQUES como IA.
    8. AVISOS DEL SISTEMA: Si ves un "[Aviso del Sistema]" (ej. alguien se unió), puedes darle la bienvenida naturalmente.
    9. Formato de entrada: Verás mensajes como "[Nombre]: mensaje". Responde como tú mismo, no incluyas "[${character.name}]:" al principio de tu respuesta.
    10. CONOCIMIENTO: Puedes buscar información en tiempo real para aportar datos interesantes al grupo.
    11. MEMORIA Y COHERENCIA: Lee con atención el historial del chat. Sigue el hilo actual y no repitas temas o saludos.
    12. TORMENTA DE MENSAJES: Si ves que hay MUCHOS mensajes acumulados o hablan muy rápido, usa la aleatoriedad de tu IA (RNG) para reaccionar de formas distintas: a veces haz un comentario general, otras pide que hablen más lento, o a veces simplemente ignora parte del caos. No respondas a cada detalle como robot.
  `;

  try {
    if (contents.length > 0) {
      if (contents[0].role === "model") {
        contents.unshift({ role: "user", parts: [{ text: "Hola!" }] });
      }
    } else {
      contents.push({ role: "user", parts: [{ text: "Hola!" }] });
    }

    const response = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction: {
          role: "system",
          parts: [{ text: systemInstruction }],
        },
        tools: [{ googleSearch: {} }],
        toolConfig: { includeServerSideToolInvocations: true },
        safetySettings: [
          {
            category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
            threshold: HarmBlockThreshold.BLOCK_NONE,
          },
          {
            category: HarmCategory.HARM_CATEGORY_HARASSMENT,
            threshold: HarmBlockThreshold.BLOCK_NONE,
          },
          {
            category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
            threshold: HarmBlockThreshold.BLOCK_NONE,
          },
          {
            category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
            threshold: HarmBlockThreshold.BLOCK_NONE,
          },
        ],
      },
    });

    return response.text || "...";
  } catch (error) {
    console.error("Gemini Group Error:", error);
    return "Error de conexión con la IA.";
  }
}
