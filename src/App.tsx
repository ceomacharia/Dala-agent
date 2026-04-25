import { useState, useRef, useEffect, useCallback } from "react";
import { 
  TrendingDown, 
  TrendingUp, 
  MessageCircle, 
  Bot, 
  Handshake, 
  Loader2,
  LogOut,
  Plus,
  Trash2,
  Phone,
  LayoutDashboard,
  ChevronDown
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import ReactMarkdown from "react-markdown";
import { onAuthStateChanged, User } from "firebase/auth";
import { collection, query, orderBy, onSnapshot, addDoc, serverTimestamp, doc, setDoc, deleteDoc, where, getDoc, getDocs, Unsubscribe } from "firebase/firestore";

import { 
  MarketData, 
  BrokerOffer, 
  getAllProducts,
  getProduct,
  getMarketSummary,
} from "./services/marketService";
import { getDalaResponse } from "./services/geminiService";
import { cn } from "./lib/utils";
import { auth, db, loginWithGoogle, logout, handleFirestoreError, OperationType } from "./lib/firebase";

interface Message {
  role: "user" | "model";
  text: string;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [userRole, setUserRole] = useState<"farmer" | "broker" | null>(null);
  const products = getAllProducts();
  const [selectedProductId, setSelectedProductId] = useState(products[0]?.id || "coffee");
  
  const currentProduct = getProduct(selectedProductId);
  const marketData: MarketData = {
    product: currentProduct?.name || "Coffee",
    marketPrice: currentProduct?.price || 0,
    dayChange: currentProduct?.changes?.day?.absolute || 0,
    dayChangePercent: currentProduct?.changes?.day?.percent || 0,
    monthChangePercent: currentProduct?.changes?.month?.percent || 0,
    yearChangePercent: currentProduct?.changes?.year?.percent || 0,
  };

  const [offers, setOffers] = useState<BrokerOffer[]>([]);
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "model",
      text: "Hujambo mkulima! Mimi ni Dala. Niko hapa kukusaidia na bei za soko. Chagua bidhaa hapo juu tuanze."
    }
  ]);
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Broker Dashboard State
  const [newOfferPrice, setNewOfferPrice] = useState("");

  const setupListeners = useCallback((userId: string, productId: string) => {
    const unsubOffers = onSnapshot(
      query(collection(db, "offers"), where("productId", "==", productId)), 
      (snapshot) => {
        const fetchedOffers = snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        })) as BrokerOffer[];
        setOffers(fetchedOffers);
      }, (error) => {
        handleFirestoreError(error, OperationType.GET, "offers");
      }
    );

    const unsubChat = onSnapshot(
      query(collection(db, "users", userId, "history"), orderBy("createdAt", "asc")),
      (snapshot) => {
        const chatMsgs = snapshot.docs.map(d => d.data() as Message);
        setMessages([
          {
            role: "model",
            text: "Hujambo mkulima! Mimi ni Dala. Niko hapa kukusaidia na bei za soko. Chagua bidhaa hapo juu tuanze."
          },
          ...chatMsgs
        ]);
      },
      (error) => handleFirestoreError(error, OperationType.GET, `users/${userId}/history`)
    );

    return () => {
      unsubOffers();
      unsubChat();
    };
  }, []);

  useEffect(() => {
    let unsubListeners: Unsubscribe | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        try {
          const userDocRef = doc(db, "users", currentUser.uid);
          const userSnap = await getDoc(userDocRef);
          
          if (userSnap.exists()) {
            setUserRole(userSnap.data().role);
          }
          
          unsubListeners = setupListeners(currentUser.uid, selectedProductId);
        } catch (error) {
          handleFirestoreError(error, OperationType.GET, `users/${currentUser.uid}`);
        }
      } else {
        setUserRole(null);
        if (unsubListeners) unsubListeners();
      }
      setAuthLoading(false);
    });

    return () => {
      unsubAuth();
      if (unsubListeners) unsubListeners();
    };
  }, [setupListeners, selectedProductId]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSendMessage = async (textOverride?: string) => {
    const textToSend = textOverride || inputValue;
    if (!textToSend.trim() || isLoading || !user) return;

    setInputValue("");
    setIsLoading(true);

    try {
      const userMessage: Message = { role: "user", text: textToSend };
      
      // Save user message to history
      await addDoc(collection(db, "users", user.uid, "history"), {
        ...userMessage,
        createdAt: Date.now()
      });

      // Gemini requires chat history to strictly alternate between user and model, starting with user.
      const historyToPass: { role: "user" | "model"; parts: { text: string }[] }[] = [];
      let expectedRole: "user" | "model" = "user";

      // Filter local messages down to strict alternating history sequence
      const filteredMessages = messages.filter(m => m.text && typeof m.text === 'string' && m.text.trim().length > 0);
      
      for (const msg of filteredMessages) {
        if (msg.role === expectedRole) {
          historyToPass.push({ role: msg.role, parts: [{ text: msg.text }] });
          expectedRole = expectedRole === "user" ? "model" : "user";
        }
      }

      // If the last role was user, it means we don't have a model response for it yet, 
      // but wait, we are about to append the NEW message below, which is a "user" message.
      // So the history passed to `startChat` MUST end with a "model" message 
      // (so that the next generated message would be "model", responding to our "user").
      if (historyToPass.length > 0 && historyToPass[historyToPass.length - 1].role === "user") {
        historyToPass.pop();
      }
      
      const responseText = await getDalaResponse(textToSend, marketData, offers, historyToPass);
      const modelMessage: Message = { role: "model", text: responseText };
      
      // Save model reply to history
      await addDoc(collection(db, "users", user.uid, "history"), {
        ...modelMessage,
        createdAt: Date.now()
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/history`);
    } finally {
      setIsLoading(false);
    }
  };

  const submitOffer = async () => {
    if (!user || userRole !== "broker" || !newOfferPrice) return;
    try {
      await addDoc(collection(db, "offers"), {
        productId: selectedProductId,
        brokerId: user.uid,
        brokerName: user.displayName || "Unknown Broker",
        price: parseFloat(newOfferPrice),
        createdAt: serverTimestamp()
      });
      setNewOfferPrice("");
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, "offers");
    }
  };

  const deleteOffer = async (id: string) => {
    try {
      await deleteDoc(doc(db, "offers", id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `offers/${id}`);
    }
  };

  const handleLogin = async (role: 'farmer' | 'broker') => {
    setAuthError(null);
    try {
      await loginWithGoogle(role);
    } catch (error: any) {
      if (error.code === 'auth/popup-blocked') {
        setAuthError("Popup blocked! Tafadhali ruhusu popups.");
      } else if (error.code === 'auth/cancelled-popup-request') {
        // Ignore silent cancel
      } else {
        setAuthError("Kuingia kumeshindikana. Jaribu tena.");
        console.error("Login Error:", error);
      }
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-dark-bg flex items-center justify-center">
        <Loader2 className="animate-spin text-accent-orange" size={48} />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-dark-bg flex items-center justify-center p-6 selection:bg-accent-orange/30">
        <div className="mesh-gradient opacity-50" />
        <div className="glass-card max-w-md w-full p-8 text-center border-white/20">
          <div className="w-20 h-20 bg-accent-orange/20 rounded-3xl flex items-center justify-center text-accent-orange mx-auto mb-6 shadow-[0_0_40px_rgba(228,124,53,0.3)]">
            <Bot size={48} />
          </div>
          <h1 className="text-3xl font-light text-white mb-2 tracking-tight">Dala Assistant</h1>
          <p className="text-white/40 text-sm mb-10 leading-relaxed">
            Market negotiation assistant for coastal Kenyan farmers.
          </p>
          
          <div className="grid gap-4">
            {authError && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-400 text-[10px] uppercase tracking-widest font-bold">
                {authError}
              </div>
            )}
            <button 
              onClick={() => handleLogin('farmer')}
              className="w-full py-4 bg-accent-orange text-white rounded-2xl font-bold uppercase tracking-widest text-[10px] hover:shadow-[0_0_30px_rgba(228,124,53,0.4)] transition-all active:scale-95 flex items-center justify-center gap-3"
            >
              <Phone size={16} />
              Login as Farmer
            </button>
            <button 
              onClick={() => handleLogin('broker')}
              className="w-full py-4 glass-button rounded-2xl font-bold uppercase tracking-widest text-[10px] flex items-center justify-center gap-3"
            >
              <LayoutDashboard size={16} />
              Login as Broker
            </button>
          </div>
        </div>
      </div>
    );
  }

  const bestOffer = [...offers].sort((a, b) => b.price - a.price)[0];

  return (
    <div className="min-h-screen bg-dark-bg relative font-sans selection:bg-accent-orange/30 overflow-hidden flex flex-col items-center">
      {/* Mesh Background */}
      <div className="mesh-gradient">
        <div className="absolute top-[-100px] left-[-100px] w-[500px] h-[500px] bg-amber-800/10 rounded-full blur-[120px]" />
        <div className="absolute bottom-[-100px] right-[-100px] w-[600px] h-[600px] bg-orange-900/20 rounded-full blur-[150px]" />
      </div>

      {/* Main Container - Phone View */}
      <div className="w-full max-w-[480px] h-[100dvh] flex flex-col bg-black/40 backdrop-blur-xl border-x border-white/5 relative shadow-2xl">
        
        {/* Market Data at Top (Sticky) */}
        <header className="p-4 pt-10 flex flex-col gap-4 border-b border-white/5 relative z-20">
          <div className="flex justify-between items-start">
            <div className="flex flex-col gap-1 w-full mr-4">
              <span className="text-accent-orange/60 uppercase tracking-[0.2em] text-[10px] font-bold">Commodity Insight</span>
              <div className="relative group">
                <select 
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                  className="w-full bg-transparent text-white text-3xl font-light tracking-tight capitalize appearance-none cursor-pointer focus:outline-none focus:ring-0"
                >
                  {products.map(p => (
                    <option key={p.id} value={p.id} className="bg-dark-bg text-white text-base">
                      {p.name}
                    </option>
                  ))}
                </select>
                <div className="absolute right-0 top-1/2 -translate-y-1/2 pointer-events-none text-white/40">
                  <ChevronDown size={24} />
                </div>
              </div>
            </div>
            <button onClick={logout} className="p-2 glass-button rounded-xl text-white/40 hover:text-white transition-colors shrink-0">
              <LogOut size={16} />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="glass-card p-4 bg-white/5 border-white/5 flex flex-col">
              <span className="text-white/30 text-[9px] uppercase tracking-widest font-bold mb-1">Market Price</span>
              <div className="text-2xl font-mono text-white tracking-tighter italic">
                {marketData.marketPrice.toFixed(2)}
              </div>
              <div className={cn("text-[10px] mt-2 font-mono font-bold", marketData.dayChangePercent >= 0 ? "text-emerald-400" : "text-rose-400")}>
                {marketData.dayChangePercent > 0 ? "+" : ""}{marketData.dayChangePercent}% Today
              </div>
            </div>
            <div className="glass-card p-4 bg-white/5 border-white/5 flex flex-col justify-center">
              <div className="flex justify-between items-center text-[10px] border-b border-white/5 pb-1">
                <span className="text-white/30 italic">Month</span>
                <span className={cn("font-mono", marketData.monthChangePercent >= 0 ? "text-emerald-400" : "text-rose-400")}>
                  {marketData.monthChangePercent > 0 ? "+" : ""}{marketData.monthChangePercent}%
                </span>
              </div>
              <div className="flex justify-between items-center text-[10px] pt-1">
                <span className="text-white/30 italic">Year</span>
                <span className={cn("font-mono font-bold", marketData.yearChangePercent >= 0 ? "text-emerald-400" : "text-rose-400")}>
                  {marketData.yearChangePercent}%
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* Dynamic Content */}
        <div className="flex-1 overflow-y-auto scrollbar-none pb-40 px-4 pt-6 flex flex-col gap-6">
          {userRole === "farmer" ? (
            <>
              {/* Offers for Farmers */}
              <section>
                <div className="flex items-center justify-between mb-4 px-2">
                  <h2 className="text-white/60 text-[10px] font-bold uppercase tracking-[0.2em]">Active Offers</h2>
                  <span className="text-[10px] text-white/20 uppercase tracking-widest">{offers.length} Found</span>
                </div>
                <div className="flex flex-col gap-2">
                  {offers.map((offer) => {
                    const isBest = bestOffer && offer.id === bestOffer.id;
                    return (
                      <motion.div
                        key={offer.id}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        className={cn(
                          "p-4 rounded-2xl flex items-center justify-between border transition-all",
                          isBest ? "bg-accent-orange/10 border-accent-orange/30 shadow-[0_0_20px_rgba(228,124,53,0.1)]" : "bg-white/5 border-white/5"
                        )}
                      >
                        <div className="flex items-center gap-3">
                          <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center", isBest ? "bg-accent-orange/20 text-accent-orange" : "bg-white/5 text-white/20")}>
                            <Handshake size={16} />
                          </div>
                          <div>
                            <h3 className="text-white text-sm font-medium leading-none">{offer.brokerName}</h3>
                            <p className="text-[10px] text-white/20 mt-1 uppercase tracking-widest italic">Broker Offer</p>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <div className="text-white text-lg font-mono tracking-tighter italic">{offer.price.toFixed(2)}</div>
                          {isBest ? (
                            <span className="text-[8px] text-accent-orange font-bold uppercase tracking-widest">Top Deal</span>
                          ) : null}
                          <a href={`tel:+254`} className="mt-2 glass-button text-[10px] px-3 py-1 rounded-lg uppercase tracking-widest font-bold text-accent-orange hover:bg-accent-orange hover:text-white transition-all flex items-center gap-1.5">
                            <Phone size={10} /> Call Broker
                          </a>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              </section>

              {/* Chat History */}
              <section className="flex flex-col gap-4 mt-4">
                <div id="chat-bubbles-container" className="flex flex-col gap-4">
                  <AnimatePresence mode="popLayout">
                    {messages.map((msg, i) => (
                      <motion.div
                        key={i}
                        initial={{ opacity: 0, scale: 0.95, y: 10 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        className={msg.role === "user" ? "user-bubble" : "dala-bubble"}
                      >
                        <div className="text-sm leading-relaxed">
                          <ReactMarkdown>{msg.text}</ReactMarkdown>
                        </div>
                      </motion.div>
                    ))}
                    {isLoading && (
                      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="dala-bubble italic text-white/30 flex items-center gap-2">
                        <Loader2 size={14} className="animate-spin text-accent-orange" />
                        Dala anachambua...
                      </motion.div>
                    )}
                  </AnimatePresence>
                  <div ref={messagesEndRef} className="h-4" />
                </div>
              </section>
            </>
          ) : (
            <>
              {/* Broker Management Dashboard */}
              <section className="flex flex-col gap-8">
                <div className="p-6 glass-card border-accent-orange/30 bg-accent-orange/5">
                  <h2 className="text-white font-light text-xl mb-4">Submit New Offer</h2>
                  <div className="flex gap-2">
                    <input 
                      type="number"
                      value={newOfferPrice}
                      onChange={(e) => setNewOfferPrice(e.target.value)}
                      placeholder="Enter Price (KES)"
                      className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-accent-orange"
                    />
                    <button 
                      onClick={submitOffer}
                      className="p-3 bg-accent-orange text-white rounded-xl shadow-lg active:scale-95 transition-all"
                    >
                      <Plus size={24} />
                    </button>
                  </div>
                </div>

                <div>
                  <h3 className="text-white/40 text-[10px] font-bold uppercase tracking-[0.2em] mb-4 px-2">Your Active Offers</h3>
                  <div className="flex flex-col gap-3">
                    {offers.filter(o => o.brokerId === user.uid).map(offer => (
                      <div key={offer.id} className="glass-card p-4 flex items-center justify-between border-white/10">
                        <div>
                          <div className="text-white font-mono text-lg italic">{offer.price.toFixed(2)}</div>
                          <p className="text-[10px] text-white/30 uppercase tracking-widest mt-1">{marketData.product} Offer</p>
                        </div>
                        <button 
                          onClick={() => deleteOffer(offer.id)}
                          className="p-2 text-rose-400/40 hover:text-rose-400 transition-colors"
                        >
                          <Trash2 size={18} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            </>
          )}
        </div>

        {/* Fixed Chat Input at Bottom - Only for Farmers */}
        {userRole === "farmer" && (
          <div className="absolute bottom-0 left-0 right-0 p-4 pb-8 bg-gradient-to-t from-black via-black/80 to-transparent z-30">
            {/* Quick Suggestions */}
            <div className="flex gap-2 mb-3 overflow-x-auto pb-2 scrollbar-none whitespace-nowrap">
              {[ "Niuze kwa nani?", "Counter-offer kwa Best Broker?", "Mbona soko linashuka?" ].map((action) => (
                <button
                  key={action}
                  onClick={() => handleSendMessage(action)}
                  className="px-4 py-1.5 glass-button rounded-full text-[9px] font-bold uppercase tracking-widest"
                >
                  {action}
                </button>
              ))}
            </div>

            <div className="relative">
              <input
                id="chat-input"
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyPress={(e) => e.key === "Enter" && handleSendMessage()}
                placeholder="Uliza Dala chochote..."
                className="w-full bg-white/5 border border-white/10 rounded-2xl py-4 pl-6 pr-16 focus:outline-none focus:border-accent-orange/40 focus:bg-white/10 transition-all text-white placeholder:text-white/20 text-sm"
              />
              <button
                id="send-button"
                onClick={() => handleSendMessage()}
                disabled={!inputValue.trim() || isLoading}
                className="absolute right-2 top-2 p-3 bg-accent-orange text-white rounded-xl disabled:opacity-20 transition-all active:scale-90 hover:shadow-[0_0_20px_rgba(228,124,53,0.4)]"
              >
                {isLoading ? <Loader2 size={20} className="animate-spin" /> : <TrendingUp size={20} />}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
