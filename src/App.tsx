/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  MessageCircle,
  Settings,
  Plus,
  ArrowLeft,
  Camera,
  Send,
  User,
  Info,
  Trash2,
  RefreshCw,
  Image as ImageIcon,
  UserCircle,
  Users,
  Pin,
  UserPlus,
  CheckCheck,
  Edit2,
  ArrowDown,
  Activity,
  Heart,
  MessageSquare,
  Gamepad2,
} from "lucide-react";
import { AICharacter, Message, UserProfile, Group, FeedPost } from "./types";
import {
  getAIResponse,
  getGroupAIResponse,
  generateFeedPost,
  getAutonomousAIResponse,
} from "./services/geminiService";

// --- Constants & Defaults ---
const DEFAULT_CHARACTERS: AICharacter[] = [
  {
    id: "1",
    name: "Soporte AI",
    phoneNumber: "+1 800-GEMINI",
    profilePic:
      "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&h=100&fit=crop",
    description: "Asistente de ayuda oficial.",
    personality: "Amable, servicial y experto en tecnología.",
    lastMessage: "¡Hola! ¿En qué puedo ayudarte hoy?",
    lastMessageTime: "12:00 PM",
  },
];

const DEFAULT_USER: UserProfile = {
  name: "Usuario",
  profilePic: "",
  description: "Uso WhatsApp AI",
};

const getAvatarColor = (name: string) => {
  const colors = [
    "#f87171",
    "#fb923c",
    "#fbbf24",
    "#a3e635",
    "#4ade80",
    "#34d399",
    "#2dd4bf",
    "#38bdf8",
    "#60a5fa",
    "#818cf8",
    "#a78bfa",
    "#c084fc",
    "#e879f9",
    "#f472b6",
    "#fb7185",
  ];
  let hash = 0;
  const str = name || "A";
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  return colors[Math.abs(hash) % colors.length];
};

const safeSetItem = (key: string, value: any) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error(`Error saving ${key} to localStorage`, e);
    if (key === "ws_msgs") {
      try {
        // Try to save only recent messages if it fails
        const reducedMsgs: Record<string, Message[]> = {};
        for (const k in value) {
          reducedMsgs[k] = value[k].slice(-30); // keep only last 30 msgs
        }
        localStorage.setItem(key, JSON.stringify(reducedMsgs));
      } catch (e2) {
        console.error("Still exceeded quota after slicing messages");
      }
    }
  }
};

// --- Main Application Component ---
export default function App() {
  const [view, setView] = useState<
    "list" | "chat" | "editor" | "user_profile" | "group_editor" | "chat_info"
  >("list");
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);

  const [characters, setCharacters] = useState<AICharacter[]>(() => {
    const saved = localStorage.getItem("ws_chars");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return DEFAULT_CHARACTERS;
  });

  const [groups, setGroups] = useState<Group[]>(() => {
    const saved = localStorage.getItem("ws_groups");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return [];
  });

  const [userProfile, setUserProfile] = useState<UserProfile>(() => {
    const saved = localStorage.getItem("ws_user");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return DEFAULT_USER;
  });

  const [messages, setMessages] = useState<Record<string, Message[]>>(() => {
    const saved = localStorage.getItem("ws_msgs");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return {};
  });

  const [backgrounds, setBackgrounds] = useState<Record<string, string>>(() => {
    const savedBg = localStorage.getItem("ws_bg");
    if (savedBg) {
      try {
        return JSON.parse(savedBg);
      } catch (e) {}
    }
    return {};
  });

  const [feedPosts, setFeedPosts] = useState<FeedPost[]>(() => {
    const savedFeed = localStorage.getItem("ws_feed");
    if (savedFeed) {
      try {
        return JSON.parse(savedFeed);
      } catch (e) {}
    }
    return [];
  });

  const [editingChat, setEditingChat] = useState<AICharacter | Group | null>(
    null,
  );
  const [typingId, setTypingId] = useState<string | null>(null);
  const [isGeneratingPost, setIsGeneratingPost] = useState(false);

  const [unreadCounts, setUnreadCounts] = useState<Record<string, number>>(
    () => {
      const saved = localStorage.getItem("ws_unread");
      if (saved) {
        try {
          return JSON.parse(saved);
        } catch (e) {}
      }
      return {};
    },
  );

  const hasLoaded = useRef(false);
  const selectedChatIdRef = useRef<string | null>(null);

  useEffect(() => {
    hasLoaded.current = true;
  }, []);

  useEffect(() => {
    selectedChatIdRef.current = selectedChatId;
    if (selectedChatId) {
      setUnreadCounts((prev) => {
        if (prev[selectedChatId]) {
          const next = { ...prev };
          delete next[selectedChatId];
          return next;
        }
        return prev;
      });
    }
  }, [selectedChatId]);

  // Save unread counts
  useEffect(() => {
    if (hasLoaded.current) safeSetItem("ws_unread", unreadCounts);
  }, [unreadCounts]);

  // Autonomous Behaviors (Background)
  useEffect(() => {
    if (characters.length === 0) return;

    let feedTimerId: NodeJS.Timeout;
    let chatTimerId: NodeJS.Timeout;

    // 1. Autonomous Feed (Posts and Likes)
    const runAutonomousFeedTasks = async () => {
      // Autonomous Feed (30% chance)
      if (Math.random() < 0.3) {
        const randomChar =
          characters[Math.floor(Math.random() * characters.length)];
        try {
          const latestFeed = JSON.parse(
            localStorage.getItem("ws_feed") || "[]",
          );
          const text = await generateFeedPost(randomChar, latestFeed);
          const newPost: FeedPost = {
            id: Date.now().toString(),
            authorId: randomChar.id,
            text,
            timestamp: new Date().toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            }),
            likes: Math.floor(Math.random() * 5),
          };
          setFeedPosts((prev) => [newPost, ...prev].slice(0, 100));
        } catch (e) {}
      }

      // Autonomous Feed Like (40% chance)
      if (Math.random() < 0.4) {
        setFeedPosts((prev) => {
          if (prev.length === 0) return prev;

          // Prefer user posts 50% of the time, to give feedback to the real user
          let targetIdx = -1;
          if (Math.random() < 0.5) {
            const userPostsIdx = prev
              .map((p, idx) => (p.authorId === "user" ? idx : -1))
              .filter((idx) => idx !== -1);
            if (userPostsIdx.length > 0) {
              targetIdx =
                userPostsIdx[Math.floor(Math.random() * userPostsIdx.length)];
            }
          }

          if (targetIdx === -1) {
            targetIdx = Math.floor(Math.random() * prev.length);
          }

          const newPosts = [...prev];
          newPosts[targetIdx] = {
            ...newPosts[targetIdx],
            likes: (newPosts[targetIdx].likes || 0) + 1,
          };
          return newPosts;
        });
      }

      // Check again between 1 and 3 minutes
      const nextDelay = 60000 + Math.random() * 120000;
      feedTimerId = setTimeout(runAutonomousFeedTasks, nextDelay);
    };

    // 2. Autonomous Chat Messages
    const runAutonomousChatTasks = async () => {
      // Autonomous Chat Message (60% chance)
      if (Math.random() < 0.6) {
        const charPool = characters.filter(
          (c) => c.id !== selectedChatIdRef.current,
        );
        if (charPool.length > 0) {
          const randomChar =
            charPool[Math.floor(Math.random() * charPool.length)];

          const currentMsgs = JSON.parse(
            localStorage.getItem("ws_msgs") || "{}",
          );
          const charHistory = currentMsgs[randomChar.id] || [];
          const latestFeed = JSON.parse(
            localStorage.getItem("ws_feed") || "[]",
          );
          const currentUserProfile = JSON.parse(
            localStorage.getItem("ws_user") || "{}",
          );

          try {
            setTypingId(randomChar.id);
            const aiText = await getAutonomousAIResponse(
              randomChar,
              charHistory,
              currentUserProfile.name ? currentUserProfile : userProfile,
              latestFeed,
            );
            const aiMsg: Message = {
              id: (Date.now() + 1).toString(),
              senderId: randomChar.id,
              text: aiText,
              timestamp: new Date().toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              }),
              status: "read",
            };

            setMessages((prev) => {
              const charMsgs = [...(prev[randomChar.id] || []), aiMsg];
              return { ...prev, [randomChar.id]: charMsgs };
            });
            setCharacters((prev) =>
              prev.map((c) =>
                c.id === randomChar.id
                  ? {
                      ...c,
                      lastMessage: aiText,
                      lastMessageTime: aiMsg.timestamp,
                    }
                  : c,
              ),
            );

            if (selectedChatIdRef.current !== randomChar.id) {
              setUnreadCounts((prev) => ({
                ...prev,
                [randomChar.id]: (prev[randomChar.id] || 0) + 1,
              }));
            }
          } catch (e) {
          } finally {
            setTypingId(null);
          }
        }
      }

      // Check again between 10 and 12 minutes (600,000ms to 720,000ms)
      const nextDelay = 600000 + Math.random() * 120000;
      chatTimerId = setTimeout(runAutonomousChatTasks, nextDelay);
    };

    const firstFeedDelay = 15000 + Math.random() * 30000;
    feedTimerId = setTimeout(runAutonomousFeedTasks, firstFeedDelay);

    const firstChatDelay = 600000 + Math.random() * 120000; // First chat message between 10 to 12 minutes
    chatTimerId = setTimeout(runAutonomousChatTasks, firstChatDelay);

    return () => {
      clearTimeout(feedTimerId);
      clearTimeout(chatTimerId);
    };
  }, [characters, userProfile]);

  // Save to LocalStorage
  useEffect(() => {
    if (hasLoaded.current) safeSetItem("ws_chars", characters);
  }, [characters]);

  useEffect(() => {
    if (hasLoaded.current) safeSetItem("ws_groups", groups);
  }, [groups]);

  useEffect(() => {
    if (hasLoaded.current) safeSetItem("ws_msgs", messages);
  }, [messages]);

  useEffect(() => {
    if (
      hasLoaded.current &&
      (userProfile.name !== DEFAULT_USER.name || userProfile.profilePic !== "")
    ) {
      safeSetItem("ws_user", userProfile);
    }
  }, [userProfile]);

  useEffect(() => {
    if (hasLoaded.current) safeSetItem("ws_bg", backgrounds);
  }, [backgrounds]);

  useEffect(() => {
    if (hasLoaded.current) safeSetItem("ws_feed", feedPosts);
  }, [feedPosts]);

  const handleSendMessage = async (text: string, image?: string) => {
    if (!selectedChatId) return;

    const newMessage: Message = {
      id: Date.now().toString(),
      senderId: "user",
      text,
      image,
      timestamp: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
      status: "sent",
    };

    const updatedMsgsForChat = [
      ...(messages[selectedChatId] || []),
      newMessage,
    ].slice(-200);
    setMessages((prev) => ({ ...prev, [selectedChatId]: updatedMsgsForChat }));

    const group = groups.find((g) => g.id === selectedChatId);
    if (group) {
      handleGroupLogic(group, updatedMsgsForChat);
    } else {
      const char = characters.find((c) => c.id === selectedChatId);
      if (char) handleSingleLogic(char, updatedMsgsForChat);
    }
  };

  const handleSingleLogic = async (char: AICharacter, history: Message[]) => {
    setTypingId(char.id);
    try {
      const aiText = await getAIResponse(char, history, userProfile, feedPosts);
      const aiMsg: Message = {
        id: (Date.now() + 1).toString(),
        senderId: char.id,
        text: aiText,
        timestamp: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
        status: "read",
      };
      setMessages((prev) => {
        const charMsgs = [...(prev[char.id] || []), aiMsg].slice(-200);
        return { ...prev, [char.id]: charMsgs };
      });
      setCharacters((prev) =>
        prev.map((c) =>
          c.id === char.id
            ? { ...c, lastMessage: aiText, lastMessageTime: aiMsg.timestamp }
            : c,
        ),
      );
    } finally {
      setTypingId(null);
    }
  };

  const handleGroupLogic = async (group: Group, initialHistory: Message[]) => {
    const members = characters.filter((c) => group.memberIds.includes(c.id));
    if (members.length === 0) return;

    // Look for mentions in the last message
    const lastMsg = initialHistory[initialHistory.length - 1];
    let mentionedResponders: AICharacter[] = [];
    if (lastMsg && lastMsg.senderId === "user") {
      mentionedResponders = members.filter((m) =>
        lastMsg.text.toLowerCase().includes(`@${m.name.toLowerCase()}`),
      );
    }

    let responders = [...mentionedResponders];

    if (responders.length === 0) {
      // Random number of responders (between 1 and 3)
      const respondersCount = Math.floor(Math.random() * 3) + 1;
      const shuffled = [...members].sort(() => 0.5 - Math.random());
      responders = shuffled.slice(0, respondersCount);
    } else {
      // If someone was mentioned, maybe add 1 more random person with 30% chance
      if (Math.random() < 0.3 && members.length > responders.length) {
        const nonMentioned = members.filter(
          (m) => !responders.find((r) => r.id === m.id),
        );
        if (nonMentioned.length > 0) {
          const randomExtra =
            nonMentioned[Math.floor(Math.random() * nonMentioned.length)];
          responders.push(randomExtra);
        }
      }
    }

    let currentTurnHistory = [...initialHistory];

    for (const responder of responders) {
      if (typingId) await new Promise((r) => setTimeout(r, 1000));

      // Small random delay for "typing" effect
      await new Promise((r) => setTimeout(r, 1500 + Math.random() * 2500));
      setTypingId(responder.id);

      try {
        const aiText = await getGroupAIResponse(
          responder,
          {
            name: group.name,
            description: group.description,
            members,
            isGame: group.isGame,
            storyPrompt: group.storyPrompt,
          },
          currentTurnHistory,
          userProfile,
          feedPosts,
        );

        const aiMsg: Message = {
          id: `ai_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
          senderId: responder.id,
          text: aiText,
          timestamp: new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
          status: "read",
        };

        // Update local history for next responder in this loop
        currentTurnHistory = [...currentTurnHistory, aiMsg];

        // Update global state
        setMessages((prev) => {
          const newMsgs = [...(prev[group.id] || []), aiMsg].slice(-200);
          return { ...prev, [group.id]: newMsgs };
        });

        setGroups((prev) =>
          prev.map((g) =>
            g.id === group.id
              ? {
                  ...g,
                  lastMessage: `${responder.name}: ${aiText}`,
                  lastMessageTime: aiMsg.timestamp,
                }
              : g,
          ),
        );
      } catch (error) {
        console.error("Error in group response:", error);
      } finally {
        setTypingId(null);
      }
    }

    // --- Autonomous Continuation ---
    // There is a 30% chance that another member chimes in after a while, even if the user doesn't speak.
    if (Math.random() < 0.3) {
      setTimeout(
        () => {
          if (selectedChatIdRef.current === group.id) {
            // Only if the user is still in the chat
            // Re-trigger group logic with updated messages: pull directly from LocalStorage or state, but since state is closure bound we can use the local hook `messages` which is slightly stale, OR we just read localStorage.
            const currentMsgs = JSON.parse(
              localStorage.getItem("ws_msgs") || "{}",
            );
            const latestMsgs = currentMsgs[group.id] || [];
            if (
              latestMsgs.length > 0 &&
              latestMsgs[latestMsgs.length - 1].senderId !== "user"
            ) {
              handleGroupLogic(group, latestMsgs);
            }
          }
        },
        8000 + Math.random() * 10000,
      );
    }
  };

  const createCharacter = (char: Partial<AICharacter>) => {
    const newChar: AICharacter = {
      id: Date.now().toString(),
      name: char.name || "",
      phoneNumber:
        char.phoneNumber || `${Math.floor(Math.random() * 999999999)}`,
      profilePic:
        char.profilePic ||
        "https://images.unsplash.com/photo-1511367461989-f85a21fda167?w=100&h=100&fit=crop",
      description: char.description || "Sin descripción",
      personality: char.personality || "Neutral",
      lastMessage: "",
      lastMessageTime: "",
    };
    setCharacters([...characters, newChar]);
    setView("list");
  };

  const createGroup = (group: Partial<Group>) => {
    const newGroup: Group = {
      id: `group_${Date.now()}`,
      name: group.name || "Nuevo Grupo",
      profilePic: group.profilePic || "",
      description: group.description || "Grupo con IAs",
      memberIds: group.memberIds || [],
      lastMessage: "",
      lastMessageTime: "",
      isGame: group.isGame,
      storyPrompt: group.storyPrompt,
    };
    setGroups([...groups, newGroup]);
    setView(group.isGame ? "games" : "list");
  };

  const updateCharacter = (id: string, updates: Partial<AICharacter>) => {
    setCharacters((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...updates } : c)),
    );
  };

  const updateGroup = (id: string, updates: Partial<Group>) => {
    // Determine system message synchronously based on current groups state
    let sysMsg = "";
    const currentGroup = groups.find((group) => group.id === id);
    if (
      currentGroup &&
      updates.memberIds &&
      updates.memberIds !== currentGroup.memberIds
    ) {
      const oldIds = currentGroup.memberIds;
      const newIds = updates.memberIds;
      const added = newIds.filter((x) => !oldIds.includes(x));
      const removed = oldIds.filter((x) => !newIds.includes(x));

      if (added.length > 0) {
        const char = characters.find((c) => c.id === added[0]);
        sysMsg = `Tú añadiste a ${char?.name || char?.phoneNumber}`;
      } else if (removed.length > 0) {
        const char = characters.find((c) => c.id === removed[0]);
        sysMsg = `Tú eliminaste a ${char?.name || char?.phoneNumber}`;
      }
    }

    setGroups((prev) =>
      prev.map((group) => (group.id === id ? { ...group, ...updates } : group)),
    );

    if (sysMsg) {
      setMessages((prevMsg) => {
        const chatMsgs = prevMsg[id] || [];
        // Prevent duplicate if the last message is identical
        if (
          chatMsgs.length > 0 &&
          chatMsgs[chatMsgs.length - 1].text === sysMsg
        ) {
          return prevMsg;
        }
        return {
          ...prevMsg,
          [id]: [
            ...chatMsgs,
            {
              id: Date.now().toString(),
              senderId: "system",
              text: sysMsg,
              timestamp: new Date().toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              }),
            },
          ],
        };
      });
    }
  };

  const deleteChat = (id: string) => {
    if (id.startsWith("group_")) {
      setGroups((prev) => prev.filter((g) => g.id !== id));
    } else {
      setCharacters((prev) => prev.filter((c) => c.id !== id));
    }
    const newMsgs = { ...messages };
    delete newMsgs[id];
    setMessages(newMsgs);
    setView("list");
  };

  const resetChat = (id: string) => {
    setMessages((prev) => ({ ...prev, [id]: [] }));
    if (id.startsWith("group_")) {
      setGroups((prev) =>
        prev.map((g) =>
          g.id === id ? { ...g, lastMessage: "", lastMessageTime: "" } : g,
        ),
      );
    } else {
      setCharacters((prev) =>
        prev.map((c) =>
          c.id === id ? { ...c, lastMessage: "", lastMessageTime: "" } : c,
        ),
      );
    }
  };

  const togglePin = (id: string) => {
    if (id.startsWith("group_")) {
      setGroups((prev) =>
        prev.map((g) => (g.id === id ? { ...g, isPinned: !g.isPinned } : g)),
      );
    } else {
      setCharacters((prev) =>
        prev.map((c) => (c.id === id ? { ...c, isPinned: !c.isPinned } : c)),
      );
    }
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-gray-100 p-0 sm:p-4">
      {/* iPhone Frame */}
      <div className="relative w-full h-[100dvh] sm:w-[390px] sm:h-[844px] bg-white sm:rounded-[60px] shadow-2xl overflow-hidden border-[8px] border-gray-900 border-opacity-10 pointer-events-auto">
        {/* Content Wrapper */}
        <div className="flex flex-col h-full bg-slate-50 relative pt-0">
          <AnimatePresence mode="wait">
            {view === "list" && (
              <ChatList
                characters={characters}
                groups={groups.filter((g) => !g.isGame)}
                unreadCounts={unreadCounts}
                onSelect={(id) => {
                  setSelectedChatId(id);
                  setView("chat");
                }}
                onAddAI={() => {
                  setEditingChat(null);
                  setView("editor");
                }}
                onAddGroup={() => {
                  setEditingChat(null);
                  setView("group_editor");
                }}
                onEditAI={(char) => {
                  setEditingChat(char);
                  setView("editor");
                }}
                onEditGroup={(group) => {
                  setEditingChat(group);
                  setView("group_editor");
                }}
                onGoToProfile={() => setView("user_profile")}
                mode="chats"
              />
            )}
            {view === "games" && (
              <ChatList
                characters={[]}
                groups={groups.filter((g) => g.isGame)}
                unreadCounts={unreadCounts}
                onSelect={(id) => {
                  setSelectedChatId(id);
                  setView("chat");
                }}
                onAddAI={() => {}}
                onAddGroup={() => {
                  setEditingChat(null);
                  setView("game_editor");
                }}
                onEditAI={() => {}}
                onEditGroup={(group) => {
                  setEditingChat(group);
                  setView("game_editor");
                }}
                onGoToProfile={() => setView("user_profile")}
                mode="games"
              />
            )}
            {view === "chat" && selectedChatId && (
              <ChatWindow
                chat={
                  groups.find((g) => g.id === selectedChatId) ||
                  characters.find((c) => c.id === selectedChatId)!
                }
                messages={messages[selectedChatId] || []}
                characters={characters}
                typingId={typingId}
                background={backgrounds[selectedChatId] || "#efeae2"}
                onBack={() => setView("list")}
                onSend={handleSendMessage}
                onDelete={() => deleteChat(selectedChatId)}
                onReset={() => resetChat(selectedChatId)}
                onChangeBg={(color) =>
                  setBackgrounds((prev) => ({
                    ...prev,
                    [selectedChatId]: color,
                  }))
                }
                onGoToInfo={() => setView("chat_info")}
              />
            )}
            {view === "editor" && (
              <ContactEditor
                char={editingChat as AICharacter}
                onSave={
                  (editingChat as AICharacter)
                    ? (updates) => {
                        updateCharacter(
                          (editingChat as AICharacter).id,
                          updates,
                        );
                        setView("list");
                      }
                    : createCharacter
                }
                onBack={() => setView("list")}
              />
            )}
            {view === "group_editor" && (
              <GroupEditor
                group={editingChat as Group}
                characters={characters}
                onSave={
                  (editingChat as Group)
                    ? (updates) => {
                        updateGroup((editingChat as Group).id, updates);
                        setView("list");
                      }
                    : createGroup
                }
                onBack={() => setView("list")}
              />
            )}
            {view === "game_editor" && (
              <GameEditor
                group={editingChat as Group}
                characters={characters}
                onSave={
                  (editingChat as Group)
                    ? (updates) => {
                        updateGroup((editingChat as Group).id, updates);
                        setView("games");
                      }
                    : (group) => {
                        createGroup(group);
                        setView("games");
                      }
                }
                onBack={() => setView("games")}
              />
            )}
            {view === "user_profile" && (
              <UserProfileEditor
                profile={userProfile}
                onSave={(newProfile) => {
                  setUserProfile(newProfile);
                  setView("list");
                }}
                onBack={() => setView("list")}
              />
            )}
            {view === "chat_info" && selectedChatId && (
              <ChatInfoWindow
                chat={
                  groups.find((g) => g.id === selectedChatId) ||
                  characters.find((c) => c.id === selectedChatId)!
                }
                characters={characters}
                onBack={() => setView("chat")}
                onDelete={() => deleteChat(selectedChatId)}
                onTogglePin={() => togglePin(selectedChatId)}
                onUpdateGroup={(updates) =>
                  updateGroup(selectedChatId, updates)
                }
                onEdit={() => {
                  setEditingChat(
                    groups.find((g) => g.id === selectedChatId) ||
                      characters.find((c) => c.id === selectedChatId)!,
                  );
                  setView(
                    selectedChatId.startsWith("group_")
                      ? "group_editor"
                      : "editor",
                  );
                }}
              />
            )}
            {view === "feed" && (
              <FeedWindow
                posts={feedPosts}
                characters={characters}
                userProfile={userProfile}
                onAddPost={(text, image) => {
                  const newPost: FeedPost = {
                    id: Date.now().toString(),
                    authorId: "user",
                    text,
                    image,
                    timestamp: new Date().toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    }),
                    likes: 0,
                  };
                  setFeedPosts((prev) => [newPost, ...prev].slice(0, 100));
                }}
                onLike={(id) => {
                  setFeedPosts((prev) =>
                    prev.map((p) => {
                      if (p.id === id) {
                        const userLiked = p.userLiked;
                        return {
                          ...p,
                          userLiked: !userLiked,
                          likes: (p.likes || 0) + (userLiked ? -1 : 1),
                        };
                      }
                      return p;
                    }),
                  );
                }}
                onBack={() => setView("list")}
              />
            )}
          </AnimatePresence>
          {["list", "feed", "user_profile", "games"].includes(view) && (
            <BottomNav view={view} setView={setView} />
          )}
        </div>

        {/* Home Bar */}
        <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-32 h-1.5 bg-gray-300 rounded-full"></div>
      </div>
    </div>
  );
}

// --- Sub-components ---

function FileInput({
  onSelect,
  children,
}: {
  onSelect: (base64: string) => void;
  children: React.ReactNode;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        onSelect(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div onClick={() => inputRef.current?.click()} className="cursor-pointer">
      <input
        type="file"
        ref={inputRef}
        onChange={handleFileChange}
        accept="image/*"
        className="hidden"
      />
      {children}
    </div>
  );
}

function BottomNav({
  view,
  setView,
}: {
  view: string;
  setView: (v: string) => void;
}) {
  return (
    <div className="h-16 border-t border-gray-100 bg-gray-50 flex items-center justify-around px-2 pb-1 shrink-0 z-50">
      <div
        className={`flex flex-col items-center cursor-pointer transition-colors ${view === "list" ? "text-blue-600" : "text-gray-400 hover:text-gray-600"}`}
        onClick={() => setView("list")}
      >
        <MessageCircle
          size={24}
          className={view === "list" ? "fill-blue-50" : ""}
        />
        <span className="text-[10px] mt-1 font-medium">Chats</span>
      </div>
      <div
        className={`flex flex-col items-center cursor-pointer transition-colors ${view === "games" ? "text-blue-600" : "text-gray-400 hover:text-gray-600"}`}
        onClick={() => setView("games")}
      >
        <Gamepad2
          size={24}
          className={view === "games" ? "fill-blue-50" : ""}
        />
        <span className="text-[10px] mt-1 font-medium">Juegos</span>
      </div>
      <div
        className={`flex flex-col items-center cursor-pointer transition-colors ${view === "feed" ? "text-blue-600" : "text-gray-400 hover:text-gray-600"}`}
        onClick={() => setView("feed")}
      >
        <Activity size={24} className={view === "feed" ? "fill-blue-50" : ""} />
        <span className="text-[10px] mt-1 font-medium">Publicaciones</span>
      </div>
      <div
        className={`flex flex-col items-center cursor-pointer transition-colors ${view === "user_profile" ? "text-blue-600" : "text-gray-400 hover:text-gray-600"}`}
        onClick={() => setView("user_profile")}
      >
        <UserCircle
          size={24}
          className={view === "user_profile" ? "fill-blue-50" : ""}
        />
        <span className="text-[10px] mt-1 font-medium">Perfil</span>
      </div>
    </div>
  );
}

function ChatList({
  characters,
  groups,
  unreadCounts,
  onSelect,
  onAddAI,
  onAddGroup,
  onEditAI,
  onEditGroup,
  onGoToProfile,
  mode = "chats",
}: {
  characters: AICharacter[];
  groups: Group[];
  unreadCounts: Record<string, number>;
  onSelect: (id: string) => void;
  onAddAI: () => void;
  onAddGroup: () => void;
  onEditAI: (char: AICharacter) => void;
  onEditGroup: (group: Group) => void;
  onGoToProfile: () => void;
  mode?: "chats" | "games";
}) {
  const [showAddMenu, setShowAddMenu] = useState(false);

  const combinedItems =
    mode === "chats"
      ? [
          ...characters.map((c) => ({ ...c, type: "char" })),
          ...groups.map((g) => ({ ...g, type: "group" })),
        ].sort((a, b) => {
          if (a.isPinned && !b.isPinned) return -1;
          if (!a.isPinned && b.isPinned) return 1;
          return 0;
        })
      : [...groups.map((g) => ({ ...g, type: "group" }))].sort((a, b) => {
          if (a.isPinned && !b.isPinned) return -1;
          if (!a.isPinned && b.isPinned) return 1;
          return 0;
        });

  return (
    <motion.div
      initial={{ opacity: 0, x: -20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="flex flex-col flex-1 bg-white relative overflow-hidden"
    >
      <div className="px-6 py-4 flex justify-between items-end border-b border-gray-100 bg-white sticky top-0 z-10">
        <div>
          <h2 className="text-sm font-semibold text-gray-500 mb-1">
            WhatsApp AI
          </h2>
          <h1 className="text-3xl font-bold text-gray-900 leading-tight">
            {mode === "games" ? "Juegos y Rol" : "Chats"}
          </h1>
        </div>
        <div className="relative">
          <button
            onClick={() => setShowAddMenu(!showAddMenu)}
            className="w-10 h-10 rounded-full bg-blue-500 text-white flex items-center justify-center hover:bg-blue-600 shadow-md transition-all active:scale-95"
          >
            <Plus size={24} />
          </button>

          <AnimatePresence>
            {showAddMenu && (
              <>
                <motion.div
                  initial={{ opacity: 0, scale: 0.9, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.9, y: 10 }}
                  className="absolute top-12 right-0 w-44 bg-white rounded-2xl shadow-2xl border border-gray-100 p-2 z-[100]"
                >
                  {mode === "chats" && (
                    <button
                      onClick={() => {
                        onAddAI();
                        setShowAddMenu(false);
                      }}
                      className="w-full flex items-center gap-3 px-3 py-3 text-sm text-gray-700 hover:bg-gray-50 rounded-xl text-left"
                    >
                      <UserCircle size={20} className="text-blue-500" />
                      Nueva IA
                    </button>
                  )}
                  <button
                    onClick={() => {
                      onAddGroup();
                      setShowAddMenu(false);
                    }}
                    className="w-full flex items-center gap-3 px-3 py-3 text-sm text-gray-700 hover:bg-gray-50 rounded-xl text-left"
                  >
                    {mode === "games" ? (
                      <Gamepad2 size={20} className="text-blue-500" />
                    ) : (
                      <Users size={20} className="text-blue-500" />
                    )}
                    {mode === "games" ? "Nuevo Juego" : "Nuevo Grupo"}
                  </button>
                </motion.div>
                <div
                  className="fixed inset-0 z-50 cursor-default"
                  onClick={() => setShowAddMenu(false)}
                />
              </>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-2">
        {combinedItems.map((item) => (
          <div
            key={item.id}
            onClick={() => onSelect(item.id)}
            className="flex items-center gap-4 py-3 border-b border-gray-50 active:bg-gray-50 cursor-pointer group"
          >
            <div className="relative">
              {item.profilePic ? (
                <img
                  src={item.profilePic}
                  alt={item.name}
                  className={`w-14 h-14 object-cover border border-gray-100 shadow-sm ${item.type === "group" ? "rounded-2xl" : "rounded-full"}`}
                />
              ) : (
                <div
                  className={`w-14 h-14 flex items-center justify-center text-white font-bold text-xl shadow-sm ${item.type === "group" ? "rounded-2xl" : "rounded-full"}`}
                  style={{
                    backgroundColor: getAvatarColor(
                      item.name || (item as any).phoneNumber || "A",
                    ),
                  }}
                >
                  {(item.name || (item as any).phoneNumber || "A")
                    .charAt(0)
                    .toUpperCase()}
                </div>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex justify-between items-baseline mb-0.5">
                <div className="flex items-center gap-1 min-w-0">
                  <h3 className="font-semibold text-gray-900 truncate">
                    {item.name || (item as any).phoneNumber}
                  </h3>
                  {item.isPinned && (
                    <Plus
                      size={12}
                      className="text-blue-500 fill-blue-500 rotate-45 shrink-0"
                    />
                  )}
                </div>
              </div>
              <p className="text-sm text-gray-500 truncate">
                {item.lastMessage}
              </p>
            </div>
            <div className="flex flex-col items-end gap-1">
              <span className="text-xs text-gray-400 font-medium">
                {item.lastMessageTime}
              </span>
              {unreadCounts[item.id] ? (
                <div className="bg-blue-500 text-white text-[10px] font-bold px-1.5 min-w-[20px] h-5 rounded-full flex items-center justify-center shrink-0">
                  {unreadCounts[item.id]}
                </div>
              ) : (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (item.type === "char") onEditAI(item as any);
                    else onEditGroup(item as any);
                  }}
                  className="opacity-0 group-hover:opacity-100 p-2 text-gray-400 hover:text-blue-500 transition-all shrink-0 -mr-2"
                >
                  <Settings size={18} />
                </button>
              )}
            </div>
          </div>
        ))}
        {combinedItems.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 text-gray-400">
            <MessageCircle size={48} className="mb-4 opacity-20" />
            <p className="text-sm">No hay chats aún.</p>
          </div>
        )}
      </div>
    </motion.div>
  );
}

function ChatInput({
  onSend,
  members,
}: {
  onSend: (text: string, image?: string) => void;
  members?: AICharacter[];
}) {
  const [text, setText] = useState("");
  const [pendingImage, setPendingImage] = useState<string | null>(null);
  const [mentionQuery, setMentionQuery] = useState<{
    active: boolean;
    text: string;
    index: number;
  } | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() && !pendingImage) return;
    onSend(text, pendingImage || undefined);
    setText("");
    setPendingImage(null);
    setMentionQuery(null);
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setText(val);
    e.target.style.height = "auto";
    e.target.style.height = Math.min(e.target.scrollHeight, 120) + "px";

    const cursorPos = e.target.selectionStart;
    const textBeforeCursor = val.slice(0, cursorPos);
    const atMatch = textBeforeCursor.match(/@([a-zA-Z0-9_\- ]*)$/);

    if (atMatch && members?.length) {
      setMentionQuery({
        active: true,
        text: atMatch[1].toLowerCase(),
        index: atMatch.index!,
      });
    } else {
      setMentionQuery(null);
    }
  };

  const insertMention = (name: string) => {
    if (!mentionQuery) return;
    const beforeAt = text.slice(0, mentionQuery.index);
    const afterCursor = text.slice(
      mentionQuery.index + mentionQuery.text.length + 1,
    );
    setText(`${beforeAt}@${name} ${afterCursor}`);
    setMentionQuery(null);
  };

  const filteredMembers =
    members?.filter((m) =>
      m.name.toLowerCase().includes(mentionQuery?.text || ""),
    ) || [];

  return (
    <div className="w-full shrink-0 z-50 bg-white flex flex-col relative">
      <AnimatePresence>
        {mentionQuery?.active && filteredMembers.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="absolute bottom-full left-0 w-full bg-white border-t border-gray-100 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] max-h-[200px] overflow-y-auto"
          >
            {filteredMembers.map((member) => (
              <div
                key={member.id}
                onClick={() => insertMention(member.name)}
                className="flex items-center gap-3 py-2.5 px-4 hover:bg-gray-50 cursor-pointer border-b border-gray-50 last:border-b-0"
              >
                <img
                  src={member.profilePic}
                  className="w-8 h-8 rounded-full object-cover"
                />
                <span className="font-medium text-gray-900">{member.name}</span>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {pendingImage && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="bg-gray-50 flex items-center gap-4 overflow-hidden shadow-inner"
          >
            <div className="px-4 py-3 flex items-center gap-4 w-full">
              <div className="relative shrink-0">
                <img
                  src={pendingImage}
                  className="w-16 h-16 object-cover rounded-lg border border-gray-200 shadow-sm"
                  alt="Preview"
                />
                <button
                  type="button"
                  onClick={() => setPendingImage(null)}
                  className="absolute -top-2 -right-2 bg-gray-800 text-white rounded-full p-0.5"
                >
                  <Plus size={14} className="rotate-45" />
                </button>
              </div>
              <div className="text-sm text-gray-500 font-medium">
                Imagen adjunta lista para enviar
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <form
        onSubmit={handleSubmit}
        className="px-3 py-2 bg-white flex items-end gap-2 border-t border-gray-100 relative"
      >
        <div className="pb-1">
          <FileInput onSelect={setPendingImage}>
            <button
              type="button"
              className="text-blue-500 cursor-pointer hover:bg-gray-50 p-1 rounded-full transition-colors flex items-center justify-center"
            >
              <Camera size={26} />
            </button>
          </FileInput>
        </div>

        <div className="flex-1 relative pb-1">
          <textarea
            rows={1}
            placeholder="Escribe un mensaje"
            value={text}
            onChange={handleTextChange}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSubmit(e as any);
              }
            }}
            className="w-full bg-gray-50 border border-gray-200 rounded-2xl py-2 px-4 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500 resize-none overflow-y-auto block min-h-[38px] max-h-[120px]"
            style={{ height: "38px" }}
          />
        </div>

        <div className="pb-1">
          {text.trim() || pendingImage ? (
            <button
              type="submit"
              className="w-10 h-10 bg-blue-500 rounded-full flex items-center justify-center text-white shadow-lg active:scale-90 transition-transform"
            >
              <Send size={18} />
            </button>
          ) : (
            <div className="w-10 h-10 bg-gray-50 rounded-full flex items-center justify-center text-gray-300">
              <Send size={18} />
            </div>
          )}
        </div>
      </form>
    </div>
  );
}

function FormattedMessageText({
  text,
  isGame,
}: {
  text: string;
  isGame: boolean;
}) {
  if (!isGame) return <>{text}</>;
  // Split by **text** or *text* and style the matched portions
  const parts = text.split(/(\*\*?[^*]+\*\*?)/g);
  return (
    <>
      {parts.map((part, i) => {
        const match = part.match(/^(\*\*?)([^*]+)\1$/);
        if (match) {
          return (
            <span
              key={i}
              className="text-gray-500 italic bg-white/50 px-1.5 py-0.5 rounded-md font-medium shadow-sm border border-gray-100"
            >
              {match[2]}
            </span>
          );
        }
        return <span key={i}>{part}</span>;
      })}
    </>
  );
}

function ChatWindow({
  chat,
  messages,
  characters,
  typingId,
  background,
  onBack,
  onSend,
  onDelete,
  onReset,
  onChangeBg,
  onGoToInfo,
}: {
  chat: AICharacter | Group;
  messages: Message[];
  characters: AICharacter[];
  typingId: string | null;
  background: string;
  onBack: () => void;
  onSend: (text: string, image?: string) => void;
  onDelete: () => void;
  onReset: () => void;
  onChangeBg: (color: string) => void;
  onGoToInfo: () => void;
}) {
  const [showMenu, setShowMenu] = useState(false);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const userScrolledUp = useRef(false);

  const getSenderName = (senderId: string) => {
    if (senderId === "user") return "Tú";
    const char = characters.find((c) => c.id === senderId);
    return char ? char.name || char.phoneNumber : "IA";
  };

  const getSenderColor = (senderId: string) => {
    const colors = [
      "text-blue-500",
      "text-green-500",
      "text-purple-500",
      "text-orange-500",
      "text-pink-500",
      "text-indigo-500",
    ];
    const idx =
      senderId.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0) %
      colors.length;
    return colors[idx];
  };

  const isGroup = "memberIds" in chat;
  const isTypingHere =
    typingId &&
    (isGroup
      ? (chat as Group).memberIds.includes(typingId)
      : typingId === chat.id);

  const handleScroll = () => {
    if (!scrollRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
    // 100px threshold
    const isAtBottom = scrollHeight - scrollTop - clientHeight < 100;

    if (isAtBottom) {
      userScrolledUp.current = false;
      setShowScrollDown(false);
    } else {
      userScrolledUp.current = true;
      setShowScrollDown(true);
    }
  };

  const scrollToBottom = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: "smooth",
      });
      userScrolledUp.current = false;
      setShowScrollDown(false);
    }
  };

  useEffect(() => {
    if (scrollRef.current && !userScrolledUp.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    } else if (scrollRef.current && userScrolledUp.current) {
      setShowScrollDown(true);
    }
  }, [messages, typingId]);

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 20 }}
      className="flex flex-col flex-1 relative overflow-hidden"
      style={{ backgroundColor: background }}
    >
      {/* Header */}
      <div className="px-4 py-2 flex items-center bg-white shadow-sm z-50">
        <button
          onClick={onBack}
          className="flex items-center text-blue-500 mr-2 -ml-2"
        >
          <ArrowLeft size={24} />
        </button>
        <div
          className="flex-1 flex items-center gap-3 cursor-pointer"
          onClick={onGoToInfo}
        >
          {chat.profilePic ? (
            <img
              src={chat.profilePic}
              alt={chat.name || (chat as any).phoneNumber}
              className={`w-10 h-10 object-cover ${isGroup ? "rounded-xl" : "rounded-full"}`}
            />
          ) : (
            <div
              className={`w-10 h-10 flex items-center justify-center text-white font-bold text-lg shadow-sm shrink-0 ${isGroup ? "rounded-xl" : "rounded-full"}`}
              style={{
                backgroundColor: getAvatarColor(
                  chat.name || (chat as any).phoneNumber || "A",
                ),
              }}
            >
              {(chat.name || (chat as any).phoneNumber || "A")
                .charAt(0)
                .toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h3 className="font-bold text-gray-900 leading-tight truncate">
              {chat.name || (chat as any).phoneNumber}
            </h3>
            <p className="text-[10px] text-gray-400 font-medium">
              {isTypingHere
                ? `${getSenderName(typingId)} está escribiendo...`
                : isGroup
                  ? `${(chat as Group).memberIds.length + 1} miembros`
                  : "en línea"}
            </p>
          </div>
        </div>
      </div>

      {/* Messages */}
      <div
        ref={scrollRef}
        onClick={() => setShowMenu(false)}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto p-4 space-y-2 pb-6 z-10"
        style={{
          backgroundImage: "radial-gradient(#d1d1d1 0.5px, transparent 0.5px)",
          backgroundSize: "30px 30px",
        }}
      >
        <div className="flex justify-center mb-4">
          <span className="bg-white/50 backdrop-blur-sm shadow-sm text-[#536d7a] text-[10px] font-bold px-3 py-1 rounded-lg uppercase tracking-wider">
            Hoy
          </span>
        </div>

        {messages.map((msg) => {
          if (msg.senderId === "system") {
            return (
              <div key={msg.id} className="flex justify-center my-2">
                <span className="bg-[#fff5c4] shadow-sm text-gray-700 text-[11px] text-center px-3 py-1.5 rounded-lg max-w-[85%]">
                  {msg.text}
                </span>
              </div>
            );
          }
          return (
            <div
              key={msg.id}
              className={`flex items-end gap-2 ${msg.senderId === "user" ? "justify-end" : "justify-start"}`}
            >
              {isGroup && msg.senderId !== "user" && (
                <img
                  src={
                    characters.find((c) => c.id === msg.senderId)?.profilePic ||
                    ""
                  }
                  className="w-7 h-7 rounded-full object-cover border border-white shadow-sm shrink-0 mb-1"
                  alt="AI"
                />
              )}
              <div
                className={`max-w-[75%] px-3 py-1.5 rounded-xl shadow-sm text-sm relative ${
                  msg.senderId === "user"
                    ? "bg-[#dcf8c6] rounded-tr-none"
                    : "bg-white rounded-tl-none"
                }`}
              >
                {isGroup && msg.senderId !== "user" && (
                  <div
                    className={`text-[10px] font-bold mb-0.5 ${getSenderColor(msg.senderId)}`}
                  >
                    {getSenderName(msg.senderId)}
                  </div>
                )}
                {msg.image && (
                  <div className="mb-2 -mx-1 -mt-1 overflow-hidden rounded-lg">
                    <img
                      src={msg.image}
                      alt="Imagen"
                      className="w-full h-auto max-h-[240px] object-cover"
                    />
                  </div>
                )}
                {msg.text && (
                  <p className="mb-1 text-gray-800 leading-relaxed whitespace-pre-wrap">
                    <FormattedMessageText
                      text={msg.text}
                      isGame={!!(chat as Group)?.isGame}
                    />
                  </p>
                )}
                <div className="flex items-center justify-end gap-1">
                  <span className="text-[9px] text-gray-400 font-medium uppercase">
                    {msg.timestamp}
                  </span>
                  {msg.senderId === "user" && (
                    <div className="flex">
                      <span className="text-blue-400 text-[10px]">✓✓</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {isTypingHere && (
          <motion.div
            initial={{ opacity: 0, scale: 0.8, x: -10 }}
            animate={{ opacity: 1, scale: 1, x: 0 }}
            className="flex justify-start"
          >
            <div className="bg-white px-3 py-2.5 rounded-2xl rounded-tl-none shadow-sm flex gap-1.5 items-center">
              <motion.div
                animate={{ opacity: [0.3, 1, 0.3] }}
                transition={{ duration: 0.8, repeat: Infinity, delay: 0 }}
                className="w-1.5 h-1.5 bg-gray-400 rounded-full"
              />
              <motion.div
                animate={{ opacity: [0.3, 1, 0.3] }}
                transition={{ duration: 0.8, repeat: Infinity, delay: 0.2 }}
                className="w-1.5 h-1.5 bg-gray-400 rounded-full"
              />
              <motion.div
                animate={{ opacity: [0.3, 1, 0.3] }}
                transition={{ duration: 0.8, repeat: Infinity, delay: 0.4 }}
                className="w-1.5 h-1.5 bg-gray-400 rounded-full"
              />
            </div>
          </motion.div>
        )}
      </div>

      <AnimatePresence>
        {showScrollDown && (
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            className="absolute bottom-[80px] right-4 z-50"
          >
            <button
              onClick={scrollToBottom}
              className="bg-white/90 backdrop-blur-sm shadow-md p-2.5 rounded-full border border-gray-200 text-gray-500 hover:text-blue-500 transition-colors flex items-center justify-center animate-bounce"
            >
              <ArrowDown size={20} className="stroke-[3px]" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Input */}
      <ChatInput
        onSend={onSend}
        members={
          isGroup
            ? characters.filter((c) => (chat as Group).memberIds.includes(c.id))
            : [chat as AICharacter]
        }
      />

      <AnimatePresence>
        {showMenu && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setShowMenu(false)}
            className="fixed inset-0 z-[55] bg-black/5"
          />
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function GroupEditor({
  group,
  characters,
  onSave,
  onBack,
}: {
  group: Group | null;
  characters: AICharacter[];
  onSave: (group: Partial<Group>) => void;
  onBack: () => void;
}) {
  const [formData, setFormData] = useState<Partial<Group>>(
    group || {
      name: "",
      description: "",
      profilePic:
        "https://images.unsplash.com/photo-1522202176988-66273c2fd55f?w=100&h=100&fit=crop",
      memberIds: [],
    },
  );

  const toggleMember = (id: string) => {
    const current = formData.memberIds || [];
    if (current.includes(id)) {
      setFormData({ ...formData, memberIds: current.filter((m) => m !== id) });
    } else {
      if (current.length >= 100) return alert("Máximo 100 personas");
      setFormData({ ...formData, memberIds: [...current, id] });
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="flex flex-col flex-1 bg-slate-50 overflow-hidden"
    >
      <div className="px-4 py-4 flex items-center justify-between bg-white border-b border-gray-100 sticky top-0 z-10">
        <button onClick={onBack} className="text-blue-500 font-medium p-2">
          Atrás
        </button>
        <h2 className="font-bold text-gray-900">
          {group ? "Editar Grupo" : "Nuevo Grupo"}
        </h2>
        <button
          onClick={() => onSave(formData)}
          className="text-blue-500 font-bold p-2 disabled:opacity-50"
          disabled={!formData.name}
        >
          Listo
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-8 space-y-6 pb-20">
        <div className="flex flex-col items-center gap-3">
          <FileInput
            onSelect={(base64) =>
              setFormData({ ...formData, profilePic: base64 })
            }
          >
            <div className="relative group">
              <div className="w-28 h-28 rounded-2xl bg-gray-200 overflow-hidden border-4 border-white shadow-lg">
                {formData.profilePic ? (
                  <img
                    src={formData.profilePic}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div
                    className="w-full h-full flex items-center justify-center text-white font-bold text-4xl"
                    style={{
                      backgroundColor: getAvatarColor(formData.name || "G"),
                    }}
                  >
                    {(formData.name || "G").charAt(0).toUpperCase()}
                  </div>
                )}
              </div>
              <div className="absolute bottom-0 right-0 bg-blue-500 p-2 rounded-full text-white shadow">
                <Camera size={16} />
              </div>
            </div>
          </FileInput>
          <p className="text-xs text-blue-500 font-medium text-center">
            Cambiar foto de grupo
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 shadow-sm space-y-4">
          <div>
            <label className="text-[10px] text-gray-400 font-bold uppercase mb-1 block tracking-wider">
              Nombre del Grupo
            </label>
            <input
              type="text"
              value={formData.name}
              placeholder="Ej. Los Amigos IA"
              onChange={(e) =>
                setFormData({ ...formData, name: e.target.value })
              }
              className="w-full text-lg border-b border-gray-50 pb-1 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-[10px] text-gray-400 font-bold uppercase mb-1 block tracking-wider">
              Descripción
            </label>
            <textarea
              value={formData.description}
              placeholder="¿De qué trata este grupo?"
              onChange={(e) =>
                setFormData({ ...formData, description: e.target.value })
              }
              className="w-full text-sm resize-none focus:outline-none h-20"
            />
          </div>
        </div>

        <div>
          <label className="text-[10px] text-gray-400 font-bold uppercase mb-3 block px-1 tracking-wider">
            Añadir Miembros ({formData.memberIds?.length || 0}/50)
          </label>
          <div className="space-y-1 bg-white rounded-2xl overflow-hidden border border-gray-100">
            {characters.map((char) => (
              <div
                key={char.id}
                onClick={() => toggleMember(char.id)}
                className="flex items-center gap-3 p-3 hover:bg-gray-50 transition-colors cursor-pointer border-b border-gray-50 last:border-0"
              >
                <img
                  src={char.profilePic}
                  className="w-10 h-10 rounded-full object-cover"
                />
                <span className="flex-1 font-medium">
                  {char.name || char.phoneNumber}
                </span>
                <div
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${
                    formData.memberIds?.includes(char.id)
                      ? "bg-blue-500 border-blue-500"
                      : "border-gray-200"
                  }`}
                >
                  {formData.memberIds?.includes(char.id) && (
                    <Plus
                      size={14}
                      className="text-white rotate-45"
                      style={{ transform: "rotate(0deg)" }}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

function GameEditor({
  group,
  characters,
  onSave,
  onBack,
}: {
  group: Group | null;
  characters: AICharacter[];
  onSave: (group: Partial<Group>) => void;
  onBack: () => void;
}) {
  const [formData, setFormData] = useState<Partial<Group>>(
    group || {
      name: "",
      description: "",
      storyPrompt: "",
      profilePic:
        "https://images.unsplash.com/photo-1616035123382-fdb9bc294625?w=200&h=200&fit=crop", // Dice/game texture
      memberIds: [],
      isGame: true,
    },
  );

  const toggleMember = (id: string) => {
    const current = formData.memberIds || [];
    if (current.includes(id)) {
      setFormData({ ...formData, memberIds: current.filter((m) => m !== id) });
    } else {
      if (current.length >= 50) return alert("Máximo 50 personas");
      setFormData({ ...formData, memberIds: [...current, id] });
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="flex flex-col flex-1 bg-slate-50 overflow-hidden"
    >
      <div className="px-4 py-4 flex items-center justify-between bg-white border-b border-gray-100 sticky top-0 z-10">
        <button onClick={onBack} className="text-blue-500 font-medium p-2">
          Atrás
        </button>
        <h2 className="font-bold text-gray-900">
          {group ? "Editar Juego" : "Nuevo Juego"}
        </h2>
        <button
          onClick={() => onSave({ ...formData, isGame: true })}
          className="text-blue-500 font-bold p-2 disabled:opacity-50"
          disabled={!formData.name}
        >
          Listo
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-8 space-y-6 pb-20">
        <div className="flex flex-col items-center gap-3">
          <FileInput
            onSelect={(base64) =>
              setFormData({ ...formData, profilePic: base64 })
            }
          >
            <div className="relative group">
              <div className="w-28 h-28 rounded-2xl bg-gray-200 overflow-hidden border-4 border-white shadow-lg">
                {formData.profilePic ? (
                  <img
                    src={formData.profilePic}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div
                    className="w-full h-full flex items-center justify-center text-white font-bold text-4xl"
                    style={{
                      backgroundColor: getAvatarColor(formData.name || "J"),
                    }}
                  >
                    {(formData.name || "J").charAt(0).toUpperCase()}
                  </div>
                )}
              </div>
              <div className="absolute bottom-0 right-0 bg-blue-500 p-2 rounded-full text-white shadow">
                <Camera size={16} />
              </div>
            </div>
          </FileInput>
          <p className="text-xs text-blue-500 font-medium text-center">
            Cambiar portada del juego
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 shadow-sm space-y-4">
          <div>
            <label className="text-[10px] text-gray-400 font-bold uppercase mb-1 block tracking-wider">
              Nombre de la Historia
            </label>
            <input
              type="text"
              value={formData.name}
              placeholder="Ej. Aventura en el Reino Mágico"
              onChange={(e) =>
                setFormData({ ...formData, name: e.target.value })
              }
              className="w-full text-lg border-b border-gray-50 pb-1 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-[10px] text-gray-400 font-bold uppercase mb-1 block tracking-wider">
              Descripción Breve
            </label>
            <input
              type="text"
              value={formData.description}
              placeholder="¿De qué trata este rol?"
              onChange={(e) =>
                setFormData({ ...formData, description: e.target.value })
              }
              className="w-full text-sm border-b border-gray-50 pb-1 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-[10px] text-gray-400 font-bold uppercase mb-1 block tracking-wider">
              Contexto del Rol (Promt de la Historia)
            </label>
            <textarea
              value={formData.storyPrompt || ""}
              placeholder="Ej. Mario y Sonic están jugando videojuegos en casa de Mario, y el usuario los observa. Son amigos pero compiten..."
              onChange={(e) =>
                setFormData({ ...formData, storyPrompt: e.target.value })
              }
              className="w-full text-sm resize-none focus:outline-none h-28"
            />
          </div>
        </div>

        <div>
          <label className="text-[10px] text-gray-400 font-bold uppercase mb-3 block px-1 tracking-wider">
            Añadir Personajes ({formData.memberIds?.length || 0}/50)
          </label>
          <div className="space-y-1 bg-white rounded-2xl overflow-hidden border border-gray-100">
            {characters.map((char) => (
              <div
                key={char.id}
                onClick={() => toggleMember(char.id)}
                className="flex items-center gap-3 p-3 hover:bg-gray-50 transition-colors cursor-pointer border-b border-gray-50 last:border-0"
              >
                <img
                  src={char.profilePic}
                  className="w-10 h-10 rounded-full object-cover"
                />
                <span className="flex-1 font-medium">
                  {char.name || char.phoneNumber}
                </span>
                <div
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all ${
                    formData.memberIds?.includes(char.id)
                      ? "bg-blue-500 border-blue-500"
                      : "border-gray-200"
                  }`}
                >
                  {formData.memberIds?.includes(char.id) && (
                    <Plus
                      size={14}
                      className="text-white rotate-45"
                      style={{ transform: "rotate(0deg)" }}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

function UserProfileEditor({
  profile,
  onSave,
  onBack,
}: {
  profile: UserProfile;
  onSave: (p: UserProfile) => void;
  onBack: () => void;
}) {
  const [formData, setFormData] = useState<UserProfile>(profile);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="flex flex-col flex-1 bg-slate-50 overflow-hidden"
    >
      <div className="px-4 py-4 flex items-center justify-between bg-white border-b border-gray-100 sticky top-0 z-10">
        <button onClick={onBack} className="text-blue-500 font-medium p-2">
          Atrás
        </button>
        <h2 className="font-bold text-gray-900">Tu Perfil</h2>
        <button
          onClick={() => onSave(formData)}
          className="text-blue-500 font-bold p-2"
        >
          Listo
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-8 space-y-6">
        <div className="flex flex-col items-center gap-3">
          <FileInput
            onSelect={(base64) =>
              setFormData({ ...formData, profilePic: base64 })
            }
          >
            <div className="relative group">
              <div className="w-28 h-28 rounded-full bg-gray-200 overflow-hidden border-4 border-white shadow-lg">
                {formData.profilePic ? (
                  <img
                    src={formData.profilePic}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-400">
                    <User size={48} />
                  </div>
                )}
              </div>
              <div className="absolute bottom-0 right-0 bg-blue-500 p-2 rounded-full text-white shadow">
                <Camera size={16} />
              </div>
            </div>
          </FileInput>
          <p className="text-xs text-blue-500 font-medium">
            Toque para cambiar foto
          </p>
        </div>

        <div className="bg-white rounded-2xl p-4 shadow-sm space-y-4">
          <div>
            <label className="text-[10px] text-gray-400 font-bold uppercase mb-1 block tracking-wider">
              Tu Nombre
            </label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) =>
                setFormData({ ...formData, name: e.target.value })
              }
              className="w-full text-lg border-b border-gray-50 pb-1 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-[10px] text-gray-400 font-bold uppercase mb-1 block tracking-wider">
              Sobre ti (Tu bio)
            </label>
            <textarea
              value={formData.description}
              placeholder="¿Quién eres? (Para que la IA lo sepa)"
              onChange={(e) =>
                setFormData({ ...formData, description: e.target.value })
              }
              className="w-full text-sm resize-none focus:outline-none h-20"
            />
          </div>
        </div>
      </div>
    </motion.div>
  );
}

function ContactEditor({
  char,
  onSave,
  onBack,
}: {
  char: AICharacter | null;
  onSave: (char: Partial<AICharacter>) => void;
  onBack: () => void;
}) {
  const [formData, setFormData] = useState<Partial<AICharacter>>(
    char || {
      name: "",
      phoneNumber: "",
      profilePic: "",
      description: "",
      personality: "",
    },
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave(formData);
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="flex flex-col flex-1 bg-slate-50 overflow-hidden"
    >
      <div className="px-4 py-4 flex items-center justify-between bg-white border-b border-gray-100">
        <button onClick={onBack} className="text-blue-500 font-medium p-2">
          Cancelar
        </button>
        <h2 className="font-bold text-gray-900">
          {char ? "Editar IA" : "Nueva IA"}
        </h2>
        <button
          onClick={handleSubmit}
          className="text-blue-500 font-bold p-2 disabled:opacity-50"
          disabled={!formData.name && !formData.phoneNumber}
        >
          Guardar
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-8 space-y-8 pb-20">
        <div className="flex flex-col items-center gap-3">
          <FileInput
            onSelect={(base64) =>
              setFormData({ ...formData, profilePic: base64 })
            }
          >
            <div className="relative group">
              <div className="w-32 h-32 rounded-full bg-gray-200 overflow-hidden border-4 border-white shadow-xl">
                {formData.profilePic ? (
                  <img
                    src={formData.profilePic}
                    alt="Preview"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-400">
                    <User size={64} />
                  </div>
                )}
              </div>
              <button className="absolute bottom-1 right-1 bg-white p-2 rounded-full shadow-lg border border-gray-100 text-blue-500">
                <Camera size={20} />
              </button>
            </div>
          </FileInput>
          <p className="text-blue-500 font-medium text-sm">Cambiar Foto</p>
        </div>

        <div className="space-y-4">
          <div className="bg-white rounded-2xl overflow-hidden border border-gray-100 shadow-sm">
            <div className="px-4 py-3 border-b border-gray-50">
              <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-1">
                Nombre
              </label>
              <input
                type="text"
                placeholder="Ej. Juan IA"
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
                className="w-full text-lg focus:outline-none"
              />
            </div>
            <div className="px-4 py-3">
              <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-1">
                Teléfono
              </label>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder="Ej. 123456789"
                value={formData.phoneNumber}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    phoneNumber: e.target.value.replace(/\D/g, ""),
                  })
                }
                className="w-full text-lg focus:outline-none"
              />
            </div>
          </div>

          <div className="bg-white rounded-2xl overflow-hidden border border-gray-100 shadow-sm">
            <div className="px-4 py-3 border-b border-gray-50">
              <div className="flex justify-between items-center mb-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block">
                  Descripción (Bio)
                </label>
                <Info size={12} className="text-gray-300" />
              </div>
              <textarea
                placeholder="¿Quién es esta persona?"
                value={formData.description}
                onChange={(e) =>
                  setFormData({ ...formData, description: e.target.value })
                }
                className="w-full text-sm focus:outline-none resize-none min-h-[60px]"
              />
            </div>
            <div className="px-4 py-3">
              <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest block mb-1">
                Personalidad (Estilo de Habla)
              </label>
              <textarea
                placeholder="Ej. Sarcástico, alegre, formal..."
                value={formData.personality}
                onChange={(e) =>
                  setFormData({ ...formData, personality: e.target.value })
                }
                className="w-full text-sm focus:outline-none resize-none min-h-[100px]"
              />
            </div>
          </div>
        </div>

        <p className="text-center text-[10px] text-gray-400 px-10">
          La personalidad define cómo interactúa la IA. Sé descriptivo para
          mejores resultados.
        </p>
      </div>
    </motion.div>
  );
}

function ChatInfoWindow({
  chat,
  characters,
  onBack,
  onDelete,
  onTogglePin,
  onUpdateGroup,
  onEdit,
}: {
  chat: AICharacter | Group;
  characters: AICharacter[];
  onBack: () => void;
  onDelete: () => void;
  onTogglePin: () => void;
  onUpdateGroup: (updates: Partial<Group>) => void;
  onEdit: () => void;
}) {
  const isGroup = "memberIds" in chat;
  const group = isGroup ? (chat as Group) : null;
  const [showAddMember, setShowAddMember] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const toggleMember = (charId: string) => {
    if (!group) return;
    const current = group.memberIds;
    const next = current.includes(charId)
      ? current.filter((id) => id !== charId)
      : [...current, charId];
    onUpdateGroup({ memberIds: next });
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="flex flex-col flex-1 bg-slate-50 relative z-[60] overflow-hidden"
    >
      <div className="px-4 py-4 flex items-center bg-white border-b border-gray-100 sticky top-0 z-50">
        <button onClick={onBack} className="text-blue-500 mr-4">
          <ArrowLeft size={24} />
        </button>
        <h2 className="font-bold text-gray-900 flex-1">
          Info. del {isGroup ? "Grupo" : "Chat"}
        </h2>
        <button
          onClick={onEdit}
          className="text-blue-500 font-medium text-sm flex items-center gap-1"
        >
          <Edit2 size={16} /> Editar
        </button>
      </div>

      <div className="flex-1 overflow-y-auto pb-20">
        {/* Profile Card */}
        <div className="bg-white p-6 flex flex-col items-center gap-2 shadow-sm mb-6">
          {chat.profilePic ? (
            <img
              src={chat.profilePic}
              className={`w-32 h-32 object-cover shadow-xl ${isGroup ? "rounded-2xl" : "rounded-full"}`}
              alt={chat.name || (chat as any).phoneNumber}
            />
          ) : (
            <div
              className={`w-32 h-32 flex items-center justify-center text-white font-bold text-5xl shadow-xl ${isGroup ? "rounded-2xl" : "rounded-full"}`}
              style={{
                backgroundColor: getAvatarColor(
                  chat.name || (chat as any).phoneNumber || "A",
                ),
              }}
            >
              {(chat.name || (chat as any).phoneNumber || "A")
                .charAt(0)
                .toUpperCase()}
            </div>
          )}
          <h1 className="text-2xl font-bold text-gray-900 mt-2">
            {chat.name || (chat as any).phoneNumber}
          </h1>
          {!isGroup && (
            <p className="text-gray-400 text-sm">
              {(chat as AICharacter).phoneNumber}
            </p>
          )}
          <p className="text-center text-gray-500 text-sm mt-1 px-4">
            {chat.description}
          </p>
        </div>

        {/* Members Section (Groups Only) */}
        {isGroup && (
          <div className="mb-6">
            <div className="flex items-center justify-between px-6 mb-2">
              <h3 className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                {group?.memberIds.length} Miembros
              </h3>
              <button
                onClick={() => setShowAddMember(!showAddMember)}
                className="flex items-center gap-1 text-xs text-blue-500 font-bold bg-blue-50 px-3 py-1 rounded-full"
              >
                <UserPlus size={14} />
                Añadir
              </button>
            </div>

            <div className="bg-white border-y border-gray-100">
              {showAddMember && (
                <div className="p-4 bg-gray-50 border-b border-gray-100 animate-in fade-in slide-in-from-top-1">
                  <h4 className="text-xs font-bold text-gray-500 mb-3">
                    Selecciona para añadir/quitar
                  </h4>
                  <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide">
                    {characters.map((char) => (
                      <div
                        key={char.id}
                        onClick={() => toggleMember(char.id)}
                        className={`shrink-0 flex flex-col items-center gap-1 cursor-pointer transition-all ${
                          group?.memberIds.includes(char.id)
                            ? "opacity-100 scale-105"
                            : "opacity-40 grayscale"
                        }`}
                      >
                        <img
                          src={char.profilePic}
                          className="w-12 h-12 rounded-full object-cover border-2 border-white shadow-sm"
                        />
                        <span className="text-[10px] font-medium max-w-[60px] truncate">
                          {char.name || char.phoneNumber}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="divide-y divide-gray-50">
                {characters
                  .filter((c) => group?.memberIds.includes(c.id))
                  .map((member) => (
                    <div
                      key={member.id}
                      className="flex items-center gap-3 p-4"
                    >
                      <img
                        src={member.profilePic}
                        className="w-10 h-10 rounded-full object-cover"
                      />
                      <div className="flex-1 min-w-0">
                        <h4 className="font-medium text-sm text-gray-900 truncate">
                          {member.name || member.phoneNumber}
                        </h4>
                        <p className="text-[10px] text-gray-400 truncate">
                          {member.description}
                        </p>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}

        {/* Actions Section */}
        <div className="bg-white border-y border-gray-100 divide-y divide-gray-50">
          <button
            onClick={onTogglePin}
            className="w-full flex items-center justify-between p-4 bg-white active:bg-gray-50 transition-colors"
          >
            <div className="flex items-center gap-3">
              <Pin
                size={20}
                className={
                  chat.isPinned
                    ? "text-blue-500 fill-blue-500"
                    : "text-gray-400"
                }
              />
              <span className="text-sm font-medium text-gray-700">
                {chat.isPinned ? "Desanclar Chat" : "Anclar Chat"}
              </span>
            </div>
            <div
              className={`w-4 h-4 rounded-full border-2 ${chat.isPinned ? "bg-blue-500 border-blue-500" : "border-gray-200"}`}
            />
          </button>

          {showDeleteConfirm ? (
            <div className="p-4 bg-red-50 flex flex-col gap-3">
              <p className="text-sm text-red-600 font-medium text-center">
                ¿Seguro que quieres borrar este chat?
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => setShowDeleteConfirm(false)}
                  className="flex-1 bg-white border border-gray-200 text-gray-700 text-sm font-bold py-2 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  onClick={onDelete}
                  className="flex-1 bg-red-500 text-white text-sm font-bold py-2 rounded-xl"
                >
                  Eliminar
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setShowDeleteConfirm(true)}
              className="w-full flex items-center gap-3 p-4 bg-white active:bg-red-50 text-red-500 transition-colors"
            >
              <Trash2 size={20} />
              <span className="text-sm font-bold">Eliminar Chat</span>
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}

function FeedWindow({
  posts,
  characters,
  userProfile,
  onAddPost,
  onLike,
  onBack,
}: {
  posts: FeedPost[];
  characters: AICharacter[];
  userProfile: UserProfile;
  onAddPost: (text: string, image?: string) => void;
  onLike: (id: string) => void;
  onBack: () => void;
}) {
  const [text, setText] = useState("");
  const [pendingImage, setPendingImage] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() && !pendingImage) return;
    onAddPost(text, pendingImage || undefined);
    setText("");
    setPendingImage(null);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="flex flex-col flex-1 bg-slate-50 relative overflow-hidden"
    >
      <div className="px-4 py-4 flex items-center border-b border-gray-100 bg-white sticky top-0 z-10 shrink-0 gap-3">
        <button
          onClick={onBack}
          className="p-2 -ml-2 text-gray-500 hover:bg-gray-50 rounded-full transition-colors"
        >
          <ArrowLeft size={24} />
        </button>
        <div>
          <h2 className="text-sm font-semibold text-gray-500 mb-0.5 leading-tight">
            Comunidad
          </h2>
          <h1 className="text-2xl font-bold text-gray-900 leading-tight">
            Publicaciones
          </h1>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-0 py-2 pb-20">
        <form
          onSubmit={handleSubmit}
          className="px-4 py-4 bg-white mb-2 shadow-sm"
        >
          <div className="flex gap-3">
            <img
              src={userProfile.profilePic}
              className="w-10 h-10 rounded-full object-cover shrink-0"
            />
            <div className="flex-1">
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="¿Qué estás pensando?"
                className="w-full text-lg outline-none resize-none pt-1 min-h-[40px] max-h-[120px]"
                rows={1}
                onInput={(e) => {
                  const target = e.target as HTMLTextAreaElement;
                  target.style.height = "auto";
                  target.style.height =
                    Math.min(target.scrollHeight, 120) + "px";
                }}
              />
              {pendingImage && (
                <div className="relative mt-2 bg-gray-50 rounded-xl overflow-hidden border border-gray-100 flex justify-center">
                  <img
                    src={pendingImage}
                    className="w-full max-h-[300px] object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => setPendingImage(null)}
                    className="absolute top-2 right-2 bg-black/60 p-1.5 rounded-full text-white"
                  >
                    <Plus size={16} className="rotate-45" />
                  </button>
                </div>
              )}
              <div className="flex justify-between items-center mt-3 pt-3 border-t border-gray-50">
                <FileInput onSelect={setPendingImage}>
                  <button
                    type="button"
                    className="text-blue-500 hover:bg-blue-50 p-2 rounded-full transition-colors"
                  >
                    <ImageIcon size={20} />
                  </button>
                </FileInput>
                <button
                  type="submit"
                  disabled={!text.trim() && !pendingImage}
                  className="bg-blue-500 text-white px-5 py-1.5 rounded-full font-bold text-sm disabled:opacity-50"
                >
                  Publicar
                </button>
              </div>
            </div>
          </div>
        </form>

        {posts.map((post) => {
          const isUser = post.authorId === "user";
          const author = isUser
            ? userProfile
            : characters.find((c) => c.id === post.authorId);
          if (!author) return null;

          return (
            <div key={post.id} className="bg-white px-4 py-5 mb-2 shadow-sm">
              <div className="flex items-center gap-3 mb-3">
                <img
                  src={author.profilePic}
                  className="w-10 h-10 rounded-full object-cover"
                />
                <div className="flex-1 min-w-0">
                  <h4 className="font-bold text-gray-900 leading-tight truncate">
                    {author.name || (author as any).phoneNumber}
                  </h4>
                  <p className="text-xs text-gray-400">{post.timestamp}</p>
                </div>
              </div>
              <p className="text-gray-800 text-[15px] leading-relaxed mb-3 whitespace-pre-wrap">
                {post.text}
              </p>
              {post.image && (
                <div className="w-full bg-gray-50 rounded-xl mb-3 border border-gray-100 flex items-center justify-center overflow-hidden">
                  <img
                    src={post.image}
                    className="w-full max-h-[400px] object-contain"
                    alt="Post content"
                  />
                </div>
              )}
              <div className="flex items-center gap-6 mt-1">
                <button
                  onClick={() => onLike(post.id)}
                  className="flex items-center gap-2 text-gray-500 hover:text-red-500 transition-colors"
                >
                  <Heart
                    size={18}
                    className={
                      post.userLiked ? "fill-red-500 text-red-500" : ""
                    }
                  />
                  <span className="text-xs font-semibold">
                    {post.likes || 0}
                  </span>
                </button>
              </div>
            </div>
          );
        })}
        {posts.length === 0 && (
          <div className="p-8 text-center text-gray-400">
            <Activity size={48} className="mx-auto mb-3 opacity-20" />
            <p>Aún no hay publicaciones en el feed.</p>
          </div>
        )}
      </div>
    </motion.div>
  );
}
