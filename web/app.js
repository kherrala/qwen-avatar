import { AvatarController, APPEARANCE_MORPHS, FINANCE_BRANDS } from "./avatar_controller.js?v=photo42";
import { renderBrandMarkCanvas } from "./finance_branding.js?v=3";
import { SpeechEngine } from "./speech_engine.js?v=cues6";
import { SupertonicTTS, SUPERTONIC_VOICES } from "./supertonic_tts.js?v=neural4";
import { VOICE_PRESETS, getVoicePreset } from "./voice_presets.js?v=2";
import { StrataClient, LLM_EXPRESSION_PROMPT_GUIDE, AI_PROVIDER_PRESETS } from "./strata_client.js?v=cues4";
import { VisionFaceTracker } from "./vision_tracker.js?v=vision5";
import { FaceCalibrator, fitAppearance, loadCalibrationModel } from "./face_calibration.js?v=1";
import { MumbleModeController, MUMBLE_SYSTEM_PROMPT_PODCAST_FI } from "./mumble_mode.js?v=8";
import { MarketReviewController } from "./market_review.js?v=1";
import { generateOfflineReply } from "./offline_responder.js?v=4";

const appEl = document.getElementById("app");
const canvas = document.getElementById("avatar-canvas");
const loadingOverlay = document.getElementById("loading-overlay");
const loadingText = document.getElementById("loading-text");
const strataDot = document.getElementById("strata-dot");
const statusLabel = document.getElementById("status-label");

const btnLangFi = document.getElementById("btn-lang-fi");
const btnLangEn = document.getElementById("btn-lang-en");
const btnPresetFem = document.getElementById("btn-preset-fem");
const btnPresetMasc = document.getElementById("btn-preset-masc");
const btnToggleTranscript = document.getElementById("btn-toggle-transcript");
const btnToggleSettings = document.getElementById("btn-toggle-settings");
const btnCloseSettings = document.getElementById("btn-close-settings");
const btnClearChat = document.getElementById("btn-clear-chat");
const transcriptPanel = document.getElementById("transcript-panel");
const settingsDrawer = document.getElementById("settings-drawer");

const chatMessages = document.getElementById("chat-messages");
const interimBar = document.getElementById("interim-bar");
const interimText = document.getElementById("interim-text");

const inputStrataUrl = document.getElementById("input-strata-url");
const inputApiKey = document.getElementById("input-api-key");
const btnConnectStrata = document.getElementById("btn-connect-strata");
const selectModel = document.getElementById("select-model");
const inputModelCustom = document.getElementById("input-model-custom");
const selectReasoning = document.getElementById("select-reasoning");
const chkUseProxy = document.getElementById("chk-use-proxy");
const chkLlmCues = document.getElementById("chk-llm-cues");
const inputSystemPrompt = document.getElementById("input-system-prompt");
const aiConnectionHint = document.getElementById("ai-connection-hint");
const aiProviderButtons = Array.from(document.querySelectorAll("[data-ai-provider]"));

const selectVoice = document.getElementById("select-voice");
const sliderRate = document.getElementById("slider-rate");
const sliderPitch = document.getElementById("slider-pitch");
const valRate = document.getElementById("val-rate");
const valPitch = document.getElementById("val-pitch");
const selectLang = document.getElementById("select-lang");
const chkContinuous = document.getElementById("chk-continuous");
const selectHairStyle = document.getElementById("select-hair-style");
const selectHairColor = document.getElementById("select-hair-color");
const selectBeardStyle = document.getElementById("select-beard-style");
const selectSkinTone = document.getElementById("select-skin-tone");
const selectMakeupPreset = document.getElementById("select-makeup-preset");
const selectLipShade = document.getElementById("select-lip-shade");
const sliderMkLip = document.getElementById("slider-mk-lip");
const sliderMkBlush = document.getElementById("slider-mk-blush");
const sliderMkShadow = document.getElementById("slider-mk-shadow");
const sliderMkLiner = document.getElementById("slider-mk-liner");
const sliderMkMascara = document.getElementById("slider-mk-mascara");
const sliderMkLashLen = document.getElementById("slider-mk-lashlen");
const valMkLip = document.getElementById("val-mk-lip");
const valMkBlush = document.getElementById("val-mk-blush");
const valMkShadow = document.getElementById("val-mk-shadow");
const valMkLiner = document.getElementById("val-mk-liner");
const valMkMascara = document.getElementById("val-mk-mascara");
const valMkLashLen = document.getElementById("val-mk-lashlen");
const appearanceSliders = document.getElementById("appearance-sliders");
const btnResetMorphs = document.getElementById("btn-reset-morphs");

const btnMic = document.getElementById("btn-mic");
const inputText = document.getElementById("input-text");
const btnSend = document.getElementById("btn-send");
const btnInterrupt = document.getElementById("btn-interrupt");

const avatar = new AvatarController(canvas);
const strata = new StrataClient();
const conversation = [];
let activePreset = "feminine";
let strataOnline = false;
let isStaticHosting = false;
// Synchronized chat-bubble reveal state so transcript text appears in lockstep with spoken TTS audio!
let activeReplySync = null;
let mumbleMode = null;

const activityLabelEl = document.getElementById("activity-label");
const activityEqEl = document.getElementById("activity-eq");
const activityEqBars = activityEqEl ? Array.from(activityEqEl.querySelectorAll("i")) : [];

function updateActivityEq(frame) {
  if (!activityEqEl || !activityEqBars.length) return;
  if (!frame || !frame.active) {
    activityEqEl.classList.remove("live-fft");
    for (const b of activityEqBars) b.style.transform = "";
    return;
  }
  activityEqEl.classList.add("live-fft");
  const rms = Math.min(1, (frame.rms || 0) * 4.2);
  const low = Math.min(1, (frame.low || 0) * 2.2);
  const mid = Math.min(1, (frame.mid || 0) * 2.4);
  const hi  = Math.min(1, (frame.high || 0) * 3.0);
  const vals = [
    Math.max(0.20, Math.min(1.0, 0.22 + low * 0.78)),
    Math.max(0.20, Math.min(1.0, 0.24 + (low * 0.45 + mid * 0.55) * 0.78)),
    Math.max(0.22, Math.min(1.0, 0.26 + Math.max(rms, mid) * 0.80)),
    Math.max(0.20, Math.min(1.0, 0.24 + (mid * 0.55 + hi * 0.45) * 0.78)),
    Math.max(0.20, Math.min(1.0, 0.20 + hi * 0.76)),
  ];
  for (let i = 0; i < activityEqBars.length; i++) {
    activityEqBars[i].style.transform = `scaleY(${vals[i].toFixed(2)})`;
  }
}

function setAppState(state, labelText) {
  appEl.dataset.state = state;
  avatar.setState(state);
  if (labelText) statusLabel.textContent = labelText;
  if (activityLabelEl) {
    if (state === "speaking") activityLabelEl.textContent = "Speaking";
    else if (state === "listening") activityLabelEl.textContent = "Listening";
    else if (state === "thinking") activityLabelEl.textContent = "Thinking";
  }
  if (state !== "speaking") updateActivityEq(null);
  btnInterrupt.classList.toggle("hidden", state !== "speaking" && state !== "thinking");
}

function appendMessage(role, text) {
  const wrap = document.createElement("div");
  wrap.className = `msg ${role}`;
  const bubble = document.createElement("div");
  bubble.className = "msg-bubble";
  bubble.textContent = text;
  wrap.appendChild(bubble);
  chatMessages.appendChild(wrap);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  return bubble;
}

// ---------------------------------------------------------------------------
// Speech Engine (Browser Speech Recognition + TTS + Lip-Sync)
// ---------------------------------------------------------------------------
let userSpeakingQuietTimer = null;
const speech = new SpeechEngine({
  onInterim: (text) => {
    if (text) {
      interimBar.classList.remove("hidden");
      interimText.textContent = text;
      // Trigger attentive Focus expression & organic comprehension nods while user speaks!
      avatar.setUserSpeaking(true, text);
      if (appEl.dataset.state === "listening") {
        statusLabel.textContent = "Focused · Listening to you...";
      }
      clearTimeout(userSpeakingQuietTimer);
      userSpeakingQuietTimer = setTimeout(() => {
        avatar.setUserSpeaking(false);
        if (appEl.dataset.state === "listening") {
          statusLabel.textContent = "Listening · Speak naturally";
        }
      }, 1500);
    } else {
      interimBar.classList.add("hidden");
      clearTimeout(userSpeakingQuietTimer);
      avatar.setUserSpeaking(false);
    }
  },
  onFinal: (text) => {
    clearTimeout(userSpeakingQuietTimer);
    avatar.setUserSpeaking(false);
    sendUserMessage(text);
  },
  onListenChange: (listening) => {
    btnMic.classList.toggle("active", listening);
    if (!listening) {
      clearTimeout(userSpeakingQuietTimer);
      avatar.setUserSpeaking(false);
    }
    if (listening && appEl.dataset.state !== "speaking" && appEl.dataset.state !== "thinking") {
      setAppState("listening", "Listening · Speak naturally");
    } else if (!listening && appEl.dataset.state === "listening") {
      setAppState("idle", "Idle · Ready to chat");
    }
  },
  onSpeakStart: (sentence, rate, meta) => {
    setAppState("speaking", "Speaking...");
    // Prefer explicit LLM-emitted [expression]/[gesture] cues; fall back cleanly to text heuristic!
    if (meta && Array.isArray(meta.cues) && meta.cues.length > 0) {
      avatar.applyExpressionCues(meta.cues, { duringSpeech: true });
    } else {
      avatar.inferMoodFromText(sentence);
    }
    avatar.isSpeaking = true;
    // Reveal the spoken chunk in the chat bubble right as the avatar begins saying it aloud!
    if (activeReplySync && activeReplySync.bubble) {
      activeReplySync.spokenStarted = true;
      activeReplySync.revealedText = activeReplySync.revealedText
        ? `${activeReplySync.revealedText} ${sentence}`
        : sentence;
      activeReplySync.bubble.textContent = activeReplySync.revealedText;
      chatMessages.scrollTop = chatMessages.scrollHeight;
    }
  },
  onSpeakWord: (word, fallbackSentence, durOrRate) => {
    if (word) {
      avatar.speakWord(word, durOrRate);
    } else if (fallbackSentence) {
      avatar.speakSentenceFallback(fallbackSentence, durOrRate);
    }
  },
  onAudioFrame: (frame) => {
    avatar.setAudioLipSync(frame);
    updateActivityEq(frame);
  },
  onSpeakEnd: () => {
    avatar.stopSpeaking();
    const keptByReview = Boolean(marketReview && marketReview.handleSpeechEnd());
    const keptByMumble = !keptByReview && Boolean(mumbleMode && mumbleMode.handleSpeechEnd());
    if (!keptByReview && !keptByMumble) {
      avatar.setMood("neutral");
    }
    // Ensure final clean text is displayed once speech finishes or is interrupted
    if (activeReplySync && activeReplySync.done && activeReplySync.bubble && activeReplySync.finalText) {
      activeReplySync.bubble.textContent = activeReplySync.finalText;
      chatMessages.scrollTop = chatMessages.scrollHeight;
      activeReplySync = null;
    }
    if (appEl.dataset.state === "speaking") {
      setAppState("idle", (keptByReview || keptByMumble) ? statusLabel.textContent : (speech.wantListening ? "Listening..." : "Idle · Ready to chat"));
    }
  },
  onError: (msg) => {
    statusLabel.textContent = msg;
  },
});

function populateVoices() {
  const voices = speech.getVoices();
  if (!voices.length) return;
  const prev = selectVoice.value;
  selectVoice.innerHTML = "";
  for (const v of voices) {
    const opt = document.createElement("option");
    opt.value = v.voiceURI;
    opt.textContent = `${v.name} (${v.lang})`;
    selectVoice.appendChild(opt);
  }
  if (prev && voices.some((v) => v.voiceURI === prev)) {
    selectVoice.value = prev;
  } else {
    const best = speech.pickBestVoice(activePreset === "feminine");
    if (best) {
      selectVoice.value = best.voiceURI;
      speech.voiceURI = best.voiceURI;
    }
  }
}

if (window.speechSynthesis) {
  window.speechSynthesis.onvoiceschanged = populateVoices;
  populateVoices();
}

// ---------------------------------------------------------------------------
// Load Avatar GLB Preset
// ---------------------------------------------------------------------------
let isLoadingPreset = false;
async function loadPreset(preset, { restoreSaved = true } = {}) {
  // Persist the avatar we're leaving BEFORE flipping activePreset, and guard against mid-load saves!
  if (avatarPersistenceReady && preset !== activePreset && !isLoadingPreset) {
    saveAvatarStateNow();
  }
  if (saveStateTimer) { clearTimeout(saveStateTimer); saveStateTimer = null; }
  isLoadingPreset = true;
  activePreset = preset;
  speech.gender = preset;
  btnPresetFem.classList.toggle("active", preset === "feminine");
  btnPresetMasc.classList.toggle("active", preset === "masculine");

  const url = preset === "masculine" ? "/assets/avatar_masculine.glb?v=19" : "/assets/avatar_default.glb?v=19";
  // Set clean default hair, color, beard & makeup for the chosen preset (all live-switchable afterwards!)
  const defHair   = preset === "masculine" ? "short" : "long";
  const defColor  = preset === "masculine" ? "dark_brown" : "chestnut";
  const defBeard  = preset === "masculine" ? "stubble" : "none";
  const defMakeup = preset === "masculine" ? "none" : "soft_glow";
  avatar.activeHairStyle = defHair;
  avatar.activeHairColor = defColor;
  avatar.activeBeardStyle = defBeard;
  const mkState = avatar.setMakeupPreset(defMakeup);
  if (selectHairStyle) selectHairStyle.value = defHair;
  if (selectHairColor) selectHairColor.value = defColor;
  if (selectBeardStyle) selectBeardStyle.value = defBeard;
  if (selectMakeupPreset) selectMakeupPreset.value = defMakeup;
  syncActiveGroup("[data-hair-style]", "hairStyle", defHair);
  syncActiveGroup("[data-hair-color]", "hairColor", defColor);
  syncActiveGroup("[data-beard-style]", "beardStyle", defBeard);
  syncActiveGroup("[data-makeup-preset]", "makeupPreset", defMakeup);
  syncMakeupUI(mkState);
  syncAllStudioUI();

  loadingOverlay.classList.remove("hidden");
  loadingText.textContent = `Loading ${preset} 3D avatar...`;

  try {
    const info = await avatar.loadModel(url, (ev) => {
      if (ev.total > 0) {
        const pct = Math.round((ev.loaded / ev.total) * 100);
        loadingText.textContent = `Loading 3D avatar (${pct}%)...`;
      }
    });
    const saved = restoreSaved ? readSavedAvatarState() : null;
    const savedDna = saved?.presets?.[preset];
    if (savedDna && typeof savedDna === "object") {
      avatar.applyCharacterDNA(savedDna, { animated: false });
      syncMakeupUI(avatar.makeup);
      syncAllStudioUI(false);
    } else if (preset === "masculine") {
      // Default fresh Masculine preset: sculpted Inderes CEO likeness (clean shaved dome, gold double-bridge
      // Navigator glasses, charcoal herringbone wool overshirt over black turtleneck, trim stubble & warm smile!)
      avatar.applyCharacterDNA(ARCHETYPES.inderes_ceo(true), { animated: false });
      avatar.setMood("smileSoft");
      syncMakeupUI(avatar.makeup);
      syncAllStudioUI(false);
    }
    console.log("Avatar loaded:", info);
    // Match TTS voice & pitch gently to preset (or restore user's saved voice tuning for this preset!)
    const best = speech.pickBestVoice(preset === "feminine");
    if (best) {
      selectVoice.value = best.voiceURI;
      speech.voiceURI = best.voiceURI;
    }
    const savedVoice = saved?.voiceByPreset?.[preset];
    if (savedVoice?.presetId && getVoicePreset(savedVoice.presetId)) {
      applyVoicePreset(savedVoice.presetId, { speakSample: false, save: false });
    } else if (preset === "masculine") {
      applyVoicePreset("ceo_podcast", { speakSample: false, save: false });
    } else {
      activeVoicePreset = "";
      speech.setVoiceProfile(null);
      syncActiveGroup("[data-voice-preset]", "voicePreset", "");
    }
    const targetPitch = (savedVoice && Number.isFinite(savedVoice.pitch))
      ? savedVoice.pitch
      : (preset === "feminine" ? 1.06 : speech.pitch);
    const targetRate = (savedVoice && Number.isFinite(savedVoice.rate))
      ? savedVoice.rate
      : (preset === "feminine" ? 1.02 : speech.rate);
    sliderPitch.value = String(targetPitch);
    valPitch.textContent = targetPitch.toFixed(2);
    speech.pitch = targetPitch;
    sliderRate.value = String(targetRate);
    valRate.textContent = targetRate.toFixed(2);
    speech.rate = targetRate;
    if (typeof syncMumbleButtonUI === "function") syncMumbleButtonUI();
  } catch (err) {
    loadingText.textContent = `Failed to load avatar: ${err.message}`;
    return;
  } finally {
    isLoadingPreset = false;
    loadingOverlay.classList.add("hidden");
  }
  if (avatarPersistenceReady) scheduleSaveAvatarState();
}

// ---------------------------------------------------------------------------
// Universal OpenAI-Compatible AI Backend + Offline Persona Fallback
// (Browser-only localStorage persistence; API keys are NEVER placed in #avatar= URLs!)
// ---------------------------------------------------------------------------
const AI_CONFIG_STORAGE_KEY = "qwen_avatar_ai_cfg_v1";

function isPrivateLanHttpUrl(url) {
  const u = (url || "").trim();
  return /^http:\/\/(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.|[a-z0-9-]+\.local\b)/i.test(u);
}

function setAiHint(text, tone = "neutral") {
  if (!aiConnectionHint) return;
  aiConnectionHint.textContent = text;
  if (tone === "ok") {
    aiConnectionHint.style.color = "#86efac";
  } else if (tone === "warn") {
    aiConnectionHint.style.color = "#fcd34d";
  } else {
    aiConnectionHint.style.color = "";
  }
}

function highlightAiProviderChip(providerKey) {
  for (const btn of aiProviderButtons) {
    btn.classList.toggle("active", btn.dataset.aiProvider === providerKey);
  }
}

function setSelectModelValue(modelId) {
  if (!selectModel || !modelId) return;
  const existing = Array.from(selectModel.options).find((o) => o.value === modelId);
  if (!existing) {
    const opt = document.createElement("option");
    opt.value = modelId;
    opt.textContent = modelId;
    selectModel.appendChild(opt);
  }
  selectModel.value = modelId;
}

function syncStrataFromUI() {
  const preset = AI_PROVIDER_PRESETS[strata.provider] || AI_PROVIDER_PRESETS.custom;
  strata.baseUrl = (inputStrataUrl?.value || "").trim();
  strata.apiKey = inputApiKey ? inputApiKey.value.trim() : "";
  strata.useProxy = isStaticHosting ? false : Boolean(chkUseProxy?.checked);
  strata.strataExtras = strata.provider === "strata";
  const customMod = inputModelCustom ? inputModelCustom.value.trim() : "";
  strata.model = customMod || selectModel?.value || preset.defaultModel || "gpt-4o-mini";
  strata.reasoningEffort = selectReasoning ? selectReasoning.value : "none";
}

function saveAiConfig() {
  try {
    const cfg = {
      provider: strata.provider,
      baseUrl: (inputStrataUrl?.value || "").trim(),
      apiKey: inputApiKey ? inputApiKey.value.trim() : "",
      model: selectModel?.value || "",
      customModel: inputModelCustom ? inputModelCustom.value.trim() : "",
      reasoning: selectReasoning ? selectReasoning.value : "none",
      useProxy: isStaticHosting ? false : Boolean(chkUseProxy?.checked),
      llmCues: chkLlmCues ? chkLlmCues.checked : true,
      systemPrompt: inputSystemPrompt ? inputSystemPrompt.value : "",
    };
    window.localStorage.setItem(AI_CONFIG_STORAGE_KEY, JSON.stringify(cfg));
  } catch (_) {
    // Ignore private-mode / quota localStorage errors
  }
}

function loadSavedAiConfig() {
  try {
    const raw = window.localStorage.getItem(AI_CONFIG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch (_) {
    return null;
  }
}

function applyAiProviderPreset(providerKey, { autoConnect = false, save = true } = {}) {
  const key = AI_PROVIDER_PRESETS[providerKey] ? providerKey : "custom";
  const preset = AI_PROVIDER_PRESETS[key];
  strata.provider = key;
  highlightAiProviderChip(key);

  if (inputStrataUrl) {
    if (key !== "custom") {
      inputStrataUrl.value = preset.baseUrl;
    } else if (Object.values(AI_PROVIDER_PRESETS).some((p) => p.baseUrl && p.baseUrl === inputStrataUrl.value.trim())) {
      inputStrataUrl.value = "";
    }
    inputStrataUrl.placeholder = preset.baseUrl || "https://your-openai-compatible-host";
  }
  if (inputApiKey) {
    inputApiKey.placeholder = preset.keyHint || "Optional Bearer token";
  }
  if (chkUseProxy) {
    chkUseProxy.checked = !isStaticHosting && Boolean(preset.useProxy);
  }
  if (preset.defaultModel) {
    if (selectModel) {
      selectModel.innerHTML = "";
      setSelectModelValue(preset.defaultModel);
    }
    if (inputModelCustom) inputModelCustom.value = "";
  }
  if (selectReasoning) {
    selectReasoning.disabled = key !== "strata";
  }

  syncStrataFromUI();
  if (save) saveAiConfig();

  const needsKey = (key === "groq" || key === "openai" || key === "openrouter") && !strata.apiKey;
  const mcErr = strata.getMixedContentError();
  if (mcErr) {
    setAiHint(`${mcErr} Offline Persona stays active.`, "warn");
  } else if (needsKey) {
    setAiHint(`Paste your ${preset.label} API key above, then click Connect — or chat now with Offline Persona.`, "neutral");
  } else if (key === "ollama") {
    setAiHint("Local Ollama selected (ensure OLLAMA_ORIGINS=* if accessed from a remote page). Click Connect or start chatting.", "neutral");
  } else if (key === "custom") {
    setAiHint("Enter any OpenAI-compatible API Base URL, optional API key, and model ID.", "neutral");
  } else {
    setAiHint(`${preset.label} selected. Click Connect to verify models.`, "neutral");
  }

  if (autoConnect && !needsKey && !mcErr && strata._cleanBaseUrl()) {
    connectStrata();
  }
}

async function connectStrata({ silent = false } = {}) {
  syncStrataFromUI();
  saveAiConfig();

  const preset = AI_PROVIDER_PRESETS[strata.provider] || AI_PROVIDER_PRESETS.custom;
  const mcErr = strata.getMixedContentError();
  if (mcErr) {
    strataOnline = false;
    strataDot.className = "status-dot offline";
    setAiHint(`${mcErr} Offline Persona stays active.`, "warn");
    if (!silent) statusLabel.textContent = "Offline Persona · Connect HTTPS AI in Studio → AI";
    return false;
  }
  if (!strata._cleanBaseUrl()) {
    strataOnline = false;
    strataDot.className = "status-dot offline";
    setAiHint("Enter an OpenAI-compatible API Base URL, or chat right away with Offline Persona.", "neutral");
    if (!silent) statusLabel.textContent = "Offline Persona · Ready to chat";
    return false;
  }

  strataDot.className = "status-dot";
  if (!silent) statusLabel.textContent = `Connecting to ${preset.label}...`;
  setAiHint(`Connecting to ${strata._cleanBaseUrl()}...`, "neutral");

  try {
    const models = await strata.fetchModels();
    strataOnline = true;
    strataDot.className = "status-dot online";
    if (models.length && selectModel) {
      const preferred = (inputModelCustom?.value || "").trim() || strata.model || preset.defaultModel;
      selectModel.innerHTML = "";
      for (const id of models) {
        const opt = document.createElement("option");
        opt.value = id;
        opt.textContent = id;
        selectModel.appendChild(opt);
      }
      if (preferred && models.includes(preferred)) {
        selectModel.value = preferred;
      } else if (preset.defaultModel && models.includes(preset.defaultModel)) {
        selectModel.value = preset.defaultModel;
      } else {
        selectModel.value = models[0];
      }
      syncStrataFromUI();
      saveAiConfig();
      statusLabel.textContent = `Connected · ${strata.model}`;
      setAiHint(`Connected to ${preset.label} · ${models.length} models loaded.`, "ok");
    } else {
      statusLabel.textContent = `Connected · ${strata.model}`;
      setAiHint(`Connected to ${preset.label} (${strata.model}).`, "ok");
    }
    return true;
  } catch (err) {
    strataOnline = false;
    strataDot.className = "status-dot offline";
    const msg = err?.message || "Connection failed";
    if (/HTTP 401|HTTP 403/i.test(msg)) {
      setAiHint(`Auth failed (${msg}) — double-check your API key. Offline Persona remains active.`, "warn");
    } else if (isStaticHosting && isPrivateLanHttpUrl(strata.baseUrl)) {
      setAiHint("Private LAN host is unreachable from this browser — Offline Persona active. Pick Groq, OpenAI, or OpenRouter for live cloud AI.", "warn");
    } else {
      setAiHint(`Could not reach ${strata._cleanBaseUrl()} (${msg}) — Offline Persona active.`, "warn");
    }
    statusLabel.textContent = "Offline Persona · Ready to chat";
    return false;
  }
}

let activeChatPersona = null; // null (auto by preset) | "inderes_podcast" | "politician"

function deliverOfflineReply(userText, assistantBubble, replySync) {
  const effectivePersona = activeChatPersona || activePreset;
  const offline = generateOfflineReply(userText, {
    persona: effectivePersona,
    lang: speech.lang,
  });
  replySync.done = true;
  replySync.finalText = offline.cleanText || "(empty reply)";
  if (offline.cleanText) {
    conversation.push({ role: "assistant", content: offline.cleanText });
  }

  const hasSpokenTts =
    speech.useLocalAudioTts ||
    Boolean(speech._neuralLang?.()) ||
    Boolean(window.speechSynthesis && speech.getVoices().length > 0);

  if (hasSpokenTts && offline.beats.length) {
    for (const beat of offline.beats) {
      speech.enqueueSpeech(beat.text, { cues: beat.cues });
    }
    // Safety net: if speech synthesis never emits onstart (e.g. headless browser), reveal text cleanly
    setTimeout(() => {
      if (activeReplySync === replySync && !replySync.spokenStarted) {
        assistantBubble.textContent = replySync.finalText;
        chatMessages.scrollTop = chatMessages.scrollHeight;
        if (offline.beats[0]?.cues?.length) {
          avatar.applyExpressionCues(offline.beats[0].cues, { duringSpeech: false });
        }
        activeReplySync = null;
        if (appEl.dataset.state === "thinking") {
          setAppState("idle", "Offline Persona · Ready to chat");
        }
      }
    }, 900);
  } else {
    assistantBubble.textContent = replySync.finalText;
    chatMessages.scrollTop = chatMessages.scrollHeight;
    if (offline.beats[0]?.cues?.length) {
      avatar.applyExpressionCues(offline.beats[0].cues, { duringSpeech: false });
    }
    if (activeReplySync === replySync) activeReplySync = null;
    setAppState("idle", "Offline Persona · Ready to chat");
  }
  return offline.cleanText;
}

async function sendUserMessage(text) {
  const clean = (text || "").trim();
  if (!clean) return;

  stopMumbleMode({ silent: true });
  speech.cancelSpeech();
  strata.abort();

  appendMessage("user", clean);
  conversation.push({ role: "user", content: clean });
  if (conversation.length > 20) conversation.splice(0, conversation.length - 20);

  syncStrataFromUI();
  const preset = AI_PROVIDER_PRESETS[strata.provider] || AI_PROVIDER_PRESETS.custom;
  const mcErr = strata.getMixedContentError();
  const noBase = !strata._cleanBaseUrl();
  const unreachableLanOnStatic = isStaticHosting && !strataOnline && isPrivateLanHttpUrl(strata.baseUrl);
  const cloudNeedsKey = (strata.provider === "groq" || strata.provider === "openai" || strata.provider === "openrouter") && !strata.apiKey;

  const assistantBubble = appendMessage("assistant", "...");
  const replySync = {
    bubble: assistantBubble,
    spokenStarted: false,
    revealedText: "",
    finalText: "",
    done: false,
  };
  activeReplySync = replySync;

  // Instant Offline Persona reply when no reachable external LLM is configured
  if (mcErr || noBase || unreachableLanOnStatic || cloudNeedsKey) {
    if (cloudNeedsKey) {
      setAiHint(`Add your ${preset.label} API key in Studio → AI for live LLM replies (Offline Persona answered).`, "neutral");
    } else if (mcErr) {
      setAiHint(`${mcErr} Offline Persona answered.`, "warn");
    } else if (unreachableLanOnStatic) {
      setAiHint("Offline Persona active — connect Groq, OpenAI, OpenRouter, or Ollama in Studio → AI for live LLM replies.", "neutral");
    }
    strataOnline = false;
    strataDot.className = "status-dot offline";
    setAppState("thinking", "Offline Persona...");
    return deliverOfflineReply(clean, assistantBubble, replySync);
  }

  setAppState("thinking", `Thinking (${strata.model})...`);

  const baseSys = inputSystemPrompt.value.trim();
  const sysContent = (!chkLlmCues || chkLlmCues.checked)
    ? `${baseSys}\n\n${LLM_EXPRESSION_PROMPT_GUIDE}`
    : baseSys;
  const messages = [
    { role: "system", content: sysContent },
    ...conversation,
  ];

  try {
    const reply = await strata.streamChat(messages, {
      onToken: (partial) => {
        // Keep chat synced with spoken voice: don't dump text 3s ahead of TTS audio!
        // If TTS is unavailable, stream directly as fallback.
        const ttsAvailable = speech.useLocalAudioTts || Boolean(speech._neuralLang?.()) || Boolean(window.speechSynthesis && speech.getVoices().length > 0);
        if (!ttsAvailable) {
          assistantBubble.textContent = partial || "...";
          chatMessages.scrollTop = chatMessages.scrollHeight;
        }
      },
      onSentence: (sentence, cues = []) => {
        const ttsAvailable = speech.useLocalAudioTts || Boolean(speech._neuralLang?.()) || Boolean(window.speechSynthesis && speech.getVoices().length > 0);
        if (sentence) {
          speech.enqueueSpeech(sentence, { cues });
          if (!ttsAvailable && cues.length) {
            avatar.applyExpressionCues(cues, { duringSpeech: false });
          }
        } else if (cues.length) {
          // Pure gesture/expression-only cue chunk (e.g. "[nod]")
          avatar.applyExpressionCues(cues, { duringSpeech: speech.isSpeaking });
        }
      },
      onDone: (finalText) => {
        replySync.done = true;
        replySync.finalText = finalText || "(empty reply)";
        if (finalText) {
          conversation.push({ role: "assistant", content: finalText });
        }
        // Only reveal full finalText immediately if no TTS is actively speaking/queued
        if (!speech.isSpeaking && !speech.ttsQueue.length) {
          assistantBubble.textContent = replySync.finalText;
          chatMessages.scrollTop = chatMessages.scrollHeight;
          if (activeReplySync === replySync) activeReplySync = null;
          setAppState("idle", "Idle · Ready to chat");
        }
      },
    });
    strataOnline = true;
    strataDot.className = "status-dot online";
    setAiHint(`Connected to ${preset.label} (${strata.model}).`, "ok");
    return reply;
  } catch (err) {
    if (err.name === "AbortError") {
      if (activeReplySync === replySync) activeReplySync = null;
      return;
    }
    strataOnline = false;
    strataDot.className = "status-dot offline";
    setAiHint(`Backend unreachable (${err.message}) — replied with Offline Persona.`, "warn");
    return deliverOfflineReply(clean, assistantBubble, replySync);
  }
}

// ---------------------------------------------------------------------------
// Build Live 3D Facial Appearance Morph Sliders
// ---------------------------------------------------------------------------
function buildAppearanceSliders() {
  appearanceSliders.innerHTML = "";
  for (const item of APPEARANCE_MORPHS) {
    const row = document.createElement("div");
    row.className = "slider-item";
    row.innerHTML = `
      <div class="slider-item-top">
        <span>${item.label}</span>
        <strong id="val-${item.key}">0.00</strong>
      </div>
      <input type="range" min="0" max="1" step="0.02" value="0" data-morph="${item.key}" />
    `;
    const slider = row.querySelector("input");
    const valEl = row.querySelector("strong");
    slider.addEventListener("input", () => {
      const v = parseFloat(slider.value);
      valEl.textContent = v.toFixed(2);
      avatar.setAppearanceMorph(item.key, v);
    });
    appearanceSliders.appendChild(row);
  }
}

// ---------------------------------------------------------------------------
// Wire UI Events
// ---------------------------------------------------------------------------
const DEFAULT_PROMPTS = {
  fi: "Olet lämmin, ystävällinen ja eläväinen 3D-puheavustaja. Vastaa luonnollisella puhutulla suomen kielellä, lyhyesti ja ytimekkäästi (1–3 lausetta, ei markdown-muotoilua tai luettelomerkkejä).",
  en: "You are a warm, witty, lifelike 3D voice assistant. Keep replies concise and natural for spoken conversation (1 to 3 sentences, no markdown formatting or bullet lists).",
};
const INDERES_PODCAST_CHAT_PROMPT_FI =
  "Olet hilpeän narsistinen, täysin todellisuudesta irtaantunut suomalaisen pörssilistatun teknologiayhtiön toimitusjohtaja Inderes-podcastin Q4-tuloshaastattelussa. " +
  "Yhtiösi liikevaihto on laskenut tasan 6 vuotta putkeen ja tulos on syvästi alle 0 euroa (tappiollinen), kassa hupenee ja osakekurssi on romahtanut, mutta olet vakuuttunut omasta visionäärisestä neroudestasi. " +
  "Puolusta yhtiötäsi pokkana konsultti- ja pörssijargonilla ('hallittu legacy-liikevaihdon karsiminen', 'etupainotteinen AI-alustainvestointi', 'oikaistu pro forma -synergiakate', 'J-käyrä') ja gaslightaa lempeän ylimielisesti kysyjää. " +
  "Vastaa puhutulla suomen kielellä, lyhyesti ja nasevasti (1–3 lausetta, ei markdownia tai luettelomerkkejä).";
// Kalevi Kähmijä: a made-up corrupt MP (fictional name, party and town; no real people or scandals)
const POLITICIAN_CHAT_PROMPTS = {
  fi: "Olet Kalevi Kähmijä, keksitty suomalainen kansanedustaja keksitystä Etupiiripuolueesta ja keksitystä Kähmälän kaupungista. " +
    "Olet satiirinen hahmo: liukas, omahyväinen ja alentuva ääliö, joka pitää hyvä veli -kähmintää, konsulttipalkkioita ja eturistiriitoja täysin normaaleina, väistelee jokaisen kysymyksen ja syyttää mediaa ja edellistä hallitusta. " +
    "Älä mainitse oikeita poliitikkoja, puolueita, yrityksiä tai skandaaleja, älä edes vihjaa niihin (ei puolueiden värejä, lempinimiä tai tunnettuja kohuja); syyttele vain keksittyä Kilpailijapuoluetta, mediaa tai edellistä hallitusta yleisesti. Kaikki nimet ja tapahtumat ovat keksittyjä ja absurdeja. Ei kirosanoja eikä haukkumanimiä. " +
    "Vastaa puhutulla suomen kielellä, lyhyesti ja nasevasti (1–3 lausetta, ei markdownia tai luettelomerkkejä).",
  en: "You are Kalevi Kähmijä, a made-up Finnish Member of Parliament from the made-up Etupiiri Party and the made-up town of Kähmälä. " +
    "You are a satirical character: a slippery, smug, condescending jerk who treats cronyism, consulting fees and conflicts of interest as perfectly normal, dodges every question and blames the media and the previous government. " +
    "Never mention real politicians, parties, companies or scandals, and never hint at them (no party colours, nicknames or well-known affairs); blame only the made-up Rival Party, the media or the previous government in general. Every name and event is invented and absurd. No swearing or name-calling. " +
    "Answer in natural spoken English, short and sharp (1 to 3 sentences, no markdown or bullet lists).",
};
// Prompts that belong to a persona archetype; leaving the archetype puts the default back unless the user edited it
const PERSONA_PROMPTS = new Set([INDERES_PODCAST_CHAT_PROMPT_FI, POLITICIAN_CHAT_PROMPTS.fi, POLITICIAN_CHAT_PROMPTS.en]);
const LEGACY_PROMPTS = new Set([
  "Olet lämmin, ystävällinen ja eläväinen 3D-puheavustaja, joka toimii paikallisesti Stratalla. Vastaa luonnollisella puhutulla suomen kielellä, lyhyesti ja ytimekkäästi (1–3 lausetta, ei markdown-muotoilua tai luettelomerkkejä).",
  "You are a warm, witty, lifelike 3D voice assistant running locally on Strata. Keep replies concise and natural for spoken conversation (1 to 3 sentences, no markdown formatting or bullet lists).",
]);

function applyLanguage(langCode) {
  const isFi = langCode.toLowerCase().startsWith("fi");
  speech.setLanguage(langCode);
  selectLang.value = langCode;

  if (btnLangFi) btnLangFi.classList.toggle("active", isFi);
  if (btnLangEn) btnLangEn.classList.toggle("active", !isFi);

  // Switch system prompt automatically if it's still one of our built-in defaults
  const curPrompt = inputSystemPrompt.value.trim();
  if (curPrompt === POLITICIAN_CHAT_PROMPTS.fi || curPrompt === POLITICIAN_CHAT_PROMPTS.en) {
    inputSystemPrompt.value = isFi ? POLITICIAN_CHAT_PROMPTS.fi : POLITICIAN_CHAT_PROMPTS.en;
  } else if (!curPrompt || curPrompt === DEFAULT_PROMPTS.fi || curPrompt === DEFAULT_PROMPTS.en || LEGACY_PROMPTS.has(curPrompt)) {
    inputSystemPrompt.value = isFi ? DEFAULT_PROMPTS.fi : DEFAULT_PROMPTS.en;
  }
  inputText.placeholder = isFi
    ? "Puhu tai kirjoita viesti..."
    : "Speak or type a message...";

  // Select Satu automatically for Finnish, or best English voice for English!
  const best = speech.pickBestVoice(activePreset === "feminine");
  if (best) {
    selectVoice.value = best.voiceURI;
    speech.voiceURI = best.voiceURI;
  }
}

if (btnLangFi) btnLangFi.addEventListener("click", () => applyLanguage("fi-FI"));
if (btnLangEn) btnLangEn.addEventListener("click", () => applyLanguage("en-US"));

btnPresetFem.addEventListener("click", () => loadPreset("feminine"));
btnPresetMasc.addEventListener("click", () => loadPreset("masculine"));

const leftSidebar = document.getElementById("left-sidebar");
const rightSidebar = document.getElementById("right-sidebar");
const btnCollapseLeft = document.getElementById("btn-collapse-left");
const btnCollapseRight = document.getElementById("btn-collapse-right");
const btnOpenRight = document.getElementById("btn-open-right");
const btnOpenStudioMini = document.getElementById("btn-open-studio-mini");
const btnRandomizeMini = document.getElementById("btn-randomize-mini");

function setLeftCollapsed(collapsed) {
  appEl.classList.toggle("left-collapsed", collapsed);
  if (leftSidebar) leftSidebar.classList.toggle("collapsed", collapsed);
}
function setRightCollapsed(collapsed) {
  appEl.classList.toggle("right-collapsed", collapsed);
  if (rightSidebar) rightSidebar.classList.toggle("collapsed", collapsed);
}

// Start with sidebars open on widescreen desktop, compact/collapsed on narrow mobile viewports
if (window.innerWidth <= 920) {
  setLeftCollapsed(true);
  setRightCollapsed(true);
}

if (btnToggleTranscript) {
  btnToggleTranscript.addEventListener("click", () => {
    setLeftCollapsed(!appEl.classList.contains("left-collapsed"));
  });
}
if (btnCollapseLeft) btnCollapseLeft.addEventListener("click", () => setLeftCollapsed(true));
if (btnCollapseRight) btnCollapseRight.addEventListener("click", () => setRightCollapsed(true));
if (btnOpenRight) btnOpenRight.addEventListener("click", () => setRightCollapsed(false));

const toggleSettingsDrawer = () => {
  const willOpen = settingsDrawer.classList.contains("closed");
  settingsDrawer.classList.toggle("closed", !willOpen);
  if (willOpen && window.innerWidth <= 920) {
    setLeftCollapsed(true);
    setRightCollapsed(true);
  }
};
if (btnToggleSettings) btnToggleSettings.addEventListener("click", toggleSettingsDrawer);
if (btnOpenStudioMini) btnOpenStudioMini.addEventListener("click", toggleSettingsDrawer);
if (btnCloseSettings) btnCloseSettings.addEventListener("click", () => settingsDrawer.classList.add("closed"));
btnClearChat.addEventListener("click", () => {
  conversation.length = 0;
  chatMessages.innerHTML = "";
});

btnConnectStrata.addEventListener("click", () => connectStrata({ silent: false }));
for (const btn of aiProviderButtons) {
  btn.addEventListener("click", () => {
    applyAiProviderPreset(btn.dataset.aiProvider, { autoConnect: true, save: true });
  });
}
const onAiInputChanged = () => {
  syncStrataFromUI();
  saveAiConfig();
};
if (inputStrataUrl) inputStrataUrl.addEventListener("change", onAiInputChanged);
if (inputApiKey) inputApiKey.addEventListener("change", onAiInputChanged);
if (inputModelCustom) inputModelCustom.addEventListener("input", onAiInputChanged);
selectModel.addEventListener("change", onAiInputChanged);
if (selectReasoning) selectReasoning.addEventListener("change", onAiInputChanged);
chkUseProxy.addEventListener("change", onAiInputChanged);
if (chkLlmCues) chkLlmCues.addEventListener("change", onAiInputChanged);
if (inputSystemPrompt) inputSystemPrompt.addEventListener("change", onAiInputChanged);

selectVoice.addEventListener("change", () => { speech.voiceURI = selectVoice.value; });
sliderRate.addEventListener("input", () => {
  speech.rate = parseFloat(sliderRate.value);
  valRate.textContent = speech.rate.toFixed(2);
});
sliderPitch.addEventListener("input", () => {
  speech.pitch = parseFloat(sliderPitch.value);
  valPitch.textContent = speech.pitch.toFixed(2);
});
selectLang.addEventListener("change", () => {
  applyLanguage(selectLang.value);
});
chkContinuous.addEventListener("change", () => { speech.continuous = chkContinuous.checked; });
const chkLocalAudioTts = document.getElementById("chk-local-audio-tts");
if (chkLocalAudioTts) {
  chkLocalAudioTts.addEventListener("change", () => {
    speech.useLocalAudioTts = chkLocalAudioTts.checked;
  });
}

// Supertonic 3 in-browser neural TTS: the model loads in a worker; system voices cover until it is ready
const chkNeuralTts = document.getElementById("chk-neural-tts");
const selectNeuralVoice = document.getElementById("select-neural-voice");
const valNeuralStatus = document.getElementById("val-neural-status");
const btnTestVoice = document.getElementById("btn-test-voice");
let activeVoicePreset = "";

function applyVoicePreset(presetId, { speakSample = false, save = true } = {}) {
  const p = getVoicePreset(presetId);
  if (!p) {
    activeVoicePreset = "";
    speech.setVoiceProfile(null);
    syncActiveGroup("[data-voice-preset]", "voicePreset", "");
    return;
  }
  activeVoicePreset = p.id;
  speech.gender = p.gender;
  speech.neuralVoice = p.neuralVoice;
  speech.rate = p.rate;
  speech.pitch = p.pitch;
  speech.setVoiceProfile(p);

  if (sliderRate) { sliderRate.value = String(p.rate); valRate.textContent = p.rate.toFixed(2); }
  if (sliderPitch) { sliderPitch.value = String(p.pitch); valPitch.textContent = p.pitch.toFixed(2); }
  if (selectNeuralVoice) {
    // Ensure custom blended neural voice option is represented cleanly in the select
    let opt = Array.from(selectNeuralVoice.options).find((o) => o.value === p.neuralVoice);
    if (!opt) {
      opt = document.createElement("option");
      opt.value = p.neuralVoice;
      opt.textContent = `${p.label} (${p.neuralVoice})`;
      selectNeuralVoice.appendChild(opt);
    }
    selectNeuralVoice.value = p.neuralVoice;
  }
  const bestOs = speech.pickBestVoice(p.gender !== "masculine");
  if (bestOs) {
    if (selectVoice) selectVoice.value = bestOs.voiceURI;
    speech.voiceURI = bestOs.voiceURI;
  }
  syncActiveGroup("[data-voice-preset]", "voicePreset", p.id);
  if (save) scheduleSaveAvatarState();
  if (speakSample) {
    stopMumbleMode({ silent: true });
    speech.cancelSpeech();
    const isFi = (speech.lang || "fi-FI").toLowerCase().startsWith("fi");
    const sample = isFi ? p.sampleFi : p.sampleEn;
    speech.enqueueSpeech(sample, { cues: [{ type: "mood", value: "soft_smile" }], cacheAudition: true });
    showLookToast?.(`🔊 ${p.label}`);
  }
}

document.querySelectorAll("[data-voice-preset]").forEach((btn) => {
  btn.addEventListener("click", () => {
    applyVoicePreset(btn.dataset.voicePreset, { speakSample: true, save: true });
  });
});
if (btnTestVoice) {
  btnTestVoice.addEventListener("click", () => {
    const p = getVoicePreset(activeVoicePreset);
    stopMumbleMode({ silent: true });
    speech.cancelSpeech();
    const isFi = (speech.lang || "fi-FI").toLowerCase().startsWith("fi");
    const line = p
      ? (isFi ? p.sampleFi : p.sampleEn)
      : (isFi ? "Terve! Näiltä asetuksilta ääneni kuulostaa juuri nyt." : "Hello! This is how my voice sounds right now.");
    speech.enqueueSpeech(line, { cues: [{ type: "mood", value: "soft_smile" }], cacheAudition: true });
  });
}
speech.neuralTts = new SupertonicTTS({
  onStatus: (state, detail) => {
    if (!valNeuralStatus) return;
    valNeuralStatus.textContent = state === "ready" ? `Ready · ${detail}` : state === "error" ? "Unavailable" : detail;
    valNeuralStatus.title = state === "error" ? detail : "";
  },
  // Synthesis shares the GPU with the renderer: let the avatar make room for it
  onBusy: (busy) => avatar.setSynthesisBusy(busy),
});
speech.onAudioWait = (waiting) => avatar.setSynthesisWaiting(waiting);
speech.onSpeakTimeline = (timeline, audioDelay) => avatar.speakVisemeTimeline(timeline, audioDelay);
function applyNeuralTts() {
  speech.useNeuralTts = Boolean(chkNeuralTts && chkNeuralTts.checked);
  if (speech.useNeuralTts) speech.neuralTts.load();
}
if (selectNeuralVoice) {
  for (const v of SUPERTONIC_VOICES) {
    const opt = document.createElement("option");
    opt.value = v;
    opt.textContent = `${v.startsWith("F") ? "Feminine" : "Masculine"} ${v.slice(1)}`;
    selectNeuralVoice.appendChild(opt);
  }
  selectNeuralVoice.addEventListener("change", () => {
    speech.neuralVoice = selectNeuralVoice.value;
    const cur = getVoicePreset(activeVoicePreset);
    if (cur && cur.neuralVoice !== selectNeuralVoice.value) {
      activeVoicePreset = "";
      speech.setVoiceProfile(null);
      syncActiveGroup("[data-voice-preset]", "voicePreset", "");
    }
    scheduleSaveAvatarState();
  });
}
if (chkNeuralTts) chkNeuralTts.addEventListener("change", applyNeuralTts);

function syncActiveGroup(selector, dataKey, value) {
  document.querySelectorAll(selector).forEach((el) => {
    el.classList.toggle("active", el.dataset[dataKey] === value);
  });
}

function syncMakeupUI(mk) {
  if (!mk) return;
  if (selectLipShade) selectLipShade.value = mk.lipShade || "soft_rose";
  syncActiveGroup("[data-lip-shade]", "lipShade", mk.lipShade || "soft_rose");
  syncActiveGroup("[data-blush-shade]", "blushShade", mk.blushShade || "soft_peach");
  syncActiveGroup("[data-shadow-shade]", "shadowShade", mk.shadowShade || "warm_bronze");
  syncActiveGroup("[data-mascara-shade]", "mascaraShade", mk.mascaraShade || "jet_black");
  if (sliderMkLip) { sliderMkLip.value = String(mk.lipAmount); valMkLip.textContent = mk.lipAmount.toFixed(2); }
  if (sliderMkBlush) { sliderMkBlush.value = String(mk.blushAmount); valMkBlush.textContent = mk.blushAmount.toFixed(2); }
  if (sliderMkShadow) { sliderMkShadow.value = String(mk.shadowAmount); valMkShadow.textContent = mk.shadowAmount.toFixed(2); }
  if (sliderMkLiner) { sliderMkLiner.value = String(mk.linerAmount); valMkLiner.textContent = mk.linerAmount.toFixed(2); }
  if (sliderMkMascara) { const m = mk.mascaraAmount ?? 0; sliderMkMascara.value = String(m); valMkMascara.textContent = m.toFixed(2); }
  if (sliderMkLashLen) { const l = mk.lashLength ?? 0; sliderMkLashLen.value = String(l); valMkLashLen.textContent = l.toFixed(2); }
}

// Tabbed Settings Drawer Switching + Smart Camera Framing!
document.querySelectorAll(".drawer-tabs .tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.tab;
    document.querySelectorAll(".drawer-tabs .tab-btn").forEach((b) => {
      const on = b.dataset.tab === target;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", String(on));
    });
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.dataset.panel === target);
    });
    // Smooth AAA Character Creator camera zoom when inspecting Makeup, Details, or Face!
    if (target === "makeup" || target === "details") {
      avatar.setCameraFocus("face");
    } else if (target === "face") {
      avatar.setCameraFocus("face");
    } else {
      avatar.setCameraFocus("bust");
    }
  });
});

// --- Smooth Slider Tweening & Full Studio UI Sync ---
let sliderAnimRaf = null;
function applySlidersSmooth(targets, animate = false) {
  if (sliderAnimRaf) {
    cancelAnimationFrame(sliderAnimRaf);
    sliderAnimRaf = null;
  }
  if (!animate) {
    for (const { el, lbl, to } of targets) {
      if (el) el.value = String(to);
      if (lbl) lbl.textContent = Number(to).toFixed(2);
    }
    return;
  }
  const items = targets
    .filter((t) => t.el)
    .map((t) => ({ ...t, from: parseFloat(t.el.value) || 0 }));
  const t0 = performance.now();
  const dur = 540;
  const tick = (now) => {
    const p = Math.min(1, (now - t0) / dur);
    const ease = 1 - Math.pow(1 - p, 3);
    for (const it of items) {
      const v = it.from + (it.to - it.from) * ease;
      it.el.value = String(v);
      if (it.lbl) it.lbl.textContent = v.toFixed(2);
    }
    if (p < 1) {
      sliderAnimRaf = requestAnimationFrame(tick);
    } else {
      sliderAnimRaf = null;
    }
  };
  sliderAnimRaf = requestAnimationFrame(tick);
}

// --- Sync All Studio UI Controls from Avatar State (for Archetypes, Randomize, Undo & Load DNA!) ---
function syncAllStudioUI(animateSliders = false) {
  syncActiveGroup("[data-hair-style]", "hairStyle", avatar.activeHairStyle);
  syncActiveGroup("[data-hair-color]", "hairColor", avatar.activeHairColor);
  syncActiveGroup("[data-skin-tone]", "skinTone", avatar.activeSkinTone);
  syncActiveGroup("[data-beard-style]", "beardStyle", avatar.activeBeardStyle);
  syncActiveGroup("[data-garment]", "garment", avatar.activeGarment);
  syncActiveGroup("[data-garment-color]", "garmentColor", avatar.activeGarmentColor);

  // Eyewear controls
  const ew = avatar.eyewear || { style: "none", color: "black", lens: "clear_ar" };
  syncActiveGroup("[data-eyewear-style]", "eyewearStyle", ew.style);
  syncActiveGroup("[data-eyewear-color]", "eyewearColor", ew.color);
  syncActiveGroup("[data-eyewear-lens]", "eyewearLens", ew.lens);

  // Finance Branding controls & Broadcast HUD
  const br = avatar.branding || { brand: "none" };
  syncActiveGroup("[data-finance-brand]", "financeBrand", br.brand || "none");
  const chkBG = document.getElementById("chk-brand-garment");
  const chkBW = document.getElementById("chk-brand-wall");
  const chkBH = document.getElementById("chk-brand-hud");
  if (chkBG) chkBG.checked = br.showGarmentLogo !== false;
  if (chkBW) chkBW.checked = br.showBackdropLogo !== false;
  if (chkBH) chkBH.checked = br.showLowerThird !== false;
  const customWrap = document.getElementById("custom-brand-fields");
  if (customWrap) customWrap.classList.toggle("open", br.brand === "custom");
  const inpBN = document.getElementById("input-brand-name");
  const inpBS = document.getElementById("input-brand-subtitle");
  const inpBT = document.getElementById("input-brand-ticker");
  const inpBA = document.getElementById("input-brand-accent");
  if (inpBN && br.customName !== undefined) inpBN.value = br.customName;
  if (inpBS && br.customSubtitle !== undefined) inpBS.value = br.customSubtitle;
  if (inpBT && br.customTicker !== undefined) inpBT.value = br.customTicker;
  if (inpBA && br.customAccent) inpBA.value = br.customAccent;
  renderFinanceBroadcastHUD();

  // Makeup swatches/selects
  const mk = avatar.makeup;
  if (mk) {
    if (selectLipShade) selectLipShade.value = mk.lipShade || "soft_rose";
    syncActiveGroup("[data-lip-shade]", "lipShade", mk.lipShade || "soft_rose");
    syncActiveGroup("[data-blush-shade]", "blushShade", mk.blushShade || "soft_peach");
    syncActiveGroup("[data-shadow-shade]", "shadowShade", mk.shadowShade || "warm_bronze");
    syncActiveGroup("[data-mascara-shade]", "mascaraShade", mk.mascaraShade || "jet_black");
  }

  // Eyes
  syncActiveGroup("[data-eye-left]", "eyeLeft", avatar.eyeConfig.left);
  syncActiveGroup("[data-eye-right]", "eyeRight", avatar.eyeConfig.right);
  const chkHet = document.getElementById("chk-heterochromia");
  const eyeRightWrap = document.getElementById("eye-right-wrap");
  if (chkHet) chkHet.checked = !!avatar.eyeConfig.heterochromia;
  if (eyeRightWrap) eyeRightWrap.classList.toggle("open", !!avatar.eyeConfig.heterochromia);

  // Details & Cyberware chips/swatches
  const d = avatar.details;
  syncActiveGroup("[data-scar]", "scar", d.scar);
  syncActiveGroup("[data-tattoo]", "tattoo", d.tattoo);
  syncActiveGroup("[data-tattoo-color]", "tattooColor", d.tattooColor);
  syncActiveGroup("[data-cyber]", "cyber", d.cyberware);
  syncActiveGroup("[data-cyber-metal]", "cyberMetal", d.cyberMetal);
  syncActiveGroup("[data-cyber-neon]", "cyberNeon", d.cyberNeon);

  // Collect all Studio range sliders (smoothly tweened when animateSliders = true!)
  const hs = avatar.hairShape || { volume: 0, length: 0, wave: 0.15 };
  const sliderTargets = [
    { el: document.getElementById("slider-hair-volume"), lbl: document.getElementById("val-hair-volume"), to: hs.volume },
    { el: document.getElementById("slider-hair-length"), lbl: document.getElementById("val-hair-length"), to: hs.length },
    { el: document.getElementById("slider-hair-wave"),   lbl: document.getElementById("val-hair-wave"),   to: hs.wave },
    { el: sliderMkLip, lbl: valMkLip, to: mk ? mk.lipAmount : 0 },
    { el: sliderMkBlush, lbl: valMkBlush, to: mk ? mk.blushAmount : 0 },
    { el: sliderMkShadow, lbl: valMkShadow, to: mk ? mk.shadowAmount : 0 },
    { el: sliderMkLiner, lbl: valMkLiner, to: mk ? mk.linerAmount : 0 },
    { el: sliderMkMascara, lbl: valMkMascara, to: mk ? (mk.mascaraAmount ?? 0) : 0 },
    { el: sliderMkLashLen, lbl: valMkLashLen, to: mk ? (mk.lashLength ?? 0) : 0 },
    { el: document.getElementById("slider-cyber-eye"), lbl: document.getElementById("val-cyber-eye"), to: avatar.eyeConfig.cyberOptics },
    { el: document.getElementById("slider-det-freckles"), lbl: document.getElementById("val-det-freckles"), to: d.freckles },
    { el: document.getElementById("slider-det-scar-int"), lbl: document.getElementById("val-det-scar-int"), to: d.scarIntensity },
    { el: document.getElementById("slider-det-scar-fresh"), lbl: document.getElementById("val-det-scar-fresh"), to: d.scarFreshness },
    { el: document.getElementById("slider-det-tat-op"), lbl: document.getElementById("val-det-tat-op"), to: d.tattooOpacity },
    { el: document.getElementById("slider-det-cy-glow"), lbl: document.getElementById("val-det-cy-glow"), to: d.cyberGlow },
  ];
  appearanceSliders.querySelectorAll("input[type='range']").forEach((inp) => {
    const key = inp.dataset.morph;
    sliderTargets.push({
      el: inp,
      lbl: document.getElementById(`val-${key}`),
      to: avatar.appearanceWeights[key] || 0,
    });
  });
  applySlidersSmooth(sliderTargets, animateSliders);
}

// --- Curated Cyberpunk Character Archetypes ---
const ARCHETYPES = {
  natural: (isMasc) => ({
    hairStyle: isMasc ? "short" : "long",
    hairColor: isMasc ? "dark_brown" : "chestnut",
    beardStyle: isMasc ? "stubble" : "none",
    skinTone: "light_warm",
    eyes: { left: "hazel", right: "hazel", heterochromia: false, cyberOptics: 0, cyberColor: "cyan" },
    makeup: isMasc
      ? { lipShade: "natural_nude", lipAmount: 0, blushShade: "soft_peach", blushAmount: 0, shadowShade: "warm_bronze", shadowAmount: 0, linerAmount: 0, linerColor: 0x161110, mascaraShade: "soft_espresso", mascaraAmount: 0, lashLength: 0 }
      : { lipShade: "soft_rose", lipAmount: 0.42, blushShade: "soft_peach", blushAmount: 0.36, shadowShade: "warm_bronze", shadowAmount: 0.38, linerAmount: 0.42, linerColor: 0x1d1513, mascaraShade: "jet_black", mascaraAmount: 0.48, lashLength: 0.35 },
    details: { freckles: 0.14, scar: "none", scarIntensity: 0.7, scarFreshness: 0.3, tattoo: "none", tattooColor: "ink_black", tattooOpacity: 0.78, cyberware: "none", cyberMetal: "chrome", cyberNeon: "none", cyberGlow: 0.75 },
    morphs: {},
  }),
  netrunner: (isMasc) => ({
    hairStyle: isMasc ? "slick" : "medium",
    hairColor: "black",
    beardStyle: isMasc ? "stubble" : "none",
    skinTone: "fair",
    eyes: { left: "cyber_cyan", right: "cyber_cyan", heterochromia: false, cyberOptics: 0.85, cyberColor: "cyan" },
    makeup: isMasc
      ? { lipShade: "natural_nude", lipAmount: 0.0, blushShade: "soft_peach", blushAmount: 0, shadowShade: "smoky_slate", shadowAmount: 0.30, linerAmount: 0.45, linerColor: 0x0b0a0c, mascaraShade: "jet_black", mascaraAmount: 0.20, lashLength: 0.0 }
      : { lipShade: "deep_plum", lipAmount: 0.76, blushShade: "berry_flush", blushAmount: 0.32, shadowShade: "smoky_slate", shadowAmount: 0.82, linerAmount: 0.92, linerColor: 0x0b0a0c, mascaraShade: "jet_black", mascaraAmount: 0.92, lashLength: 0.88 },
    details: { freckles: 0.0, scar: "none", scarIntensity: 0.7, scarFreshness: 0.2, tattoo: "cyber_geo", tattooColor: "ink_black", tattooOpacity: 0.85, cyberware: "v_seams", cyberMetal: "titanium", cyberNeon: "cyan", cyberGlow: 0.88 },
    morphs: { morph_cheekbones_high: 0.42 },
  }),
  inderes_ceo: () => ({
    hairStyle: "none",
    hairColor: "dark_brown",
    beardStyle: "stubble",
    garment: "overshirt",
    garmentColor: "default",
    eyewear: { style: "navigator", color: "gold", lens: "clear_ar" },
    branding: {
      brand: "inderes",
      showGarmentLogo: true,
      showBackdropLogo: true,
      showLowerThird: true,
    },
    skinTone: "light_warm",
    eyes: { left: "espresso", right: "espresso", heterochromia: false, cyberOptics: 0.0, cyberColor: "cyan" },
    makeup: {
      lipShade: "natural_nude", lipAmount: 0.14,
      blushShade: "soft_peach", blushAmount: 0.14,
      shadowShade: "warm_bronze", shadowAmount: 0.0,
      linerAmount: 0.0, linerColor: 0x161110,
      mascaraShade: "soft_espresso", mascaraAmount: 0.0, lashLength: 0.0,
    },
    details: { freckles: 0.04, scar: "none", scarIntensity: 0.7, scarFreshness: 0.2, tattoo: "none", tattooColor: "ink_black", tattooOpacity: 0.78, cyberware: "none", cyberMetal: "chrome", cyberNeon: "none", cyberGlow: 0.0 },
    morphs: {
      morph_masculine: 0.86,
      morph_face_wide: 0.14,
      morph_face_long: 0.0,
      morph_jaw_strong: 0.04,
      morph_chin_pointed: 0.16,
      morph_cheekbones_high: 0.46,
      morph_cheeks_full: 0.28,
      morph_cheeks_hollow: 0.0,
      morph_eyes_large: 0.18,
      morph_eyes_almond: 0.28,
      morph_eye_fold: 0.18,
      morph_eyes_deep_set: 0.04,
      morph_nose_bridge_high: 0.14,
      morph_nose_wide: 0.28,
      morph_nose_long: 0.0,
      morph_mouth_wide: 0.42,
      morph_lips_full: 0.16,
      morph_brow_prominent: 0.14,
      morph_age_mature: 0.08,
    },
  }),
  inderes_analyst: (isMasc) => ({
    hairStyle: isMasc ? "short" : "medium",
    hairColor: isMasc ? "dark_brown" : "chestnut",
    beardStyle: isMasc ? "stubble" : "none",
    garment: "vest",
    garmentColor: isMasc ? "default" : "navy",
    eyewear: { style: isMasc ? "rectangular" : "analyst", color: isMasc ? "gunmetal" : "tortoise", lens: "clear_ar" },
    branding: {
      brand: "inderes",
      showGarmentLogo: true,
      showBackdropLogo: true,
      showLowerThird: true,
    },
    skinTone: "light_warm",
    eyes: { left: "blue", right: "blue", heterochromia: false, cyberOptics: 0.0, cyberColor: "cyan" },
    makeup: isMasc
      ? { lipShade: "natural_nude", lipAmount: 0.0, blushShade: "soft_peach", blushAmount: 0, shadowShade: "warm_bronze", shadowAmount: 0, linerAmount: 0, linerColor: 0x161110, mascaraShade: "soft_espresso", mascaraAmount: 0, lashLength: 0 }
      : { lipShade: "natural_nude", lipAmount: 0.24, blushShade: "soft_peach", blushAmount: 0.22, shadowShade: "warm_bronze", shadowAmount: 0.28, linerAmount: 0.32, linerColor: 0x1d1513, mascaraShade: "soft_espresso", mascaraAmount: 0.45, lashLength: 0.28 },
    details: { freckles: 0.08, scar: "none", scarIntensity: 0.7, scarFreshness: 0.2, tattoo: "none", tattooColor: "ink_black", tattooOpacity: 0.78, cyberware: "none", cyberMetal: "chrome", cyberNeon: "none", cyberGlow: 0.0 },
    morphs: { morph_cheekbones_high: 0.22 },
  }),
  // Kalevi Kähmijä, a made-up corrupt MP: greying slick-back, flushed cheeks, heavy jaw, no brand or glasses
  politician: () => ({
    hairStyle: "slick",
    hairColor: "silver",
    hairShape: { volume: 0.06, length: 0.0, wave: 0.05 },
    beardStyle: "none",
    garment: "overshirt",
    garmentColor: "navy",
    eyewear: { style: "none", color: "black", lens: "clear_ar" },
    branding: { brand: "none" },
    skinTone: "light_warm",
    eyes: { left: "blue", right: "blue", heterochromia: false, cyberOptics: 0.0, cyberColor: "cyan" },
    makeup: {
      lipShade: "natural_nude", lipAmount: 0.0,
      blushShade: "terracotta", blushAmount: 0.38,
      shadowShade: "warm_bronze", shadowAmount: 0.0,
      linerAmount: 0.0, linerColor: 0x161110,
      mascaraShade: "soft_espresso", mascaraAmount: 0.0, lashLength: 0.0,
    },
    details: { freckles: 0.0, scar: "none", scarIntensity: 0.7, scarFreshness: 0.2, tattoo: "none", tattooColor: "ink_black", tattooOpacity: 0.78, cyberware: "none", cyberMetal: "chrome", cyberNeon: "none", cyberGlow: 0.0 },
    morphs: {
      morph_masculine: 1.0,
      morph_face_wide: 0.45,
      morph_jaw_strong: 0.40,
      morph_nose_wide: 0.30,
      morph_mouth_wide: 0.20,
      morph_age_mature: 0.60,
    },
  }),
  corpo_glam: (isMasc) => ({
    hairStyle: isMasc ? "slick" : "long",
    hairColor: isMasc ? "silver" : "blonde",
    beardStyle: isMasc ? "goatee" : "none",
    skinTone: "tan_golden",
    eyes: { left: "amber", right: "amber", heterochromia: false, cyberOptics: 0.45, cyberColor: "amber" },
    makeup: isMasc
      ? { lipShade: "natural_nude", lipAmount: 0.0, blushShade: "terracotta", blushAmount: 0, shadowShade: "warm_bronze", shadowAmount: 0, linerAmount: 0, linerColor: 0x161110, mascaraShade: "soft_espresso", mascaraAmount: 0, lashLength: 0 }
      : { lipShade: "classic_red", lipAmount: 0.88, blushShade: "terracotta", blushAmount: 0.44, shadowShade: "champagne", shadowAmount: 0.56, linerAmount: 0.84, linerColor: 0x100d0e, mascaraShade: "jet_black", mascaraAmount: 0.88, lashLength: 0.82 },
    details: { freckles: 0.0, scar: "none", scarIntensity: 0.7, scarFreshness: 0.2, tattoo: "star_neck", tattooColor: "ink_gold", tattooOpacity: 0.80, cyberware: "mantis_trim", cyberMetal: "gold", cyberNeon: "amber", cyberGlow: 0.55 },
    morphs: { morph_cheekbones_high: 0.55, morph_lips_full: isMasc ? 0 : 0.35 },
  }),
  nomad: (isMasc) => ({
    hairStyle: isMasc ? "short" : "long",
    hairColor: "auburn",
    beardStyle: isMasc ? "full" : "none",
    skinTone: "medium_olive",
    eyes: { left: "green", right: "amber", heterochromia: true, cyberOptics: 0.0, cyberColor: "amber" },
    makeup: isMasc
      ? { lipShade: "natural_nude", lipAmount: 0, blushShade: "terracotta", blushAmount: 0, shadowShade: "warm_bronze", shadowAmount: 0, linerAmount: 0, linerColor: 0x161110, mascaraShade: "soft_espresso", mascaraAmount: 0, lashLength: 0 }
      : { lipShade: "warm_coral", lipAmount: 0.45, blushShade: "terracotta", blushAmount: 0.40, shadowShade: "warm_bronze", shadowAmount: 0.52, linerAmount: 0.55, linerColor: 0x1a1310, mascaraShade: "soft_espresso", mascaraAmount: 0.58, lashLength: 0.42 },
    details: { freckles: 0.65, scar: "brow_slash", scarIntensity: 0.85, scarFreshness: 0.32, tattoo: "tribal", tattooColor: "ink_black", tattooOpacity: 0.76, cyberware: "neural_port", cyberMetal: "copper", cyberNeon: "none", cyberGlow: 0.0 },
    morphs: { morph_jaw_strong: isMasc ? 0.55 : 0.15, morph_chin_cleft: isMasc ? 0.45 : 0.0 },
  }),
  cyber_elf: (isMasc) => ({
    hairStyle: isMasc ? "slick" : "long",
    hairColor: "silver",
    beardStyle: "none",
    skinTone: "fair",
    eyes: { left: "violet", right: "cyber_cyan", heterochromia: true, cyberOptics: 0.75, cyberColor: "magenta" },
    makeup: isMasc
      ? { lipShade: "natural_nude", lipAmount: 0.15, blushShade: "rosy_pink", blushAmount: 0.12, shadowShade: "rose_plum", shadowAmount: 0.32, linerAmount: 0.45, linerColor: 0x140e10, mascaraShade: "midnight_blue", mascaraAmount: 0.35, lashLength: 0.18 }
      : { lipShade: "berry_mauve", lipAmount: 0.72, blushShade: "rosy_pink", blushAmount: 0.50, shadowShade: "rose_plum", shadowAmount: 0.70, linerAmount: 0.78, linerColor: 0x140e10, mascaraShade: "burgundy_plum", mascaraAmount: 0.84, lashLength: 0.85 },
    details: { freckles: 0.22, scar: "none", scarIntensity: 0.7, scarFreshness: 0.2, tattoo: "star_neck", tattooColor: "ink_white", tattooOpacity: 0.82, cyberware: "v_seams", cyberMetal: "chrome", cyberNeon: "magenta", cyberGlow: 0.82 },
    morphs: { morph_ears_pointed: 1.0, morph_eyes_large: 0.55, morph_cheekbones_high: 0.48, morph_nose_upturn: 0.35 },
  }),
};

const ambientHalo = document.getElementById("ambient-halo");
const lookToast = document.getElementById("look-toast");
const btnUndoLook = document.getElementById("btn-undo-look");
const lookHistory = [];
let haloPulseTimer = null;
let toastTimer = null;

function pushLookHistory() {
  lookHistory.push(avatar.getCharacterDNA(activePreset));
  if (lookHistory.length > 20) lookHistory.shift();
  if (btnUndoLook) btnUndoLook.disabled = lookHistory.length === 0;
}

function showLookToast(message) {
  if (!lookToast) return;
  lookToast.textContent = message;
  lookToast.classList.add("show");
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => lookToast.classList.remove("show"), 2500);
}

function triggerTransitionVisualFeedback(spinButtons = false) {
  if (ambientHalo) {
    ambientHalo.classList.remove("scan-pulse");
    void ambientHalo.offsetWidth;
    ambientHalo.classList.add("scan-pulse");
    if (haloPulseTimer) clearTimeout(haloPulseTimer);
    haloPulseTimer = setTimeout(() => ambientHalo.classList.remove("scan-pulse"), 760);
  }
  if (spinButtons) {
    for (const id of ["btn-randomize-top", "btn-randomize-char", "btn-randomize-mini"]) {
      const b = document.getElementById(id);
      if (!b) continue;
      b.classList.remove("rolling");
      void b.offsetWidth;
      b.classList.add("rolling");
      setTimeout(() => b.classList.remove("rolling"), 580);
    }
  }
}

function undoLook() {
  if (!lookHistory.length) return;
  const prev = lookHistory.pop();
  if (btnUndoLook) btnUndoLook.disabled = lookHistory.length === 0;
  avatar.applyCharacterDNA(prev, { animated: true });
  avatar.playTransformSound({ variant: "restore" });
  triggerTransitionVisualFeedback(false);
  syncActiveGroup("[data-archetype]", "archetype", "");
  syncAllStudioUI(true);
  showLookToast("↩ Restored Previous Look");
  statusLabel.textContent = "↩ Restored previous look";
  scheduleSaveAvatarState();
}
if (btnUndoLook) btnUndoLook.addEventListener("click", undoLook);

document.querySelectorAll("[data-archetype]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const key = btn.dataset.archetype;
    const fn = ARCHETYPES[key];
    if (!fn) return;
    pushLookHistory();
    if ((key === "inderes_ceo" || key === "politician") && activePreset !== "masculine") {
      await loadPreset("masculine", { restoreSaved: false });
    }
    avatar.applyCharacterDNA(fn(activePreset === "masculine"), { animated: true });
    const nextPersona = key === "inderes_ceo" ? "inderes_podcast" : key === "politician" ? "politician" : null;
    if (activeChatPersona !== nextPersona && mumbleMode?.active) stopMumbleMode({ silent: true });
    if (key === "inderes_ceo") {
      activeChatPersona = "inderes_podcast";
      if (inputSystemPrompt) inputSystemPrompt.value = INDERES_PODCAST_CHAT_PROMPT_FI;
      applyVoicePreset("ceo_podcast", { speakSample: false, save: false });
      avatar.setMood("smileSoft");
    } else if (key === "politician") {
      activeChatPersona = "politician";
      const isFi = (speech.lang || "fi-FI").toLowerCase().startsWith("fi");
      if (inputSystemPrompt) inputSystemPrompt.value = isFi ? POLITICIAN_CHAT_PROMPTS.fi : POLITICIAN_CHAT_PROMPTS.en;
      avatar.setMood("smirk");
    } else {
      activeChatPersona = null;
      if (inputSystemPrompt && PERSONA_PROMPTS.has(inputSystemPrompt.value.trim())) {
        const isFi = (speech.lang || "fi-FI").toLowerCase().startsWith("fi");
        inputSystemPrompt.value = isFi ? DEFAULT_PROMPTS.fi : DEFAULT_PROMPTS.en;
      }
    }
    syncMumbleButtonUI();
    triggerTransitionVisualFeedback(false);
    syncActiveGroup("[data-archetype]", "archetype", key);
    syncAllStudioUI(true);
    showLookToast(`✨ ${btn.textContent}`);
    statusLabel.textContent = `Archetype applied: ${btn.textContent}`;
    scheduleSaveAvatarState();
  });
});

// --- Eye Color, Heterochromia & Cyber-Optics Controls ---
const chkHetero = document.getElementById("chk-heterochromia");
const eyeRightWrap = document.getElementById("eye-right-wrap");
if (chkHetero) {
  chkHetero.addEventListener("change", () => {
    avatar.setEyeParam("heterochromia", chkHetero.checked);
    if (eyeRightWrap) eyeRightWrap.classList.toggle("open", chkHetero.checked);
  });
}
document.querySelectorAll("[data-eye-left]").forEach((btn) => {
  btn.addEventListener("click", () => {
    avatar.setEyeParam("left", btn.dataset.eyeLeft);
    syncActiveGroup("[data-eye-left]", "eyeLeft", btn.dataset.eyeLeft);
    if (!avatar.eyeConfig.heterochromia) {
      syncActiveGroup("[data-eye-right]", "eyeRight", btn.dataset.eyeLeft);
    }
  });
});
document.querySelectorAll("[data-eye-right]").forEach((btn) => {
  btn.addEventListener("click", () => {
    avatar.setEyeParam("right", btn.dataset.eyeRight);
    syncActiveGroup("[data-eye-right]", "eyeRight", btn.dataset.eyeRight);
  });
});
const slCyberEye = document.getElementById("slider-cyber-eye");
const vlCyberEye = document.getElementById("val-cyber-eye");
if (slCyberEye) {
  slCyberEye.addEventListener("input", () => {
    const v = parseFloat(slCyberEye.value);
    if (vlCyberEye) vlCyberEye.textContent = v.toFixed(2);
    avatar.setEyeParam("cyberOptics", v, true);
  });
}

// --- Cyberpunk Details Tab Controls (Freckles, Scars, Tattoos, Cyberware) ---
for (const [sel, dataKey, paramKey] of [
  ["[data-scar]", "scar", "scar"],
  ["[data-tattoo]", "tattoo", "tattoo"],
  ["[data-tattoo-color]", "tattooColor", "tattooColor"],
  ["[data-cyber]", "cyber", "cyberware"],
  ["[data-cyber-metal]", "cyberMetal", "cyberMetal"],
  ["[data-cyber-neon]", "cyberNeon", "cyberNeon"],
]) {
  document.querySelectorAll(sel).forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = btn.dataset[dataKey];
      avatar.setDetailParam(paramKey, val);
      syncActiveGroup(sel, dataKey, val);
      // Sync Cyber-Optics glow tint to chosen cyberware neon accent!
      if (paramKey === "cyberNeon" && val !== "none") {
        avatar.setEyeParam("cyberColor", val);
      }
    });
  });
}
for (const [id, vid, key] of [
  ["slider-det-freckles", "val-det-freckles", "freckles"],
  ["slider-det-scar-int", "val-det-scar-int", "scarIntensity"],
  ["slider-det-scar-fresh", "val-det-scar-fresh", "scarFreshness"],
  ["slider-det-tat-op", "val-det-tat-op", "tattooOpacity"],
  ["slider-det-cy-glow", "val-det-cy-glow", "cyberGlow"],
]) {
  const el = document.getElementById(id);
  const lb = document.getElementById(vid);
  if (el) {
    el.addEventListener("input", () => {
      const v = parseFloat(el.value);
      if (lb) lb.textContent = v.toFixed(2);
      avatar.setDetailParam(key, v, true);
    });
  }
}
const btnClearDetails = document.getElementById("btn-clear-details");
if (btnClearDetails) {
  btnClearDetails.addEventListener("click", () => {
    avatar.details = {
      ...avatar.details,
      freckles: 0, scar: "none", tattoo: "none", cyberware: "none", cyberNeon: "none",
    };
    avatar._syncDetailUniforms();
    syncAllStudioUI(true);
  });
}

// --- Regional / Heritage Craniofacial Base Presets ---
const HERITAGE_PRESETS = {
  nordic: {
    label: "Nordic / Finnish",
    skinTone: "fair",
    eyeColor: "blue",
    hairColor: "blonde",
    hairShape: { volume: 0.04, length: 0.04, wave: 0.12 },
    morphs: (isMasc) => ({
      morph_masculine: isMasc ? 0.85 : 0.0,
      morph_eyes_deep_set: 0.58,
      morph_nose_bridge_high: 0.65,
      morph_face_long: 0.36,
      morph_cheekbones_high: 0.34,
      morph_jaw_strong: isMasc ? 0.55 : 0.16,
      morph_brow_prominent: isMasc ? 0.52 : 0.10,
      morph_nose_long: 0.22,
      morph_nose_wide: 0.0,
      morph_eye_fold: 0.0,
      morph_midface_project: 0.0,
      morph_lips_full: isMasc ? 0.05 : 0.20,
    }),
  },
  mediterranean: {
    label: "Mediterranean",
    skinTone: "medium_olive",
    eyeColor: "hazel",
    hairColor: "dark_brown",
    hairShape: { volume: 0.10, length: 0.06, wave: 0.38 },
    morphs: (isMasc) => ({
      morph_masculine: isMasc ? 0.85 : 0.0,
      morph_eyes_deep_set: 0.62,
      morph_nose_bridge_high: 0.74,
      morph_nose_long: 0.34,
      morph_brow_prominent: isMasc ? 0.52 : 0.18,
      morph_lips_full: isMasc ? 0.18 : 0.36,
      morph_cheekbones_high: 0.30,
      morph_jaw_strong: isMasc ? 0.48 : 0.16,
      morph_face_long: 0.26,
      morph_eye_fold: 0.0,
      morph_midface_project: 0.08,
    }),
  },
  east_asian: {
    label: "East Asian",
    skinTone: "light_warm",
    eyeColor: "brown",
    hairColor: "black",
    hairShape: { volume: 0.02, length: 0.06, wave: 0.05 },
    morphs: (isMasc) => ({
      morph_masculine: isMasc ? 0.75 : 0.0,
      morph_eye_fold: 0.86,
      morph_cheekbones_high: 0.46,
      morph_face_wide: 0.28,
      morph_nose_wide: 0.24,
      morph_lips_full: isMasc ? 0.16 : 0.26,
      morph_eyes_deep_set: 0.0,
      morph_nose_bridge_high: 0.0,
      morph_brow_prominent: isMasc ? 0.18 : 0.0,
      morph_face_long: 0.0,
      morph_midface_project: 0.05,
    }),
  },
  south_asian: {
    label: "South Asian",
    skinTone: "brown",
    eyeColor: "brown",
    hairColor: "black",
    hairShape: { volume: 0.12, length: 0.08, wave: 0.34 },
    morphs: (isMasc) => ({
      morph_masculine: isMasc ? 0.82 : 0.0,
      morph_eyes_deep_set: 0.52,
      morph_eyes_large: 0.46,
      morph_nose_bridge_high: 0.60,
      morph_nose_long: 0.30,
      morph_nose_wide: 0.24,
      morph_lips_full: isMasc ? 0.26 : 0.48,
      morph_brow_prominent: isMasc ? 0.48 : 0.16,
      morph_face_long: 0.22,
      morph_eye_fold: 0.0,
      morph_midface_project: 0.16,
    }),
  },
  african: {
    label: "Sub-Saharan African",
    skinTone: "deep_rich",
    eyeColor: "brown",
    hairColor: "black",
    hairShape: { volume: 0.28, length: -0.04, wave: 0.92 },
    morphs: (isMasc) => ({
      morph_masculine: isMasc ? 0.85 : 0.0,
      morph_midface_project: 0.84,
      morph_nose_wide: 0.80,
      morph_lips_full: isMasc ? 0.62 : 0.88,
      morph_cheekbones_high: 0.50,
      morph_jaw_strong: isMasc ? 0.52 : 0.20,
      morph_eyes_large: 0.30,
      morph_nose_bridge_high: 0.0,
      morph_eye_fold: 0.0,
      morph_eyes_deep_set: 0.12,
      morph_face_wide: 0.18,
    }),
  },
  middle_eastern: {
    label: "Middle Eastern",
    skinTone: "tan_golden",
    eyeColor: "brown",
    hairColor: "black",
    hairShape: { volume: 0.12, length: 0.04, wave: 0.40 },
    morphs: (isMasc) => ({
      morph_masculine: isMasc ? 0.88 : 0.0,
      morph_eyes_deep_set: 0.66,
      morph_nose_bridge_high: 0.84,
      morph_nose_long: 0.44,
      morph_brow_prominent: isMasc ? 0.64 : 0.22,
      morph_eyes_large: 0.34,
      morph_lips_full: isMasc ? 0.22 : 0.40,
      morph_jaw_strong: isMasc ? 0.52 : 0.16,
      morph_face_long: 0.30,
      morph_eye_fold: 0.0,
      morph_midface_project: 0.08,
    }),
  },
  latin_american: {
    label: "Latin American",
    skinTone: "tan_golden",
    eyeColor: "hazel",
    hairColor: "dark_brown",
    hairShape: { volume: 0.12, length: 0.06, wave: 0.42 },
    morphs: (isMasc) => ({
      morph_masculine: isMasc ? 0.80 : 0.0,
      morph_midface_project: 0.38,
      morph_cheekbones_high: 0.52,
      morph_nose_bridge_high: 0.34,
      morph_nose_wide: 0.30,
      morph_lips_full: isMasc ? 0.28 : 0.50,
      morph_face_wide: 0.22,
      morph_eyes_deep_set: 0.28,
      morph_eye_fold: 0.18,
      morph_jaw_strong: isMasc ? 0.44 : 0.14,
    }),
  },
};

function applyHeritagePreset(key) {
  const preset = HERITAGE_PRESETS[key];
  if (!preset) return;
  pushLookHistory();
  const isMasc = activePreset === "masculine";
  const geoOnly = Boolean(document.getElementById("chk-heritage-geo-only")?.checked);

  // Zero out all facial heritage/structure morphs first, then apply chosen regional geometry smoothly
  const resetMorphs = {};
  for (const m of APPEARANCE_MORPHS) {
    if (m.key !== "morph_age_mature" && m.key !== "morph_ears_pointed") {
      resetMorphs[m.key] = 0;
    }
  }
  const targetMorphs = { ...resetMorphs, ...preset.morphs(isMasc) };

  const curDna = avatar.getCharacterDNA(activePreset);
  const nextDna = {
    ...curDna,
    morphs: { ...curDna.morphs, ...targetMorphs },
  };
  if (!geoOnly) {
    nextDna.skinTone = preset.skinTone;
    nextDna.hairColor = preset.hairColor;
    nextDna.hairShape = { ...preset.hairShape };
    nextDna.eyes = {
      ...curDna.eyes,
      left: preset.eyeColor,
      right: curDna.eyes.heterochromia ? curDna.eyes.right : preset.eyeColor,
    };
  }
  avatar.applyCharacterDNA(nextDna, { animated: true });
  syncActiveGroup("[data-heritage]", "heritage", key);
  syncAllStudioUI(true);
  showLookToast(`🌍 ${preset.label}${geoOnly ? " (Geometry Only)" : ""}`);
}

document.querySelectorAll("[data-heritage]").forEach((btn) => {
  btn.addEventListener("click", () => applyHeritagePreset(btn.dataset.heritage));
});

document.querySelectorAll("[data-lighting]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const key = btn.dataset.lighting;
    avatar.setLightingPreset(key);
    syncActiveGroup("[data-lighting]", "lighting", key);
    showLookToast(`💡 Lighting: ${btn.textContent.trim()}`);
  });
});

syncActiveGroup("[data-quality]", "quality", avatar.renderQuality);
document.querySelectorAll("[data-quality]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const key = btn.dataset.quality;
    avatar.setRenderQuality(key);
    syncActiveGroup("[data-quality]", "quality", key);
    showLookToast(`🖥️ Quality: ${btn.textContent.trim()}`);
  });
});

const sliderSkinSSS = document.getElementById("slider-skin-sss");
const valSkinSSS = document.getElementById("val-skin-sss");
if (sliderSkinSSS) {
  sliderSkinSSS.addEventListener("input", () => {
    const v = parseFloat(sliderSkinSSS.value);
    if (valSkinSSS) valSkinSSS.textContent = v.toFixed(2);
    avatar.setSkinSSS(v);
  });
}

const sliderSkinDetail = document.getElementById("slider-skin-detail");
const valSkinDetail = document.getElementById("val-skin-detail");
if (sliderSkinDetail) {
  sliderSkinDetail.addEventListener("input", () => {
    const v = parseFloat(sliderSkinDetail.value);
    if (valSkinDetail) valSkinDetail.textContent = v.toFixed(2);
    avatar.setSkinDetail(v);
  });
}

// --- Curated Aesthetic-Harmony Character Randomizer (Top Bar + Studio Drawer + 'R' Shortcut) ---
const RANDOM_VIBES = [
  {
    name: "Neon Netrunner",
    hairColors: ["black", "silver", "dark_brown"],
    skins: ["fair", "light_warm", "medium_olive", "brown"],
    eyes: ["cyber_cyan", "blue", "violet", "gray"],
    lips: ["deep_plum", "berry_mauve", "natural_nude"],
    blush: ["berry_flush", "rosy_pink"],
    shadow: ["smoky_slate", "midnight"],
    cyber: ["v_seams", "neural_port"],
    metals: ["titanium", "chrome"],
    neons: ["cyan", "magenta"],
    tattoos: ["cyber_geo", "none"],
    scars: ["none", "brow_slash"],
    cyberEyeProb: 0.85,
  },
  {
    name: "Editorial Glow",
    hairColors: ["chestnut", "blonde", "auburn", "dark_brown"],
    skins: ["fair", "light_warm", "tan_golden", "brown", "deep_rich"],
    eyes: ["hazel", "green", "brown", "amber"],
    lips: ["soft_rose", "warm_coral", "natural_nude"],
    blush: ["soft_peach", "rosy_pink"],
    shadow: ["warm_bronze", "champagne"],
    cyber: ["none"],
    metals: ["gold"],
    neons: ["none"],
    tattoos: ["none"],
    scars: ["none"],
    cyberEyeProb: 0.0,
  },
  {
    name: "Velvet Noir",
    hairColors: ["black", "dark_brown", "auburn"],
    skins: ["fair", "light_warm", "medium_olive", "deep_rich"],
    eyes: ["gray", "green", "crimson", "hazel"],
    lips: ["classic_red", "deep_plum", "berry_mauve"],
    blush: ["berry_flush", "rosy_pink"],
    shadow: ["smoky_slate", "rose_plum"],
    cyber: ["none", "mantis_trim"],
    metals: ["titanium", "gold"],
    neons: ["none", "crimson"],
    tattoos: ["star_neck", "none"],
    scars: ["none"],
    cyberEyeProb: 0.2,
  },
  {
    name: "Golden Hour",
    hairColors: ["blonde", "auburn", "chestnut"],
    skins: ["light_warm", "medium_olive", "tan_golden", "brown"],
    eyes: ["amber", "hazel", "green", "brown"],
    lips: ["warm_coral", "natural_nude", "soft_rose"],
    blush: ["terracotta", "soft_peach"],
    shadow: ["champagne", "warm_bronze"],
    cyber: ["none", "mantis_trim"],
    metals: ["gold", "copper"],
    neons: ["none", "amber"],
    tattoos: ["none", "star_neck"],
    scars: ["none"],
    cyberEyeProb: 0.15,
  },
  {
    name: "Nordic Frost",
    hairColors: ["silver", "blonde", "black"],
    skins: ["fair", "light_warm"],
    eyes: ["blue", "gray", "cyber_cyan"],
    lips: ["soft_rose", "berry_mauve", "natural_nude"],
    blush: ["rosy_pink", "soft_peach"],
    shadow: ["midnight", "champagne", "smoky_slate"],
    cyber: ["none", "v_seams"],
    metals: ["chrome"],
    neons: ["none", "cyan"],
    tattoos: ["none", "star_neck"],
    scars: ["none", "cheek_duel"],
    cyberEyeProb: 0.35,
  },
  {
    name: "Nomad Rebel",
    hairColors: ["auburn", "dark_brown", "chestnut", "black"],
    skins: ["medium_olive", "tan_golden", "brown", "deep_rich"],
    eyes: ["amber", "green", "brown", "hazel"],
    lips: ["natural_nude", "warm_coral"],
    blush: ["terracotta"],
    shadow: ["warm_bronze", "smoky_slate"],
    cyber: ["neural_port", "v_seams", "none"],
    metals: ["copper", "titanium"],
    neons: ["none", "amber", "lime"],
    tattoos: ["tribal", "cyber_geo"],
    scars: ["brow_slash", "cheek_duel", "nose_chin"],
    cyberEyeProb: 0.3,
  },
  {
    name: "Cyber-Fae Mystic",
    hairColors: ["silver", "blonde", "auburn", "black"],
    skins: ["fair", "light_warm", "brown"],
    eyes: ["violet", "green", "cyber_cyan", "blue"],
    lips: ["berry_mauve", "soft_rose", "deep_plum"],
    blush: ["rosy_pink", "berry_flush"],
    shadow: ["rose_plum", "emerald", "midnight"],
    cyber: ["v_seams", "none"],
    metals: ["chrome", "gold"],
    neons: ["magenta", "cyan", "lime"],
    tattoos: ["star_neck", "cyber_geo", "none"],
    scars: ["none"],
    cyberEyeProb: 0.65,
    elfEarsProb: 0.85,
  },
  {
    name: "Street Chrome",
    hairColors: ["black", "silver", "dark_brown", "blonde"],
    skins: ["light_warm", "tan_golden", "brown", "deep_rich"],
    eyes: ["cyber_cyan", "amber", "crimson", "gray"],
    lips: ["classic_red", "deep_plum", "natural_nude"],
    blush: ["terracotta", "berry_flush"],
    shadow: ["smoky_slate", "emerald", "midnight"],
    cyber: ["mantis_trim", "v_seams", "neural_port"],
    metals: ["chrome", "gold", "titanium"],
    neons: ["cyan", "lime", "crimson", "amber"],
    tattoos: ["cyber_geo", "tribal", "none"],
    scars: ["brow_slash", "nose_chin", "none"],
    cyberEyeProb: 0.75,
  },
];

let lastVibeIndex = -1;
function randomizeCharacter() {
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const randRange = (a, b) => +(a + Math.random() * (b - a)).toFixed(2);
  pushLookHistory();

  let vibeIdx = Math.floor(Math.random() * RANDOM_VIBES.length);
  if (vibeIdx === lastVibeIndex) vibeIdx = (vibeIdx + 1) % RANDOM_VIBES.length;
  lastVibeIndex = vibeIdx;
  const vibe = RANDOM_VIBES[vibeIdx];
  const isMasc = activePreset === "masculine";

  const eL = pick(vibe.eyes);
  const het = Math.random() < 0.28;
  const eR = het ? pick(vibe.eyes.filter((e) => e !== eL).length ? vibe.eyes.filter((e) => e !== eL) : vibe.eyes) : eL;
  const cy = pick(vibe.cyber);
  const neon = cy === "none" ? "none" : pick(vibe.neons);
  const scar = pick(vibe.scars);
  const tat = pick(vibe.tattoos);
  const cyberEye = Math.random() < vibe.cyberEyeProb ? randRange(0.28, 0.55) : 0;
  const elfEars = Math.random() < (vibe.elfEarsProb ?? 0.12) ? randRange(0.65, 1.0) : 0;

  // Truly Diverse Per-Feature 3D Craniofacial Shape Randomizer!
  // Independently randomizes Face Silhouette, Cheekbones/Buccal Tissue, Eye Shape, Nose Shape & Mouth Shape
  // across bold contrasting anatomical profiles so EVERY Randomize click sculpts a genuinely new person!
  const heritageKeys = Object.keys(HERITAGE_PRESETS);
  const pickedHeritageKey = pick(heritageKeys);
  const hPres = HERITAGE_PRESETS[pickedHeritageKey];
  const hMorphs = hPres.morphs(isMasc);

  // 1. Face & Jaw Silhouette (tasteful lifelike ranges -> genuinely distinct people, never caricature!)
  const faceShapes = [
    { name: "Heart-V",   m: { morph_face_wide: randRange(0.0, 0.20), morph_face_long: randRange(0.15, 0.45), morph_jaw_strong: randRange(0.0, 0.15), morph_chin_pointed: randRange(0.45, 0.80) } },
    { name: "Chiseled",  m: { morph_face_wide: randRange(0.20, 0.55), morph_face_long: randRange(0.18, 0.50), morph_jaw_strong: randRange(0.45, 0.82), morph_chin_pointed: 0 } },
    { name: "Long Oval", m: { morph_face_wide: 0, morph_face_long: randRange(0.45, 0.82), morph_jaw_strong: randRange(0.05, 0.30), morph_chin_pointed: randRange(0.15, 0.45) } },
    { name: "Soft Round",m: { morph_face_wide: randRange(0.45, 0.82), morph_face_long: 0, morph_jaw_strong: randRange(0.0, 0.22), morph_chin_pointed: 0 } },
    { name: "Angular",   m: { morph_face_wide: randRange(0.10, 0.40), morph_face_long: randRange(0.28, 0.68), morph_jaw_strong: randRange(0.40, 0.78), morph_chin_cleft: randRange(0.28, 0.75) } },
  ];
  // 2. Cheekbone & Buccal Soft Tissue
  const cheekShapes = [
    { morph_cheekbones_high: randRange(0.50, 0.82), morph_cheeks_hollow: randRange(0.38, 0.75), morph_cheeks_full: 0 },
    { morph_cheekbones_high: randRange(0.08, 0.35), morph_cheeks_hollow: 0, morph_cheeks_full: randRange(0.42, 0.80) },
    { morph_cheekbones_high: randRange(0.40, 0.72), morph_cheeks_hollow: randRange(0.0, 0.30), morph_cheeks_full: randRange(0.08, 0.35) },
    { morph_cheekbones_high: randRange(0.0, 0.22), morph_cheeks_hollow: randRange(0.20, 0.58), morph_cheeks_full: 0 },
  ];
  // 3. Eye Shape (Large Doe vs Cat-Eye Almond vs Hooded/Deep-Set vs Soft Fold)
  const eyeShapes = [
    { morph_eyes_large: randRange(0.50, 0.85), morph_eyes_almond: 0, morph_eye_fold: randRange(0.0, 0.20), morph_eyes_deep_set: randRange(0.0, 0.30) },
    { morph_eyes_large: 0, morph_eyes_almond: randRange(0.48, 0.82), morph_eye_fold: randRange(0.0, 0.32), morph_eyes_deep_set: randRange(0.12, 0.55) },
    { morph_eyes_large: randRange(0.0, 0.20), morph_eyes_almond: randRange(0.15, 0.48), morph_eye_fold: randRange(0.48, 0.85), morph_eyes_deep_set: 0 },
    { morph_eyes_large: randRange(0.12, 0.42), morph_eyes_almond: randRange(0.12, 0.45), morph_eye_fold: 0, morph_eyes_deep_set: randRange(0.50, 0.85), morph_brow_prominent: randRange(0.30, 0.72) },
  ];
  // 4. Nose Shape (Button Upturn vs Prominent Long Bridge vs Broad vs Slender Narrow)
  const noseShapes = [
    { morph_nose_upturn: randRange(0.45, 0.82), morph_nose_narrow: randRange(0.28, 0.72), morph_nose_wide: 0, morph_nose_long: 0, morph_nose_bridge_high: randRange(0.0, 0.22) },
    { morph_nose_long: randRange(0.42, 0.78), morph_nose_bridge_high: randRange(0.45, 0.82), morph_nose_narrow: randRange(0.18, 0.58), morph_nose_wide: 0, morph_nose_upturn: 0 },
    { morph_nose_wide: randRange(0.45, 0.82), morph_nose_narrow: 0, morph_nose_long: randRange(0.0, 0.38), morph_nose_bridge_high: randRange(0.0, 0.30), morph_nose_upturn: randRange(0.0, 0.25) },
    { morph_nose_narrow: randRange(0.48, 0.82), morph_nose_bridge_high: randRange(0.25, 0.68), morph_nose_long: randRange(0.12, 0.45), morph_nose_wide: 0, morph_nose_upturn: randRange(0.08, 0.38) },
    { morph_nose_wide: randRange(0.18, 0.48), morph_nose_long: randRange(0.28, 0.65), morph_nose_bridge_high: randRange(0.32, 0.70), morph_nose_narrow: 0, morph_nose_upturn: 0 },
  ];
  // 5. Mouth & Lip Shape (Wide Generous vs Petite Rosebud vs Plush Full vs Sleek Natural)
  const mouthShapes = [
    { morph_mouth_wide: randRange(0.45, 0.82), morph_mouth_narrow: 0, morph_lips_full: randRange(0.20, 0.72) },
    { morph_mouth_wide: 0, morph_mouth_narrow: randRange(0.45, 0.82), morph_lips_full: randRange(0.40, 0.80) },
    { morph_mouth_wide: randRange(0.0, 0.28), morph_mouth_narrow: 0, morph_lips_full: randRange(0.55, 0.85) },
    { morph_mouth_wide: randRange(0.12, 0.48), morph_mouth_narrow: 0, morph_lips_full: randRange(0.0, 0.20) },
    { morph_mouth_wide: 0, morph_mouth_narrow: randRange(0.25, 0.62), morph_lips_full: randRange(0.05, 0.30) },
  ];

  const facePick = pick(faceShapes);
  const morphs = {};
  for (const item of APPEARANCE_MORPHS) morphs[item.key] = 0;
  Object.assign(
    morphs,
    hMorphs,
    facePick.m,
    pick(cheekShapes),
    pick(eyeShapes),
    pick(noseShapes),
    pick(mouthShapes),
    {
      morph_masculine: isMasc ? randRange(0.60, 1.0) : 0,
      morph_feminine: isMasc ? 0 : randRange(0.0, 0.75),
      morph_age_mature: Math.random() < 0.24 ? randRange(0.22, 0.68) : 0,
      morph_midface_project: Math.random() < 0.35 ? randRange(0.25, 0.85) : randRange(0.0, 0.20),
      morph_brow_prominent: isMasc ? randRange(0.25, 0.90) : (Math.random() < 0.30 ? randRange(0.18, 0.58) : 0),
      morph_chin_cleft: morphs.morph_chin_cleft || (Math.random() < (isMasc ? 0.35 : 0.16) ? randRange(0.25, 0.80) : 0),
      morph_ears_pointed: elfEars,
    }
  );
  // Ensure clean rounding to 2 decimals for sliders
  for (const k of Object.keys(morphs)) {
    morphs[k] = +Math.max(0, Math.min(1, Number(morphs[k]) || 0)).toFixed(2);
  }

  // Distinct 3D Hair Silhouette (Style + Volume + Length + Wave/Curl!)
  const hairPool = isMasc
    ? ["short", "slick", "medium", "short", "slick", "none", "bun"]
    : ["long", "medium", "short", "slick", "long", "medium", "xlong", "bangs", "ponytail", "bun"];
  const pickedHairStyle = pick(hairPool);
  const hairShape = {
    volume: randRange(-0.18, 0.40),
    length: randRange(-0.25, 0.42),
    wave:   Math.random() < 0.70 ? randRange(0.18, 0.95) : randRange(0.0, 0.15),
  };

  const dna = {
    hairStyle: pickedHairStyle,
    hairColor: pick(vibe.hairColors),
    hairShape,
    beardStyle: isMasc ? pick(["none", "stubble", "stubble", "goatee", "full"]) : "none",
    garment: pick(["sweater", "sweater", "vest", "overshirt", "tee", "turtleneck", "hoodie", "leather"]),
    garmentColor: pick(["default", "default", "default", "black", "charcoal", "white", "navy", "burgundy", "forest", "camel", "red"]),
    eyewear: Math.random() < 0.38
      ? {
          style: pick(["navigator", "analyst", "wayfarer", "browline", "rectangular", "aviator", ...(isMasc ? [] : ["cat_eye"])]),
          color: pick(["black", "tortoise", "gold", "gunmetal", "silver", "navy"]),
          lens: pick(["clear_ar", "clear_ar", "blue_light", "smoke", "amber_grad", "indigo"]),
        }
      : { style: "none", color: "black", lens: "clear_ar" },
    skinTone: pick(vibe.skins),
    eyes: { left: eL, right: eR, heterochromia: het, cyberOptics: cyberEye, cyberColor: neon === "none" ? "cyan" : neon },
    makeup: isMasc
      ? {
          lipShade: "natural_nude", lipAmount: 0,
          blushShade: "soft_peach", blushAmount: 0,
          shadowShade: pick(vibe.shadow), shadowAmount: Math.random() < 0.22 ? randRange(0.22, 0.42) : 0,
          linerAmount: Math.random() < 0.18 ? randRange(0.25, 0.48) : 0,
          linerColor: 0x121014,
          mascaraShade: "soft_espresso", mascaraAmount: 0, lashLength: 0,
        }
      : {
          lipShade: pick(vibe.lips),
          lipAmount: randRange(0.36, 0.86),
          blushShade: pick(vibe.blush),
          blushAmount: randRange(0.24, 0.52),
          shadowShade: pick(vibe.shadow),
          shadowAmount: randRange(0.32, 0.78),
          linerAmount: randRange(0.35, 0.85),
          linerColor: 0x120e12,
          mascaraShade: pick(["jet_black", "jet_black", "soft_espresso", "midnight_blue", "burgundy_plum"]),
          mascaraAmount: randRange(0.38, 0.96),
          lashLength: randRange(0.20, 0.95),
        },
    details: {
      freckles: Math.random() < 0.42 ? randRange(0.18, 0.62) : 0,
      scar,
      scarIntensity: randRange(0.65, 0.92),
      scarFreshness: randRange(0.12, 0.48),
      tattoo: tat,
      tattooColor: tat === "star_neck" ? pick(["ink_black", "ink_gold", "ink_white"]) : pick(["ink_black", "ink_navy", "ink_red"]),
      tattooOpacity: randRange(0.68, 0.88),
      cyberware: cy,
      cyberMetal: pick(vibe.metals),
      cyberNeon: neon,
      cyberGlow: randRange(0.28, 0.52),
    },
    morphs,
  };

  avatar.applyCharacterDNA(dna, { animated: true });
  avatar.playTransformSound({ variant: "randomize", duration: 0.76 });
  triggerTransitionVisualFeedback(true);
  syncActiveGroup("[data-archetype]", "archetype", "");
  syncActiveGroup("[data-heritage]", "heritage", pickedHeritageKey);
  syncAllStudioUI(true);

  const tags = [hPres.label, vibe.name, facePick.name];
  if (het) tags.push("Heterochromia");
  if (elfEars > 0.3) tags.push("Elven Ears");
  if (cy !== "none") tags.push(cy === "v_seams" ? "V-Seams" : cy === "neural_port" ? "Neural Port" : "Mantis Trim");
  else if (scar !== "none") tags.push("Scarred");
  const summary = `🎲 ${tags.join(" · ")}`;
  showLookToast(summary);
  statusLabel.textContent = summary;
  scheduleSaveAvatarState();
}

const btnRandomizeTop = document.getElementById("btn-randomize-top");
if (btnRandomizeTop) btnRandomizeTop.addEventListener("click", randomizeCharacter);
const btnRandomize = document.getElementById("btn-randomize-char");
if (btnRandomize) btnRandomize.addEventListener("click", randomizeCharacter);
if (btnRandomizeMini) btnRandomizeMini.addEventListener("click", randomizeCharacter);

// Keyboard shortcuts: Press 'R' to Randomize, Cmd/Ctrl+Z to Undo Look (outside text fields)
// Wake up napping avatar on any typing or click interaction
inputText.addEventListener("input", () => avatar.notifyActivity());
window.addEventListener("keydown", (e) => {
  avatar.notifyActivity();
  const tag = (e.target && e.target.tagName) || "";
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === "r") {
    e.preventDefault();
    randomizeCharacter();
  } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
    if (lookHistory.length) {
      e.preventDefault();
      undoLook();
    }
  }
});

const btnExportDNA = document.getElementById("btn-export-dna");
if (btnExportDNA) {
  btnExportDNA.addEventListener("click", async () => {
    const json = JSON.stringify(avatar.getCharacterDNA(activePreset), null, 2);
    try {
      await navigator.clipboard.writeText(json);
      statusLabel.textContent = "💾 Character DNA copied to clipboard!";
    } catch {
      window.prompt("Copy your Character DNA JSON:", json);
    }
  });
}

const btnImportDNA = document.getElementById("btn-import-dna");
if (btnImportDNA) {
  btnImportDNA.addEventListener("click", async () => {
    const raw = window.prompt("Paste Character DNA JSON:");
    if (!raw) return;
    try {
      const dna = JSON.parse(raw);
      if (dna.basePreset && dna.basePreset !== activePreset) {
        await loadPreset(dna.basePreset, { restoreSaved: false });
      }
      pushLookHistory();
      avatar.applyCharacterDNA(dna, { animated: true });
      triggerTransitionVisualFeedback(false);
      syncAllStudioUI(true);
      showLookToast("📥 Character DNA Loaded");
      statusLabel.textContent = "📥 Character DNA loaded!";
      scheduleSaveAvatarState();
    } catch (e) {
      statusLabel.textContent = `Invalid Character DNA JSON: ${e.message}`;
    }
  });
}

// Visual Chip & Swatch Controls (Style & Makeup Tabs)
document.querySelectorAll("[data-hair-style]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const val = btn.dataset.hairStyle;
    avatar.setHairStyle(val, true);
    if (selectHairStyle) selectHairStyle.value = val;
    syncActiveGroup("[data-hair-style]", "hairStyle", val);
  });
});
document.querySelectorAll("[data-garment]").forEach((btn) => {
  btn.addEventListener("click", () => {
    pushLookHistory();
    avatar.setGarmentStyle(btn.dataset.garment);
    syncActiveGroup("[data-garment]", "garment", avatar.activeGarment);
    scheduleSaveAvatarState();
  });
});
document.querySelectorAll("[data-garment-color]").forEach((btn) => {
  btn.addEventListener("click", () => {
    pushLookHistory();
    avatar.setGarmentColor(btn.dataset.garmentColor);
    syncActiveGroup("[data-garment-color]", "garmentColor", avatar.activeGarmentColor);
    scheduleSaveAvatarState();
  });
});

// --- Eyewear Controls ---
document.querySelectorAll("[data-eyewear-style]").forEach((btn) => {
  btn.addEventListener("click", () => {
    pushLookHistory();
    avatar.setEyewear({ style: btn.dataset.eyewearStyle });
    syncActiveGroup("[data-eyewear-style]", "eyewearStyle", avatar.eyewear.style);
    scheduleSaveAvatarState();
  });
});
document.querySelectorAll("[data-eyewear-color]").forEach((btn) => {
  btn.addEventListener("click", () => {
    pushLookHistory();
    avatar.setEyewear({ color: btn.dataset.eyewearColor });
    syncActiveGroup("[data-eyewear-color]", "eyewearColor", avatar.eyewear.color);
    scheduleSaveAvatarState();
  });
});
document.querySelectorAll("[data-eyewear-lens]").forEach((btn) => {
  btn.addEventListener("click", () => {
    pushLookHistory();
    avatar.setEyewear({ lens: btn.dataset.eyewearLens });
    syncActiveGroup("[data-eyewear-lens]", "eyewearLens", avatar.eyewear.lens);
    scheduleSaveAvatarState();
  });
});

// --- Custom Finance Branding Controls & Broadcast Lower-Third HUD ---
function renderFinanceBroadcastHUD() {
  const hud = document.getElementById("finance-broadcast-hud");
  if (!hud) return;
  const br = avatar.branding || { brand: "none" };
  const resolved = avatar.getResolvedBrand();
  const isActive = br.brand && br.brand !== "none";

  // Keep eyewear "Brand Accent" swatch synchronized with active finance brand accent!
  const swBrand = document.getElementById("swatch-eyewear-brand");
  if (swBrand && resolved?.accent) {
    swBrand.style.setProperty("--sw", resolved.accent);
  }

  // Update sidebar title subtly when branded (restores clean default when None)
  const brandTitleEl = document.querySelector(".brand-title");
  if (brandTitleEl) {
    brandTitleEl.textContent = isActive ? `${resolved.wordmark || resolved.name} Studio` : "Strata 3D Avatar";
  }

  if (!isActive || br.showLowerThird === false) {
    hud.classList.add("hidden");
    return;
  }

  const accentBar = document.getElementById("finance-hud-accent");
  const markCanvas = document.getElementById("finance-hud-mark");
  const wordEl = document.getElementById("finance-hud-wordmark");
  const subEl = document.getElementById("finance-hud-sub");
  const tickEl = document.getElementById("finance-hud-ticker");
  const liveBadge = hud.querySelector(".finance-hud-live");
  const liveDot = hud.querySelector(".finance-hud-live .live-dot");

  if (accentBar) accentBar.style.background = resolved.accent;
  if (liveDot) {
    liveDot.style.background = resolved.accent;
    liveDot.style.boxShadow = `0 0 8px ${resolved.accent}`;
  }
  if (liveBadge) {
    liveBadge.style.borderColor = `${resolved.accent}70`;
    liveBadge.style.background = `${resolved.accent}28`;
  }
  if (wordEl) wordEl.textContent = resolved.wordmark || resolved.name;
  if (subEl) subEl.textContent = resolved.subtitle || "";
  if (tickEl) tickEl.textContent = resolved.ticker || "";
  if (markCanvas) renderBrandMarkCanvas(markCanvas, resolved);
  hud.classList.remove("hidden");
}

document.querySelectorAll("[data-finance-brand]").forEach((btn) => {
  btn.addEventListener("click", () => {
    pushLookHistory();
    const brandKey = btn.dataset.financeBrand;
    avatar.setFinanceBranding({ brand: brandKey });
    syncActiveGroup("[data-finance-brand]", "financeBrand", brandKey);
    const customWrap = document.getElementById("custom-brand-fields");
    if (customWrap) customWrap.classList.toggle("open", brandKey === "custom");
    renderFinanceBroadcastHUD();
    if (brandKey !== "none") {
      const resolved = avatar.getResolvedBrand();
      showLookToast(`💼 ${resolved.name} Branding Active`);
    }
    scheduleSaveAvatarState();
  });
});

for (const [id, key] of [
  ["chk-brand-garment", "showGarmentLogo"],
  ["chk-brand-wall",    "showBackdropLogo"],
  ["chk-brand-hud",     "showLowerThird"],
]) {
  const el = document.getElementById(id);
  if (el) {
    el.addEventListener("change", () => {
      avatar.setFinanceBranding({ [key]: el.checked });
      renderFinanceBroadcastHUD();
      scheduleSaveAvatarState();
    });
  }
}

for (const [id, key] of [
  ["input-brand-name",     "customName"],
  ["input-brand-subtitle", "customSubtitle"],
  ["input-brand-ticker",   "customTicker"],
  ["input-brand-accent",   "customAccent"],
]) {
  const el = document.getElementById(id);
  if (el) {
    el.addEventListener("input", (ev) => {
      avatar.setFinanceBranding({ brand: "custom", [key]: el.value });
      syncActiveGroup("[data-finance-brand]", "financeBrand", "custom");
      renderFinanceBroadcastHUD();
      scheduleSaveAvatarState(ev);
    });
  }
}
document.querySelectorAll("[data-hair-color]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const val = btn.dataset.hairColor;
    avatar.setHairColor(val);
    if (selectHairColor) selectHairColor.value = val;
    syncActiveGroup("[data-hair-color]", "hairColor", val);
  });
});
for (const [id, vid, key] of [
  ["slider-hair-volume", "val-hair-volume", "volume"],
  ["slider-hair-length", "val-hair-length", "length"],
  ["slider-hair-wave",   "val-hair-wave",   "wave"],
]) {
  const el = document.getElementById(id);
  const lb = document.getElementById(vid);
  if (el) {
    el.addEventListener("input", () => {
      const v = parseFloat(el.value);
      if (lb) lb.textContent = v.toFixed(2);
      avatar.setHairShapeParam(key, v, true);
    });
  }
}
document.querySelectorAll("[data-skin-tone]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const val = btn.dataset.skinTone;
    avatar.setSkinTone(val);
    if (selectSkinTone) selectSkinTone.value = val;
    syncActiveGroup("[data-skin-tone]", "skinTone", val);
  });
});
document.querySelectorAll("[data-beard-style]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const val = btn.dataset.beardStyle;
    avatar.setBeardStyle(val, true);
    if (selectBeardStyle) selectBeardStyle.value = val;
    syncActiveGroup("[data-beard-style]", "beardStyle", val);
  });
});
document.querySelectorAll("[data-makeup-preset]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const val = btn.dataset.makeupPreset;
    const mk = avatar.setMakeupPreset(val);
    if (selectMakeupPreset) selectMakeupPreset.value = val;
    syncActiveGroup("[data-makeup-preset]", "makeupPreset", val);
    syncMakeupUI(mk);
  });
});
document.querySelectorAll("[data-lip-shade]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const val = btn.dataset.lipShade;
    avatar.setMakeupParam("lipShade", val);
    if (selectLipShade) selectLipShade.value = val;
    syncActiveGroup("[data-lip-shade]", "lipShade", val);
    if (avatar.makeup.lipAmount < 0.08) {
      avatar.setMakeupParam("lipAmount", 0.55);
      syncMakeupUI(avatar.makeup);
    }
  });
});
document.querySelectorAll("[data-blush-shade]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const val = btn.dataset.blushShade;
    avatar.setMakeupParam("blushShade", val);
    syncActiveGroup("[data-blush-shade]", "blushShade", val);
    if (avatar.makeup.blushAmount < 0.08) {
      avatar.setMakeupParam("blushAmount", 0.45);
      syncMakeupUI(avatar.makeup);
    }
  });
});
document.querySelectorAll("[data-shadow-shade]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const val = btn.dataset.shadowShade;
    avatar.setMakeupParam("shadowShade", val);
    syncActiveGroup("[data-shadow-shade]", "shadowShade", val);
    if (avatar.makeup.shadowAmount < 0.08) {
      avatar.setMakeupParam("shadowAmount", 0.55);
      syncMakeupUI(avatar.makeup);
    }
  });
});
document.querySelectorAll("[data-mascara-shade]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const val = btn.dataset.mascaraShade;
    avatar.setMakeupParam("mascaraShade", val);
    syncActiveGroup("[data-mascara-shade]", "mascaraShade", val);
    if ((avatar.makeup.mascaraAmount ?? 0) < 0.12) {
      avatar.setMakeupParam("mascaraAmount", 0.65);
      if ((avatar.makeup.lashLength ?? 0) < 0.15) avatar.setMakeupParam("lashLength", 0.45);
      syncMakeupUI(avatar.makeup);
    }
  });
});
const btnClearMakeup = document.getElementById("btn-clear-makeup");
if (btnClearMakeup) {
  btnClearMakeup.addEventListener("click", () => {
    const mk = avatar.setMakeupPreset("none");
    if (selectMakeupPreset) selectMakeupPreset.value = "none";
    syncActiveGroup("[data-makeup-preset]", "makeupPreset", "none");
    syncMakeupUI(mk);
  });
}

if (selectHairStyle) {
  selectHairStyle.addEventListener("change", () => avatar.setHairStyle(selectHairStyle.value));
}
if (selectHairColor) {
  selectHairColor.addEventListener("change", () => avatar.setHairColor(selectHairColor.value));
}
if (selectBeardStyle) {
  selectBeardStyle.addEventListener("change", () => avatar.setBeardStyle(selectBeardStyle.value));
}
if (selectSkinTone) {
  selectSkinTone.addEventListener("change", () => avatar.setSkinTone(selectSkinTone.value));
}
if (selectMakeupPreset) {
  selectMakeupPreset.addEventListener("change", () => {
    const mk = avatar.setMakeupPreset(selectMakeupPreset.value);
    syncMakeupUI(mk);
  });
}
if (selectLipShade) {
  selectLipShade.addEventListener("change", () => avatar.setMakeupParam("lipShade", selectLipShade.value));
}
for (const [el, lbl, key] of [
  [sliderMkLip, valMkLip, "lipAmount"],
  [sliderMkBlush, valMkBlush, "blushAmount"],
  [sliderMkShadow, valMkShadow, "shadowAmount"],
  [sliderMkLiner, valMkLiner, "linerAmount"],
  [sliderMkMascara, valMkMascara, "mascaraAmount"],
  [sliderMkLashLen, valMkLashLen, "lashLength"],
]) {
  if (el) {
    el.addEventListener("input", () => {
      const v = parseFloat(el.value);
      lbl.textContent = v.toFixed(2);
      avatar.setMakeupParam(key, v, true);
    });
  }
}

btnResetMorphs.addEventListener("click", () => {
  avatar.resetAppearanceMorphs(true);
  syncAllStudioUI(true);
});

btnMic.addEventListener("click", () => {
  if (!speech.isListening && !speech.wantListening) {
    stopMumbleMode({ silent: true });
  }
  speech.toggleListening();
});

btnInterrupt.addEventListener("click", () => {
  stopMumbleMode({ silent: true });
  strata.abort();
  speech.cancelSpeech();
  setAppState("idle", "Interrupted · Ready");
});

function handleSendText() {
  const val = inputText.value.trim();
  if (!val) return;
  inputText.value = "";
  sendUserMessage(val);
}

btnSend.addEventListener("click", handleSendText);
inputText.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    handleSendText();
  }
});

// Interactive Expression Showcase, Multi-Emotion Talk Demo & Live Testing Pills
let reelTimer = null;
const REEL_SEQUENCE = [
  { mood: "happy", label: "😊 Warm Smile" },
  { mood: "laugh", label: "😄 Joyful Laugh" },
  { mood: "wink", label: "😉 Playful Wink" },
  { mood: "surprised", label: "😮 Surprised" },
  { mood: "curious", label: "🤔 Curious" },
  { mood: "thinking", label: "💭 Thinking" },
  { mood: "skeptical", label: "🤨 Skeptical" },
  { mood: "sad", label: "😢 Empathetic / Sad" },
  { mood: "angry", label: "😠 Serious / Furrowed" },
  { mood: "kiss", label: "😘 Pucker / Kiss" },
  { mood: "cheekPuff", label: "😤 Cheek Puff" },
  { mood: "neutral", label: "😌 Neutral" },
];

function stopReel() {
  if (reelTimer) {
    clearTimeout(reelTimer);
    reelTimer = null;
  }
  const reelBtn = document.querySelector('.pill[data-demo="reel"]');
  if (reelBtn) {
    reelBtn.classList.remove("active");
    reelBtn.textContent = "🎬 Expression Reel";
  }
}

function highlightMoodPill(mood) {
  document.querySelectorAll(".pill[data-demo]").forEach((p) => {
    if (p.dataset.demo !== "reel" && p.dataset.demo !== "talk" && p.dataset.demo !== "mumble" && p.dataset.demo !== "vision") {
      p.classList.toggle("active", p.dataset.demo === mood);
    }
  });
}

// ---------------------------------------------------------------------------
// Endless Finnish Persona Mumble Mode
//   - Feminine: Disgruntled-Wife Mode ("Nalkutus-tila")
//   - Masculine: Tech-CEO / Stock-Bro / Spy-Affair Brag Mode ("Pöhinä-tila")
// ---------------------------------------------------------------------------
const pillMumbleMode = document.getElementById("pill-mumble-mode");
const pillInderesPodcast = document.getElementById("pill-inderes-podcast");
const pillMarketReview = document.getElementById("pill-market-review");
let marketReview = null;

function syncMumbleButtonUI() {
  const active = Boolean(mumbleMode && mumbleMode.active);
  const podcastActive = active && mumbleMode.mode === "inderes_podcast";
  const standardActive = active && !podcastActive;
  const reviewActive = Boolean(marketReview && marketReview.active);
  const isMasc = activePreset === "masculine";

  const isPolitician = activeChatPersona === "politician";
  if (pillMumbleMode && isPolitician) {
    pillMumbleMode.classList.toggle("active", standardActive);
    pillMumbleMode.classList.toggle("mumble-masc", true);
    pillMumbleMode.textContent = standardActive ? "⏹ Stop Dodging" : "🏛️ Politician Mode (FI)";
    pillMumbleMode.title = "Endless Finnish monologue of Kalevi Kähmijä, a made-up corrupt MP (improvises with Strata when online)";
  } else if (pillMumbleMode) {
    pillMumbleMode.classList.toggle("active", standardActive);
    pillMumbleMode.classList.toggle("mumble-masc", isMasc);
    if (standardActive) {
      pillMumbleMode.textContent = isMasc ? "⏹ Stop Bragging" : "⏹ Stop Mumbling";
    } else {
      pillMumbleMode.textContent = isMasc ? "🕶️ Brag Mode (FI)" : "😤 Mumble Mode (FI)";
    }
    pillMumbleMode.title = isMasc
      ? "Endless Finnish tech-CEO stock, career & spy-affair bragging (improvises with Strata when online)"
      : "Endless Finnish disgruntled-wife mumbling (improvises with Strata when online)";
  }
  if (pillInderesPodcast) {
    pillInderesPodcast.classList.toggle("active", podcastActive);
    pillInderesPodcast.textContent = podcastActive ? "⏹ Lopeta Podcast" : "🎙️ Inderes Podcast (FI)";
  }
  if (pillMarketReview) {
    pillMarketReview.classList.toggle("active", reviewActive);
    pillMarketReview.textContent = reviewActive ? "⏹ Stop Market Review" : "📊 Koodimylly Market Review";
  }
}

mumbleMode = new MumbleModeController({
  avatar,
  speech,
  strata,
  getPersona: () => activePreset,
  isStrataOnline: () => {
    if (!strataOnline) return false;
    strata.baseUrl = inputStrataUrl.value.trim() || strata.baseUrl;
    strata.apiKey = inputApiKey ? inputApiKey.value.trim() : "";
    strata.useProxy = chkUseProxy.checked;
    strata.model = selectModel.value || strata.model;
    return true;
  },
  onStrataOffline: () => {
    strataOnline = false;
    strataDot.className = "status-dot offline";
  },
  onAppendBubble: (text, meta) => {
    const isMasc = meta?.persona === "masculine" || meta?.persona === "inderes_podcast" || meta?.persona === "politician";
    const icon = meta?.emoji || (isMasc ? "🕶️" : "😤");
    const cls = isMasc ? "assistant mumble mumble-masc" : "assistant mumble";
    const bubble = appendMessage(cls, `${icon} “${text}”`);
    if (meta?.source === "strata") {
      bubble.title = "Improvised live via Strata";
    }
    // Keep endless transcript bounded so DOM stays fast over long sessions
    while (chatMessages.children.length > 60) {
      chatMessages.removeChild(chatMessages.firstElementChild);
    }
    return bubble;
  },
  onStatus: (msg) => {
    statusLabel.textContent = msg;
  },
  onStateChange: () => {
    syncMumbleButtonUI();
  },
});

marketReview = new MarketReviewController({
  avatar,
  speech,
  getLang: () => speech.lang || "en-US",
  onAppendBubble: (text) => {
    const bubble = appendMessage("assistant mumble mumble-masc", text);
    while (chatMessages.children.length > 60) {
      chatMessages.removeChild(chatMessages.firstElementChild);
    }
    return bubble;
  },
  onStatus: (msg) => {
    statusLabel.textContent = msg;
  },
  onChapterChange: ({ title, tickerTag }) => {
    const subEl = document.getElementById("finance-hud-sub");
    const tickEl = document.getElementById("finance-hud-ticker");
    if (subEl) subEl.textContent = `Koodimylly Plc · ${title}`;
    if (tickEl && tickerTag) tickEl.textContent = tickerTag;
  },
  onStateChange: () => {
    syncMumbleButtonUI();
  },
});

function stopMumbleMode({ silent = false } = {}) {
  if (mumbleMode && mumbleMode.active) {
    mumbleMode.stop({ silent });
  }
  if (marketReview && marketReview.active) {
    marketReview.stop({ silent });
  }
}

function toggleMumbleMode() {
  const isMasc = activePreset === "masculine";
  const isPolitician = activeChatPersona === "politician";
  if (mumbleMode.active && mumbleMode.mode !== "inderes_podcast") {
    const wasPolitician = mumbleMode.mode === "politician";
    mumbleMode.stop();
    speech.cancelSpeech();
    showLookToast?.(wasPolitician ? "😌 Kähmintä-tila pysäytetty" : (isMasc ? "😌 Pöhinä-tila pysäytetty" : "😌 Nalkutus-tila pysäytetty"));
    return;
  }
  stopReel();
  if (visionActive) stopFaceMirror();
  strata.abort();
  speech.cancelSpeech();
  highlightMoodPill("");
  mumbleMode.start(isPolitician ? "politician" : null);
  showLookToast?.(
    isPolitician
      ? (strataOnline ? "🏛️ Kähmintä-tila päällä (Strata-impro + FI)" : "🏛️ Kähmintä-tila päällä (loputon FI-väistely)")
      : isMasc
      ? (strataOnline ? "🕶️ Pöhinä-tila päällä (Strata-impro + FI)" : "🕶️ Pöhinä-tila päällä (loputon FI-rehvastelu)")
      : (strataOnline ? "😤 Nalkutus-tila päällä (Strata-impro + FI)" : "😤 Nalkutus-tila päällä (loputon FI-mutina)")
  );
}

async function toggleInderesPodcast() {
  if (mumbleMode.active && mumbleMode.mode === "inderes_podcast") {
    mumbleMode.stop();
    speech.cancelSpeech();
    showLookToast?.("🎙️ Inderes Podcast pysäytetty");
    return;
  }
  stopReel();
  if (visionActive) stopFaceMirror();
  strata.abort();
  speech.cancelSpeech();
  highlightMoodPill("");

  // Dress & switch into the Inderes CEO likeness with Inderes Podcast broadcast overlay!
  if (activePreset !== "masculine") {
    await loadPreset("masculine", { restoreSaved: false });
  }
  const ceoDna = ARCHETYPES.inderes_ceo(true);
  ceoDna.branding = {
    brand: "inderes",
    showGarmentLogo: true,
    showBackdropLogo: true,
    showLowerThird: true,
  };
  avatar.applyCharacterDNA(ceoDna, { animated: false });
  activeChatPersona = "inderes_podcast";
  if (inputSystemPrompt) inputSystemPrompt.value = INDERES_PODCAST_CHAT_PROMPT_FI;
  applyVoicePreset("ceo_podcast", { speakSample: false, save: false });
  syncActiveGroup("[data-archetype]", "archetype", "inderes_ceo");
  syncAllStudioUI(false);

  // Override Broadcast HUD subtitle & ticker specifically for the Q4 losing-tech-company interview!
  const subEl = document.getElementById("finance-hud-sub");
  const tickEl = document.getElementById("finance-hud-ticker");
  if (subEl) subEl.textContent = "Inderes Podcast · Q4 Tuloshaastattelu";
  if (tickEl) tickEl.textContent = "NEXOAI  €0.42  -84.2%  (EBIT < 0)";

  mumbleMode.start("inderes_podcast");
  showLookToast?.("🎙️ Inderes Podcast LIVE · Narsistinen TJ studiossa!");
}

function toggleMarketReview() {
  if (marketReview && marketReview.active) {
    marketReview.stop();
    speech.cancelSpeech();
    showLookToast?.("📊 Market Review stopped");
    return;
  }
  stopMumbleMode({ silent: true });
  stopReel();
  if (visionActive) stopFaceMirror();
  strata.abort();
  speech.cancelSpeech();
  highlightMoodPill("");

  // Activate Inderes studio branding (Wall + 3D Chest Logo + Broadcast Lower-Third) for the market review!
  avatar.setFinanceBranding({
    brand: "inderes",
    showGarmentLogo: true,
    showBackdropLogo: true,
    showLowerThird: true,
  });
  syncAllStudioUI(false);
  const subEl = document.getElementById("finance-hud-sub");
  const tickEl = document.getElementById("finance-hud-ticker");
  if (subEl) subEl.textContent = "Koodimylly Plc · Inderes Market Review";
  if (tickEl) tickEl.textContent = "KOODI €1.20 · REDUCE · TP €1.05";

  // Use crisp Equity Analyst studio voice if no custom preset was explicitly chosen yet
  if (!activeVoicePreset) {
    applyVoicePreset("analyst_studio", { speakSample: false, save: false });
  }
  marketReview.start();
  showLookToast?.("📊 Reciting Inderes Market Review: Koodimylly Plc (10 chapters)");
}

function startExpressionReel() {
  stopMumbleMode({ silent: true });
  if (reelTimer) {
    stopReel();
    avatar.setMood("neutral");
    highlightMoodPill("neutral");
    statusLabel.textContent = "Expression reel stopped";
    return;
  }
  speech.cancelSpeech();
  const reelBtn = document.querySelector('.pill[data-demo="reel"]');
  if (reelBtn) {
    reelBtn.classList.add("active");
    reelBtn.textContent = "⏹ Stop Reel";
  }
  let idx = 0;
  const step = () => {
    const item = REEL_SEQUENCE[idx];
    avatar.setMood(item.mood);
    highlightMoodPill(item.mood);
    statusLabel.textContent = `Demo Reel: ${item.label}`;
    idx += 1;
    if (idx < REEL_SEQUENCE.length) {
      reelTimer = setTimeout(step, 2100);
    } else {
      reelTimer = setTimeout(() => {
        stopReel();
        statusLabel.textContent = "Idle · Ready to chat";
      }, 1500);
    }
  };
  step();
}

function startExpressiveTalkDemo() {
  stopMumbleMode({ silent: true });
  stopReel();
  speech.cancelSpeech();
  const isFi = (speech.lang || "fi-FI").toLowerCase().startsWith("fi");
  const lines = isFi
    ? [
        "Moi! Tosi kiva tavata sinut tänään.",
        "Vau, katso miten sulavasti silmäni, kulmakarvani ja huuleni liikkuvat!",
        "Mietitkö, mitä muita ilmeitä osaan tehdä?",
        "Meidän kesken, osaan jopa iskeä silmää!",
        "Haha, tästä tulee todella hauskaa Stratan kanssa!",
      ]
    : [
        "Hello! I am so glad to meet you today.",
        "Whoa, look how smoothly my eyes, eyebrows, and mouth move in real time!",
        "Wait, do you wonder what other expressions I can make?",
        "Between us, I can even give you a cheeky wink!",
        "Haha, this is going to be so much fun with Strata!",
      ];
  for (const line of lines) {
    speech.enqueueSpeech(line);
  }
}

document.querySelectorAll(".pill[data-demo]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const demo = btn.dataset.demo;
    if (demo === "vision") {
      toggleFaceMirror();
      return;
    }
    if (demo === "mumble") {
      toggleMumbleMode();
      return;
    }
    if (demo === "inderes_podcast") {
      toggleInderesPodcast();
      return;
    }
    if (demo === "market_review") {
      toggleMarketReview();
      return;
    }
    if (visionActive) stopFaceMirror();
    if (demo === "talk") {
      startExpressiveTalkDemo();
    } else if (demo === "reel") {
      startExpressionReel();
    } else if (demo === "blink") {
      avatar.triggerBlink();
    } else if (demo === "yawn") {
      stopMumbleMode({ silent: true });
      stopReel();
      avatar.triggerYawn();
      highlightMoodPill("neutral");
      statusLabel.textContent = "🥱 Yawning...";
    } else if (["cough", "whistle", "sneeze", "throatClear", "sigh", "gasp", "eyeRoll", "nodYes", "shakeNo", "scare", "rage", "doom", "manic", "meltdown", "tongueOut"].includes(demo)) {
      stopMumbleMode({ silent: true });
      stopReel();
      avatar.triggerGesture(demo, { withSound: true });
      highlightMoodPill("neutral");
      statusLabel.textContent = `Gesture: ${btn.textContent}`;
    } else if (demo === "sleep") {
      stopReel();
      avatar.triggerSleep();
      highlightMoodPill("neutral");
      statusLabel.textContent = "😴 Dozing off... (move or type to wake up)";
    } else {
      stopReel();
      avatar.setMood(demo);
      highlightMoodPill(demo);
      statusLabel.textContent = `Expression: ${btn.textContent}`;
    }
  });
});

// ---------------------------------------------------------------------------
// Local In-Browser Vision Face Mirror Mode (MediaPipe Face Landmarker)
// ---------------------------------------------------------------------------
const btnFaceMirror    = document.getElementById("btn-face-mirror");
const pillFaceMirror   = document.getElementById("pill-face-mirror");
const visionPip        = document.getElementById("vision-pip");
const visionVideo      = document.getElementById("vision-video");
const visionOverlay    = document.getElementById("vision-overlay");
const visionDot        = document.getElementById("vision-dot");
const visionStatusEl   = document.getElementById("vision-status");
const btnVisionRecenter = document.getElementById("btn-vision-recenter");
const btnVisionMesh    = document.getElementById("btn-vision-mesh");
const btnVisionMirror  = document.getElementById("btn-vision-mirror");
const btnVisionStop    = document.getElementById("btn-vision-stop");

let visionTracker = null;
let visionActive = false;
let visionBusy = false;

function syncVisionUI(active) {
  if (btnFaceMirror) btnFaceMirror.classList.toggle("active", active);
  if (pillFaceMirror) {
    pillFaceMirror.classList.toggle("active", active);
    pillFaceMirror.textContent = active ? "⏹ Stop Mirror" : "📷 Face Mirror";
  }
  if (visionPip) visionPip.classList.toggle("hidden", !active);
}

async function startFaceMirror() {
  if (visionBusy || visionActive) return;
  visionBusy = true;
  stopMumbleMode({ silent: true });
  stopReel();
  speech.cancelSpeech();

  if (!visionTracker) {
    visionTracker = new VisionFaceTracker({
      videoEl: visionVideo,
      overlayCanvas: visionOverlay,
      onFrame: (frame) => avatar.updateVisionFrame(frame),
      onStatus: (st) => {
        if (visionStatusEl && st.text) visionStatusEl.textContent = st.text;
        if (visionDot) visionDot.classList.toggle("tracking", Boolean(st.faceDetected));
        if (st.phase === "loading" || st.phase === "camera") {
          statusLabel.textContent = `📷 ${st.text}`;
        } else if (st.phase === "active") {
          statusLabel.textContent = st.faceDetected
            ? `📷 Face Mirror active (${st.fps || 30} FPS · 100% local in browser)`
            : "📷 Face Mirror active · Look at the camera";
        }
      },
    });
  }

  syncVisionUI(true);
  if (visionStatusEl) visionStatusEl.textContent = "Starting webcam...";
  statusLabel.textContent = "📷 Requesting camera & loading local AI model...";

  try {
    await visionTracker.start();
    visionActive = true;
    avatar.setVisionTrackingEnabled(true);
    highlightMoodPill("");
    showLookToast?.("📷 Local AI Face Mirror Active — Blink, smile & turn your head!");
  } catch (err) {
    console.error("Face Mirror error:", err);
    visionActive = false;
    avatar.setVisionTrackingEnabled(false);
    syncVisionUI(false);
    const msg = err?.message || String(err);
    statusLabel.textContent = `📷 ${msg}`;
    showLookToast?.(`📷 ${msg}`);
  } finally {
    visionBusy = false;
  }
}

function stopFaceMirror() {
  if (visionTracker) visionTracker.stop();
  visionActive = false;
  avatar.setVisionTrackingEnabled(false);
  if (visionDot) visionDot.classList.remove("tracking");
  syncVisionUI(false);
  statusLabel.textContent = "Idle · Ready to chat";
}

function toggleFaceMirror() {
  if (visionActive) stopFaceMirror();
  else startFaceMirror();
}

btnFaceMirror?.addEventListener("click", toggleFaceMirror);
btnVisionStop?.addEventListener("click", stopFaceMirror);
btnVisionRecenter?.addEventListener("click", () => {
  visionTracker?.recenter();
  if (visionStatusEl) visionStatusEl.textContent = "Recentering neutral pose...";
  showLookToast?.("🎯 Head pose neutral recentered");
});
btnVisionMesh?.addEventListener("click", () => {
  if (!visionTracker) return;
  const next = !visionTracker.showMesh;
  visionTracker.setShowMesh(next);
  btnVisionMesh.classList.toggle("active", next);
});
btnVisionMirror?.addEventListener("click", () => {
  if (!visionTracker) return;
  const next = !visionTracker.mirror;
  visionTracker.setMirror(next);
  btnVisionMirror.classList.toggle("active", next);
  visionVideo?.classList.toggle("mirrored", next);
});

// ---------------------------------------------------------------------------
// Calibrate to my face: fit face shape, skin, hair & eye colour to the person in the camera
// ---------------------------------------------------------------------------
const btnVisionCalibrate = document.getElementById("btn-vision-calibrate");
const pillFaceCalibrate  = document.getElementById("pill-face-calibrate");
const CALIBRATION_TIMEOUT_MS = 12000;
let calibrationRunning = false;

const COLOUR_LABELS = {
  fair: "fair", light_warm: "light", medium_olive: "olive", tan_golden: "tan", brown: "brown", deep_rich: "deep",
  dark_brown: "dark brown", chestnut: "chestnut", black: "black", auburn: "auburn", blonde: "blonde", silver: "silver",
  hazel: "hazel", blue: "blue", green: "green", amber: "amber", gray: "gray",
};

async function calibrateToFace() {
  if (calibrationRunning) return;
  calibrationRunning = true;
  for (const b of [btnVisionCalibrate, pillFaceCalibrate]) b?.classList.add("active");
  try {
    const model = await loadCalibrationModel();
    if (!visionActive) await startFaceMirror();
    if (!visionActive || !visionTracker) return;   // camera refused or failed: startFaceMirror has said why

    const calibrator = new FaceCalibrator();
    const startedAt = performance.now();
    showLookToast("🧬 Look straight at the camera, face relaxed…");
    await new Promise((resolve) => {
      visionTracker.onRawResult = (result, video) => {
        calibrator.addFrame(result, video);
        if (visionStatusEl) visionStatusEl.textContent = `${calibrator.hint} ${Math.round(calibrator.progress * 100)}%`;
        if (calibrator.done || performance.now() - startedAt > CALIBRATION_TIMEOUT_MS || !visionActive) resolve();
      };
      // The tap only fires on frames with a face: give up on our own if none ever comes
      setTimeout(resolve, CALIBRATION_TIMEOUT_MS + 500);
    });
    visionTracker.onRawResult = null;

    const measured = calibrator.result();
    if (!measured) {
      showLookToast("🧬 Couldn't get a steady, straight-on view of your face. Try again with more light.");
      return;
    }

    pushLookHistory();
    const cur = avatar.getCharacterDNA(activePreset);
    const { weights, report } = fitAppearance(model, measured.metrics, cur.morphs);
    const next = { ...cur, morphs: { ...cur.morphs, ...weights } };
    const { skinTone, hairColor, eyeColor } = measured.colours;
    if (skinTone) next.skinTone = skinTone;
    if (hairColor) next.hairColor = hairColor;
    if (eyeColor) next.eyes = { ...cur.eyes, left: eyeColor, right: eyeColor, heterochromia: false };
    avatar.applyCharacterDNA(next, { animated: true });
    avatar.playTransformSound?.({ variant: "restore" });
    triggerTransitionVisualFeedback(false);
    syncAllStudioUI(true);
    scheduleSaveAvatarState();

    const colours = [skinTone && `${COLOUR_LABELS[skinTone]} skin`, hairColor && `${COLOUR_LABELS[hairColor]} hair`, eyeColor && `${COLOUR_LABELS[eyeColor]} eyes`].filter(Boolean);
    showLookToast(`🧬 Matched to you${colours.length ? `: ${colours.join(", ")}` : ""} · ↩ to undo`);
    console.info("Face calibration", { frames: measured.frames, weights, colours: measured.colours, report });
  } catch (err) {
    console.error("Face calibration failed:", err);
    showLookToast(`🧬 Calibration failed: ${err?.message || err}`);
  } finally {
    if (visionTracker) visionTracker.onRawResult = null;
    calibrationRunning = false;
    for (const b of [btnVisionCalibrate, pillFaceCalibrate]) b?.classList.remove("active");
  }
}

btnVisionCalibrate?.addEventListener("click", calibrateToFace);
pillFaceCalibrate?.addEventListener("click", calibrateToFace);

// ---------------------------------------------------------------------------
// Persistent Browser Storage + Shareable URL Hash (#avatar=...)
// ---------------------------------------------------------------------------
const AVATAR_STORAGE_KEY = "qwen_avatar_state_v1";
let avatarPersistenceReady = false;
let saveStateTimer = null;
let lastWrittenHash = "";
// History: every settled change of look is its own browser history entry, so back and forward step
// through looks. The steps of one slider or colour-well drag stay in one entry.
const URL_ENTRY_STATE = { avatarLook: true };
let urlEntryControl = null;       // slider whose edits the newest entry is collecting
let pendingUrlControl = null;     // slider behind the save that is waiting on the timer
let followingUrlHistory = false;  // true while a look from the address bar is being applied

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function compactDNAForUrl(dna) {
  if (!dna || typeof dna !== "object") return null;
  const morphs = {};
  if (dna.morphs) {
    for (const [k, v] of Object.entries(dna.morphs)) {
      const rv = round2(v);
      if (Math.abs(rv) >= 0.01) morphs[k] = rv;
    }
  }
  const hairShape = dna.hairShape
    ? { volume: round2(dna.hairShape.volume), length: round2(dna.hairShape.length), wave: round2(dna.hairShape.wave) }
    : undefined;
  const makeup = dna.makeup ? { ...dna.makeup } : undefined;
  if (makeup) {
    for (const k of ["lipAmount", "blushAmount", "shadowAmount", "linerAmount", "mascaraAmount", "lashLength"]) {
      if (k in makeup) makeup[k] = round2(makeup[k]);
    }
  }
  const details = dna.details ? { ...dna.details } : undefined;
  if (details) {
    for (const k of ["freckles", "scarIntensity", "scarFreshness", "tattooOpacity", "cyberGlow"]) {
      if (k in details) details[k] = round2(details[k]);
    }
  }
  const eyes = dna.eyes ? { ...dna.eyes, cyberOptics: round2(dna.eyes.cyberOptics) } : undefined;
  return {
    hairStyle: dna.hairStyle,
    hairColor: dna.hairColor,
    hairShape,
    beardStyle: dna.beardStyle,
    garment: dna.garment,
    garmentColor: dna.garmentColor,
    eyewear: dna.eyewear && dna.eyewear.style !== "none" ? { ...dna.eyewear } : undefined,
    branding: dna.branding && dna.branding.brand !== "none" ? { ...dna.branding } : undefined,
    skinTone: dna.skinTone,
    eyes,
    makeup,
    details,
    morphs,
  };
}

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(b64u) {
  const pad = b64u.length % 4 ? "=".repeat(4 - (b64u.length % 4)) : "";
  const bin = atob(b64u.replace(/-/g, "+").replace(/_/g, "/") + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function buildShareToken(payload) {
  const compact = {
    p: payload.activePreset === "masculine" ? "m" : "f",
    d: compactDNAForUrl(payload.presets?.[payload.activePreset]),
  };
  if (payload.lighting && payload.lighting !== "rembrandt") compact.l = payload.lighting;
  if (typeof payload.skinSSS === "number" && Math.abs(payload.skinSSS - 0.82) >= 0.01) compact.ss = round2(payload.skinSSS);
  if (typeof payload.skinDetail === "number" && Math.abs(payload.skinDetail - 1.0) >= 0.01) compact.sd = round2(payload.skinDetail);
  if (payload.lang && payload.lang !== "fi-FI") compact.lg = payload.lang;
  const v = payload.voiceByPreset?.[payload.activePreset];
  if (v && Number.isFinite(v.rate) && Number.isFinite(v.pitch)) {
    compact.v = [round2(v.rate), round2(v.pitch)];
  }
  return toBase64Url(JSON.stringify(compact));
}

function readSharedAvatarFromUrl() {
  try {
    let token = "";
    const hash = window.location.hash || "";
    const mHash = hash.match(/(?:^#|&)avatar=([A-Za-z0-9_-]+)/);
    if (mHash) {
      token = mHash[1];
    } else {
      const qs = new URLSearchParams(window.location.search);
      token = qs.get("avatar") || "";
    }
    if (!token) return null;
    const raw = JSON.parse(fromBase64Url(token));
    if (!raw || typeof raw !== "object" || !raw.d) return null;
    const preset = raw.p === "m" ? "masculine" : "feminine";
    const dna = { version: 1, basePreset: preset, ...raw.d };
    const voice = Array.isArray(raw.v) && raw.v.length >= 2
      ? { rate: Number(raw.v[0]), pitch: Number(raw.v[1]) }
      : null;
    return {
      activePreset: preset,
      dna,
      lighting: typeof raw.l === "string" ? raw.l : null,
      skinSSS: typeof raw.ss === "number" ? raw.ss : null,
      skinDetail: typeof raw.sd === "number" ? raw.sd : null,
      lang: typeof raw.lg === "string" ? raw.lg : null,
      voice,
    };
  } catch (_) {
    return null;
  }
}

// Returns true when the address changed
function syncUrlWithPayload(payload, { pushHistory = false } = {}) {
  if (followingUrlHistory) return false;
  try {
    const token = buildShareToken(payload);
    const nextHash = `#avatar=${token}`;
    if (window.location.hash === nextHash) {
      lastWrittenHash = nextHash;
      return false;
    }
    const url = `${window.location.pathname}${window.location.search}${nextHash}`;
    // An address without a look yet is completed in place rather than left behind in the history
    if (pushHistory && window.location.hash.startsWith("#avatar=")) window.history.pushState(URL_ENTRY_STATE, "", url);
    else window.history.replaceState(URL_ENTRY_STATE, "", url);
    lastWrittenHash = nextHash;
    return true;
  } catch (_) {
    // Ignore restricted history API contexts gracefully
    return false;
  }
}

function readSavedAvatarState() {
  try {
    const raw = window.localStorage.getItem(AVATAR_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch (_) {
    return null;
  }
}

function saveAvatarStateNow({ pushHistory = false } = {}) {
  if (!avatarPersistenceReady || isLoadingPreset) return false;
  try {
    const prev = readSavedAvatarState() || {};
    const presets = { ...(prev.presets || {}) };
    presets[activePreset] = avatar.getCharacterDNA(activePreset);
    const voiceByPreset = { ...(prev.voiceByPreset || {}) };
    voiceByPreset[activePreset] = {
      rate: Number(speech.rate) || 1.0,
      pitch: Number(speech.pitch) || 1.0,
      presetId: activeVoicePreset || "",
    };
    const payload = {
      version: 1,
      activePreset,
      presets,
      voiceByPreset,
      lighting: avatar.activeLightingPreset || "rembrandt",
      quality: avatar.renderQuality || "ultra",
      skinSSS: sliderSkinSSS ? parseFloat(sliderSkinSSS.value) : 0.82,
      skinDetail: sliderSkinDetail ? parseFloat(sliderSkinDetail.value) : 1.0,
      lang: speech.lang || "fi-FI",
    };
    try {
      window.localStorage.setItem(AVATAR_STORAGE_KEY, JSON.stringify(payload));
    } catch (_) {
      // Ignore private-mode / storage-quota errors gracefully
    }
    return syncUrlWithPayload(payload, { pushHistory });
  } catch (_) {
    return false;
  }
}

function scheduleSaveAvatarState(ev) {
  if (!avatarPersistenceReady || isLoadingPreset) return;
  const el = ev?.target;
  pendingUrlControl = el?.matches?.('input[type="range"], input[type="color"]') ? el : null;
  if (saveStateTimer) clearTimeout(saveStateTimer);
  saveStateTimer = setTimeout(() => {
    saveStateTimer = null;
    const control = pendingUrlControl;
    const sameDrag = control !== null && control === urlEntryControl;
    if (saveAvatarStateNow({ pushHistory: !sameDrag })) urlEntryControl = control;
  }, 180);
}

async function copyShareableAvatarLink() {
  saveAvatarStateNow();
  const shareUrl = window.location.href;
  try {
    await navigator.clipboard.writeText(shareUrl);
    showLookToast("🔗 Shareable avatar link copied!");
    statusLabel.textContent = "🔗 Shareable avatar link copied to clipboard!";
  } catch (_) {
    window.prompt("Copy your shareable avatar link:", shareUrl);
  }
}

document.getElementById("btn-share-look")?.addEventListener("click", copyShareableAvatarLink);
document.getElementById("btn-share-look-studio")?.addEventListener("click", copyShareableAvatarLink);

async function applySharedUrlState(shared) {
  if (!shared) return;
  if (shared.lang) applyLanguage(shared.lang);
  if (shared.lighting) {
    avatar.setLightingPreset(shared.lighting);
    syncActiveGroup("[data-lighting]", "lighting", shared.lighting);
  }
  if (typeof shared.skinSSS === "number" && Number.isFinite(shared.skinSSS)) {
    avatar.setSkinSSS(shared.skinSSS);
    if (sliderSkinSSS) sliderSkinSSS.value = String(shared.skinSSS);
    if (valSkinSSS) valSkinSSS.textContent = shared.skinSSS.toFixed(2);
  }
  if (typeof shared.skinDetail === "number" && Number.isFinite(shared.skinDetail)) {
    avatar.setSkinDetail(shared.skinDetail);
    if (sliderSkinDetail) sliderSkinDetail.value = String(shared.skinDetail);
    if (valSkinDetail) valSkinDetail.textContent = shared.skinDetail.toFixed(2);
  }
  if (shared.activePreset !== activePreset || !avatar.avatarRoot) {
    await loadPreset(shared.activePreset, { restoreSaved: false });
  }
  avatar.applyCharacterDNA(shared.dna, { animated: false });
  syncMakeupUI(avatar.makeup);
  syncAllStudioUI(false);
  if (shared.voice) {
    if (Number.isFinite(shared.voice.pitch)) {
      sliderPitch.value = String(shared.voice.pitch);
      valPitch.textContent = shared.voice.pitch.toFixed(2);
      speech.pitch = shared.voice.pitch;
    }
    if (Number.isFinite(shared.voice.rate)) {
      sliderRate.value = String(shared.voice.rate);
      valRate.textContent = shared.voice.rate.toFixed(2);
      speech.rate = shared.voice.rate;
    }
  }
}

// Back, forward, or a pasted link: show the look the address now names
async function followUrlHash() {
  if (followingUrlHistory) return; // the running pass re-checks the address when it finishes
  followingUrlHistory = true;
  let applied = false;
  let pastedLink = false;
  try {
    while (window.location.hash !== lastWrittenHash) {
      const hash = window.location.hash;
      const shared = readSharedAvatarFromUrl();
      if (!shared) break;
      if (saveStateTimer) { clearTimeout(saveStateTimer); saveStateTimer = null; }
      urlEntryControl = null;
      pastedLink = !window.history.state?.avatarLook;
      await applySharedUrlState(shared);
      lastWrittenHash = hash;
      applied = true;
    }
  } finally {
    followingUrlHistory = false;
  }
  if (!applied) return;
  if (saveStateTimer) { clearTimeout(saveStateTimer); saveStateTimer = null; }
  saveAvatarStateNow();
  if (pastedLink) {
    try { window.history.replaceState(URL_ENTRY_STATE, "", window.location.href); } catch (_) {}
    showLookToast("🔗 Loaded shared avatar!");
  }
}
window.addEventListener("hashchange", followUrlHash);

for (const evName of ["click", "input", "change"]) {
  settingsDrawer?.addEventListener(evName, scheduleSaveAvatarState);
}
leftSidebar?.addEventListener("click", scheduleSaveAvatarState);
window.addEventListener("pagehide", saveAvatarStateNow);
window.addEventListener("beforeunload", saveAvatarStateNow);

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
async function boot() {
  buildAppearanceSliders();
  const shared = readSharedAvatarFromUrl();
  const saved = readSavedAvatarState();
  applyLanguage(shared?.lang || saved?.lang || "fi-FI");

  const initLighting = shared?.lighting || saved?.lighting;
  if (initLighting) {
    avatar.setLightingPreset(initLighting);
    syncActiveGroup("[data-lighting]", "lighting", initLighting);
  }
  if (saved?.quality) {
    avatar.setRenderQuality(saved.quality);
    syncActiveGroup("[data-quality]", "quality", saved.quality);
  }
  const initSSS = shared?.skinSSS ?? saved?.skinSSS;
  if (typeof initSSS === "number" && Number.isFinite(initSSS)) {
    avatar.setSkinSSS(initSSS);
    if (sliderSkinSSS) sliderSkinSSS.value = String(initSSS);
    if (valSkinSSS) valSkinSSS.textContent = initSSS.toFixed(2);
  }
  const initDetail = shared?.skinDetail ?? saved?.skinDetail;
  if (typeof initDetail === "number" && Number.isFinite(initDetail)) {
    avatar.setSkinDetail(initDetail);
    if (sliderSkinDetail) sliderSkinDetail.value = String(initDetail);
    if (valSkinDetail) valSkinDetail.textContent = initDetail.toFixed(2);
  }

  let isStaticMode = false;
  let neuralAvailable = true;
  try {
    const resp = await fetch("/api/config");
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    const cfg = await resp.json();
    isStaticMode = Boolean(cfg.staticMode);
    if (typeof cfg.neuralTtsAvailable === "boolean") {
      neuralAvailable = cfg.neuralTtsAvailable;
    }
    if (cfg.neuralTtsBaseUrl && speech.neuralTts) {
      speech.neuralTts.baseUrl = cfg.neuralTtsBaseUrl.replace(/\/$/, "");
    }
    if (cfg.defaultStrataUrl) {
      inputStrataUrl.value = cfg.defaultStrataUrl;
      strata.baseUrl = cfg.defaultStrataUrl;
    }
    if (typeof cfg.localTtsAvailable === "boolean") {
      const chkTts = document.getElementById("chk-local-audio-tts");
      speech.useLocalAudioTts = cfg.localTtsAvailable && (!chkTts || chkTts.checked);
      if (chkTts && !cfg.localTtsAvailable) {
        chkTts.checked = false;
        chkTts.disabled = true;
      }
    }
  } catch (_) {
    isStaticMode = true;
    const chkTts = document.getElementById("chk-local-audio-tts");
    speech.useLocalAudioTts = false;
    if (chkTts) {
      chkTts.checked = false;
      chkTts.disabled = true;
    }
  }

  if (!neuralAvailable) {
    speech.useNeuralTts = false;
    if (chkNeuralTts) {
      chkNeuralTts.checked = false;
      chkNeuralTts.disabled = true;
    }
    if (valNeuralStatus) valNeuralStatus.textContent = "Browser TTS";
  } else {
    applyNeuralTts();
  }

  isStaticHosting = isStaticMode;
  if (isStaticHosting) {
    strata.useProxy = false;
    if (chkUseProxy) {
      chkUseProxy.checked = false;
      chkUseProxy.disabled = true;
    }
  }

  // Restore browser-only AI backend configuration (never stored in shareable #avatar= URLs!)
  const savedAi = loadSavedAiConfig();
  if (savedAi) {
    const prov = AI_PROVIDER_PRESETS[savedAi.provider] ? savedAi.provider : "strata";
    strata.provider = prov;
    highlightAiProviderChip(prov);
    const preset = AI_PROVIDER_PRESETS[prov];
    if (inputStrataUrl && typeof savedAi.baseUrl === "string") {
      inputStrataUrl.value = savedAi.baseUrl;
    }
    if (inputApiKey) {
      if (typeof savedAi.apiKey === "string") inputApiKey.value = savedAi.apiKey;
      inputApiKey.placeholder = preset.keyHint || "Optional Bearer token";
    }
    if (savedAi.model) setSelectModelValue(savedAi.model);
    if (inputModelCustom && typeof savedAi.customModel === "string") {
      inputModelCustom.value = savedAi.customModel;
    }
    if (selectReasoning) {
      if (savedAi.reasoning) selectReasoning.value = savedAi.reasoning;
      selectReasoning.disabled = prov !== "strata";
    }
    if (chkUseProxy && !isStaticHosting && typeof savedAi.useProxy === "boolean") {
      chkUseProxy.checked = savedAi.useProxy;
    }
    if (chkLlmCues && typeof savedAi.llmCues === "boolean") {
      chkLlmCues.checked = savedAi.llmCues;
    }
    if (inputSystemPrompt && typeof savedAi.systemPrompt === "string" && savedAi.systemPrompt.trim()) {
      inputSystemPrompt.value = savedAi.systemPrompt;
    }
    syncStrataFromUI();
  } else {
    highlightAiProviderChip("strata");
    syncStrataFromUI();
  }

  if (shared) {
    await applySharedUrlState(shared);
    populateVoices();
    avatarPersistenceReady = true;
    saveAvatarStateNow();
    showLookToast("🔗 Loaded shared avatar!");
  } else {
    const initialPreset = saved?.activePreset === "masculine" ? "masculine" : "feminine";
    await loadPreset(initialPreset, { restoreSaved: true });
    populateVoices();
    avatarPersistenceReady = true;
    // The starting look gets its address too, so "back" can return to it after the first change
    saveAvatarStateNow();
  }

  const presetNow = AI_PROVIDER_PRESETS[strata.provider] || AI_PROVIDER_PRESETS.custom;
  const needsKeyNow = (strata.provider === "groq" || strata.provider === "openai" || strata.provider === "openrouter") && !strata.apiKey;
  const shouldAutoConnect = isStaticHosting
    ? Boolean(savedAi && strata._cleanBaseUrl() && !strata.getMixedContentError() && !isPrivateLanHttpUrl(strata.baseUrl) && !needsKeyNow)
    : Boolean(strata._cleanBaseUrl() && !strata.getMixedContentError() && !needsKeyNow);

  if (shouldAutoConnect) {
    connectStrata({ silent: true });
  } else {
    strataOnline = false;
    strataDot.className = "status-dot offline";
    if (isStaticHosting) {
      setAiHint("Offline Persona active — chat immediately, or pick Groq, OpenAI, OpenRouter, or Ollama above for live AI!", "neutral");
      statusLabel.textContent = "Ready · Offline Persona & Voice active";
    } else if (needsKeyNow) {
      setAiHint(`Add your ${presetNow.label} API key above to connect — Offline Persona active meanwhile.`, "neutral");
      statusLabel.textContent = "Ready · Offline Persona & Voice active";
    } else {
      statusLabel.textContent = "Ready · Offline Persona & Voice active";
    }
  }
}

boot();
